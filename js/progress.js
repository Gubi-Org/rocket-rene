import {SKINS,skinFrei,needFortschritt} from './config/skins.js';
import {isDriverId} from './config/drivers.js';

/* ---------- Fortschritt (localStorage) ----------
   seconds = gespielte Zeit (Matches und Freeplay); selT/setT = Zeitpunkt (ms) der letzten Änderung von Auto/Fahrer bzw. Einstellungen (für js/progressmerge.js)
   codeUsedAt = Zeitpunkt, an dem in das Konto einmal fremder Fortschritt übernommen wurde (0 = frei; nur mit Konto, kommt aus der Cloud, js/account/)
   onlineMatches = gespielte Online-Spiele (wird gezählt, sobald es den Online-Modus gibt) */
export const prog={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0,codeUsedAt:0,skin:'standard',driver:'rene'};
/* Nur bekannte Felder mit passendem Typ aus dem gespeicherten JSON übernehmen (Whitelist, nie Object.assign über alles) */
const ZAEHLER=['goals','wins','touches','demos','proWins','matches','onlineMatches','seconds'],ZEIT=['selT','setT','codeUsedAt'];
export function loadProg(raw){
  let j;try{j=JSON.parse(raw||'{}');}catch(e){return;}
  if(j===null||typeof j!=='object'||Array.isArray(j))return;
  for(const k of ZAEHLER.concat(ZEIT))if(Object.hasOwn(j,k)&&typeof j[k]==='number')prog[k]=j[k];
  if(Object.hasOwn(j,'skin')&&typeof j.skin==='string'&&SKINS.some(s=>s.id===j.skin))prog.skin=j.skin;
  if(Object.hasOwn(j,'driver')&&typeof j.driver==='string'&&isDriverId(j.driver))prog.driver=j.driver;
}
try{loadProg(localStorage.getItem('rocketRene.v2'));}catch(e){}
/* Abonnenten von saveProg (das Konto plant darüber das gedrosselte Speichern in die Cloud, js/account/); sie dürfen nie werfen */
const saveSubs=[];
export const onProgSave=fn=>{saveSubs.push(fn);return()=>{const i=saveSubs.indexOf(fn);if(i>=0)saveSubs.splice(i,1);};};
export const saveProg=()=>{try{localStorage.setItem('rocketRene.v2',JSON.stringify(prog));}catch(e){}for(const fn of saveSubs.slice()){try{fn();}catch(e){}}};
export const unlocked=s=>skinFrei(s,prog);
/* Fortschritt zum Freischalten für Garage/Balken: {cur,max,frac} (bei need+alt der bessere Weg) */
export const needProgress=s=>needFortschritt(s,prog);
export const skinById=id=>SKINS.find(s=>s.id===id)||SKINS[0];
/* Zähler prüfen: nur ganze Zahlen >= 0 (alte Speicherstände haben onlineMatches noch nicht) */
for(const k of ZAEHLER){const v=Number(prog[k]);prog[k]=Number.isFinite(v)&&v>0?Math.floor(Math.min(v,1e9)):0;}
for(const k of ZEIT){const v=Number(prog[k]);prog[k]=Number.isFinite(v)&&v>0?Math.floor(Math.min(v,8.64e15)):0;}
if(!unlocked(skinById(prog.skin)))prog.skin='standard';
if(!isDriverId(prog.driver))prog.driver='rene'; /* ältere Speicherstände haben noch kein driver */
