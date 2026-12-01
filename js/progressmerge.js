/* ---------- Fortschritt zusammenführen (reine Logik, ohne DOM und ohne Netz) ----------
   Datenformat:
     {v:1, counters:{goals,wins,touches,demos,proWins,matches,onlineMatches}, seconds,
      sel:{skin,driver,t}, settings:{values:{key:wert},t}}   t = Zeitstempel (ms) der letzten Änderung der Gruppe
   Zusammenführen: Zähler und Spielzeit = höherer Wert; Auswahl (Auto/Fahrer) und Einstellungen = der zuletzt geänderte Stand
   (bei Gleichstand gewinnt der lokale Stand). Eingangsdaten werden geprüft (Zahlen, gültige IDs, nur bekannte Einstellungen);
   Fremdes wird verworfen. Geräteabhängige Einstellungen (Grafik/Leistung) werden nie übernommen. */
import {SKINS} from './config/skins.js';
import {isDriverId} from './config/drivers.js';
import {COUNTERS} from './savecode.js';

export {COUNTERS};
export const MAX_NUM=1e9;
export const DATA_VERSION=1;
export const DEVICE_SETTINGS=['quality','fps','autoQuality'];
const MAX_FUTURE=24*3600*1000;

const isSkinId=id=>typeof id==='string'&&SKINS.some(s=>s.id===id);
const cnt=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.floor(Math.min(n,MAX_NUM)):0;};
const isObj=o=>o&&typeof o==='object'&&!Array.isArray(o);

export function emptyData(){
  const counters={};for(const k of COUNTERS)counters[k]=0;
  return{v:DATA_VERSION,counters,seconds:0,sel:null,settings:null};
}
/* Zeitstempel: ganze Zahl >= 0, nicht weiter als 1 Tag in der Zukunft (sonst 0) */
export function cleanT(t,now=Date.now()){const n=Number(t);return Number.isFinite(n)&&n>0&&n<=now+MAX_FUTURE?Math.floor(n):0;}

/* Rohdaten prüfen. okMap = {schlüssel: wert=>bool} der erlaubten Einstellungen. Immer ein gültiges Datenobjekt (ungültige Teile fehlen). */
export function sanitizeData(raw,okMap={},now=Date.now()){
  const out=emptyData();
  if(!isObj(raw))return out;
  if(isObj(raw.counters))for(const k of COUNTERS)out.counters[k]=cnt(raw.counters[k]);
  out.seconds=cnt(raw.seconds);
  const s=raw.sel;
  if(isObj(s)&&isSkinId(s.skin)&&isDriverId(s.driver))out.sel={skin:s.skin,driver:s.driver,t:cleanT(s.t,now)};
  const st=raw.settings;
  if(isObj(st)&&isObj(st.values)){
    const values={};
    for(const k of Object.keys(st.values)){
      if(DEVICE_SETTINGS.includes(k)||!Object.prototype.hasOwnProperty.call(okMap,k))continue;
      let ok=false;try{ok=!!okMap[k](st.values[k]);}catch(e){}
      if(ok)values[k]=st.values[k];
    }
    out.settings={values,t:cleanT(st.t,now)};
  }
  return out;
}
/* Lokalen Stand in dasselbe Format bringen. prog = Fortschritt, settings = {key:wert} */
export function dataFromLocal(prog,settings,okMap={},now=Date.now()){
  const d=emptyData();
  for(const k of COUNTERS)d.counters[k]=cnt(prog[k]);
  d.seconds=cnt(prog.seconds);
  if(isSkinId(prog.skin)&&isDriverId(prog.driver))d.sel={skin:prog.skin,driver:prog.driver,t:cleanT(prog.selT,now)};
  const values={};
  for(const k of Object.keys(settings||{})){
    if(DEVICE_SETTINGS.includes(k)||!Object.prototype.hasOwnProperty.call(okMap,k))continue;
    let ok=false;try{ok=!!okMap[k](settings[k]);}catch(e){}
    if(ok)values[k]=settings[k];
  }
  d.settings={values,t:cleanT(prog.setT,now)};
  return d;
}
/* Zusammenführen: Zähler max, Auswahl/Einstellungen nach Zeitstempel (bei Gleichstand gewinnt lokal). Ändert keine Eingabe. */
export function mergeData(local,other){
  const L=local||emptyData(),C=other||emptyData();
  const out=emptyData();
  for(const k of COUNTERS)out.counters[k]=Math.max(cnt(L.counters&&L.counters[k]),cnt(C.counters&&C.counters[k]));
  out.seconds=Math.max(cnt(L.seconds),cnt(C.seconds));
  out.sel=!L.sel?(C.sel?{...C.sel}:null):!C.sel?{...L.sel}:(C.sel.t>L.sel.t?{...C.sel}:{...L.sel});
  const ls=L.settings&&{values:{...L.settings.values},t:L.settings.t},cs=C.settings&&{values:{...C.settings.values},t:C.settings.t};
  out.settings=!ls?cs||null:!cs?ls:(cs.t>ls.t?cs:ls);
  return out;
}
export function sameData(a,b){return JSON.stringify(a)===JSON.stringify(b);}
