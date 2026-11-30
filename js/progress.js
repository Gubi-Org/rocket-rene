import {SKINS} from './config/skins.js';
import {isDriverId} from './config/drivers.js';

/* ---------- Fortschritt (localStorage) ----------
   onlineMatches = gespielte Online-Spiele (wird gezählt, sobald es den Online-Modus gibt) */
export const prog={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,skin:'standard',driver:'rene'};
try{Object.assign(prog,JSON.parse(localStorage.getItem('rocketRene.v2')||'{}'));}catch(e){}
export const saveProg=()=>{try{localStorage.setItem('rocketRene.v2',JSON.stringify(prog));}catch(e){}};
export const unlocked=s=>!s.need||prog[s.need[0]]>=s.need[1];
export const skinById=id=>SKINS.find(s=>s.id===id)||SKINS[0];
/* Zähler prüfen: nur ganze Zahlen >= 0 (alte Speicherstände haben onlineMatches noch nicht) */
for(const k of ['goals','wins','touches','demos','proWins','matches','onlineMatches']){const v=Number(prog[k]);prog[k]=Number.isFinite(v)&&v>0?Math.floor(Math.min(v,1e9)):0;}
if(!unlocked(skinById(prog.skin)))prog.skin='standard';
if(!isDriverId(prog.driver))prog.driver='rene'; /* ältere Speicherstände haben noch kein driver */
