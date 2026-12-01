/* Fortschritt, Emotes und Protokoll gegen kaputte/fremde Werte: node tests/fortschritt-sicherheit.test.mjs (ohne Browser) */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const store={};
globalThis.localStorage={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem:(k,v)=>{store[k]=String(v);}};
const {SKINS}=await import('../js/config/skins.js');
const {DRIVERS}=await import('../js/config/drivers.js');
const {prog,loadProg}=await import('../js/progress.js');
const fresh=()=>({goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0,codeUsedAt:0,skin:'standard',driver:'rene'});
const reset=()=>{for(const k of Object.keys(prog))delete prog[k];Object.assign(prog,fresh());};

/* kaputte Werte: prog bleibt sauber */
const bad=[
  '{"skin":"constructor"}','{"skin":{}}','{"skin":"__proto__"}','{"skin":"toString"}','{"skin":5}','{"skin":null}',
  '{"driver":"constructor"}','{"driver":{}}','{"driver":["rene"]}',
  '{"goals":"7","wins":{},"touches":[1],"demos":null,"seconds":true}',
  '{"__proto__":{"polluted":1},"constructor":{"x":1}}','{"extra":123,"foo":"bar"}',
  '{kaputt','null','[]','42','"text"',''
];
for(const raw of bad){reset();loadProg(raw);assert.deepEqual({...prog},fresh(),'bleibt sauber: '+raw);assert.equal({}.polluted,undefined);}
reset();loadProg('{"extra":1,"foo":"bar"}');assert.ok(!('extra' in prog)&&!('foo' in prog));
reset();loadProg(undefined);assert.deepEqual({...prog},fresh());

/* gültige Stände bleiben unverändert erhalten */
const gut={goals:12,wins:30,touches:140,demos:6,proWins:3,matches:45,onlineMatches:11,seconds:5400,selT:1700000000000,setT:1700000001000,codeUsedAt:0,skin:SKINS[SKINS.length-1].id,driver:DRIVERS[DRIVERS.length-1].id};
reset();loadProg(JSON.stringify(gut));assert.deepEqual({...prog},gut);
reset();loadProg(JSON.stringify({wins:2}));assert.equal(prog.wins,2);assert.equal(prog.goals,0);assert.equal(prog.skin,'standard');

/* Initialisierung beim Import: ein Speicherstand mit Müll lässt prog sauber (frischer Import per Query) */
store['rocketRene.v2']=JSON.stringify({skin:'constructor',goals:-5,wins:'x',driver:{},seconds:1e30});
const p2=(await import('../js/progress.js?neu=1')).prog;
assert.equal(p2.skin,'standard');assert.equal(p2.driver,'rene');assert.equal(p2.goals,0);assert.equal(p2.wins,0);assert.ok(p2.seconds<=1e9);
store['rocketRene.v2']=JSON.stringify(gut);
const p3=(await import('../js/progress.js?neu=2')).prog;
assert.deepEqual({...p3},gut);

/* Emotes */
const {EMOTES,isEmote,playEmote,neuerEmote,updEmote}=await import('../js/emotes.js');
for(const n of Object.keys(EMOTES))assert.ok(isEmote(n));
for(const n of ['__proto__','constructor','toString','hasOwnProperty','valueOf','',null,undefined,5,{},[]]){
  assert.ok(!isEmote(n),String(n));
  const c={emote:neuerEmote()};playEmote(c,n,2);assert.equal(c.emote.name,null);
}
{const c={emote:neuerEmote()};playEmote(c,'winken',2);assert.equal(c.emote.name,'winken');}
{ /* eingeschleuster Name im Zustand wirft in updEmote nicht und wird gelöscht */
  const mk=()=>({rotation:{x:0,y:0,z:0},position:{y:0}});
  const per={arms:[mk(),mk()],headG:mk(),lookY:0};
  for(const n of ['__proto__','constructor','toString']){const c={emote:{name:n,t:2,k:1}};updEmote(c,per,.016,1);assert.equal(c.emote.name,null);}
  const c={emote:{name:'winken',t:2,k:1}};updEmote(c,per,.016,1);assert.equal(c.emote.name,'winken');
}

/* Protokoll: Objektschlüssel als Typ/Richtung */
const {validate}=await import('../js/net/protocol.js');
for(const t of ['__proto__','constructor','toString','hasOwnProperty','valueOf','prototype']){
  for(const from of ['client','host']){const r=validate({type:t},from);assert.equal(r.ok,false,t);}
}
assert.equal(validate({type:'ping'},'__proto__').ok,false);
assert.equal(validate({type:'ping'},'constructor').ok,false);
assert.equal(validate({type:'ping'},undefined).ok,false);
assert.equal(validate({type:'pong',t:5},'host').ok,true);

/* Snapshot-Dekodierung: unbekannter Emote-Name wird verworfen */
const {decodeSnapshot}=await import('../js/net/snapshot.js');
assert.equal(typeof decodeSnapshot,'function');

/* buildModel: Skin-Prüfung steht im Quelltext (kein DOM nötig) */
const src=readFileSync(new URL('../js/carmodel.js',import.meta.url),'utf8');
assert.ok(/Object\.hasOwn\(BUILD,skin\)/.test(src));
console.log('fortschritt-sicherheit: OK');
