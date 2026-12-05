/* Entscheidungen der Bot-KI in festen Lagen (ohne Grafik): node tests/botentscheid.test.mjs
   1) Ball liegt vor dem Bot in der eigenen Hälfte: er schießt ihn nach vorn, kein Eigentor
   2) Ball rollt auf das eigene Tor zu: der Bot verteidigt (Tor fällt nicht)
   3) Teamarbeit 3v3: nicht alle drei beim Ball, die Rolle "Angreifer" wechselt
   4) Ohne updateRoles (nur bot()) läuft die KI weiter, und Zufall kommt nur aus Math.random (gesetzt = gleicher Ablauf) */
import assert from 'node:assert/strict';
import {DT,R,B} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,place,kickoffPlace} from '../js/physics.js';
import {bot,updateRoles} from '../js/bot.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {buildRoster} from '../js/teams.js';
import {seedRand} from './botlib.mjs';   // setzt H.MODEL='rs4': die Bot-Tests laufen mit dem Vier-Rad-Modell

initPadData(()=>({position:V()}));
let goals=[0,0];on('ballInGoal',t=>{goals[t]++;});
function aufbau(mode,seed){
  const slots=buildRoster({mode,matchLen:60,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars){c.model=null;c.dead=0;c.ai.t=0;}
  Math.random=seedRand(seed);G.state='play';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;G.kickoff=false;G.lastBy=[null,null];goals=[0,0];
  for(const p of pads)p.t=0;
}
/* Ein Auto steht ruhig am Rand (Gegner, ohne KI) */
const parken=c=>{place(c,c.team?120:-120,c.team?-120:120,0);c.input.throttle=0;c.input.steer=0;};
function lauf(sek,levels,idle){
  let acc=0;const n=Math.round(sek*60);
  for(let f=0;f<n;f++){
    updateRoles(cars,1/60);for(const c of cars)if(!idle.includes(c))bot(c,1/60,levels[c.team]);
    acc+=1/60;while(acc>=DT){step(DT);acc-=DT;}
  }
}
/* 1) Schuss aus der eigenen Hälfte */
let ok1=0;
for(let k=0;k<6;k++){
  aufbau('1v1',10+k);const me=cars[0],opp=cars[1];parken(opp);
  place(me,(k-3)*14,-110,0);ball.pos.set((k%3-1)*18,R,-60);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);
  lauf(9,['profi','profi'],[opp]);
  assert.equal(goals[1],0,'Eigentor in Lage 1 (Variante '+k+')');
  if(goals[0]>0||ball.pos.z>-40)ok1++;
}
console.log('  Lage 1: Ball nach vorn gebracht in',ok1,'von 6');
assert.ok(ok1>=5,'Bot bringt den Ball zu selten nach vorn: '+ok1);
/* 2) Verteidigen: Ball rollt von der Mitte auf das Blaue Tor (bei -z) zu, Gegner parkt */
let ok2=0;
for(let k=0;k<6;k++){
  aufbau('1v1',30+k);const me=cars[0],opp=cars[1];parken(opp);
  place(me,(k-3)*10,-30,0);ball.pos.set((k-2.5)*12,R,20);ball.vel.set((2.5-k)*1.2,0,-28);ball.angVel.set(0,0,0);
  lauf(9,['profi','profi'],[opp]);
  if(goals[0]===0&&goals[1]===0)ok2++;else if(goals[1]===0)ok2++; // Blau trifft nach dem Klären ins andere Tor: auch gut
}
console.log('  Lage 2: Tor verhindert in',ok2,'von 6');
assert.ok(ok2>=5,'Bot verteidigt zu selten: '+ok2);
/* 2b) Ball liegt zwischen Bot und eigenem Tor (Bot muss herumfahren, nicht durch den Ball): kein Eigentor */
for(const lvl of ['normal','profi'])for(let k=0;k<8;k++){
  aufbau('1v1',50+k);const me=cars[0],opp=cars[1];parken(opp);
  place(me,(k%4-1.5)*10,-60+(k>>2)*10,Math.PI*(k%2)); // Blau verteidigt bei -z; Blick zum Gegnertor oder zum eigenen Tor
  ball.pos.set((k%3-1)*8,R,-112);ball.vel.set(0,0,-(k%3)*2);ball.angVel.set(0,0,0);
  lauf(8,[lvl,lvl],[opp]);
  assert.equal(goals[1],0,`Eigentor mit Ball zwischen Bot und eigenem Tor (${lvl}, Variante ${k})`);
}
console.log('  Lage 2b: kein Eigentor (16 Varianten)');
/* 3) Teamarbeit 3v3 */
{
  aufbau('3v3',77);const attackers=new Set();let allNear=0,n=0;
  const idle=[];let acc=0;
  for(let f=0;f<60*60;f++){
    updateRoles(cars,1/60);for(const c of cars)bot(c,1/60,'normal');
    acc+=1/60;while(acc>=DT){step(DT);acc-=DT;}
    if(f%30===0){
      const a=cars.filter(c=>c.team===0&&c.ai.role==='attack');assert.equal(a.length,1,'genau ein Angreifer pro Team');attackers.add(a[0].idx);
      const b=cars.filter(c=>c.team===0);n++;if(b.every(c=>Math.hypot(c.pos.x-ball.pos.x,c.pos.z-ball.pos.z)<35))allNear++;
    }
  }
  console.log(`  Teamarbeit 3v3: alle drei am Ball in ${(100*allNear/n).toFixed(0)} % der Zeit, ${attackers.size} verschiedene Angreifer`);
  assert.ok(allNear/n<.2,'alle Bots fahren zum Ball');assert.ok(attackers.size>=2,'Rollen wechseln nie');
}
/* 4) Gleicher Startwert = gleicher Ablauf; bot() ohne updateRoles läuft auch */
function spur(seed){aufbau('1v1',seed);ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.kickoff=true;kickoffPlace(cars,seedRand(seed+1));lauf(20,['normal','normal'],[]);return [ball.pos.x,ball.pos.z,cars[0].pos.x,cars[1].pos.z].map(v=>v.toFixed(3)).join(',');}
assert.equal(spur(5),spur(5),'KI nicht reproduzierbar bei gleichem Zufalls-Startwert');
{aufbau('1v1',9);for(let f=0;f<300;f++){for(const c of cars)bot(c,1/60,'leicht');step(DT);step(DT);}assert.ok(Number.isFinite(cars[0].pos.x));}
console.log('OK');
