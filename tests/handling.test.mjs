/* Fahrgefühl-Test ohne Browser: node tests/handling.test.mjs
   Misst Sprunghöhen, Anfahren, Flug eines Bodenflips, Wand-Halten, Flip-Cancel und das Verhalten bei hohen Bildraten.
   Vergleich mit dem alten Stand: ALT=<Ordner mit js/ und vendor/ des alten Stands> node tests/handling.test.mjs (gibt alt und neu aus).
   Ohne ALT werden nur die neuen Werte geprüft (gegen feste Grenzen, die aus dem alten Stand abgeleitet sind). */
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';

const HERE=path.dirname(fileURLToPath(import.meta.url));
async function load(root){
  const im=p=>import(pathToFileURL(path.join(root,'js',p)).href);
  const [C,S,Car,Ball,Pads,P,U]=await Promise.all([im('config/constants.js'),im('state.js'),im('car.js'),im('ball.js'),im('pads.js'),im('physics.js'),im('util.js')]);
  Pads.initPadData(()=>({position:U.V()}));
  return {C,G:S.G,rene:Car.rene,julius:Car.julius,ball:Ball.ball,P,V:U.V};
}
const NEU=await load(path.join(HERE,'..'));
const ALT=process.env.ALT?await load(process.env.ALT):null;

/* Auto frei auf der Mitte der Arena, Ball und Gegner stören nicht */
function frisch(M,z=-50){
  const {G,rene,julius,ball,P,C}=M;
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,C.R,70);ball.vel.set(0,0,0);
  P.place(julius,40,60);julius.dead=1e9;
  P.place(rene,0,z,0);rene.boost=0;
  const i=rene.input;Object.assign(i,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}

/* 1) Sprunghöhe: kurzer Tap und Halten (0,2 s) */
function sprung(M,halten){
  const c=frisch(M),DT=M.C.DT;let max=0,t=0;
  c.input.jumpPressed=true;
  for(let i=0;i<600;i++){
    c.input.jumpHeld=halten?t<.25:false;
    M.P.step(DT);t+=DT;max=Math.max(max,c.pos.y-M.C.CARH);
    if(i>5&&c.onSurf)break;
  }
  return {hoehe:max,dauer:t};
}
/* 2) Anfahren: Zeit bis Tempo 14 / 30, Tempo nach 1 s und 3 s */
function anfahren(M){
  const c=frisch(M,-75),DT=M.C.DT;let t14=null,t30=null,v1=0;c.input.throttle=1;
  for(let i=0;i<Math.round(2.5/DT);i++){
    M.P.step(DT);const t=(i+1)*DT,v=c.vel.length();
    if(t14===null&&v>=14)t14=t;if(t30===null&&v>=30)t30=t;if(i===119)v1=v;
  }
  return {t14,t30,v1,v2_5:c.vel.length()};
}
/* 3) Bodenflip: Tempo 30 geradeaus, Sprung, nach tFlip s Flip (pitch=1 vorwärts, -1 rückwärts, steer=1 seitlich) */
function flug(M,{halten,tFlip,pitch=1,steer=0,tempo=30}){
  const c=frisch(M,-60),DT=M.C.DT;c.vel.set(0,0,tempo);c.input.throttle=1;
  let max=0,t=0,z0=c.pos.z,x0=c.pos.x,flipped=false;c.input.jumpPressed=true;
  for(let i=0;i<1200;i++){
    c.input.jumpHeld=t<halten;
    if(!flipped&&t>=tFlip){c.input.jumpPressed=true;c.input.pitch=pitch;c.input.steer=steer;flipped=true;}
    else if(flipped&&t>tFlip+.05){c.input.pitch=0;c.input.steer=0;}
    M.P.step(DT);t+=DT;max=Math.max(max,c.pos.y-M.C.CARH);
    if(i>5&&c.onSurf)break;
  }
  return {dauer:t,weite:Math.hypot(c.pos.z-z0,c.pos.x-x0),hoehe:max};
}
const FLUEGE={
  'Tap-Flip vorwärts':{halten:0,tFlip:.1},
  'Halte-Flip vorwärts':{halten:.2,tFlip:.25},
  'Tap-Flip rückwärts':{halten:0,tFlip:.1,pitch:-1},
  'Tap-Flip seitlich':{halten:0,tFlip:.1,pitch:0,steer:1},
};
const fmt=o=>JSON.stringify(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Math.round(v*1000)/1000])));
const mess=M=>({
  tap:sprung(M,false),halten:sprung(M,true),start:anfahren(M),
  fl:Object.fromEntries(Object.entries(FLUEGE).map(([k,v])=>[k,flug(M,v)])),
});
const neu=mess(NEU),alt=ALT?mess(ALT):null;
for(const [name,k] of [['Sprung Tap','tap'],['Sprung Halten 0,2 s','halten'],['Anfahren','start']]){
  console.log(name.padEnd(24),'neu',fmt(neu[k]));if(alt)console.log(''.padEnd(24),'alt',fmt(alt[k]));
}
for(const k of Object.keys(FLUEGE)){console.log(k.padEnd(24),'neu',fmt(neu.fl[k]));if(alt)console.log(''.padEnd(24),'alt',fmt(alt.fl[k]));}

/* Grenzen: Maximalhöhe wie vorher (±10 %), Tap deutlich niedriger, Anfahren nicht träger, Bodenflip vorwärts max. 15 % Abweichung */
const REFHOCH=alt?alt.halten.hoehe:3.84;
assert.ok(Math.abs(neu.halten.hoehe/REFHOCH-1)<.1,`Maximalhöhe weicht ab: ${neu.halten.hoehe} vs ${REFHOCH}`);
assert.ok(neu.tap.hoehe<neu.halten.hoehe*.6,'Tap muss deutlich niedriger sein als Halten');
assert.ok(neu.start.t14<(alt?alt.start.t14*1.1:.45),'Anfahren darf nicht träger werden: '+neu.start.t14);
if(alt){
  /* Halte-Flip (Sprung voll gehalten): Flugweite und -dauer wie vorher (≤ 15 %). Der Tap-Flip wird absichtlich kürzer,
     weil der Tap-Sprung niedriger ist (Spec: Startimpuls 11,5 → 8,5); er darf höchstens ~35 % abweichen. */
  for(const [k,tol] of [['Halte-Flip vorwärts',.15],['Tap-Flip vorwärts',.35]]){
    const a=alt.fl[k],n=neu.fl[k];
    assert.ok(Math.abs(n.weite/a.weite-1)<=tol,`${k}: Flugweite ${n.weite} vs ${a.weite}`);
    assert.ok(Math.abs(n.dauer/a.dauer-1)<=tol,`${k}: Flugdauer ${n.dauer} vs ${a.dauer}`);
  }
}else{
  assert.ok(neu.fl['Halte-Flip vorwärts'].weite>.85*42.08&&neu.fl['Halte-Flip vorwärts'].dauer>.85*1.017,'Halte-Flip zu kurz (alter Stand: 42,1 m / 1,02 s)');
}

/* 4) Hohe Bildrate: Sprungdruck in einem Frame ohne Physikschritt darf nicht verloren gehen (240 Hz) */
{
  const M=NEU,c=frisch(M);let n=0;
  M.P.resetSimClock();
  c.input.jumpPressed=true;        // Druck in einem Frame ohne Physikschritt
  n=M.P.simulate(1/240);           // 1/240 s < 1/120 s: kein Schritt
  assert.equal(n,0,'Testaufbau: dieser Frame darf keinen Schritt haben');
  assert.equal(c.input.jumpPressed,true,'Flanke darf ohne Schritt nicht gelöscht werden');
  n=M.P.simulate(1/240);           // jetzt ein Schritt
  assert.equal(n,1);assert.equal(c.onSurf,false,'Sprung muss im nächsten Schritt passieren');
  assert.equal(c.input.jumpPressed,false,'Flanke wird vom Schritt verbraucht');
  /* kein doppelter Sprung: ohne neue Flanke kein Flip */
  for(let i=0;i<20;i++)M.P.simulate(1/240);
  assert.ok(c.canFlip&&c.flipT<=0,'ohne neuen Druck kein Flip');
}

/* 5) Abfallen ohne Sprung: danach ist ein Flip möglich */
{
  const M=NEU,c=frisch(M);
  c.canFlip=false;c.airT=5;c.pos.y=8;c.vel.set(0,0,12);c.n.set(1,0,0);   // „Kante“: Boden unter dem Auto hat eine andere Normale und ist weit weg
  M.P.step(M.C.DT);
  assert.equal(c.onSurf,false);assert.ok(c.canFlip,'canFlip nach Abfallen');assert.ok(c.airT<.05,'airT zurückgesetzt');
  c.input.jumpPressed=true;c.input.pitch=1;M.P.step(M.C.DT);
  assert.ok(c.flipT>0,'Flip nach Abfallen muss gehen');
}

/* 6) Wand: mit Gas bleibt man bei Tempo 5 dran, ohne Gas fällt man (wie früher), unter Tempo 3 fällt man immer */
function wand(M,gas,tempo){
  const {rene:c,P,C,V}=M;frisch(M);
  const n=V(-1,0,0);c.pos.set(C.A-C.CARH,15,0);c.n.copy(n);c.q.setFromUnitVectors(V(0,1,0),n);c.vel.set(0,0,tempo);c.onSurf=true;c.input.throttle=gas;
  let t=0;for(let i=0;i<60;i++){P.step(C.DT);t+=C.DT;if(!c.onSurf)break;}
  return {haelt:c.onSurf?1:0,t};
}
console.log('Wand mit Gas, Tempo 5   ','neu',fmt(wand(NEU,1,5)),ALT?'alt '+fmt(wand(ALT,1,5)):'');
console.log('Wand ohne Gas, Tempo 5  ','neu',fmt(wand(NEU,0,5)),ALT?'alt '+fmt(wand(ALT,0,5)):'');
assert.ok(wand(NEU,1,5).haelt,'mit Gas bleibt man an der Wand');
assert.ok(!wand(NEU,0,5).haelt,'ohne Gas fällt man bei Tempo < 10');
assert.ok(!wand(NEU,1,1).haelt,'unter Tempo 3 fällt man auch mit Gas');

/* 7) Flip-Cancel / Half-Flip: Rückwärts-Flip, nach 0,3 s Stick nach vorn → Drehung stoppt */
{
  const M=NEU,c=frisch(M,-60),DT=M.C.DT;c.vel.set(0,0,20);c.input.throttle=1;
  c.input.jumpPressed=true;c.input.jumpHeld=true;
  let t=0,tFlip=null,cancel=false,qC=null;
  const up=()=>M.V(0,1,0).applyQuaternion(c.q),nose=()=>M.V(0,0,1).applyQuaternion(c.q);
  for(let i=0;i<240&&!qC;i++){
    if(tFlip===null&&t>=.1){c.input.jumpPressed=true;c.input.pitch=-1;tFlip=t;}
    else if(tFlip!==null&&!cancel)c.input.pitch=0;
    if(tFlip!==null&&t>=tFlip+.3){c.input.pitch=1;cancel=true;}
    M.P.step(DT);t+=DT;
    if(cancel){assert.equal(c.flipT,0,'Flip muss beendet sein');qC=c.q.clone();c.input.pitch=0;}
  }
  assert.ok(qC,'Cancel hat nicht stattgefunden');
  /* Orientierung beim Cancel: nach etwa halber Drehung steht das Auto auf dem Dach */
  const u=up(),nz=nose();
  console.log('Flip-Cancel nach 0,3 s Drehung: Dach-Y',u.y.toFixed(2),'Nase-Z',nz.z.toFixed(2),'Nase-Y',nz.y.toFixed(2));
  assert.ok(u.y<-.5,'Auto sollte etwa auf dem Dach stehen');
  /* danach 0,2 s ohne Stick: Ausrichtung driftet nicht weiter (ohne Cancel liefe die Animation bis 360°) */
  for(let i=0;i<24;i++)M.P.step(DT);assert.ok(!c.onSurf,"Testaufbau: noch in der Luft");
  const dw=2*Math.acos(Math.min(1,Math.abs(qC.dot(c.q))));
  console.log('Drehung in 0,2 s nach Cancel (rad):',dw.toFixed(3));
  assert.ok(dw<.3,'Drehung muss nach Cancel aufhören, war '+dw);
  /* ohne Cancel (Stick neutral) läuft die Animation voll durch */
  const c2=frisch(M,-60);c2.vel.set(0,0,20);c2.input.throttle=1;c2.input.jumpPressed=true;c2.input.jumpHeld=true;
  let t2=0,ok=false;for(let i=0;i<60;i++){if(t2>=.1&&!ok){c2.input.jumpPressed=true;c2.input.pitch=-1;ok=true;}else if(ok)c2.input.pitch=0;M.P.step(DT);t2+=DT;}
  assert.ok(c2.flipT>0,'Flip ohne Cancel läuft noch');
  /* Seit-Flip hat keinen Cancel */
  const c3=frisch(M,-60);c3.vel.set(0,0,20);c3.input.jumpPressed=true;c3.input.jumpHeld=true;M.P.step(DT);c3.input.jumpPressed=true;c3.input.steer=1;c3.input.pitch=0;M.P.step(DT);
  assert.ok(c3.flipT>0);c3.input.steer=0;c3.input.pitch=1;M.P.step(DT);assert.ok(c3.flipT>0,'Seit-Flip kann nicht gecancelt werden');
}

/* 8) Flip-Totzone: |lenken|+|nicken| < 0,5 → Doppelsprung nach oben */
{
  const M=NEU,c=frisch(M);c.input.jumpPressed=true;c.input.jumpHeld=true;M.P.step(M.C.DT);
  c.input.jumpPressed=true;c.input.pitch=.3;c.input.steer=.15;M.P.step(M.C.DT);
  assert.ok(c.flipT<=0&&!c.canFlip,'unter der Totzone: kein Flip, nur Doppelsprung');
  const d=frisch(M);d.input.jumpPressed=true;d.input.jumpHeld=true;M.P.step(M.C.DT);
  d.input.jumpPressed=true;d.input.pitch=.3;d.input.steer=.2;M.P.step(M.C.DT);
  assert.ok(d.flipT>0,'0,3+0,2 liegt über der Totzone');
}
console.log('OK');
