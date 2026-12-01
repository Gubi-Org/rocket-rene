/* Fortschritt zusammenführen und Spielzeit zählen: node tests/fortschritt-merge.test.mjs (ohne Browser, ohne Netz) */
import assert from 'node:assert/strict';
import {sanitizeData,mergeData,dataFromLocal,emptyData,cleanT,COUNTERS,DEVICE_SETTINGS,MAX_NUM} from '../js/progressmerge.js';
import {SKINS} from '../js/config/skins.js';
import {DRIVERS} from '../js/config/drivers.js';

const ok={deadzone:v=>typeof v==='number'&&v>=0&&v<=50,ballCam:v=>typeof v==='boolean',quality:v=>['niedrig','mittel','hoch'].includes(v),fps:v=>typeof v==='boolean'};
const skin=SKINS[0].id,skin2=SKINS[1].id,drv=DRIVERS[0].id,drv2=DRIVERS[1].id;
const NOW=1e12;
const mk=(c,sec,sel,set)=>({...emptyData(),counters:{...emptyData().counters,...c},seconds:sec,sel,settings:set});

/* Zähler: höherer Wert */
let m=mergeData(mk({goals:5,wins:1},100,null,null),mk({goals:3,wins:4,demos:2},300,null,null));
assert.equal(m.counters.goals,5);assert.equal(m.counters.wins,4);assert.equal(m.counters.demos,2);assert.equal(m.seconds,300);

/* Auswahl nach Zeitstempel, Gleichstand lokal */
const A={skin,driver:drv,t:100},B={skin:skin2,driver:drv2,t:200};
assert.deepEqual(mergeData(mk({},0,A,null),mk({},0,B,null)).sel,B);
assert.deepEqual(mergeData(mk({},0,B,null),mk({},0,A,null)).sel,B);
assert.deepEqual(mergeData(mk({},0,A,null),mk({},0,{...B,t:100},null)).sel,A);
assert.deepEqual(mergeData(mk({},0,null,null),mk({},0,B,null)).sel,B);
assert.equal(mergeData(mk({},0,null,null),mk({},0,null,null)).sel,null);

/* Einstellungen nach Zeitstempel, Gleichstand lokal */
const S1={values:{deadzone:10},t:50},S2={values:{deadzone:20},t:60};
assert.equal(mergeData(mk({},0,null,S1),mk({},0,null,S2)).settings.values.deadzone,20);
assert.equal(mergeData(mk({},0,null,S2),mk({},0,null,S1)).settings.values.deadzone,20);
assert.equal(mergeData(mk({},0,null,S1),mk({},0,null,{values:{deadzone:30},t:50})).settings.values.deadzone,10);

/* Eingaben bleiben unverändert */
const l=mk({goals:1},1,A,S1),o=mk({goals:2},2,B,S2),lc=JSON.stringify(l),oc=JSON.stringify(o);
mergeData(l,o);assert.equal(JSON.stringify(l),lc);assert.equal(JSON.stringify(o),oc);

/* Müll verwerfen */
assert.deepEqual(sanitizeData(null,ok),emptyData());
assert.deepEqual(sanitizeData('x',ok),emptyData());
assert.deepEqual(sanitizeData([1],ok),emptyData());
let s=sanitizeData({counters:{goals:-5,wins:'abc',touches:1e12,demos:NaN,proWins:7.9,matches:Infinity,onlineMatches:null},seconds:-1},ok,NOW);
assert.equal(s.counters.goals,0);assert.equal(s.counters.wins,0);assert.equal(s.counters.touches,MAX_NUM);
assert.equal(s.counters.demos,0);assert.equal(s.counters.proWins,7);assert.equal(s.counters.matches,0);assert.equal(s.counters.onlineMatches,0);assert.equal(s.seconds,0);
assert.equal(sanitizeData({seconds:1e12},ok).seconds,MAX_NUM);
/* unbekannte IDs */
assert.equal(sanitizeData({sel:{skin:'gibtsnicht',driver:drv,t:5}},ok,NOW).sel,null);
assert.equal(sanitizeData({sel:{skin,driver:'niemand',t:5}},ok,NOW).sel,null);
assert.equal(sanitizeData({sel:{skin:{},driver:drv}},ok,NOW).sel,null);
assert.deepEqual(sanitizeData({sel:{skin,driver:drv,t:5}},ok,NOW).sel,{skin,driver:drv,t:5});
/* Zeitstempel */
assert.equal(cleanT(NOW+3*24*3600*1000,NOW),0);assert.equal(cleanT(-5,NOW),0);assert.equal(cleanT('x',NOW),0);assert.equal(cleanT(NOW+1000,NOW),NOW+1000);
assert.equal(sanitizeData({sel:{skin,driver:drv,t:NOW*5}},ok,NOW).sel.t,0);
assert.equal(sanitizeData({settings:{values:{},t:NOW*5}},ok,NOW).settings.t,0);
/* Einstellungen: nur bekannte und gültige, Gerätewerte nie */
s=sanitizeData({settings:{values:{deadzone:20,ballCam:'ja',unbekannt:1,quality:'hoch',fps:true},t:7}},ok,NOW);
assert.deepEqual(s.settings.values,{deadzone:20});
assert.deepEqual(DEVICE_SETTINGS,['quality','fps','autoQuality']);
s=sanitizeData({settings:{values:{deadzone:1},t:1}},{deadzone:()=>{throw new Error('x');}},NOW);
assert.deepEqual(s.settings.values,{});

/* Gerätewerte aus dem lokalen Stand fallen weg, Auswahl/Zähler kommen mit */
const p={goals:3,seconds:40,skin,driver:drv,selT:9,setT:4};
const d=dataFromLocal(p,{deadzone:15,quality:'hoch',fps:true,autoQuality:false},ok,NOW);
assert.deepEqual(d.settings,{values:{deadzone:15},t:4});assert.equal(d.counters.goals,3);assert.equal(d.seconds,40);assert.deepEqual(d.sel,{skin,driver:drv,t:9});
/* Gerätewerte von außen kommen nie ins Ergebnis, auch nicht bei neuerem Zeitstempel */
const fromOther=sanitizeData({settings:{values:{quality:'niedrig',deadzone:5},t:999}},ok,1e3);
const merged=mergeData(d,fromOther);
assert.equal('quality' in merged.settings.values,false);assert.equal(merged.settings.values.deadzone,5);
assert.equal(COUNTERS.length,7);

/* ---------- Spielzeit (Fake-Zeit: feste Schrittweite, kein echter Takt) ---------- */
let saveCount=0;const store={};
globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;saveCount++;}};
const {prog}=await import('../js/progress.js');
const {tickPlay,resetPlaytime,SAVE_EVERY}=await import('../js/playtime.js');
const run=(sek)=>{for(let i=0;i<Math.round(sek*60);i++)tickPlay(1/60);};
resetPlaytime();prog.seconds=0;saveCount=0;
run(.5);assert.equal(prog.seconds,0);               /* Bruchteile werden gesammelt */
run(.5);assert.equal(prog.seconds,1);
tickPlay(0);tickPlay(-1);tickPlay(5);tickPlay(NaN); /* ungültig: ignoriert */
assert.equal(prog.seconds,1);assert.equal(saveCount,0);
run(13);assert.equal(prog.seconds,14);assert.equal(saveCount,0);
run(1);assert.equal(prog.seconds,15);assert.equal(saveCount,1);
assert.equal(JSON.parse(store['rocketRene.v2']).seconds,15);
run(14);assert.equal(saveCount,1);
run(1);assert.equal(saveCount,2);assert.equal(SAVE_EVERY,15);
prog.seconds=1e9;resetPlaytime();run(2);assert.equal(prog.seconds,1e9);
console.log('fortschritt-merge OK');
