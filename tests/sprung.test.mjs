/* Sprung-Test ohne Browser: node tests/sprung.test.mjs
   Boden = mindestens 3 Radstrahlen (RocketSim isOnGround). Bodensprung nur dann; mit 1-2 Rädern oder nur Karosserie bleibt das Auto in der Luft-Logik (kein Bodensprung,
   Doppelsprung/Flip nach RS-Regeln: ohne Absprung unbegrenzt, nach Sprung 1,25 s ab Ende des Haltens). Bodenkontakt in den ersten 0,05 s nach dem Absprung zählt nicht (JUMP_RESET_TIME_PAD). */
import assert from 'node:assert/strict';
import {UU,DT} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import * as RL from '../js/config/rl.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU,rad=d=>d*Math.PI/180;
const fw=c=>V(0,0,1).applyQuaternion(c.q);
const X=V(1,0,0),Z=V(0,0,1);
function frisch(){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);rene.boost=0;rene.autoUpright=false;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
/* fällt gekippt (axis, deg) aus hoehe uu ohne Eingabe; canFlip wie nach einem Sturz ohne Sprung */
function fallend(axis,deg,hoehe=60){
  const c=frisch();c.onSurf=false;c.canFlip=true;c.didJump=0;c.stickCd=0;c.pos.set(0,u(hoehe),0);c.q.setFromAxisAngle(axis,rad(deg));c.vel.set(0,0,0);c.ang.set(0,0,0);return c;
}
/* Sprungtaste drücken, einen Schritt rechnen; true, wenn es ein Bodensprung war (vom Boden: jumping an, didJump 1) */
function drueckeSprung(c){const vorher=c.onSurf;c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);c.input.jumpHeld=false;return vorher&&c.jumping&&c.didJump===1;}
/* Schritte, bis f(c) nach einem Schritt zum ersten Mal gilt; -1 wenn nie */
function bis(c,f,maxS=4){for(let i=0;i<Math.round(maxS/DT);i++){P.step(DT);if(f(c))return i;}return -1;}

/* (1) Landung auf vier Rädern -> Bodensprung geht */
{const c=fallend(Z,0,120);const n=bis(c,c=>c.onSurf);assert.ok(n>=0,'gerade Landung auf den Rädern');assert.ok(c.wheels>=3,'Landung mit mindestens 3 Radstrahlen ('+c.wheels+')');
  for(let i=0;i<30;i++)P.step(DT);assert.ok(c.onSurf,'bleibt am Boden');
  assert.ok(drueckeSprung(c),'Bodensprung nach Landung auf vier Rädern');assert.ok(!c.onSurf&&c.vel.y>u(200),'springt hoch');}
{const c=frisch();assert.ok(drueckeSprung(c),'Bodensprung am Boden nach Start');}

/* (2) nur Hinterräder (Nase hoch) bzw. nur Vorderräder (Nase runter): zählt als Luft -> kein Bodensprung (Sprungtaste = Doppelsprung/Flip) */
for(const [name,deg,naseHoch] of [['Hinterräder (Nase hoch)',-30,true],['Vorderräder (Nase runter)',30,false]]){
  const c=fallend(X,deg,80);assert.ok(fw(c).y*(naseHoch?1:-1)>.3,name+': Auto richtig gekippt');
  let versucht=false;
  for(let i=0;i<Math.round(2/DT)&&!c.onSurf;i++){
    if(c.wheels>=1&&c.wheels<=2){ // Räder haben Boden, aber nur 1-2: Sprung probieren
      versucht=true;const war=c.canFlip;
      assert.ok(!drueckeSprung(c),name+': kein Bodensprung mit '+c.wheels+' Rädern');assert.ok(!c.jumping&&c.didJump===0,name+': kein Sprung-Zustand');
      assert.ok(war&&!c.canFlip,name+': stattdessen Doppelsprung/Flip (ohne Absprung abgefallen, noch verfügbar)');break;}
    P.step(DT);}
  assert.ok(versucht,name+': Zustand mit 1-2 Rädern ist aufgetreten');
}
/* mit 1-2 Rädern und verbrauchtem Flip passiert bei der Sprungtaste nichts (kein Bodensprung, kein zweiter Flip) */
{const c=fallend(X,-30,80);c.canFlip=false;let ok=false;
  for(let i=0;i<Math.round(2/DT)&&!c.onSurf;i++){if(c.wheels>=1&&c.wheels<=2){assert.ok(!drueckeSprung(c),'Hinterräder, Flip verbraucht: kein Bodensprung');assert.ok(!c.jumping,'kein Sprung gestartet');ok=true;break;}P.step(DT);}
  assert.ok(ok,'Hinterräder-Zustand erreicht');}

/* (3) nur Karosserie: Dach, Heck, Front, Seite -> kein Bodensprung (bei Dach/Seite Auto-Flip, kein jumping/didJump) */
for(const [name,axis,deg] of [['Dach',Z,180],['Heck',X,-90],['Front',X,90],['Seite',Z,90]]){
  const c=fallend(axis,deg,60);const n=bis(c,c=>c.contact>0&&!c.onSurf,2);assert.ok(n>=0,name+': Karosserie berührt den Boden');
  assert.ok(!c.onSurf,name+': keine Landung');assert.ok(!drueckeSprung(c),name+': kein Bodensprung');assert.ok(!c.jumping&&c.didJump===0,name+': kein Sprung-Zustand (kein Boden-Sprungimpuls)');
}

/* (4) Abgefahren ohne Sprung: kein Bodensprung (keine Coyote-Time), aber Doppelsprung/Flip ohne Zeitlimit */
{const c=fallend(Z,0,300);for(let i=0;i<6;i++)P.step(DT);
  assert.ok(!c.onSurf&&c.canFlip,'in der Luft, Flip verfügbar');assert.ok(!drueckeSprung(c),'Sprung kurz nach Verlassen des Bodens ist kein Bodensprung');
  assert.ok(!c.canFlip&&!c.jumping,'stattdessen Doppelsprung');}
{const c=fallend(Z,0,1800);for(let i=0;i<Math.round(2/DT);i++)P.step(DT); // 2 s fallen, mehr als das 1,25-s-Fenster
  assert.ok(!c.onSurf,'noch in der Luft nach 2 s');assert.ok(c.canFlip,'ohne Absprung läuft das Flip-Fenster nicht ab');
  c.input.pitch=1;const v0=c.vel.clone();drueckeSprung(c);assert.ok(c.hasFlipped,'Flip nach 2 s Fall ohne Absprung');assert.ok(c.vel.distanceTo(v0)>u(100),'Flip-Impuls');}

/* (5) Nach einem Sprung gilt das Fenster 1,25 s ab Ende des Haltens */
for(const [t,erwartet] of [[1.2,true],[1.3,false]]){
  const c=frisch();c.pos.y=u(1200);c.onSurf=false;c.canFlip=true;c.jumping=false;c.didJump=1;c.jumpT=.2;c.airT=t;c.stickCd=0;
  c.input.pitch=1;c.input.jumpPressed=true;P.step(DT);
  assert.equal(c.hasFlipped,erwartet,`Flip ${t} s nach dem Absprung ${erwartet?'möglich':'nicht mehr möglich'}`);
}
{const c=frisch();c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);for(let i=0;i<Math.round(.12/DT);i++)P.step(DT);c.input.jumpHeld=false;
  for(let i=0;i<Math.round(.3/DT);i++)P.step(DT);c.input.pitch=1;c.input.jumpPressed=true;P.step(DT);assert.ok(c.hasFlipped,'echter Sprung, Flip 0,4 s später');}

/* (6) Reset-Pad: Bodenkontakt in den ersten JUMP_MIN_TIME + PAD = 0,05 s nach dem Absprung landet nicht, danach schon */
assert.ok(Math.abs(H.JUMP_RESET_T-.05)<1e-9,'Reset-Zeit 0,05 s');
for(const [jt,at,landet] of [[.025,.01,false],[.025,.03,true]]){
  const c=fallend(Z,0,17);c.jumping=false;c.didJump=1;c.jumpT=jt;c.airT=at;c.vel.set(0,-u(50),0);P.step(DT);
  assert.equal(c.onSurf,landet,`Kontakt ${(jt+at).toFixed(3)} s nach Absprung: ${landet?'Landung':'keine Landung'}`);
}

/* (7) Strahllänge nach RS: Ruhelänge + Radius - SUSPENSION_SUBTRACTION (2,5 uu) */
{const r=RL.CAR_WHEEL_RAYS;assert.ok(Math.abs(r[0][2]-(38.755+12.5-2.5))<1e-9&&Math.abs(r[2][2]-(37.055+15-2.5))<1e-9,'Strahllängen');}

/* (8) Landung nur mit mindestens 3 Rädern: aus vielen Schräglagen fallen; beim ersten Bodenkontakt-Landen gilt c.wheels >= 3 */
for(const [axis,deg] of [[X,-10],[X,-25],[X,-40],[X,-55],[X,15],[X,35],[X,50],[Z,15],[Z,30],[Z,45],[Z,-30]]){
  const c=fallend(axis,deg,70);let gelandet=false;
  for(let i=0;i<Math.round(3/DT)&&!gelandet;i++){const war=c.onSurf;P.step(DT);if(c.onSurf&&!war){gelandet=true;assert.ok(c.wheels>=3,`${deg}° um ${axis.x?'Nick':'Roll'}: gelandet mit ${c.wheels} Rädern`);}}
  assert.ok(gelandet,`${deg}° um ${axis.x?'Nick':'Roll'}: landet schließlich`);
}
console.log('OK');
