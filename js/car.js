import * as THREE from '../vendor/three/three.module.js';
import {V} from './util.js';
import {neuerEmote} from './emotes.js';

/* Auto-Zustand (ohne Grafik; ang = Winkelgeschwindigkeit in Welt-Koordinaten (rad/s); jumping/jumpT = Sprung-Halten läuft / Dauer; airT = Zeit seit Ende des Haltens (Flip-Fenster);
   canFlip = Doppelsprung/Flip noch frei; hasFlipped/flipT/flipTx/flipTz = Flip läuft (Zeit seit Start, lokales Drehmoment Nick/Roll); hb = Powerslide-Wert 0..1; sup/superT = Supersonic;
   boostT = Dauer des laufenden Boosts; bumpCd/bumpWho = Rempler-Pause; yawW = Gierrate am Boden; steerA = Lenkwinkel des Vortick; eF/brk/isFlip/cNx-cNz/wl0-3/wg0-3/wp0-3/ws0-3 = Vier-Rad-Modell (vehicle.js: Gas/Bremse, Haftung, Nachschub, Federweg je Rad, Kontaktnormale des Körpers, Flip läuft); sprH/sprV/sprP/sprPw/sprR/sprRw = Federung am Boden (Einfederung, Nick, Roll mit Tempo, physics.js); das Modell kommt aus carmodel.js und wird in c.model gesetzt; driver = Fahrer-id aus config/drivers.js.
   Zu einem Platz (Slot) gehören: idx = Platz im Team, pid = Spieler-id (Mensch) oder null (Bot), isBot, name, skin; ai.role/backK/fetch = Rolle der Bot-KI (bot.js).
   Alle Eingaben stehen in c.input (Bot: KI, lokaler Mensch: pollInput, später Menschen übers Netz); step() liest nur daraus. */
export function makeState(team,model,driver){return{team,model,driver,pos:V(),vel:V(),q:new THREE.Quaternion(),vq:new THREE.Quaternion(),n:V(0,1,0),ang:V(),onSurf:true,stickCd:0,boost:33,jumping:false,jumpT:0,airT:0,canFlip:false,hasFlipped:false,flipT:0,flipTx:0,flipTz:0,hb:0,boostT:0,sprH:0,sprV:0,sprP:0,sprPw:0,sprR:0,sprRw:0,sup:false,superT:0,yawW:0,steerA:0,eF:0,brk:0,isFlip:false,cNx:0,cNy:1,cNz:0,wl0:0,wl1:0,wl2:0,wl3:0,wg0:0,wg1:0,wg2:0,wg3:0,wp0:0,wp1:0,wp2:0,wp3:0,ws0:0,ws1:0,ws2:0,ws3:0,bumpCd:0,bumpWho:null,hitCd:0,fs:0,spin:0,emote:neuerEmote(),dead:0,deathPos:V(),boosting:false,smokeT:0,
  input:{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false},
  ai:{t:0,tgt:V(),boost:false,js:0,jt:0,stuck:0,rev:0,dodgeOk:true,dodgeCd:0,role:'attack',backK:0,fetch:false},touches:0,goals:0,demos:0,idx:0,pid:null,isBot:false,name:'',skin:'standard'};}
/* Feste Objekte für Kompatibilität: rene = das Auto des lokalen Spielers (carmodel.js setLook, Garage), julius = Gegner im Menü-Hintergrund.
   cars ist die Liste aller Autos im Spiel und wird an Ort und Stelle geändert (setupCars / menuCars), nie ersetzt. */
export const rene=makeState(0,null,'rene');
export const julius=makeState(1,null,'julius');
rene.pid='local';julius.isBot=true;rene.name='René';julius.name='Sigma-Bot';
export const cars=[rene,julius];
let localPid='local';
export const getLocalPid=()=>localPid;
/* Das Auto, dem Kamera, HUD, Eingabe und Töne folgen */
export const localCar=()=>cars.find(c=>c.pid!=null&&c.pid===localPid)||cars[0]||rene;
/* Autos aus der Slot-Liste (teams.js buildRoster) bauen: ein Auto je Slot mit kind 'human' oder 'bot'. makeModel(auto, slot) liefert das Modell (null = vorhandenes behalten, z. B. im Test ohne Grafik).
   Das Auto des lokalen Spielers (pid === pid) ist immer das feste Objekt rene. Rückgabe: cars */
export function setupCars(slots,pid,makeModel){
  localPid=pid;cars.length=0;
  for(const s of slots){
    if(s.kind==='empty')continue;
    const local=s.kind==='human'&&s.pid===pid;
    const c=local?Object.assign(rene,makeState(s.team,rene.model,s.driver)):makeState(s.team,null,s.driver);
    Object.assign(c,{idx:s.idx,pid:s.kind==='human'?s.pid:null,isBot:s.kind==='bot',name:s.name,skin:s.skin||'standard'});
    if(makeModel)c.model=makeModel(c,s)||c.model;
    cars.push(c);
  }
  return cars;
}
/* Menü-Hintergrund: rene (Spieler, wird vom Bot gefahren) gegen julius */
export function menuCars(nameR,driverR,nameJ,driverJ){
  localPid='local';cars.length=0;
  Object.assign(rene,makeState(0,rene.model,driverR),{pid:'local',isBot:true,name:nameR});
  Object.assign(julius,makeState(1,julius.model,driverJ),{pid:null,isBot:true,name:nameJ,idx:0});
  cars.push(rene,julius);return cars;
}
