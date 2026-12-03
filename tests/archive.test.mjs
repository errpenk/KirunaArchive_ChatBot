import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { once } from "node:events";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("module URLs round-trip and reject unsupported route values", async()=>{
  const context={URL,URLSearchParams,window:{addEventListener(){}},document:{addEventListener(){}}};
  vm.runInNewContext(await readFile(new URL('../public/js/routes.js',import.meta.url),'utf8'),context);
  const {parse,format}=context.window.KirunaRoutes;
  for(const path of [
    '/', '/map', '/map/event/42?view=calendar&type=urban&details=1',
    '/time/inside/year?year=2014&event=42', '/time/outside/cards?event=4',
    '/gallery/inside/42', '/gallery/outside/4',
    '/discourse/x/posts', '/discourse/x/replies', '/discourse/reddit/posts',
    '/discourse/reddit/replies?compare=keywords', '/chat'
  ])assert.equal(format(parse(new URL(path,'https://archive.test'))),path);
  assert.equal(format(parse(new URL('/map/event/not-a-number?type=invalid&details=oops','https://archive.test'))),'/map');
  assert.equal(format(parse(new URL('/time/inside/cards?year=nope','https://archive.test'))),'/time/inside/overview');
  assert.equal(format(parse(new URL('/time/inside/calendar','https://archive.test'))),'/time/inside/calendar2');
  assert.equal(format(parse(new URL('/time/inside/calendar?year=1966','https://archive.test'))),'/time/inside/calendar2');
  assert.equal(format(parse(new URL('/time/inside/calendar?year=1970','https://archive.test'))),'/time/inside/calendar3');
  assert.equal(format(parse(new URL('/time/outside/overview?year=1966','https://archive.test'))),'/time/outside/overview?year=1966');
  assert.equal(format(parse(new URL('/discourse','https://archive.test'))),'/discourse/x/posts');
  const pagesContext={URL,URLSearchParams,window:{addEventListener(){}},document:{baseURI:'https://errpenk.github.io/KirunaArchive_ChatBot/',addEventListener(){}}};
  vm.runInNewContext(await readFile(new URL('../public/js/routes.js',import.meta.url),'utf8'),pagesContext);
  for(const path of ['/KirunaArchive_ChatBot/','/KirunaArchive_ChatBot/map/event/42?details=1','/KirunaArchive_ChatBot/discourse/reddit/replies?compare=keywords']){
    assert.equal(pagesContext.window.KirunaRoutes.format(pagesContext.window.KirunaRoutes.parse(new URL(path,'https://errpenk.github.io'))),path);
  }
});

test("shared archive records keep fixed IDs across views", async()=>{
  const context={window:{}};
  vm.runInNewContext(await readFile(new URL('../public/js/archive-data.js',import.meta.url),'utf8'),context);
  vm.runInNewContext(await readFile(new URL('../public/js/outside-data.js',import.meta.url),'utf8'),context);
  const {CORE_EVENTS,DOCS,EVENTS}=context.window.KirunaArchiveData;
  const ids=EVENTS.map(event=>event.id);
  const outsideIds=context.window.KirunaOutsideData.RAW.map(row=>row[7]);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(EVENTS.length,CORE_EVENTS.length+DOCS.length);
  assert.equal(new Set(outsideIds).size,outsideIds.length);
  assert.equal(DOCS.find(event=>event.id===114)?.title,'Adjusted development plan (47)');
  assert.equal(outsideIds[3],4);
  for(const file of ['index.html','timeline.html']){
    const html=await readFile(new URL('../public/'+file,import.meta.url),'utf8');
    assert.match(html,/js\/archive-data\.js/);
  }
});

test("split archive data is available to chat", async () => {
  const listener = net.createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));

  const server = spawn(process.execPath, ["server.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), ARK_API_KEY: "", ARK_MODEL: "", ARK_ENDPOINT_ID: "" },
    stdio: "ignore"
  });

  try {
    let health;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        health = await fetch(`http://127.0.0.1:${port}/api/health`).then((response) => response.json());
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.equal(health?.ok, true);
    assert.ok(health.archiveChunks >= 100);

    const mapPage = await fetch(`http://127.0.0.1:${port}/map`);
    assert.equal(mapPage.status, 200);
    assert.match(await mapPage.text(), /id="page-archive"/);
    const deepPage=await fetch(`http://127.0.0.1:${port}/map/event/42?details=1`);
    assert.equal(deepPage.status,200);
    assert.match(await deepPage.text(), /<base href="\/">/);

    const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: "What is Vision 2099?" })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.sources[0]?.title, "Vision 2099");
    assert.equal(result.sources[0]?.locator?.docIdx, 4);

    const insideResponse=await fetch(`http://127.0.0.1:${port}/api/chat`,{
      method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({question:"Old Town Subsidence Milestone"})
    });
    const inside=await insideResponse.json();
    assert.equal(insideResponse.status,200);
    assert.equal(inside.sources[0]?.locator?.type,"event");
    assert.equal(inside.sources[0]?.locator?.eventId,11);

    const archiveAnswerResponse=await fetch(`http://127.0.0.1:${port}/api/archive-answer`,{
      method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({
        question:"What is Vision 2099?",
        sources:[{title:"Vision 2099",snippet:"Vision 2099 is a plan for Kiruna's relocation."}]
      })
    });
    const archiveAnswer=await archiveAnswerResponse.json();
    assert.equal(archiveAnswerResponse.status,200);
    assert.equal(archiveAnswer.mode,"archive-only");
    assert.equal(archiveAnswer.sources[0]?.title,"Vision 2099");
  } finally {
    server.kill();
  }
});

test("tablet chat releases keyboard height even while the textarea stays focused", async()=>{
  const properties=new Map();
  const page={style:{
    setProperty:(key,value)=>properties.set(key,value),
    removeProperty(key){ properties.delete(key); delete this[key]; }
  }};
  const content={getBoundingClientRect:()=>({top:80,height:420})};
  let device='tablet-app';
  const context={
    MutationObserver:class{},
    window:{innerHeight:1000,innerWidth:1024,visualViewport:{width:1024,height:500,offsetTop:0}},
    document:{
      documentElement:{classList:{contains:name=>name===device}},
      getElementById:id=>id==='page-chat'?page:content,
      activeElement:{}
    }
  };
  vm.runInNewContext(await readFile(new URL('../src/js/chat/07-widget-layout.js',import.meta.url),'utf8'),context);
  context.syncPageChatViewport();
  assert.equal(properties.get('--chat-page-visible-height'),'420px');
  // The old container size must not cap the expanding viewport during dismissal.
  context.window.visualViewport.height=800;
  context.syncPageChatViewport();
  assert.equal(properties.get('--chat-page-visible-height'),'720px');
  context.window.visualViewport.height=1000;
  context.syncPageChatViewport();
  assert.equal(properties.has('--chat-page-visible-height'),false);
  assert.equal(page.style.height,undefined);
  // Phone sizing retains its existing container clamp.
  device='phone-app';
  context.syncPageChatViewport();
  assert.equal(properties.get('--chat-page-visible-height'),'420px');
});

test("tablet charts stay drawn when scroll observers report an exit", async()=>{
  const observers=[];
  const calls=[];
  const context={
    window:{addEventListener(){}},
    document:{documentElement:{classList:{contains:name=>name==='tablet-app'}},
      getElementById:()=>({closest:()=>({})})},
    IntersectionObserver:class{
      constructor(callback){observers.push(callback);}
      observe(){}
    },
    Chart:class{
      constructor(el,cfg){this.options=cfg.options;}
      reset(){calls.push('reset');}
      update(){calls.push('update');}
    }
  };
  vm.runInNewContext(await readFile(new URL('../src/js/discourse/03-chart-helpers.js',import.meta.url),'utf8'),context);
  const chart=context.mkChart('chart',{type:'bar'});
  assert.equal(chart.options.animation,false);
  observers[0]([{isIntersecting:true}]);
  observers[0]([{isIntersecting:false}]);
  assert.deepEqual(calls,[]);
});

test("discourse entrypoint avoids regex syntax unsupported by older iPad Safari", async()=>{
  const code=await readFile(new URL('../public/js/generated/discourse.js',import.meta.url),'utf8');
  // Unsupported regex literals abort parsing even inside functions that never run on tablets.
  assert.doesNotMatch(code,/\(\?<[=!]/);
  const context={};
  vm.runInNewContext(code,context);
  assert.equal(typeof context.initDiscourse,'function');
});

test("chat source rail omits the archive heading and keeps source links", async()=>{
  const rail={innerHTML:''};
  const context={
    els:{pageSourceRail:rail},state:{turns:[]},MAX_SOURCE_CARDS:3,
    sourceIsExternalResource:()=>false,escapeHtml:value=>value
  };
  vm.runInNewContext(await readFile(new URL('../src/js/chat/08-turn-rails.js',import.meta.url),'utf8'),context);
  context.renderPageSourceRail();
  assert.doesNotMatch(rail.innerHTML,/IN THE ARCHIVE|chat-source-rail-heading/);
  context.state.turns=[{id:'answer-1',role:'assistant',sources:[{title:'Vision 2099'}]}];
  context.renderPageSourceRail();
  assert.doesNotMatch(rail.innerHTML,/IN THE ARCHIVE|chat-source-rail-heading/);
  assert.match(rail.innerHTML,/class="chat-source-rail-link"/);
  assert.match(rail.innerHTML,/Vision 2099/);
});
