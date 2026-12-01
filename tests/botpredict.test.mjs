/* Bot-Ballvorhersage gegen die echte Simulation: node tests/botpredict.test.mjs
   Freie Würfe (Boden, Wand, Decke) werden mit js/physics.js updateBall (120 Hz) gerechnet und mit js/bot/predict.js (60 Hz) verglichen. Außerdem: Tor-Erkennung, Ankunftstabelle. */
import assert from 'node:assert/strict';
import {DT,B,A,H,BALL_RA} from '../js/config/constants.js';
import {ball} from '../js/ball.js';
import {G} from '../js/state.js';
import {updateBall} from '../js/physics.js';
import {predictBall,pred,simulateBall,buildReach,timeFor} from '../js/bot/predict.js';
import {on} from '../js/events.js';

let tor=null;on('ballInGoal',t=>{tor=t;});
const cases=[
  ['Boden-Abprall',[10,15,-30],[12,0,18]],
  ['Wand',[A-30,10,0],[40,20,5]],
  ['Decke',[0,30,0],[5,45,10]],
  ['Rückwand-Ecke',[A-20,12,B-30],[25,8,35]],
];
for(const [name,p,v] of cases){
  ball.pos.set(...p);ball.vel.set(...v);ball.angVel.set(2,-1,3);tor=null;
  predictBall(0);
  const real=[];
  const T0=pred.last;
  for(let i=0;i<=T0*2;i++){if(i%2===0)real.push(ball.pos.clone());updateBall(DT);if(tor!==null)break;}
  let worst1=0,worst3=0;
  for(let i=0;i<real.length&&i<=pred.last;i++){
    const d=Math.hypot(pred.px[i]-real[i].x,pred.py[i]-real[i].y,pred.pz[i]-real[i].z);
    if(i<=60)worst1=Math.max(worst1,d);else worst3=Math.max(worst3,d);}
  console.log(`  ${name}: größte Abweichung bis 1 s ${worst1.toFixed(2)}, danach ${worst3.toFixed(2)} (Ball-Radius ${BALL_RA.toFixed(1)})`);
  assert.ok(worst1<1.2,name+': bis 1 s zu ungenau');
  assert.ok(worst3<8,name+': danach zu ungenau');
}
/* Boden: Ball fällt und prallt ab (Höhe nie unter Ruhehöhe) */
ball.pos.set(0,30,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);predictBall(0);
let minY=1e9,bounced=false;for(let i=1;i<=pred.last;i++){minY=Math.min(minY,pred.py[i]);if(i>2&&pred.vy[i]>0&&pred.vy[i-1]<0)bounced=true;}
assert.ok(minY>=BALL_RA-.05,'Ball unter dem Boden: '+minY);assert.ok(bounced,'kein Abprall am Boden');
/* Tor-Erkennung */
ball.pos.set(0,BALL_RA,B-60);ball.vel.set(0,0,60);ball.angVel.set(0,0,0);predictBall(0);
assert.ok(pred.goalI>0&&pred.goalTeam===0,'Tor bei +z erkannt (Blau trifft)');
ball.pos.set(0,BALL_RA,-(B-60));ball.vel.set(0,0,-60);predictBall(0);
assert.ok(pred.goalI>0&&pred.goalTeam===1,'Tor bei -z erkannt');
ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,5);predictBall(0);
assert.equal(pred.goalI,-1);
/* Ankunftstabelle: ohne Boost deutlich langsamer; Zeit wächst mit der Strecke */
buildReach(0,0,false);const t1=timeFor(60),t2=timeFor(120);
buildReach(0,100,true);const tb=timeFor(120);
console.log(`  Ankunft aus dem Stand: 60 Einheiten ${t1.toFixed(2)} s, 120 ohne Boost ${t2.toFixed(2)} s, 120 mit Boost ${tb.toFixed(2)} s`);
assert.ok(t2>t1&&tb<t2);
/* Zeit pro Rechnung */
const t0=process.hrtime.bigint();for(let i=0;i<200;i++)predictBall(0);
console.log(`  Ballvorhersage 4 s: ${(Number(process.hrtime.bigint()-t0)/1e6/200).toFixed(3)} ms pro Rechnung`);
console.log('OK');
