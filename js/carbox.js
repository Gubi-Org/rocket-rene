/* Box-Geometrie der Auto-Hitbox für das Vier-Rad-Modell (H.MODEL 'rs4'): Strahl gegen orientierte Box, Kontaktpunkte zweier Boxen (Flächen-Clipping, Kante-Kante)
   und der Impuls-Löser für Auto gegen Auto (Sequential Impulses). Kein Zustand außer festen Hilfsobjekten, kein Zufall.
   Vorbild RocketSim (MIT, github.com/ZealanL/RocketSim) mit Bullet 3.24:
   - Strahl: btDefaultVehicleRaycaster::castRay = btCollisionWorld::rayTest, nächster Treffer aller Körper (auch anderer Autos). Die Hitbox ist eine btBoxShape; Strahl von innen trifft nicht.
   - Kontakt Box-Box: btBoxBoxDetector (SAT über 15 Achsen, Flächen-Clipping bis 4 Punkte, bei Kante-Kante ein Punkt). Hier bis 8 Punkte, Flächen mit Vorrang vor Kanten (Faktor 0,95 wie btBoxBoxDetector).
   - Löser: Bullet btSequentialImpulseConstraintSolver; Normalimpuls mit Akkumulation, Reibung eine Richtung je Punkt, begrenzt auf μ·Normalimpuls (Arena.cpp _BtCallback_OnCarCarCollision setzt Reibung 0,09 und Restitution 0,1),
     Restitution nur über 0,2 BT/s Annäherung. Beide Autos Masse 180 (hier "je Masse" gerechnet: Masse 1), Trägheit der Box wie RS btBoxShape::calculateLocalInertia (siehe CAR_HB, IX/IY/IZ).
   Koordinaten der Box: Mittelpunkt = Auto-Ursprung + vorwärts·offF + hoch·offU, Halbkanten (W/2, H/2, L/2) in den lokalen Achsen x (links), y (oben), z (vorwärts). */
import {CAR_HB,BALL_REST_SPD,UU} from './config/constants.js';
import {CARCAR_FRICTION,CARCAR_RESTITUTION} from './config/rl.js';
import {V} from './util.js';

const mkBox=()=>({c:V(),u:[V(),V(),V()],h:[0,0,0]});
const IXYZ=[(CAR_HB.L*CAR_HB.L+CAR_HB.H*CAR_HB.H)/12,(CAR_HB.L*CAR_HB.L+CAR_HB.W*CAR_HB.W)/12,(CAR_HB.W*CAR_HB.W+CAR_HB.H*CAR_HB.H)/12]; // je Masse um x (Nick), y (Gier), z (Roll)
const EPS=1e-6;

/* Box eines Autos (aus c.pos und c.q; rs4 hat keine Federpose) */
export function setBox(car,o){
  o.u[0].set(1,0,0).applyQuaternion(car.q);o.u[1].set(0,1,0).applyQuaternion(car.q);o.u[2].set(0,0,1).applyQuaternion(car.q);
  o.c.copy(car.pos).addScaledVector(o.u[2],CAR_HB.offF).addScaledVector(o.u[1],CAR_HB.offU);
  o.h[0]=CAR_HB.W/2;o.h[1]=CAR_HB.H/2;o.h[2]=CAR_HB.L/2;
  return o;
}
export const newBox=mkBox;

/* I⁻¹ · v (je Masse) in Weltkoordinaten für eine Box mit den Achsen o.u */
export function invIBox(o,v,out){
  const a=v.dot(o.u[0])/IXYZ[0],b=v.dot(o.u[1])/IXYZ[1],d=v.dot(o.u[2])/IXYZ[2];
  return out.set(0,0,0).addScaledVector(o.u[0],a).addScaledVector(o.u[1],b).addScaledVector(o.u[2],d);
}
/* (r×a)ᵀ I⁻¹ (r×a) je Masse (Trägheitsanteil von Hebel r und Richtung a) */
const _t=V();
export function inertiaTerm(o,r,a){
  _t.crossVectors(r,a);const x=_t.dot(o.u[0]),y=_t.dot(o.u[1]),z=_t.dot(o.u[2]);
  return x*x/IXYZ[0]+y*y/IXYZ[1]+z*z/IXYZ[2];
}

/* ---------- Strahl gegen Box ---------- */
export const RAYN=V();   // Flächen-Normale des letzten Treffers (Welt, zeigt zum Strahlursprung hin)
const _o=V();
/* p Start, d Einheitsrichtung, len Länge. Rückgabe: Abstand des Treffers oder -1 (Start im Inneren trifft nicht, wie Bullet-Strahltest gegen konvexe Formen) */
export function rayBox(p,d,len,box){
  _o.copy(p).sub(box.c);
  let t0=0,t1=len,ax=-1,sg=1,inside=true;
  for(let i=0;i<3;i++){
    const o=_o.dot(box.u[i]),dd=d.dot(box.u[i]),h=box.h[i];
    if(Math.abs(o)>h)inside=false;
    if(Math.abs(dd)<1e-12){if(Math.abs(o)>h)return -1;continue;}
    let ta=(-h-o)/dd,tb=(h-o)/dd;                              // Eintritt an der Seite, von der der Strahl kommt: Normale = -sign(dd)
    if(ta>tb){const x=ta;ta=tb;tb=x;}
    if(ta>t0){t0=ta;ax=i;sg=dd>0?-1:1;}
    if(tb<t1)t1=tb;
    if(t0>t1)return -1;
  }
  if(inside||ax<0)return -1;
  RAYN.copy(box.u[ax]).multiplyScalar(sg);
  return t0;
}

/* ---------- Kontakte Box gegen Box ---------- */
const MAXC=8;
/* Kontakt: p = Punkt (Mitte der beiden Oberflächenpunkte), pa/pb = Oberflächenpunkt auf A/B, d = Eindringtiefe; Löser-Felder jn (Normalimpuls), jt.x (Reibungsimpuls auf B entlang fd), fd (Reibungsrichtung), kn/kt, bias */
export const CT=Array.from({length:MAXC},()=>({p:V(),pa:V(),pb:V(),d:0,jn:0,jt:V(),fd:V(),kt:1,kn:1,bias:0,rA:V(),rB:V()}));
export const CN=V();      // Normale von A nach B
export let CDEPTH=0;      // größte Eindringtiefe
export const BA=mkBox(),BB=mkBox();
const S=V(),L=V(),NF=V(),NE=V(),EQA=V(),EQB=V(),RR=V(),Q1=V(),Q2=V();
let nContacts=0;

function overlapOn(Lx){
  let rA=0,rB=0;for(let i=0;i<3;i++){rA+=BA.h[i]*Math.abs(Lx.dot(BA.u[i]));rB+=BB.h[i]*Math.abs(Lx.dot(BB.u[i]));}
  return rA+rB-Math.abs(S.dot(Lx));
}
/* Polygon (Array von Vektoren) gegen Halbraum n·p <= off beschneiden (Sutherland-Hodgman) */
function clip(poly,n,off){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=n.dot(a)-off,db=n.dot(b)-off;
    if(da<=0)out.push(a);
    if((da<0&&db>0)||(da>0&&db<0))out.push(a.clone().lerp(b,da/(da-db)));
  }
  return out;
}
/* Kontaktpunkte der Autos a, b; liefert die Zahl der Punkte (0 = keine Überschneidung). Normale CN (A -> B), Tiefe CDEPTH, Punkte in CT. */
export function boxContacts(a,b){
  setBox(a,BA);setBox(b,BB);S.subVectors(BB.c,BA.c);
  let fBest=Infinity,fOwn=0,fIdx=0;
  for(let w=0;w<2;w++){const bx=w?BB:BA;
    for(let i=0;i<3;i++){const ov=overlapOn(bx.u[i]);if(ov<=0)return nContacts=0;
      if(ov<fBest){fBest=ov;fOwn=w;fIdx=i;NF.copy(bx.u[i]);if(S.dot(NF)<0)NF.negate();}}}
  let eBest=Infinity,eI=0,eJ=0;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    L.crossVectors(BA.u[i],BB.u[j]);const l=L.length();if(l<1e-6)continue;L.divideScalar(l);
    const ov=overlapOn(L);if(ov<=0)return nContacts=0;
    if(ov<eBest){eBest=ov;eI=i;eJ=j;NE.copy(L);if(S.dot(NE)<0)NE.negate();}}
  CDEPTH=0;let n=0;
  if(eBest<fBest*.95){ // Kante gegen Kante: ein Punkt (nächste Punkte der beiden Kanten)
    CN.copy(NE);CDEPTH=eBest;
    EQA.copy(BA.c);EQB.copy(BB.c);
    for(let k=0;k<3;k++){
      if(k!==eI)EQA.addScaledVector(BA.u[k],(BA.u[k].dot(CN)>=0?1:-1)*BA.h[k]);
      if(k!==eJ)EQB.addScaledVector(BB.u[k],(BB.u[k].dot(CN)>=0?-1:1)*BB.h[k]);
    }
    RR.subVectors(EQA,EQB);const dA=BA.u[eI],dB=BB.u[eJ],bb=dA.dot(dB),cc=dA.dot(RR),ff=dB.dot(RR),den=1-bb*bb;
    let s=den>EPS?(bb*ff-cc)/den:0;s=Math.max(-BA.h[eI],Math.min(BA.h[eI],s));
    let t=bb*s+ff;t=Math.max(-BB.h[eJ],Math.min(BB.h[eJ],t));
    const c=CT[0];c.pa.copy(EQA).addScaledVector(dA,s);c.pb.copy(EQB).addScaledVector(dB,t);c.p.addVectors(c.pa,c.pb).multiplyScalar(.5);c.d=eBest;
    n=1;
  }else{ // Fläche: Bezugsfläche der einen Box, die der anderen am meisten zugewandte Fläche wird auf die Randebenen beschnitten
    CN.copy(NF);CDEPTH=fBest;
    const R_=fOwn?BB:BA,I_=fOwn?BA:BB,nr=fOwn?Q1.copy(NF).negate():Q1.copy(NF);   // nr: nach außen aus der Bezugsbox in Richtung der anderen
    let m=0,md=-1;for(let i=0;i<3;i++){const d=Math.abs(I_.u[i].dot(nr));if(d>md){md=d;m=i;}}
    const sgn=I_.u[m].dot(nr)>0?-1:1,m1=(m+1)%3,m2=(m+2)%3;
    NE.copy(I_.u[m]).multiplyScalar(sgn);                                              // Außennormale der Fläche der anderen Box (zeigt zur Bezugsbox)
    Q2.copy(I_.c).addScaledVector(NE,I_.h[m]);
    let poly=[];
    for(const [s1,s2] of [[1,1],[-1,1],[-1,-1],[1,-1]])poly.push(Q2.clone().addScaledVector(I_.u[m1],s1*I_.h[m1]).addScaledVector(I_.u[m2],s2*I_.h[m2]));
    const k1=(fIdx+1)%3,k2=(fIdx+2)%3;
    for(const k of [k1,k2]){
      const off0=R_.c.dot(R_.u[k]);
      poly=clip(poly,R_.u[k],off0+R_.h[k]);if(!poly.length)break;
      poly=clip(poly,EQA.copy(R_.u[k]).negate(),-off0+R_.h[k]);if(!poly.length)break;
    }
    const fo=R_.c.dot(nr)+R_.h[fIdx];                                                  // Ebene der Bezugsfläche: nr·p = fo
    for(const p of poly){
      const dep=fo-nr.dot(p);if(dep<=0||n>=MAXC)continue;
      const c=CT[n++];c.d=dep;
      if(fOwn){c.pa.copy(p);c.pb.copy(p).addScaledVector(nr,dep);}else{c.pb.copy(p);c.pa.copy(p).addScaledVector(nr,dep);}
      c.p.addVectors(c.pa,c.pb).multiplyScalar(.5);
    }
    if(!n){const c=CT[n++];c.pa.copy(BA.c);c.pb.copy(BB.c);c.p.addVectors(BA.c,BB.c).multiplyScalar(.5);c.d=fBest;}
  }
  return nContacts=n;
}

/* ---------- Löser ---------- */
const VA=V(),VB=V(),TA=V(),TB=V(),TT=V(),FD=V();
const ITERS=10;
const FRIC_EPS=1.1920929e-7*(50*UU)**2;     // SIMD_EPSILON auf das Quadrat der Tangentialgeschwindigkeit in BT/s, umgerechnet auf Spiel-Einheiten (1 BT = 50 uu)
/* btPlaneSpace1 in RS-Koordinaten (x, y, z hoch) = unsere (x, z, y hoch): eine Richtung senkrecht zur Normale n -> out */
function planeSpace1(n,out){
  const nx=n.x,ny=n.z,nz=n.y;                                                  // n in RS-Achsen
  let px,py,pz;
  if(Math.abs(nz)>0.70710678){const k=1/Math.sqrt(ny*ny+nz*nz);px=0;py=-nz*k;pz=ny*k;}
  else{const k=1/Math.sqrt(nx*nx+ny*ny);px=-ny*k;py=nx*k;pz=0;}
  return out.set(px,pz,py);                                                    // zurück in unsere Achsen
}
/* Positionskorrektur (je halbe Tiefe auseinander, gleiche Massen) und Impulse an allen Kontakten von boxContacts(a,b). Danach a.vel/ang, b.vel/ang aktualisiert.
   Reibung wie Bullet (btSequentialImpulseConstraintSolver::convertContact, RS ohne SOLVER_USE_2_FRICTION_DIRECTIONS): je Kontaktpunkt EINE Reibungsrichtung, festgelegt beim Aufbau
   aus der tangentialen Relativgeschwindigkeit am Punkt (vor dem Lösen; ist sie praktisch null: btPlaneSpace1 der Normale); der Reibungsimpuls ist bei ±μ·Normalimpuls begrenzt.
   Je Durchgang erst alle Normalimpulse, dann alle Reibungsimpulse (Bullet-Reihenfolge). */
export function solveBoxes(a,b){
  const n=CN,mu=CARCAR_FRICTION;
  a.pos.addScaledVector(n,-CDEPTH/2);b.pos.addScaledVector(n,CDEPTH/2);   // Mittelpunkte um denselben Betrag mit
  const k=nContacts;
  for(let i=0;i<k;i++){const c=CT[i];
    c.pa.addScaledVector(n,-CDEPTH/2);c.pb.addScaledVector(n,CDEPTH/2);c.p.addVectors(c.pa,c.pb).multiplyScalar(.5);
    c.rA.subVectors(c.p,a.pos);c.rB.subVectors(c.p,b.pos);c.jn=0;c.jt.x=0;
    c.kn=2+inertiaTerm(BA,c.rA,n)+inertiaTerm(BB,c.rB,n);
    VA.crossVectors(a.ang,c.rA).add(a.vel);VB.crossVectors(b.ang,c.rB).add(b.vel);VB.sub(VA);   // Relativgeschwindigkeit B gegen A am Punkt
    const vn=VB.dot(n);
    c.bias=(-vn>BALL_REST_SPD)?-CARCAR_RESTITUTION*vn:0;                 // Restitution nur bei merklicher Annäherung (Bullet restitutionVelocityThreshold 0,2 BT/s)
    VB.addScaledVector(n,-vn);                                           // tangentialer Anteil
    if(VB.lengthSq()>FRIC_EPS)c.fd.copy(VB).normalize();else planeSpace1(n,c.fd);
    c.kt=2+inertiaTerm(BA,c.rA,c.fd)+inertiaTerm(BB,c.rB,c.fd);
  }
  for(let it=0;it<ITERS;it++){
    for(let i=0;i<k;i++){const c=CT[i];
      VA.crossVectors(a.ang,c.rA).add(a.vel);VB.crossVectors(b.ang,c.rB).add(b.vel);VB.sub(VA);
      const nj=Math.max(0,c.jn+(c.bias-VB.dot(n))/c.kn),dj=nj-c.jn;c.jn=nj;
      if(dj!==0)applyPair(a,b,c,TT.copy(n).multiplyScalar(dj));
    }
    for(let i=0;i<k;i++){const c=CT[i];
      VA.crossVectors(a.ang,c.rA).add(a.vel);VB.crossVectors(b.ang,c.rB).add(b.vel);VB.sub(VA);
      const lim=mu*c.jn,nj=Math.max(-lim,Math.min(lim,c.jt.x-VB.dot(c.fd)/c.kt)),dj=nj-c.jt.x;c.jt.x=nj;
      if(dj!==0)applyPair(a,b,c,TT.copy(c.fd).multiplyScalar(dj));
    }
  }
}
/* Impuls j (je Masse) am Kontakt c: auf B +j, auf A -j (am jeweiligen Hebel) */
function applyPair(a,b,c,j){
  b.vel.add(j);a.vel.sub(j);
  TA.crossVectors(c.rB,j);invIBox(BB,TA,TB);b.ang.add(TB);
  TA.crossVectors(c.rA,j);invIBox(BA,TA,TB);a.ang.sub(TB);
}
