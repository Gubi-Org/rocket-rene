/* Test ohne Browser: node tests/fahrer.test.mjs (aus dem Projektordner)
   Prüft die Fahrer-Config, die Animationen und den Fortschritts-Code (Export/Import). */
import assert from 'node:assert/strict';
import {DRIVERS,driverById,isDriverId,spruchVon} from '../js/config/drivers.js';
import {SKINS} from '../js/config/skins.js';
import {EMOTES,EMOTE_NAMEN,neuerEmote,playEmote,updEmote} from '../js/emotes.js';
import {encodeProgress,decodeProgress,mergeProgress,COUNTERS} from '../js/savecode.js';

/* --- Fahrer-Config --- */
const FRISUREN=['kurz','locken','stachelig','seitenscheitel','glatze','lang'],ARTEN=['hoodie','tshirt','jacke'],ACC=['zigarette','cap','brille','sonnenbrille','kopfhoerer','keins'];
assert.ok(DRIVERS.length>=5);
assert.deepEqual(DRIVERS.slice(0,5).map(d=>d.id),['rene','julius','tristan','ben','raul']);
const ids=new Set();
for(const d of DRIVERS){
  assert.match(d.id,/^[a-z0-9]+$/,'id nur ASCII: '+d.id);assert.ok(!ids.has(d.id));ids.add(d.id);
  assert.ok(d.name&&/^#[0-9a-f]{6}$/i.test(d.farbe));
  assert.ok(FRISUREN.includes(d.look.frisur),d.id+' frisur');assert.ok(ARTEN.includes(d.look.oberteilArt),d.id+' art');assert.ok(ACC.includes(d.look.accessoire),d.id+' acc');
  assert.ok(d.look.groesse>0.5&&d.look.groesse<1.5);
  assert.equal(d.quickChats.length,4,d.id+' braucht 4 Quick Chats');
  for(const q of d.quickChats){assert.ok(q.text);if(q.anim)assert.ok(EMOTE_NAMEN.includes(q.anim),q.anim);}
  for(const a of ['jubel','frust']){assert.ok(EMOTE_NAMEN.includes(d[a].anim),d.id+' '+a);assert.ok(spruchVon(d[a].spruch).length>0);}
}
assert.equal(driverById('gibtsnicht').id,'rene');assert.ok(isDriverId('raul'));assert.ok(!isDriverId('raúl'));
assert.ok(EMOTE_NAMEN.length>=5);

/* --- Emotes: schulterzucken entspricht der alten Formel, k=0 ist Grundpose --- */
const mk=()=>({arms:[{rotation:{x:0,z:0}},{rotation:{x:0,z:0}}],headG:{rotation:{x:0,y:0,z:0},position:{y:1.48}},lookY:0.3});
{const c={emote:neuerEmote()},per=mk();
  updEmote(c,per,.016,1);assert.equal(per.arms[0].rotation.x,-1.15);assert.equal(per.arms[1].rotation.z,0);assert.equal(per.headG.rotation.y,.3);
  playEmote(c,'unbekannt',1);assert.equal(c.emote.name,null);
  playEmote(c,'schulterzucken',5);for(let i=0;i<200;i++)updEmote(c,per,.016,i*.016);
  const clock=199*.016,k=c.emote.k,wob=Math.sin(clock*14)*.18*k;
  assert.ok(k>.99);
  assert.ok(Math.abs(per.arms[1].rotation.z-(1.3*k+wob))<1e-9);assert.ok(Math.abs(per.arms[0].rotation.z+(1.3*k+wob))<1e-9);
  assert.ok(Math.abs(per.arms[0].rotation.x-(-1.15*(1-k)-.3*k))<1e-9);
  assert.ok(Math.abs(per.headG.position.y-(1.48-.12*k))<1e-9);
  c.emote.t=0;for(let i=0;i<300;i++)updEmote(c,per,.016,i*.016);
  assert.equal(c.emote.name,null);assert.equal(per.arms[0].rotation.x,-1.15);assert.equal(per.headG.position.y,1.48);}
for(const n of EMOTE_NAMEN){const c={emote:neuerEmote()},per=mk();playEmote(c,n,3);for(let i=0;i<120;i++)updEmote(c,per,.016,i*.016);
  for(const a of per.arms)assert.ok(Number.isFinite(a.rotation.x)&&Number.isFinite(a.rotation.z),n);}

/* --- Fortschritts-Code --- */
const p={goals:12,wins:3,touches:140,demos:2,proWins:0,matches:9,skin:'rucksack',driver:'ben'};
const code=encodeProgress(p);
assert.match(code,/^RR1-[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
const r=decodeProgress(code);assert.ok(r.ok);assert.deepEqual(r.data,p);
assert.ok(decodeProgress('  '+code.slice(0,20)+'\n'+code.slice(20)+' ').ok,'Zeilenumbrüche und Leerzeichen werden ignoriert');
const fehler=[['',/einfügen/],['hallo',/RR1-/],[code.replace('RR1-','RR2-'),/RR1-/],[code.slice(0,-3),/Prüfsumme/],[code.slice(0,code.indexOf('.')),/unvollständig/],
  [code.replace(/.\./,m=>(m[0]==='A'?'B':'A')+'.'),/Prüfsumme/]];
for(const [c,re] of fehler){const x=decodeProgress(c);assert.ok(!x.ok&&re.test(x.error),c.slice(0,20)+' -> '+x.error);}
/* gültige Prüfsumme, aber ungültiger Inhalt: selbst bauen */
const b64=o=>btoa(JSON.stringify(o)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');};
const bau=o=>{const b=b64(o);return 'RR1-'+b+'.'+fnv(b);};
const gut={goals:1,wins:1,touches:1,demos:1,proWins:1,matches:1,driver:'rene',skin:'standard'};
assert.ok(decodeProgress(bau(gut)).ok);
for(const [aend,re] of [[{extra:1},/unbekannte Felder/],[{goals:-1},/Zahlen/],[{goals:1.5},/Zahlen/],[{wins:'3'},/Zahlen/],[{matches:1e12},/Zahlen/],[{driver:'nobody'},/Fahrer/],[{skin:'ufo'},/Auto/]]){
  const x=decodeProgress(bau({...gut,...aend}));assert.ok(!x.ok&&re.test(x.error),JSON.stringify(aend)+' -> '+x.error);}
{const o={...gut};delete o.goals;assert.ok(!decodeProgress(bau(o)).ok);}
assert.ok(!decodeProgress(bau([1,2])).ok);

/* --- Zusammenführen --- */
{const q={goals:20,wins:0,touches:10,demos:0,proWins:0,matches:2,skin:'standard',driver:'rene'};
  const notes=mergeProgress(q,r.data);
  assert.equal(q.goals,20);assert.equal(q.wins,3);assert.equal(q.touches,140);assert.equal(q.demos,2);assert.equal(q.matches,9);
  assert.equal(q.driver,'ben');assert.equal(q.skin,'rucksack');assert.ok(notes.length>=5);
  assert.equal(mergeProgress(q,r.data).length,0,'zweites Übernehmen ändert nichts');}
{const q={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,skin:'standard',driver:'rene'};
  const d=decodeProgress(bau({...gut,skin:'goldkippe',proWins:0,goals:0})).data;
  const notes=mergeProgress(q,d);assert.equal(q.skin,'standard');assert.ok(notes.some(n=>/gesperrt/.test(n)));}
for(const k of COUNTERS)assert.ok(k in p);
assert.ok(SKINS.length>=6);
console.log('OK');
