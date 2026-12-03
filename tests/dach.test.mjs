/* Dach-, Seiten- und Flip-Landung ohne Browser: node tests/dach.test.mjs
   Geprüft: (1) Dach liegt stabil, Seite kippt (Starrkörper-Kontakt) von selbst auf die Räder, Winkeltempo bleibt <= 5,5 rad/s,
   (2) Aufrichten nur wie in RL: Auto-Flip per Sprung bei Dachlage (RS _UpdateAutoFlip: Normale z > 0,707, |Roll| > 2,8), auf der Seite kein Auto-Flip (kippt von selbst); keine automatische Aufrichtung mehr,
   (3) Vorwärts-/Seitenflip auf dem Boden, an der Wand, an der Eckschräge und an der Rampe: landet wieder auf den Rädern, kein Abprallen. */
import assert from 'node:assert/strict';
import {UU,DT,A,B} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU;
const upOf=c=>V(0,1,0).applyQuaternion(c.q);
function frisch(x=0,z=0,yaw=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);
  for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,x,z,yaw);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
/* Auto fällt mit Roll-Winkel w aus 300 uu Höhe auf den Boden und bleibt dort liegen */
/* Eingaben (c.hold) werden erst gehalten, wenn das Auto den Boden berührt hat (in der Luft drehen sie frei, wie gewollt) */
const stp=c=>{if(c.hold&&c.contact>0)Object.assign(c.input,c.hold);P.step(DT);};
function fallen(w,inp={}){
  const c=frisch();c.onSurf=false;c.pos.set(0,u(300),0);c.q.setFromAxisAngle(V(0,0,1),w);c.canFlip=false;c.stickCd=0;c.vel.set(u(200),0,0);c.hold=inp;return c;
}
/* ---- 1) Dach und Seite als Starrkörper (RL/RocketSim): Dach liegt stabil, auf der Seite liegt der Schwerpunkt ausserhalb der Auflagefläche -> das Auto kippt von selbst auf die Räder.
   Luftsteuerung wirkt auch bei Körperkontakt voll (RS), das Winkeltempo bleibt bis 5,5 rad/s begrenzt. ---- */
for(const [name,w] of [['Dach',Math.PI],['Seite',Math.PI/2]])for(const [iname,inp] of [['Lenken',{steer:1}],['Rollen',{roll:1}],['Nicken',{pitch:1}],['nichts',{}]]){
  const c=fallen(w,inp);let maxW=0;
  for(let i=0;i<Math.round(8/DT);i++){stp(c);maxW=Math.max(maxW,c.ang.length());}
  assert.ok(maxW<=5.5+1e-6,`${name}/${iname}: Winkeltempo höchstens 5,5 rad/s (${maxW.toFixed(2)})`);
  if(iname==='Rollen'||name==='Seite'&&iname==='nichts')assert.ok(c.onSurf&&upOf(c).y>.9,`${name}/${iname}: kommt auf die Räder`);
  if(name==='Dach'&&iname==='nichts')assert.ok(!c.onSurf&&upOf(c).y<-.9&&c.ang.length()<.2,`Dach/nichts: bleibt ruhig liegen (ang ${c.ang.length().toFixed(2)})`);
}

/* ---- 2) Aufrichten ---- */
function bisAuf(c,max=6){let t=0;while(t<max){P.step(DT);t+=DT;if(c.onSurf&&upOf(c).y>.95)return t;}return Infinity;}
/* Dach und fast Dach (Roll > 2,8 rad) bleiben ohne Eingabe liegen, kein automatisches Aufrichten; ein Sprung am Boden/Dach löst den Auto-Flip aus und stellt das Auto auf die Räder */
for(const [name,w] of [['Dach',Math.PI],['Dach schräg',2.95]]){
  const d=fallen(w);let tt=0;for(;tt<5;tt+=DT)P.step(DT);assert.ok(!d.onSurf&&upOf(d).y<.5,`${name}: ohne Sprung bleibt das Auto liegen (kein automatisches Aufrichten)`);
  let sp=0,t=0;for(let i=0;i<Math.round(6/DT)&&!(d.onSurf&&upOf(d).y>.9);i++){if(d.contact>0&&!d.onSurf&&i%90===0){d.input.jumpPressed=true;sp++;}P.step(DT);t=i*DT;}
  assert.ok(d.onSurf&&upOf(d).y>.9,`${name}: Sprung richtet auf (${sp} Sprünge)`);console.log(`${name}: Auto-Flip nach ${t.toFixed(2)} s auf den Rädern`);
}
{const c=fallen(Math.PI/2);const t=bisAuf(c,3);assert.ok(t<2,`Seite: kippt von selbst auf die Räder (${t.toFixed(2)} s)`);}
/* Auto-Flip nur unter RS-Bedingungen: Seitenlage (Roll 90°) -> Sprung löst keinen Auto-Flip aus; Dach auf einer Wand (Normale z <= 0,707) ebenfalls nicht */
{const c=fallen(Math.PI/2);let af=0;for(let i=0;i<Math.round(.6/DT);i++){if(c.contact>0&&!c.onSurf)c.input.jumpPressed=true;P.step(DT);if(c.autoFlipT>0)af++;}assert.equal(af,0,'Seite: kein Auto-Flip');}
/* nach 1 s warten, dann den nächsten Tick mit Körperkontakt abpassen (mit Restitution 0,3 hüpft das Dach 1-3 uu hoch, in der kurzen Schwebe gibt es keinen Kontakt und keinen Auto-Flip, wie in RS) */
const bisKontakt=c=>{for(let i=0;i<Math.round(1/DT);i++)P.step(DT);for(let i=0;i<Math.round(1/DT)&&!(c.contact>=.1-1e-9);i++)P.step(DT);};
{const c=fallen(Math.PI);bisKontakt(c);c.input.jumpPressed=true;P.step(DT);assert.ok(c.autoFlipT>0,'Dach: Sprung löst den Auto-Flip aus');}
{const c=fallen(Math.PI);bisKontakt(c);c.n.set(1,0,0);c.input.jumpPressed=true;P.step(DT);assert.ok(!(c.autoFlipT>0),'Wand-Normale: kein Auto-Flip');}
/* keine automatische Aufrichtung mehr: Felder und Einstellung sind weg */
assert.ok(!P.CAR_SIM_FIELDS.includes('uprightT')&&!P.CAR_SIM_FIELDS.includes('uprightP'),'kein uprightT/uprightP in CAR_SIM_FIELDS');

/* ---- 3) Flips ---- */
function flip(x,z,yaw,speed,dir,delay=.1,T=7){
  const c=frisch(u(x),u(z),yaw);c.vel.copy(V(0,0,1).applyQuaternion(c.q)).multiplyScalar(u(speed));c.fs=u(speed);
  let bounces=0,landT=null,t=0,vyMaxNachKontakt=0,touched=false,prevUp=false;
  for(let i=0;i<Math.round(T/DT);i++){
    t=i*DT;c.input.throttle=t<delay?1:0;
    if(i===0){c.input.jumpPressed=true;c.input.jumpHeld=true;}if(t>.2)c.input.jumpHeld=false;
    if(Math.abs(t-delay)<DT/2){c.input.jumpPressed=true;Object.assign(c.input,dir);}if(t>delay+.05)Object.assign(c.input,{pitch:0,steer:0,roll:0});
    const wasS=c.onSurf;P.step(DT);
    if(c.contact>=.0999&&!c.onSurf){if(touched&&c.vel.y>u(40)&&!prevUp){bounces++;}prevUp=c.vel.y>u(40);touched=true;}
    if(c.onSurf&&!wasS&&t>delay+.1&&landT===null)landT=t;
  }
  return {c,bounces,landT,up:upOf(c).y};
}
const FLIPS=[
  ['Boden vorwärts',0,-2000,0,1000,{pitch:1}],['Boden vorwärts spät',0,-2000,0,1000,{pitch:1},.6],['Boden seitlich',0,-2000,0,1000,{steer:1}],['Boden rückwärts',0,-2000,0,1000,{pitch:-1}],
  ['Stand vorwärts',0,-2000,0,0,{pitch:1}],['Wand vorwärts',3696,0,Math.PI/2,1000,{pitch:1}],['Wand frontal',0,3920,0,1400,{pitch:1}],
  ['Eckschräge',3196,4220,Math.PI/4,1400,{pitch:1}],['Rampe',3946,0,Math.PI/2,1000,{pitch:1}],['Rampe seitlich',3900,0,0,800,{steer:1}],
];
for(const [name,...a] of FLIPS){
  const r=flip(...a);
  assert.ok(r.c.onSurf&&r.up>.9,`${name}: nach 7 s auf den Rädern (onSurf ${r.c.onSurf}, oben.y ${r.up.toFixed(2)})`);
  assert.ok(r.bounces<=1,`${name}: höchstens ein Abpraller (${r.bounces})`);
  console.log(`${name}: gelandet nach ${r.landT?.toFixed(2)} s, Abpraller ${r.bounces}`);
}
for(const [name,...a] of FLIPS.slice(0,5)){const r=flip(...a);assert.equal(r.bounces,0,`${name}: kein Abprallen auf ebenem Boden`);assert.ok(r.landT<2.7,`${name}: landet nach ${r.landT} s`);}
console.log('OK');
