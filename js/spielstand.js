/* ---------- Spielstand-Code (Format 2), Link, Export-Hinweis ----------
   Reine Logik ohne DOM (testbar mit node, tests/spielstand.test.mjs). Das Spiel speichert nichts auf Servern;
   der Fortschritt wandert nur über diesen Code (oder den Link, der ihn nach dem # trägt und nie an einen Server geht).

   Code:  RR2-XXXXX-XXXXX-...   (Crockford-Base32, Gruppen zu 5 Zeichen; "RR2" = Formatversion)
   Nutzdaten (Bytes), danach CRC-16/CCITT-FALSE (2 Bytes, Big Endian) über die Nutzdaten:
     8 Varints (LEB128): goals, wins, touches, demos, proWins, matches, onlineMatches, seconds   (Reihenfolge = COUNTERS + Spielzeit)
     1 Byte Flags: Bit0 = Auswahl vorhanden, Bit1 = Einstellungen vorhanden
     Auswahl:       Byte Fahrer-Index (DRIVERS), Byte Auto-Index (SKINS), Varint selT (Minuten seit 2024-01-01, 0 = unbekannt)
     Einstellungen: Varint setT (Minuten), Varint Maske (Bit i = SETTING_SPEC[i] vorhanden), Varint Bool-Bits (je vorhandene bool-Einstellung ein Bit),
                    dann je vorhandene Zahl-Einstellung ein Byte (Index = (Wert-min)/step)
   WICHTIG: DRIVERS, SKINS und SETTING_SPEC dürfen nur HINTEN erweitert werden (Reihenfolge = Format). Ein Test pinnt die Reihenfolge.
   Der Code enthält nur Spielfortschritt: kein Name, keine IDs, keine Geräteangaben.
   Alte Codes (RR1-..., Format 1 in savecode.js) werden weiter gelesen. */
import {SKINS,skinFrei} from './config/skins.js';
import {DRIVERS} from './config/drivers.js';
import {LIVE_URL} from './config/share.js';
import {COUNTERS,LABEL,decodeProgress as decodeLegacy} from './savecode.js';
import {sanitizeData,dataFromLocal,mergeData,MAX_NUM} from './progressmerge.js';

export const PREFIX='RR2';
export const ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: ohne I, L, O, U
const EPOCH=Date.UTC(2024,0,1);
const MAX_CHARS=240; // längste sinnvolle Eingabe (ohne Bindestriche); echte Codes haben höchstens ca. 130 Zeichen

/* Erlaubte Einstellungen im Code (ohne die Geräteeinstellungen quality/fps/autoQuality). Nur hinten anhängen! */
export const SETTING_SPEC=[
  {k:'deadzone',min:0,max:50,step:1},
  {k:'sensitivity',min:50,max:200,step:5},
  {k:'ballCam',bool:true},
  {k:'camFov',min:60,max:110,step:1},
  {k:'camDistance',min:100,max:400,step:10},
  {k:'camHeight',min:40,max:200,step:10},
  {k:'camStiffness',min:0,max:1,step:.05},
  {k:'followWall',bool:true},
  {k:'autoUpright',bool:true,veraltet:true},   // VERALTET (Einstellung seit 0.9.3 entfernt): bleibt an dieser Stelle, damit alte Codes lesbar bleiben; der Wert wird beim Übernehmen ignoriert (nicht mehr in SCHEMA)
  {k:'vibration',bool:true},
  {k:'volMaster',min:0,max:100,step:5},
  {k:'volMusic',min:0,max:100,step:5},
  {k:'volSfx',min:0,max:100,step:5},
  {k:'exportHint',bool:true},
  {k:'camTransition',min:1,max:2,step:.1},  // seit 0.9.6 (Kamera-Übergangstempo), hinten angehängt
  {k:'goalReplay',bool:true}                // Tor-Wiederholung, hinten angehängt
];
const specOk=s=>s.bool?(v=>typeof v==='boolean'):(v=>typeof v==='number'&&Number.isFinite(v)&&v>=s.min-1e-9&&v<=s.max+1e-9);
/* Prüfungen nur anhand der Bereiche des Formats (Standard, wenn keine Prüfungen des Spiels übergeben werden) */
export const SPEC_OK=Object.fromEntries(SETTING_SPEC.map(s=>[s.k,specOk(s)]));

class CodeError extends Error{}
const fail=m=>{throw new CodeError(m);};

/* ---- Bausteine ---- */
export function crc16(bytes){
  let c=0xFFFF;
  for(const b of bytes){c^=(b&255)<<8;for(let i=0;i<8;i++)c=(c&0x8000)?(((c<<1)^0x1021)&0xFFFF):((c<<1)&0xFFFF);}
  return c;
}
function toBase32(bytes){
  let out='',acc=0,bits=0;
  for(const b of bytes){acc=(acc<<8)|b;bits+=8;while(bits>=5){out+=ALPHABET[(acc>>>(bits-5))&31];bits-=5;}acc&=(1<<bits)-1;}
  if(bits>0)out+=ALPHABET[(acc<<(5-bits))&31];
  return out;
}
function fromBase32(str){
  const bytes=[];let acc=0,bits=0;
  for(const ch of str){
    const v=ALPHABET.indexOf(ch);if(v<0)fail('Der Code enthält ungültige Zeichen.');
    acc=(acc<<5)|v;bits+=5;
    if(bits>=8){bytes.push((acc>>>(bits-8))&255);bits-=8;acc&=(1<<bits)-1;}
  }
  if(bits>=5||acc!==0)fail('Der Code hat eine falsche Länge. Hast du ihn ganz kopiert?');
  return bytes;
}
function pushVar(out,n){n=Math.max(0,Math.floor(n));while(n>=128){out.push((n%128)|128);n=Math.floor(n/128);}out.push(n);}
function reader(bytes,end){
  let p=0;
  const need=()=>{if(p>=end)fail('Der Code ist unvollständig.');};
  return{
    byte(){need();return bytes[p++];},
    varint(){let n=0,mul=1;for(let i=0;i<5;i++){need();const b=bytes[p++];n+=(b&127)*mul;if(!(b&128)){if(n>MAX_NUM)fail('Der Code enthält Werte außerhalb des erlaubten Bereichs.');return n;}mul*=128;}fail('Der Code enthält ungültige Zahlen.');},
    done:()=>p===end
  };
}
const toMin=t=>{t=Number(t);return t>0?Math.max(1,Math.floor((t-EPOCH)/60000)):0;};
const fromMin=m=>m>0?EPOCH+m*60000:0;
const roundStep=v=>Math.round(v*1000)/1000;
const cnt=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.floor(Math.min(n,MAX_NUM)):0;};

/* ---- Erzeugen ---- */
/* data = Datenformat aus progressmerge.js (dataFromLocal). Ergebnis: Code-Text mit Bindestrichen */
export function encodeData(data){
  const d=data||{},c=d.counters||{},o=[];
  for(const k of COUNTERS)pushVar(o,cnt(c[k]));
  pushVar(o,cnt(d.seconds));
  const di=d.sel?DRIVERS.findIndex(x=>x.id===d.sel.driver):-1,si=d.sel?SKINS.findIndex(x=>x.id===d.sel.skin):-1;
  const hasSel=di>=0&&si>=0;
  const vals=(d.settings&&d.settings.values)||{};
  let mask=0,boolBits=0,bi=0;const nums=[];
  SETTING_SPEC.forEach((s,i)=>{
    const v=vals[s.k];if(v===undefined||!specOk(s)(v))return;
    mask+=Math.pow(2,i);
    if(s.bool){if(v)boolBits+=Math.pow(2,bi);bi++;}
    else nums.push(Math.max(0,Math.min(Math.round((s.max-s.min)/s.step),Math.round((v-s.min)/s.step))));
  });
  const hasSet=mask>0;
  o.push((hasSel?1:0)|(hasSet?2:0));
  if(hasSel){o.push(di,si);pushVar(o,toMin(d.sel.t));}
  if(hasSet){pushVar(o,toMin(d.settings.t));pushVar(o,mask);pushVar(o,boolBits);for(const n of nums)o.push(n);}
  const crc=crc16(o);o.push(crc>>8,crc&255);
  const s=toBase32(o),groups=[];
  for(let i=0;i<s.length;i+=5)groups.push(s.slice(i,i+5));
  return PREFIX+'-'+groups.join('-');
}
/* Code direkt aus dem lokalen Stand: prog = Fortschritt, settings = {key:wert}, okMap = Prüfungen (Standard: Bereiche des Formats) */
export function codeFromLocal(prog,settings,okMap=SPEC_OK,now=Date.now()){return encodeData(dataFromLocal(prog,settings,okMap,now));}

/* ---- Einlesen ---- */
/* Eingabe tolerant bereinigen: Link-Anfang (…#spielstand=) abschneiden, Leerzeichen/Bindestriche weg, Großbuchstaben, O→0, I/L→1 */
export function normalizeCode(raw){
  let s=String(raw==null?'':raw);
  if(s.includes('%')){try{s=decodeURIComponent(s);}catch(e){}}
  const i=s.toLowerCase().lastIndexOf('spielstand=');
  if(i>=0)s=s.slice(i+'spielstand='.length);
  s=s.replace(/[\s\-–—_.]+/g,'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1');
  return s;
}
function parseV2(norm,now){
  const body=norm.slice(PREFIX.length);
  if(body.length<10)fail('Der Code ist zu kurz oder unvollständig. Hast du ihn ganz kopiert?');
  const bytes=fromBase32(body);
  if(bytes.length<11)fail('Der Code ist zu kurz oder unvollständig. Hast du ihn ganz kopiert?');
  const end=bytes.length-2,crc=(bytes[end]<<8)|bytes[end+1];
  if(crc16(bytes.slice(0,end))!==crc)fail('Die Prüfsumme stimmt nicht. Der Code ist beschädigt oder falsch abgetippt.');
  const r=reader(bytes,end);
  const counters={};for(const k of COUNTERS)counters[k]=r.varint();
  const seconds=r.varint();
  const flags=r.byte();if(flags>3)fail('Der Code enthält unbekannte Angaben.');
  let sel=null,settings=null;
  if(flags&1){
    const di=r.byte(),si=r.byte();
    if(di>=DRIVERS.length)fail('Der Code nennt einen unbekannten Fahrer.');
    if(si>=SKINS.length)fail('Der Code nennt ein unbekanntes Auto.');
    sel={driver:DRIVERS[di].id,skin:SKINS[si].id,t:fromMin(r.varint())};
  }
  if(flags&2){
    const t=fromMin(r.varint()),mask=r.varint(),boolBits=r.varint();
    if(mask>=Math.pow(2,SETTING_SPEC.length))fail('Der Code enthält unbekannte Einstellungen.');
    const values={};let bi=0;
    SETTING_SPEC.forEach((s,i)=>{
      if(Math.floor(mask/Math.pow(2,i))%2!==1)return;
      if(s.bool){values[s.k]=Math.floor(boolBits/Math.pow(2,bi))%2===1;bi++;}
      else{const n=r.byte();if(n>Math.round((s.max-s.min)/s.step))fail('Der Code enthält Einstellungen außerhalb des erlaubten Bereichs.');values[s.k]=roundStep(s.min+n*s.step);}
    });
    settings={values,t};
  }
  if(!r.done())fail('Der Code hat eine falsche Länge.');
  return{v:1,counters,seconds,sel,settings};
}
function fromLegacy(d){
  const counters={};for(const k of COUNTERS)counters[k]=d[k];
  return{v:1,counters,seconds:0,sel:{skin:d.skin,driver:d.driver,t:0},settings:null};
}
/* Ein Code überträgt die Konto-Markierung "Übernahme verbraucht" (codeUsedAt) nie und setzt sie nie zurück */
const noMark=d=>{d.codeUsedAt=0;return d;};
/* Code prüfen. Ergebnis: {ok:true,data,legacy} (data im Format von progressmerge.js, geprüft über sanitizeData) oder {ok:false,error}.
   Wirft nie und verändert nichts. okMap = Prüfungen der Einstellungen (Standard: Bereiche des Formats). */
export function decodeCode(raw,okMap=SPEC_OK,now=Date.now()){
  try{
    const text=String(raw==null?'':raw).trim();
    if(!text)fail('Bitte zuerst einen Code einfügen.');
    if(text.length>MAX_CHARS*2)fail('Der Code ist zu lang und kann kein Spielstand-Code sein.');
    /* altes Format: RR1-<base64>.<Prüfsumme> (Groß-/Kleinschreibung zählt, daher vor dem Bereinigen erkennen) */
    const legacy=/^(\S*?spielstand=)?RR1-/i.test(text.replace(/\s+/g,''));
    if(legacy){
      const t=text.replace(/\s+/g,'');const at=t.toLowerCase().lastIndexOf('spielstand=');
      const r=decodeLegacy(at>=0?t.slice(at+11):t);
      if(!r.ok)return{ok:false,error:r.error};
      return{ok:true,legacy:true,data:noMark(sanitizeData(fromLegacy(r.data),okMap,now))};
    }
    const norm=normalizeCode(text);
    if(norm.length>MAX_CHARS)fail('Der Code ist zu lang und kann kein Spielstand-Code sein.');
    if(!/^RR\d/.test(norm))fail('Das ist kein Spielstand-Code. Er beginnt mit RR2-.');
    if(!norm.startsWith(PREFIX))fail('Dieser Code stammt aus einer anderen Version des Spiels und kann hier nicht gelesen werden.');
    return{ok:true,legacy:false,data:noMark(sanitizeData(parseV2(norm,now),okMap,now))};
  }catch(e){
    return{ok:false,error:e instanceof CodeError?e.message:'Der Code lässt sich nicht lesen.'};
  }
}

/* ---- Link ---- */
export const HASH_PREFIX='#spielstand=';
export const buildLink=(code,base=LIVE_URL)=>String(base).split('#')[0]+HASH_PREFIX+code;
/* #spielstand=<Code> → Code-Text (kann leer oder ungültig sein, das prüft decodeCode); jeder andere Hash (z. B. #raum-ABCDE) → null */
export function parseSaveHash(hash){
  const m=/^#?spielstand=(.*)$/is.exec(String(hash||''));
  if(!m)return null;
  let v=m[1];try{v=decodeURIComponent(v);}catch(e){}
  return v.trim();
}

/* ---- Anzeige ---- */
export function formatPlaytime(sec){
  const s=cnt(sec),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
  if(h>0)return h+' Std. '+m+' Min.';
  if(m>0)return m+' Min.';
  return s>0?'unter 1 Min.':'0 Min.';
}
export function summaryText(data){
  const c=(data&&data.counters)||{};
  return 'Tore '+cnt(c.goals)+' · Siege '+cnt(c.wins)+' · Spiele '+cnt(c.matches)+' · Spielzeit '+formatPlaytime(data&&data.seconds);
}

/* ---- Zusammenführen in den lokalen Fortschritt ----
   prog wird direkt geändert (Zähler, Spielzeit, Fahrer/Auto, selT/setT); Einstellungen laufen über setSetting(key,wert) (nur Änderungen).
   Ein gesperrtes Auto wird nicht gewählt. Ergebnis: {notes:[Texte], changed:bool}. Speichern (saveProg) macht der Aufrufer. */
export function applySaved(prog,data,{okMap=SPEC_OK,settings={},setSetting=()=>true,now=Date.now()}={}){
  const local=dataFromLocal(prog,settings,okMap,now),m=mergeData(local,data);
  const notes=[];
  /* Markierung "Übernahme verbraucht": kommt nur aus dem Konto-Stand; einmal gesetzt bleibt sie (Merge: gesetzt gewinnt, früherer Zeitpunkt) */
  if(m.codeUsedAt!==local.codeUsedAt)prog.codeUsedAt=m.codeUsedAt;
  for(const k of COUNTERS)if(m.counters[k]>local.counters[k]){prog[k]=m.counters[k];notes.push(LABEL[k]+': '+local.counters[k]+' → '+m.counters[k]);}
  if(m.seconds>local.seconds){prog.seconds=m.seconds;notes.push('Spielzeit: '+formatPlaytime(m.seconds));}
  if(m.sel){
    let ch=false;
    if(m.sel.driver!==prog.driver){prog.driver=m.sel.driver;ch=true;notes.push('Fahrer gewechselt');}
    if(m.sel.skin!==prog.skin){const s=SKINS.find(x=>x.id===m.sel.skin);if(s&&skinFrei(s,prog)){prog.skin=s.id;ch=true;notes.push('Auto: '+s.name);}}
    if(ch)prog.selT=m.sel.t;
  }
  if(m.settings){
    let n=0;
    for(const k of Object.keys(m.settings.values)){const v=m.settings.values[k];if(settings[k]!==v&&setSetting(k,v)!==false)n++;}
    if(n>0)notes.push('Einstellungen übernommen');
    prog.setT=m.settings.t; // setSetting() setzt setT über main.js auf "jetzt"; hier zurück auf den Zeitstempel des gewählten Stands
  }
  return{notes,changed:notes.length>0};
}

/* ---- Hinweis "Neuer Fortschritt: Code sichern?" ----
   Signatur = Zähler (ohne Spielzeit) + freigeschaltete Autos. Spielzeit allein ändert sie nicht. */
export const EXPORT_KEY='rocketRene.export.v1';
export function progressSignature(p){
  return COUNTERS.map(k=>cnt(p[k])).join(',')+'|'+SKINS.filter(s=>skinFrei(s,p)).map(s=>s.id).join(',');
}
const hasProgress=p=>COUNTERS.some(k=>cnt(p[k])>0);
const readSig=st=>{try{return(st&&st.getItem(EXPORT_KEY))||'';}catch(e){return '';}};
/* Nach Kopieren/Teilen aufrufen: merkt sich den gesicherten Stand */
export function markExported(p,st){try{if(st)st.setItem(EXPORT_KEY,progressSignature(p));}catch(e){}}
export function exportDue(p,st){return hasProgress(p)&&progressSignature(p)!==readSig(st);}
/* Höchstens einmal pro Sitzung (sess = {shown:false}); true = jetzt anzeigen (und als gezeigt merken) */
export function takeExportHint(p,{enabled=true,storage=null,sess=SESSION}={}){
  if(sess.shown||!enabled||!exportDue(p,storage))return false;
  sess.shown=true;return true;
}
const SESSION={shown:false};
