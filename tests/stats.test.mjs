/* Zähler-Test ohne Browser: node tests/stats.test.mjs
   Nur auf der echten Domain wird ein Skript angehängt und gezählt; sonst nichts; nie ein Fehler nach außen. */
import assert from 'node:assert/strict';
import {initStats,countEvent,EVT} from '../js/stats.js';
import {GOATCOUNTER_CODE,STATS_HOST} from '../js/config/stats.js';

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
  assert.equal(s.src,'https://gc.zgo.at/count.js');assert.equal(s.async,true);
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
console.log('stats ok');
