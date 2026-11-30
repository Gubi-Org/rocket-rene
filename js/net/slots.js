/* ---------- Gemeinsame Hilfen für Host und Client (rein, ohne DOM) ---------- */
import {isDriverId} from '../config/drivers.js';
import {SKINS} from '../config/skins.js';

export const carKey=c=>c.team+':'+c.idx;
export const findCar=(cars,key)=>cars.find(c=>carKey(c)===key)||null;
export const cleanSkin=s=>SKINS.some(k=>k.id===s)?s:'standard';
export const cleanDriver=d=>isDriverId(d)?d:'rene';
export function neutralInput(inp){Object.assign(inp,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});}

/* Ein Slot hat sich im laufenden Spiel geändert (Bot übernimmt / Mensch ersetzt Bot / Platz leer).
   state = {cars}; game = {reskinCar(auto,slot), dropCar(auto)} (beides optional: im Test ohne Grafik). */
export function applySlot(state,game,slot){
  const c=state.cars.find(x=>x.team===slot.team&&x.idx===slot.idx);
  if(!c)return false;
  if(slot.kind==='empty'){
    const i=state.cars.indexOf(c);
    if(i>=0)state.cars.splice(i,1);
    if(game&&game.dropCar)game.dropCar(c);
    return true;
  }
  c.pid=slot.kind==='human'?slot.pid:null;c.isBot=slot.kind==='bot';
  c.name=slot.name;c.driver=slot.driver;c.skin=slot.skin||'standard';
  neutralInput(c.input);
  if(game&&game.reskinCar)game.reskinCar(c,slot);
  return true;
}

/* Slot aus fremden Daten säubern (Client: kommt vom Host) -> Slot oder null */
export function cleanSlot(s){
  if(!s||typeof s!=='object')return null;
  const team=s.team===1?1:s.team===0?0:-1,idx=Number.isInteger(s.idx)&&s.idx>=0&&s.idx<3?s.idx:-1;
  if(team<0||idx<0||!['human','bot','empty'].includes(s.kind))return null;
  const str=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f<>]/g,'').slice(0,n):'';
  return{team,idx,kind:s.kind,pid:s.kind==='human'&&typeof s.pid==='string'?str(s.pid,24):null,name:str(s.name,20),driver:s.kind==='empty'?'':cleanDriver(s.driver),skin:s.kind==='empty'?'':cleanSkin(s.skin)};
}
