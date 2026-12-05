/* Bots richten sich selbst auf (ohne automatisches Aufrichten der Physik): node tests/botaufrichten.test.mjs
   Ein Bot startet auf dem Dach, schräg auf dem Dach, auf der Seite, auf der Nase und auf dem Heck (am Boden, ohne Ball in der Nähe) und muss innerhalb von 3 s wieder auf den Rädern stehen (danach darf er losfahren/springen).
   Dachlage: Sprung = Auto-Flip (RS), sonst Luftsteuerung/AutoRoll mit Körperkontakt. */
import assert from 'node:assert/strict';
import {DT,UU} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {bot,updateRoles} from '../js/bot.js';
import {buildRoster} from '../js/teams.js';
import {V} from '../js/util.js';
import {seedRand} from './botlib.mjs';   // setzt H.MODEL='rs4': die Bot-Tests laufen mit dem Vier-Rad-Modell
initPadData(()=>({position:V()}));
const up=c=>V(0,1,0).applyQuaternion(c.q);
const LAGEN=[['Dach',V(0,0,1),Math.PI],['Dach schräg',V(0,0,1),2.95],['Seite rechts',V(0,0,1),Math.PI/2],['Seite links',V(0,0,1),-Math.PI/2],['Nase',V(1,0,0),1.3],['Heck',V(1,0,0),-1.3],['schräg 135°',V(0,0,1),2.35]];
for(const level of ['leicht','normal','profi'])for(const [name,axis,w] of LAGEN){
  const slots=buildRoster({mode:'1v1',matchLen:120,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars)c.model=null;Math.random=seedRand(3);
  G.state='play';G.score=[0,0];G.ballActive=true;G.kickoff=false;G.lastBy=[null,null];ball.pos.set(0,5,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);for(const p of pads)p.t=1e9;
  const c=cars[0],o=cars[1];P.place(o,100,100);o.dead=1e9;
  P.place(c,0,-3000*UU,0);c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.set(0,60*UU,-2500*UU);c.q.setFromAxisAngle(axis,w);c.vel.set(0,0,0);c.ang.set(0,0,0);
  let t=0,auf=null;
  for(let i=0;i<Math.round(3/DT);i++){if(i%2===0){updateRoles(cars,2*DT);bot(c,2*DT,level);}P.step(DT);t+=DT;if(auf===null&&c.onSurf&&up(c).y>.9)auf=t;}
  assert.ok(auf!==null,`Bot (${level}) aus Lage "${name}": innerhalb von 3 s auf den Rädern (oben.y ${up(c).y.toFixed(2)}, onSurf ${c.onSurf})`);
  console.log(`${level} ${name}: auf den Rädern nach ${auf.toFixed(2)} s`);
}
console.log('OK');
