/* Spielstand-Code (Format 2), Link und Export-Hinweis: node tests/spielstand.test.mjs (ohne Browser, ohne Netz) */
import assert from 'node:assert/strict';
import * as SS from '../js/spielstand.js';
import {encodeProgress,decodeProgress} from '../js/savecode.js';
import {dataFromLocal,mergeData,emptyData,COUNTERS} from '../js/progressmerge.js';
import {parseHash,inviteLink} from '../js/net/protocol.js';
import {shareLink,copyText} from '../js/teilen.js';
import {LIVE_URL} from '../js/config/share.js';
import {SKINS} from '../js/config/skins.js';
import {DRIVERS} from '../js/config/drivers.js';
import {readFileSync} from 'node:fs';

const NOW=Date.UTC(2026,11,1,12,0,0);
const T1=Date.UTC(2026,5,1,10,30,0),T2=Date.UTC(2026,8,1,10,30,0);
const mkProg=(o={})=>({goals:12,wins:3,touches:480,demos:2,proWins:1,matches:7,onlineMatches:2,seconds:5400,selT:T1,setT:T1,skin:'standard',driver:'julius',...o});
const SET={deadzone:15,sensitivity:120,ballCam:false,camFov:95,camDistance:260,camHeight:90,camStiffness:.45,followWall:true,autoUpright:false,vibration:true,volMaster:70,volMusic:35,volSfx:100,exportHint:true,quality:'hoch',fps:true,autoQuality:false};

/* Format pinnen: Reihenfolge von Fahrern, Autos und Einstellungen ist Teil des Codes (nur hinten anhängen) */
assert.deepEqual(DRIVERS.slice(0,6).map(d=>d.id),['rene','julius','tristan','ben','raul','sigma']);
assert.deepEqual(SKINS.slice(0,4).map(s=>s.id),['standard','rucksack','kippe','bobby']);
assert.deepEqual(SS.SETTING_SPEC.map(s=>s.k),['deadzone','sensitivity','ballCam','camFov','camDistance','camHeight','camStiffness','followWall','autoUpright','vibration','volMaster','volMusic','volSfx','exportHint','camTransition','goalReplay']);
/* Prüfsumme: bekannter Wert CRC-16/CCITT-FALSE("123456789") = 0x29B1 */
assert.equal(SS.crc16([...'123456789'].map(c=>c.charCodeAt(0))),0x29B1);

/* ---- Rundreise: alle Felder ---- */
const p=mkProg({skin:'kippe'});
const code=SS.codeFromLocal(p,SET,SS.SPEC_OK,NOW);
assert.match(code,/^RR2-([0-9A-HJKMNP-TV-Z]{5}-)*[0-9A-HJKMNP-TV-Z]{1,5}$/);
const r=SS.decodeCode(code,SS.SPEC_OK,NOW);
assert.equal(r.ok,true);assert.equal(r.legacy,false);
for(const k of COUNTERS)assert.equal(r.data.counters[k],p[k],k);
assert.equal(r.data.seconds,5400);
assert.equal(r.data.sel.skin,'kippe');assert.equal(r.data.sel.driver,'julius');
assert.ok(Math.abs(r.data.sel.t-T1)<60000&&r.data.sel.t<=T1,'selT grob (Minute)');
assert.ok(Math.abs(r.data.settings.t-T1)<60000);
const want={...SET};delete want.quality;delete want.fps;delete want.autoQuality;
assert.deepEqual(r.data.settings.values,want,'Einstellungen ohne Geräteeinstellungen, kein Gerätewert im Code');
/* Zählergrenzen */
const big=mkProg({goals:999999999,seconds:1e9});
const rb=SS.decodeCode(SS.codeFromLocal(big,{},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW);
assert.equal(rb.ok,true);assert.equal(rb.data.counters.goals,999999999);assert.equal(rb.data.seconds,1e9);
/* ohne Einstellungen / ohne Zähler */
const rz=SS.decodeCode(SS.codeFromLocal(mkProg({goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0}),{},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW);
assert.equal(rz.ok,true);assert.equal(rz.data.counters.goals,0);assert.equal(rz.data.settings,null);assert.equal(rz.data.sel.t,0);

/* ---- Länge ---- */
const withSet=code.length,noSet=SS.codeFromLocal(p,{},SS.SPEC_OK,NOW).length;
const old=encodeProgress({...p,skin:'kippe'});
console.log('Länge: neu mit Einstellungen',withSet,'| neu ohne',noSet,'| alt',old.length);
assert.ok(withSet<=90,'Zielwert: typisch höchstens 90 Zeichen mit Einstellungen');
assert.ok(noSet<=50,'Zielwert: typisch höchstens 50 Zeichen ohne Einstellungen');
assert.ok(withSet<old.length/2);

/* ---- keine verwechselbaren Zeichen ---- */
for(let i=0;i<300;i++){
  const q=mkProg({goals:i*37,wins:i,seconds:i*91,skin:SKINS[i%5].id,driver:DRIVERS[i%5].id});
  const c=SS.codeFromLocal(q,{...SET,deadzone:i%51},SS.SPEC_OK,NOW);
  assert.ok(!/[ILOU]/.test(c.slice(4)),'I L O U kommen nicht vor: '+c);
  assert.ok(!/[a-z]/.test(c));
  assert.equal(SS.decodeCode(c,SS.SPEC_OK,NOW).ok,true);
}
assert.equal(SS.ALPHABET.length,32);assert.equal(new Set(SS.ALPHABET).size,32);
for(const ch of 'ILOU')assert.ok(!SS.ALPHABET.includes(ch));

/* ---- tolerantes Einlesen ---- */
const flat=code.replace(/-/g,'');
const variants=[code.toLowerCase(),'  '+code+'\n',flat,flat.toLowerCase(),code.replace(/-/g,' '),code.replace(/-/g,'\n'),code.replace(/-/g,'–'),
  code.replace(/0/g,'o').toLowerCase(),code.replace(/1/g,'l'),code.replace(/1/g,'I'),
  SS.buildLink(code),SS.buildLink(code).replace('RR2-','RR2%2D'),'#spielstand='+code.toLowerCase()];
for(const v of variants){const x=SS.decodeCode(v,SS.SPEC_OK,NOW);assert.equal(x.ok,true,'tolerant: '+v);assert.deepEqual(x.data,r.data);}
/* O/0 und I/L/1 werden wie Crockford gleich behandelt, auch absichtlich vertauscht eingegebene Codes */
assert.equal(SS.normalizeCode('rr2-oIl0'),'RR20110');

/* ---- Prüfsumme: ein Zeichen geändert -> abgelehnt ---- */
const body=flat.slice(3);
let rejected=0;
for(let i=0;i<body.length;i++){
  const orig=body[i];
  for(const alt of ['0','5','Z','A']){
    if(alt===orig)continue;
    const bad='RR2'+body.slice(0,i)+alt+body.slice(i+1);
    const x=SS.decodeCode(bad,SS.SPEC_OK,NOW);
    assert.equal(x.ok,false,'Änderung an Stelle '+i+' muss abgelehnt werden');assert.ok(x.error);rejected++;
  }
}
assert.ok(rejected>100);
/* vertauschte Nachbarzeichen */
for(let i=0;i+1<body.length;i+=3)if(body[i]!==body[i+1]){const sw='RR2'+body.slice(0,i)+body[i+1]+body[i]+body.slice(i+2);assert.equal(SS.decodeCode(sw,SS.SPEC_OK,NOW).ok,false);}

/* ---- kaputte Codes: abgelehnt, ohne Exception, ohne Änderung an prog ---- */
const prog0=mkProg(),snap=JSON.stringify(prog0);
const kaputt=[undefined,null,'','   ','RR2','RR2-','RR2-ABCDE','RR2-'+'0'.repeat(500),'x'.repeat(3000),'blabla','😀😀','RR3-'+flat.slice(3),'RR9-ABCDE-ABCDE-ABCDE','RR2-'+flat.slice(3,20),
  code+'-ABCDE',code+'0',flat.slice(0,-1),'RR2-UUUUU-UUUUU-UUUUU-UUUUU','RR1-abc','RR1-abc.12345678','{"goals":5}','RR2-'+'Z'.repeat(40),
  '#spielstand=','#spielstand=müll'];
for(const k of kaputt){
  let x;assert.doesNotThrow(()=>{x=SS.decodeCode(k,SS.SPEC_OK,NOW);},String(k).slice(0,30));
  assert.equal(x.ok,false,'abgelehnt: '+String(k).slice(0,40));assert.ok(typeof x.error==='string'&&x.error.length>5);
}
assert.equal(JSON.stringify(prog0),snap);
assert.match(SS.decodeCode('RR3-ABCDE-ABCDE-ABCDE').error,/anderen Version/);
assert.match(SS.decodeCode('').error,/einfügen/);

/* manipulierte, aber gültig prüfsummierte Inhalte: unbekannter Fahrer/Auto, Werte außerhalb -> abgelehnt */
function craft(bytes){const o=[...bytes];const c=SS.crc16(o);o.push(c>>8,c&255);
  let s='',acc=0,bits=0;for(const b of o){acc=(acc<<8)|b;bits+=8;while(bits>=5){s+=SS.ALPHABET[(acc>>>(bits-5))&31];bits-=5;}acc&=(1<<bits)-1;}
  if(bits)s+=SS.ALPHABET[(acc<<(5-bits))&31];return'RR2-'+s;}
const zeros=new Array(8).fill(0);
assert.equal(SS.decodeCode(craft([...zeros,0])).ok,true,'Mindestcode gültig');
assert.match(SS.decodeCode(craft([...zeros,1,99,0,0])).error,/Fahrer/);
assert.match(SS.decodeCode(craft([...zeros,1,0,99,0])).error,/Auto/);
assert.equal(SS.decodeCode(craft([...zeros,4])).ok,false,'unbekannte Flags');
assert.equal(SS.decodeCode(craft([...zeros,0,0])).ok,false,'überzählige Bytes');
assert.equal(SS.decodeCode(craft([0xFF,0xFF,0xFF,0xFF,0x7F,...zeros.slice(1),0])).ok,false,'Zähler über 1e9');
assert.equal(SS.decodeCode(craft([...zeros.slice(1),0xFF,0xFF,0xFF,0xFF,0xFF,0xFF,0])).ok,false,'Varint zu lang');
assert.equal(SS.decodeCode(craft([...zeros,2,0,0b1,0b0,250])).ok,false,'Einstellung außerhalb (deadzone 250)');
assert.equal(SS.decodeCode(craft([...zeros,2,0,0xFF,0xFF,0xFF,0])).ok,false,'Maske mit unbekannten Einstellungen');
assert.equal(SS.decodeCode(craft([...zeros,1,0,0])).ok,false,'Auswahl abgeschnitten');

/* ---- alte Codes (RR1) bleiben lesbar ---- */
const oldCode=encodeProgress({goals:8,wins:2,touches:50,demos:1,proWins:0,matches:4,onlineMatches:1,driver:'tristan',skin:'kippe'});
for(const v of [oldCode,'  '+oldCode+'\n',SS.HASH_PREFIX+oldCode]){
  const x=SS.decodeCode(v,SS.SPEC_OK,NOW);assert.equal(x.ok,true);assert.equal(x.legacy,true);
  assert.equal(x.data.counters.goals,8);assert.equal(x.data.counters.onlineMatches,1);assert.equal(x.data.seconds,0);
  assert.equal(x.data.sel.driver,'tristan');assert.equal(x.data.sel.skin,'kippe');assert.equal(x.data.sel.t,0);assert.equal(x.data.settings,null);
}
assert.equal(SS.decodeCode(oldCode.slice(0,-1)+(oldCode.slice(-1)==='0'?'1':'0')).ok,false,'alter Code mit Prüfsummenfehler');
assert.equal(SS.decodeCode(oldCode.replace('RR1-','RR1-x')).ok,false);

/* ---- Zusammenführen ---- */
{
  const local=mkProg({goals:10,wins:1,seconds:100,skin:'standard',driver:'rene',selT:T1,setT:T1});
  const remote=SS.decodeCode(SS.codeFromLocal(mkProg({goals:4,wins:6,touches:1000,seconds:900,skin:'standard',driver:'ben',selT:T2,setT:T2}),{deadzone:30,ballCam:true},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW).data;
  const applied=[];const settings={deadzone:10,ballCam:false,quality:'niedrig'};
  const res=SS.applySaved(local,remote,{settings,setSetting:(k,v)=>{applied.push([k,v]);return true;},now:NOW});
  assert.equal(local.goals,10,'höherer lokaler Zähler bleibt');assert.equal(local.wins,6,'höherer Code-Zähler gewinnt');assert.equal(local.touches,1000);assert.equal(local.seconds,900);
  assert.equal(local.driver,'ben','neuere Auswahl (Code) gewinnt');
  assert.ok(Math.abs(local.selT-T2)<60000);
  assert.deepEqual(applied.sort(),[['ballCam',true],['deadzone',30]].sort());
  assert.ok(Math.abs(local.setT-T2)<60000);
  assert.ok(res.changed&&res.notes.length>2);
  assert.ok(!applied.some(a=>a[0]==='quality'),'Geräteeinstellung bleibt lokal');
  /* älterer Code: lokale Auswahl bleibt */
  const local2=mkProg({skin:'standard',driver:'rene',selT:T2,setT:T2});
  const remote2=SS.decodeCode(SS.codeFromLocal(mkProg({driver:'ben',selT:T1,setT:T1}),{deadzone:30},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW).data;
  const ap2=[];SS.applySaved(local2,remote2,{settings:{deadzone:10},setSetting:(k,v)=>{ap2.push(k);return true;},now:NOW});
  assert.equal(local2.driver,'rene');assert.deepEqual(ap2,[]);
  /* gesperrtes Auto wird nicht gewählt */
  const local3=mkProg({goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,skin:'standard',driver:'rene',selT:T1});
  const rem3={...emptyData(),sel:{skin:'goldkippe',driver:'ben',t:T2}};
  SS.applySaved(local3,rem3,{now:NOW});
  assert.equal(local3.skin,'standard');assert.equal(local3.driver,'ben');
  /* nichts Neues */
  const same=mkProg();const noop=SS.applySaved(same,SS.decodeCode(SS.codeFromLocal(same,{},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW).data,{now:NOW});
  assert.equal(noop.changed,false);
  /* alter Code (Zeitstempel 0): lokale Auswahl bleibt, Zähler werden übernommen */
  const l4=mkProg({goals:1,driver:'rene',selT:T1});
  SS.applySaved(l4,SS.decodeCode(oldCode,SS.SPEC_OK,NOW).data,{now:NOW});
  assert.equal(l4.goals,8);assert.equal(l4.driver,'rene');
  /* Rundreise zweier Geräte: A -> B -> A ändert A nicht mehr */
  const A=mkProg({goals:20}),B=mkProg({goals:5,wins:9});
  SS.applySaved(B,SS.decodeCode(SS.codeFromLocal(A,{},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW).data,{now:NOW});
  assert.equal(B.goals,20);assert.equal(B.wins,9);
  assert.equal(SS.applySaved(A,SS.decodeCode(SS.codeFromLocal(B,{},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW).data,{now:NOW}).changed,true);
  assert.equal(A.wins,9);
}

/* ---- Link ---- */
assert.equal(LIVE_URL,'https://rocketrene.gubicraft.de/');
const link=SS.buildLink(code);
assert.equal(link,'https://rocketrene.gubicraft.de/#spielstand='+code);
assert.equal(SS.parseSaveHash(new URL(link).hash),code);
assert.equal(SS.parseSaveHash('#spielstand='),'');
assert.equal(SS.parseSaveHash('#SpielStand='+code),code);
assert.equal(SS.parseSaveHash('#raum-ABCDE'),null);assert.equal(SS.parseSaveHash(''),null);assert.equal(SS.parseSaveHash('#x'),null);
assert.equal(SS.decodeCode(SS.parseSaveHash(new URL(link).hash)).ok,true);
/* Online-Raum-Links bleiben unberührt, der Spielstand-Hash wird nicht als Raumcode verstanden */
assert.equal(parseHash('#raum-ABCDE'),'ABCDE');
assert.equal(parseHash(new URL(inviteLink('https://x.de/spiel/','abcde')).hash),'ABCDE');
assert.equal(parseHash('#spielstand='+code),null);assert.equal(parseHash(link),null);
assert.equal(parseHash('#spielstand=raum-ABCDE'),null);
/* Hash wird nach dem Lesen entfernt: dieselbe Logik wie in ui.js (replaceState auf Pfad + Query) */
{const calls=[];const loc={pathname:'/spiel/',search:'?a=1',hash:'#spielstand='+code};
 const hist={replaceState:(s,t,u)=>{calls.push(u);loc.hash='';}};
 const c=SS.parseSaveHash(loc.hash);assert.equal(c,code);hist.replaceState(null,'',loc.pathname+loc.search);
 assert.equal(calls[0],'/spiel/?a=1');assert.equal(SS.parseSaveHash(loc.hash),null);}
/* kein Netz: weder fetch noch XHR/WebSocket/sendBeacon in den Spielstand-Dateien, Hash nie an GoatCounter */
for(const f of ['js/spielstand.js','js/teilen.js','js/config/share.js']){
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\bImage\s*\(/.test(src),f+': keine Netzaufrufe');
}
{const st=readFileSync(new URL('../js/stats.js',import.meta.url),'utf8');
 assert.ok(!/location\.(hash|href)|\.hash\b/.test(st),'stats.js liest den Hash nicht');
 assert.ok(/gc\.count\(\{path:name/.test(st)||/path:name/.test(st),'Ereignisse senden feste Pfade');
 assert.ok(/data-goatcounter|dataset\.goatcounter/.test(st));}

/* ---- Teilen / Kopieren ---- */
{
  let args=null,sync=false;
  const nav={share:a=>{args=a;sync=true;return Promise.resolve();}};
  const pr=shareLink(link,nav);assert.equal(sync,true,'share() wird synchron aufgerufen (Nutzergeste)');
  assert.equal(await pr,'shared');assert.equal(args.url,link);
  const abort=Object.assign(new Error('x'),{name:'AbortError'});
  assert.equal(await shareLink(link,{share:()=>Promise.reject(abort),clipboard:{writeText:()=>Promise.reject(new Error('n'))}}),'abort');
  let clip='';
  const nav2={share:()=>Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'})),clipboard:{writeText:t=>{clip=t;return Promise.resolve();}}};
  assert.equal(await shareLink(link,nav2),'copied');assert.equal(clip,link);
  assert.equal(await shareLink(link,{share(){throw new TypeError('x');},clipboard:nav2.clipboard}),'copied');
  assert.equal(await shareLink(link,{clipboard:nav2.clipboard}),'copied');
  assert.equal(await shareLink(link,{}),'manual');assert.equal(await shareLink(link,undefined),'manual');
  assert.equal(await copyText('x',{clipboard:{writeText:()=>Promise.reject(new Error('n'))}}),'manual');
}

/* ---- Export-Hinweis ---- */
{
  const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);}};};
  const st=mem(),pr=mkProg({seconds:100});
  const sig=SS.progressSignature(pr);
  assert.equal(SS.progressSignature({...pr,seconds:99999}),sig,'Spielzeit allein ändert die Signatur nicht');
  assert.notEqual(SS.progressSignature({...pr,goals:pr.goals+1}),sig);
  assert.notEqual(SS.progressSignature({...pr,wins:pr.wins+1}),sig);
  assert.notEqual(SS.progressSignature({...pr,wins:25}),SS.progressSignature({...pr,wins:24}),'Freischaltung ändert sie');
  assert.equal(SS.exportDue({goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:50},st),false,'ohne Fortschritt kein Hinweis');
  assert.equal(SS.exportDue(pr,st),true,'noch nie gesichert');
  /* einmal pro Sitzung */
  const sess={shown:false};
  assert.equal(SS.takeExportHint(pr,{enabled:true,storage:st,sess}),true);
  assert.equal(SS.takeExportHint(pr,{enabled:true,storage:st,sess}),false,'höchstens einmal pro Sitzung');
  assert.equal(SS.takeExportHint(pr,{enabled:true,storage:st,sess:{shown:false}}),true,'neue Sitzung wieder');
  /* abgeschaltet */
  const s2={shown:false};assert.equal(SS.takeExportHint(pr,{enabled:false,storage:st,sess:s2}),false);assert.equal(s2.shown,false);
  /* nach dem Sichern kein Hinweis, bei nur mehr Spielzeit auch nicht, bei Zähler schon */
  SS.markExported(pr,st);
  assert.equal(SS.takeExportHint(pr,{storage:st,sess:{shown:false}}),false);
  assert.equal(SS.takeExportHint({...pr,seconds:pr.seconds+3600},{storage:st,sess:{shown:false}}),false,'nur Spielzeit: kein Hinweis');
  assert.equal(SS.takeExportHint({...pr,goals:pr.goals+1},{storage:st,sess:{shown:false}}),true);
  /* kaputter Speicher: kein Absturz */
  assert.doesNotThrow(()=>SS.exportDue(pr,{getItem(){throw new Error('x');}}));
  assert.doesNotThrow(()=>SS.markExported(pr,{setItem(){throw new Error('x');}}));
}

/* ---- Einstellungs-Schema und Format passen zusammen (settings.js im Test mit Attrappe laden) ---- */
{
  const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(k==='measureText'?()=>({width:0}):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}),set:(t,k,v)=>{t[k]=v;return true;}});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  const S=await import('../js/settings.js');
  const dev=['quality','fps','autoQuality'];
  const inSpec=new Set(SS.SETTING_SPEC.map(s=>s.k));
  for(const k of Object.keys(S.SCHEMA)){
    if(dev.includes(k))assert.ok(!inSpec.has(k),k+' ist eine Geräteeinstellung');
    else assert.ok(inSpec.has(k),k+' fehlt in SETTING_SPEC (Einstellung ginge nicht mit)');
  }
  for(const s of SS.SETTING_SPEC){
    if(s.veraltet){assert.equal(s.k,'autoUpright','nur autoUpright ist veraltet');assert.ok(!S.SCHEMA[s.k],s.k+' (veraltet) ist nicht mehr im Schema');continue;}
    const sc=S.SCHEMA[s.k];assert.ok(sc,s.k+' nicht im Schema');
    assert.equal(sc.ok(sc.def),true);
    if(!s.bool){assert.equal(sc.ok(s.min),true,s.k+' min');assert.equal(sc.ok(s.max),true,s.k+' max');assert.equal(sc.ok(s.min-s.step),false,s.k+' unter min');assert.equal(sc.ok(s.max+s.step),false);
      assert.equal(sc.min,s.min);assert.equal(sc.max,s.max);assert.ok(Math.abs(sc.step-s.step)<1e-9,s.k+' step');}
  }
  /* alter Code mit autoUpright (Bit 8 der Maske) bleibt lesbar; beim Übernehmen wird der Wert ignoriert (setSetting meldet false, kein Fehler) */
  {const alt=SS.decodeCode(SS.codeFromLocal(mkProg(),{...SET},SS.SPEC_OK,NOW),SS.SPEC_OK,NOW);assert.equal(alt.data.settings.values.autoUpright,false,'alter Code liest autoUpright noch');
   const gesetzt=[];const pr=mkProg({setT:0,selT:0});SS.applySaved(pr,alt.data,{okMap:SS.SPEC_OK,settings:{},setSetting:(k,v)=>{if(!S.SCHEMA[k])return false;gesetzt.push(k);return true;},now:NOW});
   assert.ok(!gesetzt.includes('autoUpright')&&gesetzt.includes('deadzone'),'autoUpright wird beim Übernehmen ignoriert, der Rest gesetzt');}
  const sh=S.SCHEMA.exportHint;assert.ok(sh&&sh.type==='toggle'&&sh.def===true&&sh.label&&sh.tab&&S.SETTINGS_TABS.some(t=>t.id===sh.tab),'Schalter Export-Hinweis');
  /* mit den echten Prüfungen: Rundreise aller Standardwerte */
  const okMap=Object.fromEntries(Object.entries(S.SCHEMA).map(([k,v])=>[k,v.ok]));
  const defaults={};for(const k in S.SCHEMA)defaults[k]=S.SCHEMA[k].def;
  const x=SS.decodeCode(SS.codeFromLocal(mkProg(),defaults,okMap,NOW),okMap,NOW);
  assert.equal(x.ok,true);
  for(const s of SS.SETTING_SPEC)assert.ok(Math.abs(x.data.settings.values[s.k]-(+defaults[s.k]))<1e-9||x.data.settings.values[s.k]===defaults[s.k],s.k);
}
console.log('spielstand OK');
