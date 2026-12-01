import {SKINS,skinFrei,needFortschritt} from './config/skins.js';
import {isDriverId} from './config/drivers.js';

/* ---------- Fortschritt (localStorage) ----------
   seconds = gespielte Zeit (Matches und Freeplay); selT/setT = Zeitpunkt (ms) der letzten Änderung von Auto/Fahrer bzw. Einstellungen (für js/progressmerge.js)
   onlineMatches = gespielte Online-Spiele (wird gezählt, sobald es den Online-Modus gibt) */
export const prog={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0,skin:'standard',driver:'rene'};
try{Object.assign(prog,JSON.parse(localStorage.getItem('rocketRene.v2')||'{}'));}catch(e){}
/* Abonnenten von saveProg (das Konto plant darüber das gedrosselte Speichern in die Cloud, js/account/); sie dürfen nie werfen */
const saveSubs=[];
export const onProgSave=fn=>{saveSubs.push(fn);return()=>{const i=saveSubs.indexOf(fn);if(i>=0)saveSubs.splice(i,1);};};
export const saveProg=()=>{try{localStorage.setItem('rocketRene.v2',JSON.stringify(prog));}catch(e){}for(const fn of saveSubs.slice()){try{fn();}catch(e){}}};
export const unlocked=s=>skinFrei(s,prog);
/* Fortschritt zum Freischalten für Garage/Balken: {cur,max,frac} (bei need+alt der bessere Weg) */
export const needProgress=s=>needFortschritt(s,prog);
export const skinById=id=>SKINS.find(s=>s.id===id)||SKINS[0];
/* Zähler prüfen: nur ganze Zahlen >= 0 (alte Speicherstände haben onlineMatches noch nicht) */
for(const k of ['goals','wins','touches','demos','proWins','matches','onlineMatches','seconds']){const v=Number(prog[k]);prog[k]=Number.isFinite(v)&&v>0?Math.floor(Math.min(v,1e9)):0;}
for(const k of ['selT','setT']){const v=Number(prog[k]);prog[k]=Number.isFinite(v)&&v>0?Math.floor(Math.min(v,8.64e15)):0;}
if(!unlocked(skinById(prog.skin)))prog.skin='standard';
if(!isDriverId(prog.driver))prog.driver='rene'; /* ältere Speicherstände haben noch kein driver */
