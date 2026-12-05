/* Test ohne Browser: node tests/fahrer.test.mjs (aus dem Projektordner)
   Prüft die Fahrer-Config, die Animationen und den Fortschritts-Code (Export/Import). */
import assert from 'node:assert/strict';
import {DRIVERS,driverById,isDriverId,spruchVon} from '../js/config/drivers.js';
import {SKINS,skinFrei,needFortschritt} from '../js/config/skins.js';
import {prog,unlocked,needProgress} from '../js/progress.js';
import {EMOTES,EMOTE_NAMEN,neuerEmote,playEmote,updEmote} from '../js/emotes.js';
import {encodeProgress,decodeProgress,mergeProgress,COUNTERS} from '../js/savecode.js';

/* --- Fahrer-Config --- */
const FRISUREN=['kurz','locken','stachelig','seitenscheitel','glatze','lang','mittelscheitel','wuschel','tolle','wellig'],ARTEN=['hoodie','tshirt','jacke','hemd'],ACC=['zigarette','cap','brille','brille-eckig','sonnenbrille','kopfhoerer','uhr','handy','laptop','keins'];
assert.ok(DRIVERS.length>=6);
assert.deepEqual(DRIVERS.slice(0,6).map(d=>d.id),['rene','julius','tristan','ben','raul','sigma']);
const ids=new Set();
for(const d of DRIVERS){
  assert.match(d.id,/^[a-z0-9]+$/,'id nur ASCII: '+d.id);assert.ok(!ids.has(d.id));ids.add(d.id);
  assert.ok(d.name&&/^#[0-9a-f]{6}$/i.test(d.farbe));
  assert.ok(FRISUREN.includes(d.look.frisur),d.id+' frisur');assert.ok(ARTEN.includes(d.look.oberteilArt),d.id+' art');for(const a of [].concat(d.look.accessoire))assert.ok(ACC.includes(a),d.id+' acc '+a);
  assert.ok(d.look.statur===undefined||['normal','breit'].includes(d.look.statur),d.id+' statur');assert.ok(d.look.joint===undefined||typeof d.look.joint==='boolean');
  assert.ok(Number.isInteger(d.look.haut)&&Number.isInteger(d.look.haare));
  assert.ok(d.look.groesse>0.5&&d.look.groesse<1.5);
  assert.equal(d.quickChats.length,4,d.id+' braucht 4 Quick Chats');
  for(const q of d.quickChats){assert.ok(q.text);if(q.anim)assert.ok(EMOTE_NAMEN.includes(q.anim),q.anim);}
  for(const a of ['jubel','frust']){assert.ok(EMOTE_NAMEN.includes(d[a].anim),d.id+' '+a);
    if(d[a].spruch!==undefined)assert.ok(spruchVon(d[a].spruch).length>0,d.id+' '+a+' spruch'); /* spruch darf fehlen (TODO in der Config) */}
}
/* Beschreibung der Besitzer: Besonderheiten je Fahrer */
{const D=id=>driverById(id),acc=id=>[].concat(D(id).look.accessoire);
  assert.ok(D('rene').look.haut<0xe6b592&&D('rene').look.haut>0xd8a584,'René minimal brauner');
  assert.ok(Array.isArray(D('rene').frust.spruch)&&D('rene').frust.spruch.includes('Das wars, Raucherpause.')&&D('rene').frust.spruch.includes('Keine Ahnung.'));
  assert.equal(D('rene').look.groesse,0.82);assert.deepEqual(acc('rene'),['zigarette']);
  assert.equal(D('tristan').look.oberteilArt,'hemd');assert.equal(D('tristan').look.frisur,'mittelscheitel');assert.ok(acc('tristan').includes('brille-eckig')&&acc('tristan').includes('uhr'));
  assert.equal(D('tristan').look.groesse,1);assert.deepEqual(D('tristan').quickChats.map(q=>q.text),['Hemd sitzt, Ball sitzt.','Das war knapp.','Nice.','Mein Fehler.']);
  assert.equal(D('tristan').jubel.anim,'winken');assert.equal(D('tristan').frust.anim,'facepalm');
  assert.equal(D('raul').look.frisur,'mittelscheitel');assert.equal(D('raul').look.haare,0x111111);assert.ok(acc('raul').includes('handy'));
  assert.ok(D('raul').look.groesse>=1.3&&D('raul').look.groesse<=1.45);assert.equal(D('raul').jubel.anim,'arme-hoch');assert.equal(D('raul').jubel.spruch,'Rrrrrichtig!');assert.equal(D('raul').frust.anim,'schulterzucken');
  assert.deepEqual(D('raul').quickChats.map(q=>q.text),['Rrrrrichtig gut!','Rrrrrrrr, Torrrr!','Was für ein Rrrrrettungsschuss!','Rrrrrunde gehört mir.']);
  assert.equal(D('julius').look.frisur,'tolle');assert.equal(D('julius').look.haare,0xe0b064);assert.ok(acc('julius').includes('brille')&&acc('julius').includes('laptop'));assert.equal(D('julius').look.joint,true);assert.ok(!acc('julius').includes('joint'));
  assert.equal(D('julius').jubel.anim,'tanzen');assert.equal(D('julius').jubel.spruch,'Chochochocho!');assert.equal(D('julius').frust.anim,'kopfschuetteln');assert.equal(D('julius').look.groesse,1);
  assert.equal(D('ben').look.statur,'breit');assert.equal(D('ben').look.frisur,'wellig');assert.equal(D('ben').look.groesse,1);assert.equal(D('ben').jubel.anim,'arme-hoch');assert.equal(D('ben').frust.anim,'facepalm');
  assert.deepEqual(D('ben').quickChats.map(q=>q.text),['Läuft.','Das war knapp.','Nochmal!','Gute Verteidigung.']);
  for(const d of DRIVERS)for(const id of ['tristan','raul','julius','ben'])if(d.id===id)assert.ok(d.look.haut>=0xc29a6e&&d.look.haut<=0xf3d9c8);
  assert.ok(D('tristan').look.haut>=D('raul').look.haut,'Tristan heller als Raúl');
}
/* Sigma-Bot: Bot-Fahrer mit Roboterkopf und Sonnenbrille, 4 kurze Quick Chats, Jubel und Frust */
{const d=driverById('sigma');assert.equal(d.name,'Sigma-Bot');assert.equal(d.bot,true);assert.equal(d.look.kopf,'roboter');
  assert.ok([].concat(d.look.accessoire).includes('sonnenbrille'));assert.equal(d.look.frisur,'glatze');assert.ok(isDriverId('sigma'));
  assert.deepEqual(d.quickChats.map(q=>q.text),['Berechnet.','Sigma-Move.','Fehler im System.','Gut gespielt, Mensch.']);
  assert.ok(d.quickChats.every(q=>q.text.length<=24));assert.ok(EMOTE_NAMEN.includes(d.jubel.anim)&&d.frust.anim==='kopfschuetteln');
  for(const x of DRIVERS)if(x.id!=='sigma')assert.ok(!x.bot&&x.look.kopf===undefined);}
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

/* --- Handy (Raúl): in Ruhe Bildschirm zum Fahrer, beim Armheben Rückseite nach hinten --- */
{const c={emote:neuerEmote()},per=mk();per.phone={rotation:{x:0,y:0}};
  updEmote(c,per,.016,1);assert.ok(Math.abs(per.phone.rotation.y-Math.PI)<1e-9&&per.phone.rotation.x<-1);
  playEmote(c,'arme-hoch',5);for(let i=0;i<200;i++)updEmote(c,per,.016,i*.016);
  assert.ok(Math.abs(per.phone.rotation.y)<.05&&Math.abs(per.phone.rotation.x)<.1,'Handy beim Jubel hochgehalten');}

/* --- Fortschritts-Code --- */
const p={goals:12,wins:3,touches:140,demos:2,proWins:0,matches:9,onlineMatches:4,skin:'rucksack',driver:'ben'};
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
for(const [aend,re] of [[{extra:1},/unbekannte Felder/],[{goals:-1},/Zahlen/],[{goals:1.5},/Zahlen/],[{wins:'3'},/Zahlen/],[{matches:1e12},/Zahlen/],[{onlineMatches:-1},/Zahlen/],[{onlineMatches:'2'},/Zahlen/],[{onlineMatches:1.5},/Zahlen/],[{driver:'nobody'},/Fahrer/],[{skin:'ufo'},/Auto/]]){
  const x=decodeProgress(bau({...gut,...aend}));assert.ok(!x.ok&&re.test(x.error),JSON.stringify(aend)+' -> '+x.error);}
{const o={...gut};delete o.goals;assert.ok(!decodeProgress(bau(o)).ok);}
/* alter Code ohne onlineMatches bleibt gültig (Wert 0); neuer Code mit Wert bleibt erhalten */
{const alt=decodeProgress(bau(gut));assert.ok(alt.ok);assert.equal(alt.data.onlineMatches,0);
  const neu=decodeProgress(bau({...gut,onlineMatches:7}));assert.ok(neu.ok&&neu.data.onlineMatches===7);
  assert.ok(decodeProgress(encodeProgress({...p,onlineMatches:undefined})).data.onlineMatches===0);}
assert.ok(!decodeProgress(bau([1,2])).ok);

/* --- Zusammenführen --- */
{const q={goals:20,wins:0,touches:10,demos:0,proWins:0,matches:2,skin:'standard',driver:'rene'};
  const notes=mergeProgress(q,r.data);
  assert.equal(q.onlineMatches,4);assert.equal(q.goals,20);assert.equal(q.wins,3);assert.equal(q.touches,140);assert.equal(q.demos,2);assert.equal(q.matches,9);
  assert.equal(q.driver,'ben');assert.equal(q.skin,'rucksack');assert.ok(notes.length>=5);
  assert.equal(mergeProgress(q,r.data).length,0,'zweites Übernehmen ändert nichts');}
{const q={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,skin:'standard',driver:'rene'};
  const d=decodeProgress(bau({...gut,skin:'goldkippe',proWins:0,goals:0})).data;
  const notes=mergeProgress(q,d);assert.equal(q.skin,'standard');assert.ok(notes.some(n=>/gesperrt/.test(n)));}
for(const k of COUNTERS)assert.ok(k in p);
/* Zusammenführen von onlineMatches = Maximum */
{const q={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:9,skin:'standard',driver:'rene'};
  mergeProgress(q,{...r.data,onlineMatches:4});assert.equal(q.onlineMatches,9);mergeProgress(q,{...r.data,onlineMatches:12});assert.equal(q.onlineMatches,12);}
/* Online-Skin: erst nach den Online-Spielen frei, im Code wählbar */
{const q={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:2,skin:'standard',driver:'rene'};
  const d=decodeProgress(bau({...gut,skin:'ungarn',onlineMatches:10})).data;mergeProgress(q,d);assert.equal(q.onlineMatches,10);assert.equal(q.skin,'ungarn');}
assert.ok(SKINS.length>=13);for(const id of ['rollstuhl','laptop','uhr','rakete','ungarn','breitbau','buerostuhl'])assert.ok(SKINS.some(k=>k.id===id),id);
/* Skin-Texte: kein Julius als Gegner mehr; Breitbau = 25 Siege ODER 2 Profi-Siege; Online-Skins mit 10 Spielen */
for(const k of SKINS)assert.ok(!/Julius/.test(k.desc+(k.req||'')),k.id+' nennt Julius');
assert.match(SKINS.find(k=>k.id==='goldkippe').req,/Sigma-Bot/);
for(const id of ['ungarn','buerostuhl']){const k=SKINS.find(x=>x.id===id);assert.deepEqual(k.need,['onlineMatches',10]);assert.equal(k.req,'Spiele 10 Online-Spiele');}
{const bb=SKINS.find(k=>k.id==='breitbau'),f=(wins,pro)=>skinFrei(bb,{wins,proWins:pro});
  assert.deepEqual(bb.need,['wins',25]);assert.deepEqual(bb.alt,['proWins',2]);assert.equal(bb.req,'Gewinne 25 Spiele oder 2 auf Schwer');
  assert.ok(f(24,2),'24 Siege + 2 Profi');assert.ok(f(25,0),'25 Siege');assert.ok(!f(24,1),'24 + 1 gesperrt');assert.ok(!f(0,0));assert.ok(f(0,5));
  assert.ok(skinFrei(SKINS[0],{}),'Standard immer frei');
  const n=needFortschritt(bb,{wins:10,proWins:1});assert.deepEqual(n,{cur:1,max:2,frac:.5},'bester Weg: Profi 1/2');
  assert.deepEqual(needFortschritt(bb,{wins:20,proWins:0}),{cur:20,max:25,frac:.8});assert.equal(needFortschritt(bb,{wins:99,proWins:0}).frac,1);
  assert.deepEqual(needFortschritt(SKINS[0],{}),{cur:1,max:1,frac:1});
  /* progress.js: unlocked/needProgress folgen prog */
  prog.wins=24;prog.proWins=2;assert.ok(unlocked(bb));prog.proWins=1;assert.ok(!unlocked(bb));assert.equal(needProgress(bb).frac,24/25);prog.wins=25;assert.ok(unlocked(bb));
  /* Speicher-Code: Breitbau über Profi-Siege wählbar */
  const q={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,skin:'standard',driver:'rene'};
  mergeProgress(q,decodeProgress(bau({...gut,skin:'breitbau',proWins:2,wins:3})).data);assert.equal(q.skin,'breitbau');}
assert.equal(SKINS.find(k=>k.id==='ungarn').need[0],'onlineMatches');assert.match(SKINS.find(k=>k.id==='ungarn').req,/Online/);
console.log('OK');
