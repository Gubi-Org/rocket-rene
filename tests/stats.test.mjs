/* Zähler-Test ohne Browser: node tests/stats.test.mjs
   Nur auf der echten Domain wird ein Skript angehängt und gezählt; sonst nichts; nie ein Fehler nach außen. */
import assert from 'node:assert/strict';
import {initStats,countEvent,EVT} from '../js/stats.js';
import {GOATCOUNTER_CODE,STATS_HOST} from '../js/config/stats.js';
import {GAME_VERSION} from '../js/config/version.js';
import fs from 'node:fs';
import vm from 'node:vm';

assert.equal(GOATCOUNTER_CODE,'rocketrene');assert.equal(STATS_HOST,'rocketrene.gubicraft.de');
const set=(host)=>{
  const added=[];
  globalThis.location={hostname:host};
  globalThis.document={createElement:()=>({dataset:{}}),body:{appendChild:e=>added.push(e)}};
  globalThis.window=globalThis;
  delete globalThis.goatcounter;
  return added;
};

/* falscher Host */
for(const h of['localhost','127.0.0.1','100.1.2.3','evil.rocketrene.gubicraft.de','rocketrene.gubicraft.de.evil.com']){
  const added=set(h);const calls=[];globalThis.goatcounter={count:o=>calls.push(o)};
  initStats();countEvent(EVT.OFFLINE);
  assert.equal(added.length,0,'kein Skript auf '+h);assert.equal(calls.length,0,'kein Aufruf auf '+h);
}
/* richtiger Host */
{
  const added=set(STATS_HOST);
  countEvent(EVT.OFFLINE); // ohne goatcounter: kein Fehler
  initStats();
  assert.equal(added.length,1);
  const s=added[0];
  assert.equal(s.src,'vendor/goatcounter/count.js?v='+GAME_VERSION);assert.equal(typeof s.onerror,'function');assert.doesNotThrow(()=>s.onerror());assert.equal(s.async,true);
  assert.equal(s.dataset.goatcounter,'https://rocketrene.goatcounter.com/count');
  const calls=[];globalThis.goatcounter={count:o=>calls.push(o)};
  for(const n of Object.values(EVT))countEvent(n);
  countEvent('Spieler Ben');countEvent('K7M2Q');countEvent(undefined);
  assert.equal(calls.length,4,'nur feste Namen');
  for(const c of calls){assert.deepEqual(Object.keys(c).sort(),['event','path','title']);assert.equal(c.event,true);assert.equal(c.path,c.title);}
  assert.deepEqual(calls.map(c=>c.path),Object.values(EVT));
  globalThis.goatcounter={count:()=>{throw new Error('x');}};
  assert.doesNotThrow(()=>countEvent(EVT.MATCH_END));
  globalThis.goatcounter={count:5};
  assert.doesNotThrow(()=>countEvent(EVT.MATCH_END));
}
/* ohne DOM */
delete globalThis.document;delete globalThis.location;
assert.doesNotThrow(()=>{initStats();countEvent(EVT.OFFLINE);});

/* statisch: nirgends wird count.js von einem Fremdserver geladen */
for(const f of['js/stats.js','js/config/stats.js','index.html','vorschau.html']){
  const t=fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.ok(!/gc\.zgo\.at/.test(t),f+': kein gc.zgo.at');
}
/* echtes count.js im Stub ausfuehren: Aufruf geht an rocketrene.goatcounter.com/count */
{
  const src=fs.readFileSync(new URL('../vendor/goatcounter/count.js',import.meta.url),'utf8');
  assert.ok(!/eval\s*\(|new Function|importScripts|XMLHttpRequest|fetch\s*\(|createElement\(['"]script/.test(src),'count.js: nur Zaehlcode');
  const beacons=[];
  const script={dataset:{goatcounter:'https://'+GOATCOUNTER_CODE+'.goatcounter.com/count'}};
  const win={screen:{width:1280}};
  const doc={body:{},referrer:'',title:'Rocket Rene',visibilityState:'visible',
    querySelector:q=>q==='script[data-goatcounter]'?script:null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({style:{},setAttribute(){},addEventListener(){}})};
  const ctx={window:win,document:doc,navigator:{sendBeacon:u=>{beacons.push(u);return true;}},
    location:{hostname:STATS_HOST,pathname:'/',search:'',hash:'',protocol:'https:'},localStorage:{getItem:()=>null},console,encodeURIComponent,Math,Array,JSON};
  ctx.parent=ctx;ctx.location.constructor;
  win.location=ctx.location;win.parent=ctx;
  vm.createContext(ctx);ctx.window=ctx;ctx.screen=win.screen;
  vm.runInContext(src,ctx);
  assert.equal(beacons.length,1,'Seitenaufruf gezaehlt');
  assert.ok(beacons[0].startsWith('https://rocketrene.goatcounter.com/count?'),beacons[0]);
  ctx.goatcounter.count({path:EVT.OFFLINE,title:EVT.OFFLINE,event:true});
  assert.equal(beacons.length,2);
  assert.ok(beacons[1].startsWith('https://rocketrene.goatcounter.com/count?')&&/p=spielstart-offline/.test(beacons[1]),beacons[1]);
  assert.ok(beacons.every(u=>new URL(u).host==='rocketrene.goatcounter.com'));
}
console.log('stats ok');

/* HTML-Hygiene: kein style=-Attribut, Referrer-Meta, 404-Seite ohne Skripte/Externes */
{
  const rd=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const ref='<meta name="referrer" content="strict-origin-when-cross-origin">';
  for(const f of['index.html','vorschau.html','datenschutz.html','404.html']){
    const t=rd(f);
    assert.ok(!/\sstyle\s*=/i.test(t),f+': kein style=-Attribut');
    assert.ok(t.includes(ref),f+': Referrer-Meta');
  }
  const nf=rd('404.html');
  assert.ok(!/<script/i.test(nf),'404: keine Skripte');
  assert.ok(!/(src|href)\s*=\s*["'](https?:)?\/\//i.test(nf),'404: nichts Externes');
  assert.ok(/noindex/.test(nf)&&/href="\/css\/fonts\.css"/.test(nf)&&/href="\/">Zum Spiel/.test(nf));
  assert.ok(!/user-scalable=no|maximum-scale/.test(nf),'404: Zoom erlaubt');
  console.log('html ok');
}
