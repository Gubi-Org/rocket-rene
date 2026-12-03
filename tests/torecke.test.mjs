/* Tor-Ecke ohne Browser: node tests/torecke.test.mjs
   Fehlerbild: Fährt man vorn am Tor (Pfosten/Rückwand, Wandrampe) die Wand herunter, sackt das Auto ein Stück in den Boden.
   Ursache: sdf = max(Arena, Tor-Aussparung) hat an Pfosten/Latte eine Kante (die Flächen-Normale springt bis 90°). Die Boden-Fahrlogik (physics.js updateCar) hielt das Auto dann mit der
   ALTEN Normale "am Boden" (Phantomwand), obwohl die nächste Fläche eine andere war; es lief durch die Aussparung bis in den Boden, die Hitbox steckte bis zu 59 uu darin.
   Zusätzlich (0.9.4, Seitenkontakt am Boden, physics.js groundSide): Das Fahrmodell folgt nur der Fläche unter dem Ursprung; bei Ausfahrt aus dem Tor im Winkel steckte die Hitbox bis zu 55 uu in Pfosten/Torwand (auch ohne Rückprall). Mit Rückprall (Restitution 0,3) landet das Auto öfter im Tor und fährt schräg heraus: dort zeigte sich das als "Einsacken bis 38 uu" (5-s-Fenster).
   Test: Das Auto rollt (Gas, verschiedene Tempi) mit der Nase nach unten die Rückwand neben beiden Pfosten beider Tore herunter, an vielen seitlichen Abständen d (d < 0: Mitte innerhalb der Torbreite,
   d > 0: außerhalb). Gemessen je Lauf, solange das Auto am Boden/an der Wand fährt (onSurf, mindestens 10 Ticks am Stück, also ohne Landestoß, und vor der Torlinie |z| < B; im Tor selbst gilt die gleiche Punkt-Näherung auf der kleineren Torrundung): tiefstes Eindringen der 8 Hitbox-Ecken und der
   4 Radpunkte (sdf < 0), Abweichung der gespeicherten Normale c.n von der Flächen-Normale an der Position; am Ende muss das Auto auf den Rädern am Boden stehen.
   Danach: Ball an denselben Stellen (Pfosten/Latte), Grafik-Netz des Tors liegt auf sdf = 0. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {UU,DT,B,GW,GH,RT,CARH,CAR_HB,CAR_WHEELS} from '../js/config/constants.js';
import {sdf,normalAt} from '../js/sdf.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU;
const nA=V(),nB=V();

function punkte(c){ // Weltpunkte der Hitbox-Ecken (s = sdf) und der Radmitten (s = sdf - Radradius)
  const X=V(1,0,0).applyQuaternion(c.q),Y=V(0,1,0).applyQuaternion(c.q),Zv=V(0,0,1).applyQuaternion(c.q);
  const mid=c.pos.clone().addScaledVector(Zv,CAR_HB.offF).addScaledVector(Y,CAR_HB.offU),out=[];
  for(let m=0;m<8;m++){const p=mid.clone().addScaledVector(X,(m&1?1:-1)*CAR_HB.W/2).addScaledVector(Y,(m&2?1:-1)*CAR_HB.H/2).addScaledVector(Zv,(m&4?1:-1)*CAR_HB.L/2);out.push(sdf(p.x,p.y,p.z));}
  for(const w of CAR_WHEELS){const p=c.pos.clone().addScaledVector(X,w.s).addScaledVector(Y,w.y).addScaledVector(Zv,w.f);out.push(sdf(p.x,p.y,p.z)-w.r);}
  return out;
}
const WINDOW=5; // s je Lauf: mit Karosserie-Rückprall (BODY_E 0,3) rollt/hüpft das Auto im Tor länger (bis ca. 4 s), bis es zur Ruhe oder auf den Rädern ist
/* Auto an der Rückwand des Tors bei sz (+1: Tor bei +z), Seitenabstand x, Starthöhe y, Nase nach unten */
function lauf(sz,x,speed,y0,gas=1){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);const c=rene;c.boost=0;
  Object.assign(c.input,{throttle:gas,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  const up=V(0,0,-sz),fw=V(0,-1,0),left=new THREE.Vector3().crossVectors(up,fw);       // lokal x = links = oben × vorwärts
  c.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left,up,fw));c.vq.copy(c.q);
  c.pos.set(x,y0,sz*(B-CARH));c.n.copy(up);c.onSurf=true;c.vel.copy(fw).multiplyScalar(u(speed));
  let minS=Infinity,maxJump=0,maxTurn=0,lost=0,tMin=0,prev=c.pos.clone(),prevN=c.n.clone(),minY=Infinity,mis=0,fest=0;
  for(let i=0;i<Math.round(WINDOW/DT);i++){
    P.step(DT);
    if(!c.onSurf)lost++;
    const s=Math.min(...punkte(c));if(c.onSurf&&++fest>=10&&Math.abs(c.pos.z)<B&&s<minS){minS=s;tMin=i*DT;}if(!c.onSurf)fest=0;
    if(c.onSurf){normalAt(c.pos,nA);mis=Math.max(mis,Math.acos(Math.max(-1,Math.min(1,nA.dot(c.n)))));}
    const sp=c.pos.distanceTo(prev),ex=c.vel.length()*DT*1.5+.5;maxJump=Math.max(maxJump,sp-ex);prev.copy(c.pos);
    if(c.onSurf){maxTurn=Math.max(maxTurn,Math.acos(Math.max(-1,Math.min(1,c.n.dot(prevN)))));prevN.copy(c.n);}
    minY=Math.min(minY,c.pos.y);
    if(c.pos.y<CARH*1.2&&c.onSurf&&i*DT>.5&&c.vel.length()<u(60))break; // unten angekommen
  }
  return {mis:mis*180/Math.PI,fin:V(0,1,0).applyQuaternion(c.q).y,finSurf:c.onSurf,minS,maxJump,maxTurn:maxTurn*180/Math.PI,lost,tMin,minY};
}

/* Messung: Abstände um beide Pfosten, 5 Tempi, beide Tore, Start hoch an der Wand */
const TOL=u(6.5);    // 5,3 uu Eindringen entstehen schon an der freien Wand durch die Wandrampe (Punkt-Fahrmodell, Hitbox-Ecke auf gekrümmter Fläche); 6,5 uu = Messwert + Reserve
const dists=[-400,-250,-100,-60,-45,-30,-15,-5,0,5,15,30,45,60,100,250,800].map(u);
const speeds=[0,500,1000,1400,2000];
const rows=new Map();let bad=0,runs=0,worst={minS:0};
for(const sz of [1,-1])for(const side of [1,-1])for(const d of dists)for(const sp of speeds){
  const r=lauf(sz,side*(GW+d),sp,GH+u(900));runs++;
  const tag=`Tor ${sz>0?'+z':'-z'} Pfosten ${side>0?'+x':'-x'} d=${(d/UU).toFixed(0)} uu v=${sp} uu/s`;
  /* Ende: auf den Rädern am Boden, oder (nur bei Rückprall im Tor möglich) auf dem Dach liegend; seitlich/auf der Nase kippt es von selbst. Eindringen und Normale sind die eigentlichen Prüfungen. */
  const ok=r.minS>=-TOL&&r.mis<=15&&((r.fin>.9&&r.finSurf)||r.fin<-.5);
  if(!ok){bad++;if(!rows.has(d))rows.set(d,tag);}
  if(r.minS<worst.minS)worst={...r,tag};
  rows.set('max'+d,Math.max(rows.get('max'+d)||0,-r.minS));
}
console.log(`Läufe ${runs}, auffällig ${bad}; tiefstes Eindringen am Boden ${(worst.minS/UU).toFixed(1)} uu (${worst.tag||'-'})`);
for(const d of dists)console.log(`  d=${String((d/UU).toFixed(0)).padStart(5)} uu: Eindringen max ${(rows.get('max'+d)/UU).toFixed(1)} uu${rows.has(d)?'  <- '+rows.get(d):''}`);
assert.equal(bad,0,`${bad} von ${runs} Läufen: Auto sackt/steckt an der Tor-Ecke (tiefstes Eindringen ${(worst.minS/UU).toFixed(1)} uu bei ${worst.tag})`);

/* ---- Ball an Pfosten/Latte: rollt/fällt an der Wand neben dem Tor herunter, darf nie in die Fläche eindringen oder springen ---- */
{
  const {updateBall}=P;const {BALL_RA,BALL_MAX}=await import('../js/config/constants.js');
  let n=0,worstS=Infinity,worstJump=0;
  for(const sz of [1,-1])for(const side of [1,-1])for(const d of [-200,-120,-60,-30,0,30,60,120,300].map(u))for(const vz of [0,400,1500])for(const y0 of [GH+u(700),GH-u(100)]){
    G.state='play';ball.pos.set(side*(GW+d),y0,sz*(B-BALL_RA-.01));ball.vel.set(0,0,sz*u(vz));ball.angVel.set(0,0,0);ball.q.identity();n++;
    let prev=ball.pos.clone(),spP=ball.vel.length();
    for(let i=0;i<Math.round(3/DT);i++){updateBall(DT);
      const sp=ball.vel.length();assert.ok(Number.isFinite(sp)&&sp<=BALL_MAX*1.001,'Ball: Tempo explodiert');
      worstS=Math.min(worstS,sdf(ball.pos.x,ball.pos.y,ball.pos.z)-BALL_RA);
      worstJump=Math.max(worstJump,ball.pos.distanceTo(prev)-Math.max(sp,spP)*DT-u(2));prev.copy(ball.pos);spP=sp;}
  }
  console.log(`Ball: ${n} Läufe, tiefstes Eindringen ${(worstS/UU).toFixed(2)} uu, größter Positionssprung über Tempo ${(worstJump/UU).toFixed(2)} uu`);
  assert.ok(worstS>=-u(.5),`Ball dringt in die Fläche ein (${(worstS/UU).toFixed(2)} uu)`);
  assert.ok(worstJump<=u(2),`Ball springt an der Tor-Ecke (${(worstJump/UU).toFixed(2)} uu)`);
}

/* ---- Grafik = Kollision: Netz-Punkte des Tors (goalShell, von arena.js benutzt) liegen auf sdf = 0, auch an den Pfosten-Ecken (Torlinie, wo die Rundung bei 0 beginnt) ---- */
{
  const {goalShell}=await import('../js/sdf.js');
  const sh=goalShell(6);let mx=0,front=0;
  for(let i=0;i<sh.pos.length;i+=3)for(const sz of [1,-1]){const e=Math.abs(sdf(sh.pos[i],sh.pos[i+1],sz*sh.pos[i+2]));mx=Math.max(mx,e);if(Math.abs(sh.pos[i+2]-B)<1e-9)front++;}
  assert.ok(front>0,'Netz hat Punkte an der Torlinie (Pfosten-Ecken)');assert.ok(mx<1e-6,`Netz-Punkt nicht auf sdf=0: ${mx}`);
  console.log(`Netz: ${sh.pos.length/3} Punkte (davon ${front} an der Torlinie) auf sdf = 0 (max ${mx.toExponential(1)}); Wand/Rampe um das Tor baut arena.js aus derselben sdf`);
}
console.log('torecke.test.mjs OK');
