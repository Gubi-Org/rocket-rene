/* Fahrgefühl-Test ohne Browser: node tests/handling.test.mjs
   Verhalten, das nicht aus einer einzelnen Formel folgt: Sprünge/Flips im Ablauf, hohe Bildrate (Sprung-Flanke geht nicht verloren), Abfallen ohne Sprung,
   Wand/Decke halten (Sticky-Kraft), Flip-Cancel, Flip-Totzone. Die Zahlenwerte der RL-Formeln (Beschleunigung, Sprunghöhe, Flip-Impulse, Lenken, Luftsteuerung)
   prüft tests/auto.test.mjs gegen die Konstanten. Hier stehen nur Grenzen, die sich aus dem Verhalten ergeben. */
import assert from 'node:assert/strict';
import {A,CARH,R,DT,UU} from '../js/config/constants.js';
import {H} from '../js/config/handling.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));

/* Auto frei auf der Mitte der Arena, Ball und Gegner stören nicht */
function frisch(z=-50){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,R,70);ball.vel.set(0,0,0);
  P.place(julius,40,60);julius.dead=1e9;
  P.place(rene,0,z,0);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
const fmt=o=>JSON.stringify(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Math.round(v*1000)/1000])));

/* 1) Sprunghöhe: kurzer Tap deutlich niedriger als Halten (0,2 s) */
function sprung(halten){
  const c=frisch();let max=0,t=0;c.input.jumpPressed=true;
  for(let i=0;i<600;i++){c.input.jumpHeld=halten?t<.25:false;P.step(DT);t+=DT;max=Math.max(max,c.pos.y-CARH);if(i>5&&c.onSurf)break;}
  return {hoehe:max/UU,dauer:t};
}
const tap=sprung(false),halten=sprung(true);
console.log('Sprung Tap (uu)',fmt(tap),' Halten',fmt(halten));
assert.ok(tap.hoehe<halten.hoehe*.45,'Tap muss deutlich niedriger sein als Halten');
assert.ok(tap.dauer<halten.dauer);

/* 2) Flug eines Bodenflips: Tempo 1000 uu/s geradeaus, Sprung, nach tFlip s Flip. Vorwärts-Flip trägt weiter als kein Flip, rückwärts weniger */
function flug({halten,tFlip,pitch=1,steer=0,tempo=1000,flip=true}){
  const c=frisch(-60);c.vel.set(0,0,tempo*UU);c.input.throttle=1;
  let t=0,z0=c.pos.z,x0=c.pos.x,did=false;c.input.jumpPressed=true;
  for(let i=0;i<1200;i++){
    c.input.jumpHeld=t<halten;
    if(flip&&!did&&t>=tFlip){c.input.jumpPressed=true;c.input.pitch=pitch;c.input.steer=steer;did=true;}
    else if(did&&t>tFlip+.05){c.input.pitch=0;c.input.steer=0;}
    P.step(DT);t+=DT;if(i>5&&c.onSurf)break;
  }
  return {dauer:t,weite:Math.hypot(c.pos.z-z0,c.pos.x-x0)/UU};
}
const f0=flug({halten:.2,tFlip:.25,flip:false}),fv=flug({halten:.2,tFlip:.25}),fr=flug({halten:.2,tFlip:.25,pitch:-1}),fs=flug({halten:.2,tFlip:.25,pitch:0,steer:1});
console.log('Halte-Sprung ohne Flip',fmt(f0),'\nVorwärts-Flip',fmt(fv),'\nRückwärts-Flip',fmt(fr),'\nSeit-Flip',fmt(fs));
assert.ok(fv.weite>f0.weite,'Vorwärts-Flip trägt weiter als ohne Flip');
assert.ok(fr.weite<f0.weite,'Rückwärts-Flip bremst');
assert.ok(fs.weite>0&&Math.abs(fs.weite-f0.weite)>0,'Seit-Flip wirkt');

/* 3) Hohe Bildrate: Sprungdruck in einem Frame ohne Physikschritt darf nicht verloren gehen (240 Hz) */
{
  const c=frisch();let n=0;
  P.resetSimClock();
  c.input.jumpPressed=true;        // Druck in einem Frame ohne Physikschritt
  n=P.simulate(1/240);             // 1/240 s < 1/120 s: kein Schritt
  assert.equal(n,0,'Testaufbau: dieser Frame darf keinen Schritt haben');
  assert.equal(c.input.jumpPressed,true,'Flanke darf ohne Schritt nicht gelöscht werden');
  n=P.simulate(1/240);             // jetzt ein Schritt
  assert.equal(n,1);assert.equal(c.onSurf,false,'Sprung muss im nächsten Schritt passieren');
  assert.equal(c.input.jumpPressed,false,'Flanke wird vom Schritt verbraucht');
  /* kein doppelter Sprung: ohne neue Flanke kein Flip */
  for(let i=0;i<20;i++)P.simulate(1/240);
  assert.ok(c.canFlip&&!c.hasFlipped,'ohne neuen Druck kein Flip');
}

/* 4) Abfallen ohne Sprung: danach ist ein Flip möglich */
{
  const c=frisch();
  c.canFlip=false;c.airT=5;c.pos.y=8;c.vel.set(0,0,12);c.n.set(1,0,0);   // „Kante“: Boden unter dem Auto hat eine andere Normale und ist weit weg
  P.step(DT);
  assert.equal(c.onSurf,false);assert.ok(c.canFlip,'canFlip nach Abfallen');assert.ok(c.airT<.05,'airT zurückgesetzt');
  c.input.jumpPressed=true;c.input.pitch=1;P.step(DT);
  assert.ok(c.hasFlipped,'Flip nach Abfallen muss gehen');
}

/* 5) Wand (Sticky-Kraft): mit Gas bleibt man dran, auch bei Tempo 0; ohne Gas fällt man unter 25 uu/s, darüber hält das Tempo; Decke hält nicht */
function wand(gas,tempoUU,n=V(-1,0,0),y=15){
  const c=frisch();
  c.pos.copy(n).multiplyScalar(-1);c.pos.set(n.x?(n.x<0?A-CARH:-A+CARH):0,y,0);c.n.copy(n);c.q.setFromUnitVectors(V(0,1,0),n);c.vel.set(0,0,tempoUU*UU);c.onSurf=true;c.input.throttle=gas;
  let t=0;for(let i=0;i<60;i++){P.step(DT);t+=DT;if(!c.onSurf)break;}
  return {haelt:c.onSurf?1:0,t};
}
console.log('Wand mit Gas, Tempo 0   ',fmt(wand(1,0)),'\nWand ohne Gas, Tempo 10 ',fmt(wand(0,10)),'\nWand ohne Gas, Tempo 300',fmt(wand(0,300)));
assert.ok(wand(1,0).haelt,'mit Gas bleibt man an der Wand, auch im Stand');
assert.ok(wand(1,300).haelt,'mit Gas und Tempo bleibt man an der Wand');
assert.ok(!wand(0,10).haelt,'ohne Gas fällt man bei Tempo < 25 uu/s');
assert.ok(wand(0,300).haelt,'ohne Gas hält die Wand, solange das Tempo über 25 uu/s liegt');
{ // Decke: nicht einmal mit Gas hält die Sticky-Kraft (0,5 · 650 < 650)
  const c=frisch();c.pos.set(0,H.MAXSPD*0+(58.4-CARH),0);c.n.set(0,-1,0);c.q.setFromUnitVectors(V(0,1,0),c.n);c.vel.set(0,0,30);c.onSurf=true;c.input.throttle=1;
  P.step(DT);assert.ok(!c.onSurf,'auf der flachen Decke hält das Auto nicht');
}

/* 6) Flip-Cancel / Half-Flip: Rückwärts-Flip in der Luft, nach 0,3 s Stick nach vorn -> Flip-Drehmoment fällt weg, die Drehung klingt ab statt bis 0,65 s anzuhalten */
function ruecken(cancelAt){
  const c=frisch();c.onSurf=false;c.pos.set(0,45,0);c.vel.set(0,0,0);c.canFlip=true;c.airT=0;c.jumping=false;
  c.input.jumpPressed=true;c.input.pitch=-1;let t=0,winkel=0,wMax=0,w65=0;
  for(let i=0;i<Math.round(1.2/DT);i++){
    if(t>.05)c.input.pitch=cancelAt!==null&&t>=cancelAt&&t<.7?1:0;
    P.step(DT);c.input.jumpPressed=false;t+=DT;
    const w=V().copy(c.ang).applyQuaternion(c.q.clone().invert()).x;winkel+=w*DT;wMax=Math.max(wMax,Math.abs(w));if(Math.abs(t-.65)<DT/2)w65=Math.abs(w);
  }
  return {winkel:Math.abs(winkel),wMax,w65};
}
{
  const ohne=ruecken(null),mit=ruecken(.3);
  console.log('Rückwärts-Flip ohne Cancel',fmt(ohne),'\n                mit Cancel 0,3 s',fmt(mit));
  assert.ok(ohne.w65>=5.4,'ohne Cancel hält das Drehmoment die Drehung bei 5,5 rad/s bis 0,65 s');
  assert.ok(mit.w65<ohne.w65*.4,'mit Cancel ist die Drehung bei 0,65 s deutlich abgeklungen: '+mit.w65);
  assert.ok(mit.winkel<ohne.winkel*.7,'mit Cancel dreht das Auto insgesamt weniger');
  /* Seit-Flip hat keinen Nick-Cancel (kein Nick-Moment) */
  const c=frisch();c.onSurf=false;c.pos.set(0,45,0);c.canFlip=true;c.airT=0;c.jumping=false;c.input.jumpPressed=true;c.input.steer=1;P.step(DT);c.input.jumpPressed=false;c.input.steer=0;
  assert.ok(c.hasFlipped&&c.flipTx===0&&c.flipTz!==0,'Seit-Flip hat nur Roll-Moment');
}

/* 7) Flip-Totzone: |lenken| + |nicken| < 0,5 -> Doppelsprung nach oben */
{
  const c=frisch();c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);
  c.input.jumpHeld=false;for(let i=0;i<5;i++)P.step(DT);
  c.input.jumpPressed=true;c.input.pitch=.3;c.input.steer=.15;P.step(DT);
  assert.ok(!c.hasFlipped&&!c.canFlip,'unter der Totzone: kein Flip, nur Doppelsprung');
  const d=frisch();d.input.jumpPressed=true;d.input.jumpHeld=true;P.step(DT);
  d.input.jumpHeld=false;for(let i=0;i<5;i++)P.step(DT);
  d.input.jumpPressed=true;d.input.pitch=.3;d.input.steer=.2;P.step(DT);
  assert.ok(d.hasFlipped,'0,3+0,2 liegt über der Totzone');
}
console.log('OK');
