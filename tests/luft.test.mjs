/* Luft-/Dach-Test ohne Browser: node tests/luft.test.mjs
   Prüft das, was RocketSim bei Landung und Flip anders macht als ein "Auto klebt überall": Landung nur mit den Rädern nach unten (sonst Dach-/Seitenlage),
   Auto-Flip per Sprung (Car.cpp _UpdateAutoFlip, bei uns für jede Lage ohne Räder), Flip-Fenster ohne Absprung unbegrenzt, Flip-Richtung (normalisiert vor der 0,1-Totzone),
   Flip-Totzone nach Einzelbeträgen und die Liste CAR_SIM_FIELDS für die Online-Vorhersage. */
import assert from 'node:assert/strict';
import {UU,DT} from '../js/config/constants.js';
import * as RL from '../js/config/rl.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
import * as THREE from '../vendor/three/three.module.js';
initPadData(()=>({position:V()}));
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
const u=x=>x*UU;
function frisch(){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);
  for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
const upOf=c=>V(0,1,0).applyQuaternion(c.q);
const run=(c,t,f)=>{const n=Math.round(t/DT);for(let i=0;i<n;i++){if(f)f(i);P.step(DT);}};

/* ---- CAR_SIM_FIELDS ---- */
{const F=P.CAR_SIM_FIELDS;assert.ok(Array.isArray(F));for(const k of ['pos','vel','q','boost'])assert.ok(F.includes(k),'CAR_SIM_FIELDS enthält '+k);
  const c=frisch();P.updateCar(c,DT);
  for(const f of F){const v=c[f];assert.ok(v!==undefined,'Feld fehlt: '+f);
    assert.ok(v.isVector3||v.isQuaternion||typeof v==='boolean'||typeof v==='number',`Feld ${f} hat einen nicht übertragbaren Typ`);}}

/* ---- Dach- und Seitenlage: kein Aufkleben, aber mit Sprung (Auto-Flip) kommt das Auto wieder auf die Räder ---- */
function fallen(rollWinkel){
  const c=frisch();c.onSurf=false;c.pos.set(0,u(300),0);c.q.setFromAxisAngle(V(0,0,1),rollWinkel);c.autoUpright=false;c.canFlip=false;c.stickCd=0;c.vel.set(u(200),0,0);
  run(c,2);return c;
}
/* Seite: liegt der Schwerpunkt ausserhalb der Auflagefläche (RL), kippt das Auto von selbst auf die Räder (tests/kante.test.mjs); hier nur Dach und Dach schräg */
for(const [name,w] of [['Dach',Math.PI],['Dach schräg',2.6]]){
  const c=fallen(w);
  assert.ok(!c.onSurf,`${name}: Landung auf dem Dach/der Seite klebt nicht an der Fläche`);assert.ok(c.contact>0,`${name}: Kontakt gemeldet`);
  assert.ok(upOf(c).y<.5,`${name}: Auto liegt noch nicht auf den Rädern`);
  const y0=c.pos.y;assert.ok(y0>CARH_MIN(),`${name}: Höhe über dem Boden (Dach/Seite höher als Rädersitz)`);
  let versuche=0;
  run(c,5,i=>{if(c.contact>0&&!c.onSurf&&i%90===0){c.input.jumpPressed=true;versuche++;}});
  assert.ok(c.onSurf&&upOf(c).y>.9,`${name}: nach ${versuche} Sprüngen wieder auf den Rädern (onSurf ${c.onSurf}, oben.y ${upOf(c).y.toFixed(2)})`);
  console.log(`${name}: ${versuche} Sprung/Sprünge bis zur Landung auf den Rädern`);
}
function CARH_MIN(){return u(17)+1e-3;}
/* Auto-Flip-Konstanten: Stoß 200 uu/s weg von der Fläche (Dach: gegen Auto-Oben = nach oben), Dauer 0,4 s · Winkel/π */
{const c=fallen(Math.PI);c.input.jumpPressed=true;const vy0=c.vel.y;P.updateCar(c,DT);
  near(c.autoFlipT,RL.CAR_AUTOFLIP_TIME*(Math.acos(Math.max(-1,Math.min(1,upOf(c).dot(c.n))))/Math.PI)-DT,.02,'Dauer des Auto-Flips = 0,4 s · Winkel/π');
  assert.ok(c.vel.y-vy0>u(RL.CAR_AUTOFLIP_IMPULSE)*.9,'Stoß nach oben vom Dach weg ('+((c.vel.y-vy0)/UU).toFixed(0)+' uu/s)');}

/* ---- Auf den Rädern geneigte Landung (bis 60°) klebt wie bisher ---- */
{const c=frisch();c.onSurf=false;c.pos.set(0,u(200),0);c.q.setFromAxisAngle(V(0,0,1),.5);c.stickCd=0;run(c,1.5);assert.ok(c.onSurf&&upOf(c).y>.99,'leicht schräg gelandet: auf den Rädern ausgerichtet');}

/* ---- Flip-Fenster: ohne Absprung (abgefallen) läuft es nicht ab ---- */
{const c=frisch();c.onSurf=false;c.pos.set(0,u(1900),0);c.canFlip=true;c.vel.set(0,0,0);c.stickCd=1e9;c.airT=0;c.didJump=0;
  run(c,1.8);assert.ok(c.airT===0,'ohne Absprung zählt das Flip-Fenster nicht');
  c.input.jumpPressed=true;c.input.pitch=1;P.step(DT);assert.ok(c.hasFlipped,'auch nach 1,8 s im Fall (> 1,25 s) noch ein Flip');
  const d=frisch();d.onSurf=false;d.pos.set(0,u(1900),0);d.canFlip=true;d.stickCd=1e9;d.didJump=1;d.airT=0;
  run(d,1.5);d.input.jumpPressed=true;d.input.pitch=1;P.step(DT);assert.ok(!d.hasFlipped,'nach einem Sprung läuft das Fenster nach 1,25 s ab');}

/* ---- Flip-Richtung und -Totzone (RS _UpdateDoubleJumpOrFlip) ---- */
function flip(inp){const c=frisch();c.onSurf=false;c.pos.set(0,u(1000),0);c.canFlip=true;c.stickCd=1e9;c.airT=0;c.didJump=1;c.q.identity();Object.assign(c.input,inp,{jumpPressed:true});P.step(DT);return c;}
{const c=flip({pitch:1,steer:.05});const m=Math.hypot(1,.05);   // Seitenanteil 0,05 < 0,1: kein Seitenimpuls, aber das Drehmoment nimmt die normalisierte Richtung
  near(c.flipTz,.05/m*RL.FLIP_TORQUE_X,1e-9,'Roll-Moment aus der normalisierten Richtung');near(c.flipTx,1/m*RL.FLIP_TORQUE_Y,1e-9,'Nick-Moment');
  near(c.vel.x,0,1e-9,'kein Seitenimpuls unter 0,1');
  near(c.vel.z,u(RL.FLIP_INITIAL_VEL)/m,1e-6,'Vorwärtsimpuls 500 uu/s · normalisierte Richtung (1/m), ohne Renormierung nach der Totzone');}
{const c=flip({steer:.3,roll:-.3});assert.ok(c.hasFlipped,'|lenken|+|roll| = 0,6 >= 0,5: Flip (nicht Doppelsprung)');near(Math.hypot(c.vel.x,c.vel.z),0,1e-6,'ohne Richtung kein Impuls (RS: dodgeDir = 0)');assert.equal(c.flipTx,0);assert.equal(c.flipTz,0);}
{const c=flip({pitch:.2});assert.ok(!c.hasFlipped,'0,2 < 0,5: Doppelsprung');near(c.vel.y,u(RL.JUMP_IMMEDIATE-RL.CAR_GRAVITY*DT),1e-6,'Doppelsprung nach oben');}
console.log('OK');
