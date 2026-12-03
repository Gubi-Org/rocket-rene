/* Kippen über die Kante ohne Browser: node tests/kante.test.mjs
   Das Auto ist ein Starrkörper (RocketSim): Die Hitbox-Unterseite liegt über dem Schwerpunkt, darum liegt es auf Seite/Nase/Heck nicht stabil, sondern kippt von selbst auf die Räder;
   auf dem Dach liegt es stabil. Geprüft: (a) Seite -> Räder, (b) Nase/Heck schräg -> Räder, (c) Dach bleibt ruhig liegen, (d) 45°-Kanten fallen eindeutig,
   (e) AutoRoll mit Gas richtet auf (Vorzeichen), (f) Flips (Auswahl aus der Messung "Nach Flip auf einer Kante festrutschen"). */
import assert from 'node:assert/strict';
import {UU,DT} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU,up=c=>V(0,1,0).applyQuaternion(c.q),fw=c=>V(0,0,1).applyQuaternion(c.q);
const X=V(1,0,0),Z=V(0,0,1),rad=d=>d*Math.PI/180;
function frisch(speed=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,-u(3000),0);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  rene.vel.copy(fw(rene)).multiplyScalar(u(speed));return rene;
}
/* Auto liegt um winkel (Achse) gekippt knapp über dem Boden (60 uu Ursprungshöhe) und fällt ohne Eingabe */
function gekippt(axis,deg,gas=0){
  const c=frisch();c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.set(0,u(60),0);c.q.setFromAxisAngle(axis,rad(deg));c.vel.set(0,0,0);c.ang.set(0,0,0);c.input.throttle=gas;return c;
}
/* Zeit bis auf den Rädern (onSurf, oben.y > 0,9); Infinity, wenn bis max s nicht */
function bisRaeder(c,max=4){for(let i=0;i<Math.round(max/DT);i++){P.step(DT);if(c.onSurf&&up(c).y>.9)return i*DT;}return Infinity;}

/* (a) Auto liegt ruhig auf der Seite (rechts und links) -> ohne Eingabe in < 2 s auf den Rädern (Landung erst mit 3 Radstrahlen wie RS, keine 60°-Abkürzung mehr; vorher 1,5 s) */
for(const deg of [90,-90]){const c=gekippt(Z,deg),t=bisRaeder(c);assert.ok(t<2,`Seite ${deg}°: auf den Rädern nach ${t.toFixed(2)} s`);}
/* (b) auf der Nase / dem Heck schräg abgelegt (75° nach vorn bzw. hinten gekippt) -> auf die Räder */
for(const deg of [75,-75,90,-90]){const c=gekippt(X,deg),t=bisRaeder(c,3);assert.ok(t<2,`Nick ${deg}°: auf den Rädern nach ${t.toFixed(2)} s`);}
/* (c) Dach: bleibt ohne Eingabe liegen, kein Zittern */
{const c=gekippt(Z,180);let maxW=0;for(let i=0;i<Math.round(4/DT);i++){P.step(DT);if(i*DT>1)maxW=Math.max(maxW,c.ang.length());}
  assert.ok(!c.onSurf&&up(c).y<-.95,`Dach bleibt liegen (oben.y ${up(c).y.toFixed(2)})`);assert.ok(maxW<.2,`Dach: nach 1 s |ang| höchstens ${maxW.toFixed(3)} rad/s`);}
/* (d) Auf einer Kante (45° zwischen Seite und Dach bzw. Seite und Räder) gibt es kein Balancieren: nach 3 s eindeutig Räder oder Dach, in Ruhe */
for(const [axis,deg] of [[Z,135],[Z,-135],[Z,45.5],[X,135],[X,-135]]){
  const c=gekippt(axis,deg);for(let i=0;i<Math.round(3/DT);i++)P.step(DT);const y=up(c).y;
  assert.ok(Math.abs(y)>.8,`Kante ${deg}°: eindeutig Räder oder Dach (oben.y ${y.toFixed(2)})`);assert.ok(c.ang.length()<.3,`Kante ${deg}°: in Ruhe (${c.ang.length().toFixed(2)})`);
}
/* (e) AutoRoll: mit Gas dreht sich ein 75°/90° gekipptes Auto schneller zur Fläche als ohne und nie weiter weg (Roll- und Nickachse) */
for(const [axis,deg] of [[Z,75],[Z,90],[Z,-90],[X,75],[X,90],[X,-90]]){
  const a=gekippt(axis,deg,0),b=gekippt(axis,deg,1),ta=bisRaeder(a,3),tb=bisRaeder(b,3);
  assert.ok(tb<ta,`AutoRoll ${deg}° um ${axis.x?'Nick':'Roll'}: mit Gas schneller auf den Rädern (${tb.toFixed(2)} s gegen ${ta.toFixed(2)} s)`);
  const c=gekippt(axis,deg,1);let maxTilt=0;for(let i=0;i<Math.round(.5/DT);i++){P.step(DT);maxTilt=Math.max(maxTilt,Math.acos(Math.min(1,Math.max(-1,up(c).y))));}
  assert.ok(maxTilt<=rad(Math.abs(deg))+.05,`AutoRoll ${deg}°: kippt nicht weiter weg (${(maxTilt*180/Math.PI).toFixed(0)}°)`);
}
/* (f) Flips: fahren mit Tempo, springen, nach d s Flip, danach Eingabe halten. Ohne Hilfe (kein automatisches Aufrichten): höchstens 2,0 s Körperkontakt ohne Räder, nach 3 s Räder oder Dach, in Ruhe; Variante mit Auto-Flip-Sprung bei Dachlage: landet auf den Rädern */
function lauf(speed,h,d,pitch,steer,after,flipHelp){
  const c=frisch(speed);const I=c.input;let t=0,tFlip=null,kontakt=0,landT=null,tJump=0;
  I.jumpPressed=true;I.jumpHeld=true;
  for(let i=0;i<Math.round(8/DT);i++){
    if(t>=h)I.jumpHeld=false;
    if(tFlip===null&&t>=d){Object.assign(I,{pitch,steer,jumpPressed:true});tFlip=t;}else if(tFlip!==null&&t>tFlip+DT*1.5)Object.assign(I,after);
    if(flipHelp&&tFlip!==null&&!c.onSurf&&c.contact>0&&t>tFlip+.3&&t>tJump){I.jumpPressed=true;tJump=t+.5;}   // Spieler springt bei Dachlage (Auto-Flip)
    const wasOn=c.onSurf;P.step(DT);t+=DT;
    if(tFlip!==null&&!c.onSurf&&c.contact>0)kontakt+=DT;
    if(tFlip!==null&&t>tFlip+.05&&c.onSurf&&!wasOn&&landT===null)landT=t-tFlip;
    if(!flipHelp&&tFlip!==null&&t>=tFlip+3)break;
    if(flipHelp&&c.onSurf&&up(c).y>.9&&tFlip!==null&&t>tFlip+.5&&t>tJump+.3)break;
  }
  return {landT,kontakt,y:up(c).dot(c.n),w:c.ang.length(),c};
}
const AFTER={los:{pitch:0,steer:0,throttle:0},gas:{pitch:0,steer:0,throttle:1},W:{pitch:1,steer:0,throttle:1}};
for(const [speed,h,d,pitch,steer,after] of [[0,.2,.3,1,0,'los'],[800,.2,.3,1,0,'gas'],[1400,.05,.6,0,1,'los'],[2000,.2,.3,0,1,'W'],[800,.05,.3,1,.7,'gas'],[1400,.2,.15,-1,0,'gas']]){
  const name=`Flip ${speed} uu/s h${h} d${d} n${pitch} l${steer} ${after}`;
  const q=lauf(speed,h,d,pitch,steer,AFTER[after],false);assert.ok(Math.abs(q.y)>.8,`${name}: nach 3 s Räder oder Dach (${q.y.toFixed(2)})`);
  assert.ok(q.kontakt<=2,`${name}: Körperkontakt ${q.kontakt.toFixed(2)} s`);
  const r=lauf(speed,h,d,pitch,steer,AFTER[after],true);assert.ok(r.y>.9&&r.c.onSurf,`${name}: mit Sprung bei Dachlage wieder auf den Rädern (${r.y.toFixed(2)})`);
}
console.log('OK');
