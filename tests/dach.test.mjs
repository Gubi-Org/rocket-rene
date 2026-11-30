/* Dach-, Seiten- und Flip-Landung ohne Browser: node tests/dach.test.mjs
   Geprüft: (1) Drehen auf dem Dach/der Seite wird durch Kontakt gebremst (früher blieb das Winkeltempo bei gehaltener Lenkung ewig bei 5,5 rad/s),
   (2) Aufrichten per Sprung (Auto-Flip) und per Einstellung autoUpright (~1 s warten, ~0,3 s drehen), Bots/fremde Spieler immer an,
   (3) Vorwärts-/Seitenflip auf dem Boden, an der Wand, an der Eckschräge und an der Rampe: landet wieder auf den Rädern, kein Abprallen. */
import assert from 'node:assert/strict';
import {UU,DT,A,B} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {PREFS} from '../js/config/handling.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU;
const upOf=c=>V(0,1,0).applyQuaternion(c.q);
function frisch(x=0,z=0,yaw=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);
  for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,x,z,yaw);rene.boost=0;rene.autoUpright=undefined;PREFS.autoUpright=true;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
/* Auto fällt mit Roll-Winkel w aus 300 uu Höhe auf den Boden und bleibt dort liegen */
/* Eingaben (c.hold) werden erst gehalten, wenn das Auto den Boden berührt hat (in der Luft drehen sie frei, wie gewollt) */
const stp=c=>{if(c.hold&&c.contact>0)Object.assign(c.input,c.hold);P.step(DT);};
function fallen(w,inp={},autoUp=false){
  const c=frisch();c.autoUpright=autoUp;c.onSurf=false;c.pos.set(0,u(300),0);c.q.setFromAxisAngle(V(0,0,1),w);c.canFlip=false;c.stickCd=0;c.vel.set(u(200),0,0);c.hold=inp;return c;
}
/* ---- 1) Drehung auf Dach/Seite klingt ab ---- */
for(const [name,w] of [['Dach',Math.PI],['Seite',Math.PI/2]])for(const [iname,inp] of [['Lenken',{steer:1}],['Rollen',{roll:1}],['Nicken',{pitch:1}],['nichts',{}]]){
  const c=fallen(w,inp);let maxSpät=0,t=0;
  for(let i=0;i<Math.round(8/DT);i++){stp(c);t+=DT;if(t>1&&c.contact>=.0999&&!c.onSurf)maxSpät=Math.max(maxSpät,c.ang.length());}  // nur bei Körperkontakt (in der Luft dreht Air Roll frei)
  if(iname==='Rollen')assert.ok(c.onSurf&&upOf(c).y>.9,`${name}/Rollen: rollt sich über den Kontakt langsam auf die Räder`);else assert.ok(maxSpät<1.6,`${name}/${iname}: bei Körperkontakt Winkeltempo höchstens ${maxSpät.toFixed(2)} rad/s (vorher 5,5 ewig)`);
  if(iname==='Lenken'||iname==='nichts')assert.ok(c.ang.length()<.6,`${name}/${iname}: am Ende fast in Ruhe (${c.ang.length().toFixed(2)})`);
}
{const c=fallen(Math.PI,{steer:1});for(let i=0;i<Math.round(4/DT);i++)stp(c);assert.ok(c.ang.length()<.6&&!c.onSurf&&upOf(c).y<-.5,'Dach + gehaltenes Lenken: bleibt liegen, kein endloses Drehen (ang '+c.ang.length().toFixed(2)+')');}

/* ---- 2) Aufrichten ---- */
function bisAuf(c,max=6){let t=0;while(t<max){P.step(DT);t+=DT;if(c.onSurf&&upOf(c).y>.95)return t;}return Infinity;}
for(const [name,w] of [['Dach',Math.PI],['Seite',Math.PI/2],['Dach schräg',2.6]]){
  const c=fallen(w,{},true);const t=bisAuf(c);
  assert.ok(t>=1&&t<3,`${name}: autoUpright stellt das Auto nach ~1 s auf (Zeit ${t.toFixed(2)} s)`);
  console.log(`${name}: autoUpright nach ${t.toFixed(2)} s auf den Rädern`);
  const d=fallen(w,{},false);let tt=0;for(;tt<5&&!(d.onSurf);tt+=DT)P.step(DT);assert.ok(!d.onSurf&&upOf(d).y<.5,`${name}: ohne autoUpright bleibt das Auto liegen`);
  /* per Sprung (Auto-Flip) auch ohne autoUpright */
  let sp=0;for(let i=0;i<Math.round(6/DT)&&!(d.onSurf&&upOf(d).y>.9);i++){if(d.contact>0&&!d.onSurf&&i%90===0){d.input.jumpPressed=true;sp++;}P.step(DT);}
  assert.ok(d.onSurf&&upOf(d).y>.9,`${name}: Sprung richtet auf (${sp} Sprünge)`);
}
/* Einstellung: Wert des lokalen Spielers über PREFS, Bots und fremde Spieler immer an */
{const c=fallen(Math.PI);c.autoUpright=undefined;PREFS.autoUpright=false;assert.equal(bisAuf(c,4),Infinity,'PREFS.autoUpright=false: kein Aufrichten beim lokalen Spieler');
  const b=fallen(Math.PI);b.autoUpright=undefined;b.isBot=true;PREFS.autoUpright=false;assert.ok(bisAuf(b,4)<3,'Bot richtet sich immer auf');b.isBot=false;
  const f=fallen(Math.PI);f.autoUpright=undefined;f.pid='fremd';PREFS.autoUpright=false;assert.ok(bisAuf(f,4)<3,'fremder Spieler (Host) richtet sich immer auf');f.pid='local';PREFS.autoUpright=true;}
/* Aufrichten nur bei langsamem Auto und Körperkontakt: ein Auto in der Luft bleibt unberührt */
{const c=frisch();c.autoUpright=true;c.onSurf=false;c.pos.set(0,u(1500),0);c.q.setFromAxisAngle(V(0,0,1),Math.PI);c.canFlip=false;c.stickCd=0;for(let i=0;i<Math.round(1.5/DT);i++)P.step(DT);assert.ok(upOf(c).y<-.9&&c.uprightP===0,'in der Luft kein Aufrichten');}

/* ---- 3) Flips ---- */
function flip(x,z,yaw,speed,dir,delay=.1,T=7){
  const c=frisch(u(x),u(z),yaw);c.autoUpright=false;c.vel.copy(V(0,0,1).applyQuaternion(c.q)).multiplyScalar(u(speed));c.fs=u(speed);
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
