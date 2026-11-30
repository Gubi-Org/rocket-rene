/* ---------- Fortschritts-Code (Export / Import) ----------
   Format:  RR1-<base64url(JSON)>.<Prüfsumme>
   - JSON enthält nur: driver, skin und die Zähler goals, wins, touches, demos, proWins, matches, onlineMatches
     (onlineMatches darf in alten Codes fehlen und zählt dann als 0), onlineMatches (optional)
   - Prüfsumme: FNV-1a (32 Bit) über den base64url-Teil, 8 Hex-Zeichen
   Reine Funktionen ohne Browser-Zugriff (testbar mit node). */
import {SKINS} from './config/skins.js';
import {isDriverId,driverById} from './config/drivers.js';

export const COUNTERS=['goals','wins','touches','demos','proWins','matches','onlineMatches'];
/* Zähler, die in älteren Codes fehlen dürfen (Wert 0) */
const OPTIONAL=['onlineMatches'];
export const LABEL={goals:'Tore',wins:'Siege',touches:'Ballkontakte',demos:'Demos',proWins:'Profi-Siege',matches:'Spiele',onlineMatches:'Online-Spiele'};
const PREFIX='RR1-',MAXLEN=2000,MAXNUM=1e9;

function fnv(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');}
const toB64=s=>btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromB64=s=>{let b=s.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';return atob(b);};
const skinOf=id=>SKINS.find(s=>s.id===id);
const skinFrei=(s,p)=>!s.need||p[s.need[0]]>=s.need[1];

/* Code aus dem Fortschritt (prog) erzeugen */
export function encodeProgress(p){
  const o={driver:isDriverId(p.driver)?p.driver:'rene',skin:skinOf(p.skin)?p.skin:'standard'};
  for(const k of COUNTERS)o[k]=Math.max(0,Math.floor(Number(p[k])||0));
  const b=toB64(JSON.stringify(o));
  return PREFIX+b+'.'+fnv(b);
}

/* Code prüfen. Ergebnis: {ok:true,data} oder {ok:false,error:'verständliche Meldung'} */
export function decodeProgress(raw){
  const bad=error=>({ok:false,error});
  const code=String(raw||'').replace(/\s+/g,'');
  if(!code)return bad('Bitte zuerst einen Code einfügen.');
  if(code.length>MAXLEN)return bad('Der Code ist zu lang und kann kein Fortschritts-Code sein.');
  if(!code.startsWith(PREFIX))return bad('Das ist kein Fortschritts-Code. Er beginnt mit RR1-.');
  const dot=code.lastIndexOf('.');
  if(dot<0)return bad('Der Code ist unvollständig (die Prüfsumme am Ende fehlt). Hast du ihn ganz kopiert?');
  const b=code.slice(PREFIX.length,dot),sum=code.slice(dot+1);
  if(!/^[A-Za-z0-9_-]+$/.test(b))return bad('Der Code enthält ungültige Zeichen.');
  if(fnv(b)!==sum.toLowerCase())return bad('Die Prüfsumme stimmt nicht. Der Code ist beschädigt oder unvollständig kopiert.');
  let o;
  try{o=JSON.parse(fromB64(b));}catch(e){return bad('Der Code lässt sich nicht lesen.');}
  if(!o||typeof o!=='object'||Array.isArray(o))return bad('Der Code hat einen unbekannten Inhalt.');
  const erlaubt=new Set([...COUNTERS,'driver','skin']);
  for(const k of Object.keys(o))if(!erlaubt.has(k))return bad('Der Code enthält unbekannte Felder und wurde nicht übernommen.');
  const data={};
  for(const k of COUNTERS){const v=(o[k]===undefined&&OPTIONAL.includes(k))?0:o[k];
    if(typeof v!=='number'||!Number.isInteger(v)||v<0||v>MAXNUM)return bad('Der Code enthält ungültige Zahlen ('+LABEL[k]+').');
    data[k]=v;}
  if(typeof o.driver!=='string'||!isDriverId(o.driver))return bad('Der Code nennt einen unbekannten Fahrer.');
  if(typeof o.skin!=='string'||!skinOf(o.skin))return bad('Der Code nennt ein unbekanntes Auto.');
  data.driver=o.driver;data.skin=o.skin;
  return{ok:true,data};
}

/* Zusammenführen: pro Zähler der höhere Wert; Fahrer und Auto aus dem Code (Auto nur, wenn freigeschaltet).
   Ändert p direkt und gibt eine Liste mit Meldungen zurück (leer = nichts geändert). */
export function mergeProgress(p,data){
  const notes=[];
  for(const k of COUNTERS){const alt=Math.max(0,Math.floor(Number(p[k])||0));
    if(data[k]>alt){p[k]=data[k];notes.push(LABEL[k]+': '+alt+' → '+data[k]);}}
  if(data.driver!==p.driver){p.driver=data.driver;notes.push('Fahrer: '+driverById(data.driver).name);}
  const s=skinOf(data.skin);
  if(data.skin!==p.skin){
    if(skinFrei(s,p)){p.skin=data.skin;notes.push('Auto: '+s.name);}
    else notes.push('Auto "'+s.name+'" ist bei dir noch gesperrt und wurde nicht gewählt.');
  }
  return notes;
}
