import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { COLLECTIONS, DATA_DIR, readCollection, editCollection } from '../lib/archive-data.mjs';

const help = `Archive data maintenance

npm run data -- validate
npm run data -- list inside [--query church]
npm run data -- show outside 4
npm run data -- add inside --file new-record.json
npm run data -- update outside 4 --file changes.json
npm run data -- delete inside 122 --confirm
npm run data -- show discourse

Collections: inside, outside, discourse.
Add/update/delete operate on Inside and Outside records. IDs are permanent;
add assigns the next unused ID. Update accepts a partial JSON object.
Discourse charts, keywords and tables are edited in data/discourse.json;
validate checks them together with archive records. See docs/DATA.md.
`;

try {
  const {values, positionals} = parseArgs({options:{file:{type:'string'}, query:{type:'string'}, confirm:{type:'boolean'}, help:{type:'boolean',short:'h'}}, allowPositionals:true});
  const [command, name, rawId] = positionals;
  const directory = process.env.KIRUNA_DATA_DIR || DATA_DIR;
  if (!command || values.help) {console.log(help);}
  else if (command === 'validate') {
    if (positionals.length !== 1) throw new Error('validate does not take a collection or record ID.');
    for (const collectionName of COLLECTIONS) {
      const collection = await readCollection(collectionName, directory);
      console.log(`${collectionName}: valid${collection.records ? ` (${collection.records.length} records; next ID ${collection.nextId})` : ''}`);
    }
  } else {
    if (!COLLECTIONS.includes(name)) throw new Error(`Choose a collection: ${COLLECTIONS.join(', ')}.`);
    if (positionals.length > 3) throw new Error('Too many arguments. Use --help for examples.');
    const id = rawId === undefined ? null : Number(rawId);
    if (rawId !== undefined && (!Number.isSafeInteger(id) || id < 1 || String(id) !== rawId)) throw new Error('Record ID must be a positive integer.');
    if (command === 'list' || command === 'show') {
      const collection = await readCollection(name, directory);
      if (name === 'discourse') {
        if (id !== null) throw new Error('Discourse uses named charts and tables; show the complete JSON without a numeric ID.');
        console.log(JSON.stringify(collection, null, 2));
      } else if (command === 'show') {
        if (id === null) throw new Error('show requires a record ID.');
        const record = collection.records.find(item => item.id === id);
        if (!record) throw new Error(`${name} record ${id} does not exist.`);
        console.log(JSON.stringify(record, null, 2));
      } else {
        if (id !== null) throw new Error('list does not take a record ID; use --query to search.');
        const query = String(values.query || '').toLowerCase();
        console.log(collection.records.filter(record => JSON.stringify(record).toLowerCase().includes(query))
          .map(record => `${record.id}\t${record.date}\t${record.title}`).join('\n'));
      }
    } else if (['add','update','delete'].includes(command)) {
      if (name === 'discourse') throw new Error('Edit data/discourse.json directly, then run validate.');
      if (command === 'add' && id !== null) throw new Error('add assigns an ID automatically; do not supply one.');
      if (command !== 'add' && id === null) throw new Error(`${command} requires a record ID.`);
      if (command === 'delete' && !values.confirm) throw new Error('Delete requires --confirm. This removes the record, not its image or history.');
      let input;
      if (command !== 'delete') {
        if (!values.file) throw new Error(`${command} requires --file path/to/record.json.`);
        input = JSON.parse(await readFile(values.file, 'utf8'));
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Input must be a JSON object.');
        if (Object.hasOwn(input, 'id')) throw new Error('Do not put id in input files; IDs cannot be changed or reused.');
      }
      const changed = await editCollection(name, collection => {
        if (command === 'add') {
          const record = {id:collection.nextId++, ...input};
          collection.records.push(record);
          return record;
        }
        const index = collection.records.findIndex(record => record.id === id);
        if (index < 0) throw new Error(`${name} record ${id} does not exist.`);
        if (command === 'delete') return collection.records.splice(index, 1)[0];
        collection.records[index] = {...collection.records[index], ...input};
        return collection.records[index];
      }, directory);
      console.log(`${command}: ${name} ${changed.id} — ${changed.title}`);
      console.log('Run npm test, review git diff, then publish the updated build.');
    } else throw new Error(`Unknown command: ${command}. Use --help.`);
  }
} catch (error) {
  console.error(`Data error: ${error.message}`);
  process.exitCode = 1;
}
