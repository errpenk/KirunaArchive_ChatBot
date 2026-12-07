import { readFile, open, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url));
export const COLLECTIONS = ['inside', 'outside', 'discourse'];
const CATEGORIES = ['mine', 'urban', 'infra', 'social', 'env'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function check(condition, message) {
  if (!condition) throw new Error(message);
}
function text(value, label) {
  check(typeof value === 'string' && value.trim().length > 0, `${label} must be a non-empty string.`);
}
function number(value, label, min = 0, max = Infinity) {
  check(Number.isFinite(value) && value >= min && value <= max, `${label} must be between ${min} and ${max}.`);
}
export function dateParts(date) {
  check(typeof date === 'string' && /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(date), `Invalid date: ${date}. Use YYYY, YYYY-MM or YYYY-MM-DD.`);
  const [year, month = 1, day = 1] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  check(year >= 1800 && year <= 2199 && parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day, `Invalid calendar date: ${date}.`);
  return {year, month, day, datePrecision: date.length === 10 ? 'day' : date.length === 7 ? 'month' : 'year'};
}
function validateStrings(values, label) {
  check(Array.isArray(values), `${label} must be an array.`);
  values.forEach((value, index) => text(value, `${label}[${index}]`));
}
function validateChart(chart, label) {
  check(chart && Array.isArray(chart.labels) && Array.isArray(chart.datasets), `${label} requires labels and datasets.`);
  check(chart.datasets.length > 0, `${label} needs at least one dataset.`);
  chart.labels.forEach(value => text([].concat(value).join(' '), `${label}.labels`));
  chart.datasets.forEach(dataset => {
    check(Array.isArray(dataset.data) && dataset.data.length === chart.labels.length, `${label}: labels and dataset lengths must match.`);
    dataset.data.forEach(value => {
      number(value, `${label}.data`, chart.measure === 'score' ? -1 : 0);
      if(chart.measure === 'count') check(Number.isSafeInteger(value), `${label}: counts must be integers.`);
    });
  });
}
export function validateCollection(name, collection) {
  check(COLLECTIONS.includes(name), `Unknown collection: ${name}. Use ${COLLECTIONS.join(', ')}.`);
  check(collection && typeof collection === 'object' && !Array.isArray(collection), `${name} must be a JSON object.`);
  if (name === 'discourse') {
    for (const key of ['charts', 'keywords', 'words', 'tables']) check(collection[key] && typeof collection[key] === 'object', `discourse.${key} is required.`);
    Object.entries(collection.charts).forEach(([id, chart]) => validateChart(chart, id));
    for(const [id,keys] of [['xp-kw-cloud',['Positive','Negative']],['rr-kw-cloud',['Positive','Negative','Neutral']]]) {
      check(collection.keywords[id] && keys.every(key=>Array.isArray(collection.keywords[id][key])), `${id} must retain its sentiment groups; use empty arrays for empty groups.`);
    }
    const words = [...Object.values(collection.words), ...Object.values(collection.keywords).flatMap(groups => Object.values(groups))];
    words.forEach(list => {
      check(Array.isArray(list), 'Keyword lists must be arrays.');
      list.forEach(item => {text(item.word, 'Keyword');check(Number.isSafeInteger(item.count) && item.count >= 0, 'Keyword counts must be non-negative integers.');});
    });
    for (const [key,label,value] of [['xrTagCounts','topic','count'],['xrViewTag','topic','views'],['rpSubData','subreddit','count']]) {
      check(Array.isArray(collection.tables[key]), `discourse.tables.${key} must be an array.`);
      collection.tables[key].forEach(row=>{text(row[label], key);number(row[value], key);});
    }
    check(Array.isArray(collection.tables.xrTagSent), 'discourse.tables.xrTagSent must be an array.');
    check(collection.tables.rrTopicData && typeof collection.tables.rrTopicData === 'object', 'discourse.tables.rrTopicData is required.');
    for (const row of collection.tables.xrTagSent) {
      text(row.topic, 'Reply topic');
      for (const key of ['total','positive','negative','neutral']) number(row[key], row.topic);
      check(row.positive+row.negative+row.neutral===row.total, `${row.topic}: sentiment counts must equal total.`);
    }
    for (const [topic, row] of Object.entries(collection.tables.rrTopicData || {})) {
      text(topic, 'Topic');
      for (const key of ['total','positive','negative','neutral']) number(row[key], `${topic}.${key}`);
      check(row.positive + row.negative + row.neutral === row.total, `${topic}: positive + negative + neutral must equal total.`);
      number(row.compound, `${topic}.compound`, -1, 1);
    }
    return collection;
  }
  check(Array.isArray(collection.records), `${name}.records must be an array.`);
  check(Number.isSafeInteger(collection.nextId) && collection.nextId > 0, `${name}.nextId must be a positive integer.`);
  const ids = new Set();
  const allowed = name === 'inside'
    ? ['id','kind','date','title','description','category','era','featured','latitude','longitude','location','tags','stakeholders','sources','emoji']
    : ['id','date','title','description','actor','field','label','hasImage'];
  if (name === 'outside') {
    check(collection.fields && Object.keys(collection.fields).length > 0, 'outside.fields is required.');
    for (const [field, meta] of Object.entries(collection.fields)) {
      text(field, 'Field name');
      check(meta && /^b-[a-z-]+$/.test(meta.cls) && /^#[0-9a-f]{6}$/i.test(meta.color), `Invalid field style: ${field}.`);
    }
  }
  for (const record of collection.records) {
    check(record && typeof record === 'object' && !Array.isArray(record), `${name}: each record must be an object.`);
    check(Object.keys(record).every(key => allowed.includes(key)), `${name} ${record.id}: unknown field ${Object.keys(record).find(key => !allowed.includes(key))}.`);
    check(Number.isSafeInteger(record.id) && record.id > 0 && record.id < collection.nextId && !ids.has(record.id), `${name}: duplicate or invalid ID ${record.id}; IDs must be positive and below nextId.`);
    ids.add(record.id);
    const parsedDate = dateParts(record.date);
    if (name === 'inside') check(parsedDate.year >= 1900, `${record.id}: Inside dates must be 1900 or later.`);
    for (const key of ['title','description']) text(record[key], `${name} ${record.id}.${key}`);
    if (name === 'inside') {
      check(['event','document'].includes(record.kind), `${record.id}: kind must be event or document.`);
      check(CATEGORIES.includes(record.category), `${record.id}: invalid category.`);
      check(['industrial','growth','relocation'].includes(record.era), `${record.id}: invalid era.`);
      number(record.latitude, `${record.id}.latitude`, -90, 90);
      number(record.longitude, `${record.id}.longitude`, -180, 180);
      check(typeof record.featured === 'boolean', `${record.id}.featured must be boolean.`);
      text(record.location, `${record.id}.location`);
      if(record.emoji !== undefined) check(typeof record.emoji === 'string', `${record.id}.emoji must be a string.`);
      validateStrings(record.tags, `${record.id}.tags`);
      validateStrings(record.stakeholders, `${record.id}.stakeholders`);
      check(Array.isArray(record.sources), `${record.id}.sources must be an array.`);
      for (const source of record.sources) {
        text(source.title, `${record.id}.source.title`);
        let url;
        try {url = new URL(source.url);} catch {throw new Error(`${record.id}: invalid source URL.`);}
        check(['http:','https:'].includes(url.protocol) && !url.username && !url.password, `${record.id}: sources require public HTTP(S) URLs without credentials.`);
      }
    } else {
      for (const key of ['actor','field','label']) text(record[key], `${record.id}.${key}`);
      check(Object.hasOwn(collection.fields, record.field), `${record.id}: unknown field ${record.field}.`);
      check(typeof record.hasImage === 'boolean', `${record.id}.hasImage must be boolean.`);
    }
  }
  return collection;
}
function collectionPath(name, directory) {
  check(COLLECTIONS.includes(name), `Unknown collection: ${name}.`);
  return path.join(directory, name + '.json');
}
export async function readCollection(name, directory = DATA_DIR) {
  const file = collectionPath(name, directory);
  return validateCollection(name, JSON.parse(await readFile(file, 'utf8')));
}
export async function editCollection(name, edit, directory = DATA_DIR) {
  const file = collectionPath(name, directory);
  const lock = await open(file + '.lock', 'wx').catch(error => {
    if (error.code === 'EEXIST') throw new Error(`${name} is being edited by another command. Retry after it finishes.`);
    throw error;
  });
  const temporary = file + `.${process.pid}.tmp`;
  try {
    const collection = await readCollection(name, directory);
    const result = edit(collection);
    validateCollection(name, collection);
    await writeAtomic(temporary, file, collection);
    return result;
  } finally {
    await lock.close();
    await rm(file + '.lock');
    await rm(temporary, {force: true});
  }
}
async function writeAtomic(temporary, file, data) {
  const handle = await open(temporary, 'wx');
  try {await handle.writeFile(JSON.stringify(data, null, 2) + '\n');await handle.sync();}
  finally {await handle.close();}
  await rename(temporary, file);
}
export function normalizeInside(record) {
  const parts = dateParts(record.date);
  const {latitude: lat, longitude: lng} = record;
  return {id:record.id,kind:record.kind,date:record.date,title:record.title,era:record.era,featured:record.featured,
    tags:record.tags,stakeholders:record.stakeholders,...parts,cat:record.category,lat,lng,
    desc:record.description, loc:record.location, emoji:record.kind === 'document' ? '📄' : record.emoji || '',
    dateLabel:parts.datePrecision === 'year' ? String(parts.year) : parts.datePrecision === 'month' ? `${MONTHS[parts.month - 1]} ${parts.year}` : `${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`,
    coords:`${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`,
    sources:record.sources.map(source => ({t:source.title,u:source.url}))};
}
export function normalizeOutside(record, fields) {
  const parts = dateParts(record.date);
  const month = parts.datePrecision === 'year' ? 0 : parts.month;
  return {id:record.id,title:record.title,date:record.date,actor:record.actor,field:record.field,label:record.label,
    ...parts,month,idx:record.id,desc:record.description,hasImg:record.hasImage,
    rawDate:month ? `${MONTHS[month - 1]} ${parts.year}` : String(parts.year),
    sk:parts.year * 100 + month, color:fields[record.field].color};
}
function normalizeDiscourse(source) {
  const wordList=items=>items.map(item=>({w:item.word,c:item.count}));
  const words=Object.fromEntries(Object.entries(source.words).map(([id,items])=>[id,wordList(items)]));
  const keywords=Object.fromEntries(Object.entries(source.keywords).map(([id,groups])=>[id,
    Object.fromEntries(Object.entries(groups).map(([label,items])=>[label,wordList(items)]))]));
  for(const [prefix,key] of [['xp','Positive'],['xp','Negative'],['rr','Positive'],['rr','Negative'],['rr','Neutral']]) {
    const suffix={Positive:'pos',Negative:'neg',Neutral:'neu'}[key];
    words[`${prefix}-${suffix}-words`]=keywords[`${prefix}-kw-cloud`][key];
  }
  const tables={
    xrTagCounts:source.tables.xrTagCounts.map(row=>({t:row.topic,n:row.count})),
    xrTagSent:source.tables.xrTagSent.map(row=>({t:row.topic,total:row.total,pos:row.positive,neg:row.negative,neu:row.neutral})),
    xrViewTag:source.tables.xrViewTag.map(row=>({t:row.topic,v:row.views})),
    rpSubData:source.tables.rpSubData.map(row=>({s:row.subreddit,c:row.count})),
    rrTopicData:Object.fromEntries(Object.entries(source.tables.rrTopicData).map(([topic,row])=>[topic,
      {total:row.total,pos:row.positive,neg:row.negative,neu:row.neutral,compound:row.compound}]))
  };
  const data={...source,words,keywords,tables};
  return {...data,charts:discourseCharts(data)};
}
export function discourseCharts(data) {
  const charts = {...data.charts};
  const tags = data.tables.xrTagCounts;
  charts['xr-tag-bar'] = {labels:tags.map(row => row.t), datasets:[{data:tags.map(row => row.n)}], measure:'count'};
  const topics = Object.entries(data.tables.rrTopicData);
  charts['rr-compound-bar'] = {labels:topics.map(([topic]) => topic), datasets:[{data:topics.map(([,row]) => row.compound)}], measure:'score'};
  charts['rr-topic-bar'] = {labels:topics.map(([topic]) => topic), datasets:[{data:topics.map(([,row]) => row.total)}], measure:'count'};
  return charts;
}
export async function loadArchiveData(directory = DATA_DIR) {
  const [inside, outside, discourse] = await Promise.all(COLLECTIONS.map(name => readCollection(name, directory)));
  const events = inside.records.map(normalizeInside);
  return {inside:{EVENTS:events,RANGE:{start:1900,end:Math.max(2035,...events.map(event=>event.year)),calendarYears:35}}, outside:{DOCS:outside.records.map(record => normalizeOutside(record, outside.fields)),FIELD_META:outside.fields},
    discourse:normalizeDiscourse(discourse)};
}

export function archiveSummary(data) {
  const summary = {
    insideCount:data.inside.EVENTS.length, outsideCount:data.outside.DOCS.length,
    startYear:data.inside.RANGE.start, endYear:data.inside.RANGE.end,
    yearSpan:data.inside.RANGE.end-data.inside.RANGE.start
  };
  let total = 0;
  for (const prefix of ['xp','xr','rp','rr']) {
    const chart = data.discourse.charts[prefix + '-sent-donut'];
    const count = chart.datasets[0].data.reduce((sum, value) => sum + value, 0);
    summary[prefix + 'Total'] = count;
    total += count;
    chart.labels.forEach((label, index) => {
      summary[prefix + label + 'Percent'] = count ? (chart.datasets[0].data[index] / count * 100).toFixed(1) : '0.0';
    });
  }
  summary.discourseTotal = total.toLocaleString('en-US');
  return summary;
}
