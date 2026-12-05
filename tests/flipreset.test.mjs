/* Radstrahlen gegen den Ball, Flip-Reset (Modell rs4) ohne Browser: node tests/flipreset.test.mjs
   RS-Bedingung (Car.cpp Car::_PostTickUpdate: isOnGround = numWheelsInContact >= 3, Zeile ~118; Car::_UpdateDoubleJumpOrFlip: bei isOnGround werden hasDoubleJumped, hasFlipped,
   airTime, flipTime zurückgesetzt; Car::_UpdateJump: Sprung nur bei isOnGround): gezählt wird jeder Radstrahl mit Treffer, gleich ob Arena oder Ball.
   Rad-Ball-Kräfte wirken nur auf das Auto (btVehicleRL.cpp applyImpulse nur am Chassis), den Ball stößt allein die Hitbox (physics.js carBall).
   Der Ball wird hier jeden Tick festgehalten (schwebt in 1200 uu Höhe, damit die Arena nicht mitspielt).
   RS-Gegenprobe (tools/rsvergleich/rs_main.cpp, Szenario-Zeilen `ball x y z` und `hasflipped 1`, Ausgabe BALLTICK auf stderr): 4 Räder am Ball -> hasFlipped=0, onGround=1; 2 Räder -> hasFlipped bleibt 1.
   Geprüft: 4 Räder voran auf den Ball -> Reset und neuer Sprung/Flip; nur Hitbox (Dach) oder 1-2 Räder -> kein Reset; Abfedern ohne Durchfallen; Determinismus. */
import assert from 'node:assert/strict';
import {UU,DT,CARH,R} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU,uu=x=>x/UU;
H.MODEL='rs4';
const HOVER=u(1200);
function frisch(dx,dy,dz,vy,flipUsed=true){
  G.ballActive=true;G.kickoff=false;G.state='play';for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);const c=rene;c.boost=0;
  Object.assign(c.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  c.pos.set(dx,HOVER+(dy>=0?R+CARH+dy:-R-CARH+dy),dz);c.vel.set(0,vy,0);c.hasFlipped=flipUsed;c.canFlip=!flipUsed;c.airT=1;c.didJump=1;c.onSurf=false;c.wheels=0;
  return c;
}
const tick=()=>{ball.vel.set(0,0,0);ball.angVel.set(0,0,0);ball.pos.set(0,HOVER,0);P.step(DT);};
/* n Ticks; liefert Höchstzahl Räder (gesamt/am Ball), tiefste Höhe, Zeitpunkt des ersten Resets (hasFlipped aus), größten Ballstoß */
function lauf(c,n){
  const st={maxW:0,maxB:0,minY:1e9,reset:-1,hit:0};
  for(let i=0;i<n;i++){
    tick();
    st.maxW=Math.max(st.maxW,c.wheels);st.maxB=Math.max(st.maxB,c.ballWheels);st.minY=Math.min(st.minY,c.pos.y);
    assert.equal(c.onSurf,c.wheels>=3,'onSurf genau ab 3 Rädern (Tick '+i+')');
    if(c.wheels>=3&&st.reset<0){st.reset=i;assert.ok(!c.hasFlipped&&c.canFlip,'Reset bei 3+ Rädern');}
    if(c.wheels<3&&st.reset<0)assert.ok(c.hasFlipped&&!c.canFlip,'ohne 3 Räder bleibt der Flip verbraucht (Tick '+i+')');
  }
  return st;
}

/* (1) vier Räder voran auf den schwebenden Ball: Reset, danach Sprung und Flip wieder möglich */
{const c=frisch(0,u(60),0,-u(300));const st=lauf(c,200);
  assert.ok(st.maxB>=3,'mindestens 3 Radstrahlen treffen den Ball ('+st.maxB+')');assert.ok(st.reset>=0,'Reset ausgelöst');
  assert.ok(c.wheels>=3&&c.ballWheels>=3,'liegt auf dem Ball');assert.ok(!c.hasFlipped&&c.canFlip,'Flip frei');
  c.input.jumpHeld=true;c.input.jumpPressed=true;tick();c.input.jumpPressed=false;
  assert.ok(c.jumping&&c.vel.y>0,'Sprung vom Ball');
  c.input.jumpHeld=false;for(let i=0;i<12;i++)tick();
  assert.ok(c.wheels<3,'in der Luft');
  c.input.jumpHeld=true;c.input.jumpPressed=true;c.input.pitch=-1;tick();c.input.jumpPressed=false;
  assert.ok(c.hasFlipped&&c.isFlip,'neuer Flip nach dem Reset');}

/* (2) nur die Hitbox berührt den Ball (Dach von unten): Ball wird gestoßen, aber kein Rad trifft ihn, kein Reset */
{const c=frisch(0,-u(200),0,u(300));let hit=0,w=0;
  for(let i=0;i<100;i++){ball.vel.set(0,0,0);ball.angVel.set(0,0,0);ball.pos.set(0,HOVER,0);P.step(DT);hit=Math.max(hit,ball.vel.length());w=Math.max(w,c.wheels);}
  assert.ok(hit>0,'Hitbox stößt den Ball');assert.equal(w,0,'kein Rad hat Kontakt');assert.ok(c.hasFlipped&&!c.canFlip,'kein Reset');}

/* (3) nur 1-2 Räder am Ball (Ball vor der Vorderachse): kein Reset, solange nicht 3 Räder treffen */
{const c=frisch(0,u(60),u(100),-u(300));const st=lauf(c,300);
  assert.ok(st.maxB>=1&&st.maxB<=2,'1-2 Räder am Ball ('+st.maxB+')');assert.ok(st.maxW<3&&st.reset<0,'kein Reset');assert.ok(c.hasFlipped);}

/* (4) Abfedern: schnell auf den Ball, die Feder fängt ab (kein Durchfallen, bleibt oben, kommt zur Ruhe) */
{const c=frisch(0,u(300),0,-u(1000));const st=lauf(c,300);
  assert.ok(st.minY>HOVER+u(60),'fällt nicht durch den Ball: '+uu(st.minY-HOVER));
  assert.ok(c.pos.y>HOVER+u(60)&&c.ballWheels>=3,'bleibt auf dem Ball');assert.ok(c.vel.length()<u(20),'kommt zur Ruhe ('+uu(c.vel.length())+' uu/s)');}

/* (5) Determinismus: zwei Läufe bitgleich */
{const f=()=>{const c=frisch(u(10),u(80),u(15),-u(400));c.input.steer=.3;c.input.throttle=1;lauf(c,150);return [c.pos.x,c.pos.y,c.pos.z,c.vel.x,c.vel.y,c.vel.z,c.q.x,c.q.y,c.q.z,c.q.w,c.ang.x,c.ang.y,c.ang.z];};
  assert.deepEqual(f(),f(),'Läufe bitgleich');}
console.log('flipreset.test.mjs OK');
