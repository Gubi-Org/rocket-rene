/* Vier-Rad-Fahrmodell (H.MODEL 'rs4'): das Auto ist IMMER ein Starrkörper (pos, vel, q, ang; Masse 180, Trägheit der Octane-Box wie RS _BulletSetup/calculateLocalInertia)
   und fährt auf vier Radstrahlen mit Federn und Rad-Reibung. Möglichst getreuer Nachbau von RocketSim (MIT, github.com/ZealanL/RocketSim):
   btVehicleRL.cpp (updateVehicleFirst/Second, rayCast, updateSuspension, calcFrictionImpulses/applyFrictionImpulses), btContactConstraint.cpp (resolveSingleBilateral, resolveSingleCollision)
   und Car.cpp (_PreTickUpdate, _UpdateWheels, _UpdateJump, _UpdateDoubleJumpOrFlip, _UpdateAirTorque, _UpdateAutoRoll, _UpdateAutoFlip, _FinishPhysicsTick, Sticky-Kraft).
   Reihenfolge eines Ticks wie RS (Arena::Step): 1) updateVehicleFirst: Radstrahlen gegen das Abstandsfeld, Reibungsimpulse aus dem Zustand des Vorticks; 2) _UpdateWheels (Gas/Bremse/Lenkwinkel/Haftung für den NÄCHSTEN Tick, Sticky-Kraft);
   3) Luftdrehmoment bei < 3 Rädern; 4) Sprung, Auto-Flip, Doppelsprung/Flip, AutoRoll; 5) updateVehicleSecond: Federimpulse und Reibungsimpulse am Kontaktpunkt; 6) Boost; danach Bullet-Schritt:
   Kräfte (Gravität, Sticky, Boost, Sprung halten, Luft-Gas) auf die Geschwindigkeit, Lage und Ort bewegen, Hitbox gegen die Arena (physics.js worldContact), |v| ≤ 2300 und |ω| ≤ 5,5 erst am Tickende.
   Einheiten: Spiel-Einheiten (uu · UU); RS rechnet in BT = 50 uu. Alle Impulse sind hier "je Masse" (Δv, Δω): Feder a = (x·500·inv − Dämpfung·v)·Skala/180 (Längen und Tempi skalieren sich heraus),
   Seitenreibung Δv = 0,2·(m/3)·m_eff·v_quer·Haftfaktor·dt mit m_eff = 1/(1 + (r×a)ᵀ I⁻¹ (r×a)) je Rad (m = 180 -> Faktor 12/s).
   Ball (Phase 2): Die Radstrahlen treffen wie in RS (btDefaultVehicleRaycaster::castRay = btCollisionWorld::rayTest, nächster Treffer aller Körper) auch den Ball (Kugel mit dem Kollisionsradius R = BALL_RADIUS 91,25 uu).
   Ball-Treffer unterscheiden sich in RS (btVehicleRL.cpp rayCast/calcFrictionImpulses/updateSuspension) so von Arena-Treffern: Kontaktnormale = Trefferpunkt − Ballmittelpunkt; KEIN m_extraPushback (nur bei isStaticObject);
   m_isInContactWithWorld = false (Sticky-Kraft in Car.cpp _UpdateWheels nur bei Weltkontakt, die Richtung aber aus ALLEN Radnormalen); die Federgeschwindigkeit (m_velAtContactPoint) bleibt die des Chassis allein;
   resolveSingleBilateral (Seitenreibung) nimmt die Relativgeschwindigkeit zum Ball (v + ω×r) und den Nenner jacDiagAB = Auto- plus Ball-Anteil (Masse 30, Trägheit 2/5·m·r²); Rollreibung (Bremse) bildet v2 = Ball.v + Ball.ω × (Kontaktpunkt − Auto-Schwerpunkt)
   (RS-Eigenheit: getVelocityInLocalPoint des Bodens mit dem Auto-Hebel). Alle Impulse (Feder, Reibung) gehen NUR auf das Auto (applyImpulse(chassis)); der Ball bekommt von den Rädern nichts, seinen Stoß gibt allein die Hitbox (physics.js carBall).
   Bodenkontakt (Car.cpp isOnGround) = mindestens 3 Radstrahlen in Kontakt, gleich mit welchem Körper: darüber setzt _UpdateJump den Sprung, _UpdateDoubleJumpOrFlip hasFlipped/hasDoubleJumped/airTime zurück (= Flip-Reset, "vier Räder am Ball" ist der Sonderfall, RS genügen drei).
   Andere Autos (Phase 2): Die Radstrahlen treffen auch die Hitbox-Boxen der anderen Autos (Strahl gegen orientierte Box, nächster Treffer aller Körper zählt). Ein Auto-Treffer ist wie ein Ball-Treffer:
   Kontaktnormale = Flächennormale der Box, kein m_extraPushback, kein Weltkontakt (Sticky-Kraft nur bei Arena-Kontakt), die Federgeschwindigkeit ist die des eigenen Chassis allein, die Seitenreibung
   (resolveSingleBilateral) nimmt die Relativgeschwindigkeit zum anderen Auto (v + ω × r) und den Nenner mit dessen Masse 180 und Box-Trägheit; Feder und Reibung wirken NUR auf das eigene Chassis
   (applyImpulse(m_chassisBody)), das getroffene Auto bekommt von den Rädern nichts. Bodenkontakt zählt ab 3 Radstrahlen auch auf einem Auto (Car.cpp isOnGround).
   Lokale Achsen: +x links, +y oben, +z vorwärts (Rechtssystem); Lenken > 0 = rechts = Drehung der Vorderräder um +y mit negativem Winkel. */
import {UU,R,CAR_HB,CAR_RAYS,CAR_WHEELS,CAR_REACH,CAR_RAY_REACH,GRAV,DT} from './config/constants.js';
import {CAR_MASS,BALL_MASS,SUSP_TRAVEL,SUSP_RAY_SUBTRACT,SUSP_SCALE_FRONT,SUSP_SCALE_BACK,SUSP_SPRING,SUSP_DAMP_COMPRESS,SUSP_DAMP_REBOUND,BT_CONTACT_DAMPING,
  CAR_AUTOFLIP_IMPULSE,CAR_AUTOFLIP_TORQUE,CAR_AUTOFLIP_TIME,CAR_AUTOFLIP_NORMZ_THRESH,CAR_AUTOFLIP_ROLL_THRESH} from './config/rl.js';
import {V,clamp} from './util.js';
import {sdf,normalAt} from './sdf.js';
import {tq,tv} from './scratch.js';
import {emit} from './events.js';
import {H,curve,steerAngle} from './config/handling.js';
import {worldContact,reach,startFlip,autoRoll,carRoll,CONTACT_HOLD} from './physics.js';
import {newBox,setBox,rayBox,RAYN,inertiaTerm} from './carbox.js';

/* ---------- Konstanten ---------- */
const TRAVEL=SUSP_TRAVEL*UU,SUB=SUSP_RAY_SUBTRACT*UU,ERP=.2;                       // RS MAX_SUSPENSION_TRAVEL, SUSPENSION_SUBTRACTION, Bullet m_erp
const FRIC_SCALE=BT_CONTACT_DAMPING*CAR_MASS/3;                                    // contactDamping · frictionScale (m/3) / m  ->  12 /s je Rad
const ROLL_FRIC_MAGIC=113.73963/3;                                                 // RS calcFrictionImpulses ROLLING_FRICTION_SCALE_MAGIC / 3 (Δv = Rollreibung · (m/3) · dt / m)
/* Rad i: f vorwärts, s seitlich (+ = links), y Höhe der Anbindung, len Strahllänge, rad Radius, rest = Ruhelänge der Feder (RS suspensionRestLength - MAX_SUSPENSION_TRAVEL), scale = Federkraft-Skala */
const WH=CAR_RAYS.map((r,i)=>{const rad=CAR_WHEELS[i].r;return{f:r.f,s:r.s,y:r.y,len:r.len,rad,rest:r.len-rad+SUB-TRAVEL,scale:i<2?SUSP_SCALE_FRONT:SUSP_SCALE_BACK,front:i<2};});
const IX=(CAR_HB.L*CAR_HB.L+CAR_HB.H*CAR_HB.H)/12,IY=(CAR_HB.L*CAR_HB.L+CAR_HB.W*CAR_HB.W)/12,IZ=(CAR_HB.W*CAR_HB.W+CAR_HB.H*CAR_HB.H)/12; // je Masse, um x (Nick), y (Gier), z (Roll)
const KL=['wl0','wl1','wl2','wl3'],KG=['wg0','wg1','wg2','wg3'],KP=['wp0','wp1','wp2','wp3'],KS=['ws0','ws1','ws2','ws3']; // Seiten-/Längshaftung, Nachschub, Federweg je Rad (Zustandsfelder, physics.js CAR_SIM_FIELDS)
/* Kontakt-Abstand (Bullet btCollisionShape::getContactBreakingThreshold = Winkel-Radius der Hitbox samt Versatz · gContactBreakingThreshold 0,02 BT): rund 2 uu */
const EPS=1e-4,SPEC=(Math.hypot(CAR_HB.L/2,CAR_HB.W/2,CAR_HB.H/2)+Math.hypot(CAR_HB.offF,CAR_HB.offU))*.02;

/* ---------- Zustand ---------- */
/* Alle Felder des Modells auf Anfang (place, lazy beim ersten Tick) */
export function vehicleReset(c){
  c.eF=0;c.brk=0;c.isFlip=false;c.cNx=0;c.cNy=1;c.cNz=0;
  for(let i=0;i<4;i++){c[KL[i]]=0;c[KG[i]]=0;c[KP[i]]=0;c[KS[i]]=WH[i].rest;}
  c.sprH=0;c.sprV=0;c.sprP=0;c.sprPw=0;c.sprR=0;c.sprRw=0;
  if(H.MODEL==='rs4')c.canFlip=true;
}

/* ---------- Hilfsvektoren ---------- */
const X=V(),Y=V(),Z=V(),A=V(),T1=V(),T2=V(),T3=V(),MEAN=V(),ACC=V(),CNV=V(),RP=V(),DV=V();
const BV=V();
const WR=WH.map(()=>({hp:V(),axle:V(),fwd:V(),pt:V(),n:V(),rel:V(),dv:V(),hit:false,onBall:false,onCar:false,oc:null,ob:null,x:0,vrel:0,inv:1,extra:0,sus:0}));
const OBOX=[newBox(),newBox(),newBox(),newBox(),newBox(),newBox(),newBox(),newBox()],OCAR=[],RAYREACH=CAR_RAY_REACH+CAR_REACH,RO=V();   // Boxen der nahen anderen Autos (Strahlen), Liste ihrer Autos
const trT={t:0};
/* I⁻¹ · v (je Masse) in Weltkoordinaten, Achsen X/Y/Z des Tickanfangs */
function iInv(v,out){const a=v.dot(X)/IX,b=v.dot(Y)/IY,d=v.dot(Z)/IZ;return out.set(0,0,0).addScaledVector(X,a).addScaledVector(Y,b).addScaledVector(Z,d);}
/* m_eff je Masse eines Kontaktpunkts rel (vom Schwerpunkt) für die Richtung a: 1 / (1 + (r×a)ᵀ I⁻¹ (r×a)) (RS btJacobianEntry getDiagonal / computeImpulseDenominator) */
function meffOf(rel,a){T3.crossVectors(rel,a);const x=T3.dot(X),y=T3.dot(Y),z=T3.dot(Z);return 1/(1+x*x/IX+y*y/IY+z*z/IZ);}
/* Impuls dv (Δv je Masse) am Punkt rel anwenden: v += dv, ω += I⁻¹ (rel × dv) */
function impulse(c,rel,dv){c.vel.add(dv);T1.crossVectors(rel,dv);c.ang.add(iInv(T1,T2));}

/* Radstrahl gegen das Abstandsfeld (Sphere-Tracing; RS: btCollisionWorld-Raycast gegen die Arena): p Start, d Einheitsrichtung, len Länge. true bei Treffer, trT.t = Abstand.
   Startet der Strahl schon im Festen, zählt der Treffer bei 0. Bei streifendem Einfall (Abstandsfeld nähert sich langsam) übernimmt nach 40 Schritten eine Bisektion bis len. */
function trace(p,d,len){
  let t=0;
  for(let k=0;k<40;k++){
    const s=sdf(p.x+d.x*t,p.y+d.y*t,p.z+d.z*t);
    if(s<=EPS){trT.t=Math.max(0,t);return true;}
    t+=s;if(t>len)return false;
  }
  let lo=t,hi=len;if(sdf(p.x+d.x*hi,p.y+d.y*hi,p.z+d.z*hi)>0)return false;
  for(let k=0;k<30;k++){const m=(lo+hi)/2;if(sdf(p.x+d.x*m,p.y+d.y*m,p.z+d.z*m)>0)lo=m;else hi=m;}
  trT.t=hi;return true;
}

/* Radstrahl gegen den Ball (Kugel, Radius R): p Start, d Einheitsrichtung, len Länge. Ergebnis: Abstand des ersten Treffers oder -1. Startet der Strahl im Inneren, zählt kein Treffer
   (Bullet-Strahlentest gegen konvexe Formen trifft nur von außen). */
function traceBall(p,d,len,ball){
  T3.copy(p).sub(ball.pos);
  const b=T3.dot(d),cc=T3.lengthSq()-R*R;
  if(cc<=0)return -1;
  const disc=b*b-cc;if(disc<0)return -1;
  const t=-b-Math.sqrt(disc);
  return t>=0&&t<=len?t:-1;
}
/* Geschwindigkeit eines Ballpunkts mit dem Hebel rel (vom Ballmittelpunkt oder, wie RS in der Rollreibung, vom Auto-Schwerpunkt): v + ω × rel */
function ballPointVel(ball,rel,out){return out.crossVectors(ball.angVel,rel).add(ball.vel);}
/* meffOf mit Ball als zweitem Körper: jacDiagAB = 1/m1 + (r1×a)ᵀI1⁻¹(r1×a) + 1/m2 + (r2×a)ᵀI2⁻¹(r2×a), je Auto-Masse; Ball: Masse 30, I = 2/5·m·R² (Kugel, RS calculateLocalInertia) */
function meffBall(rel,pt,a,ball){
  T3.crossVectors(rel,a);const x=T3.dot(X),y=T3.dot(Y),z=T3.dot(Z);
  T3.copy(pt).sub(ball.pos).cross(a);
  return 1/(1+x*x/IX+y*y/IY+z*z/IZ+CAR_MASS/BALL_MASS*(1+T3.lengthSq()/(.4*R*R)));
}

/* meffOf mit einem anderen Auto als zweitem Körper (Masse 180 = gleiche Masse, Box-Trägheit des anderen: Achsen box.u): rel = Hebel am eigenen Auto, rO = Hebel am anderen Auto */
function meffCar(rel,rO,a,box){
  T3.crossVectors(rel,a);const x=T3.dot(X),y=T3.dot(Y),z=T3.dot(Z);
  return 1/(2+x*x/IX+y*y/IY+z*z/IZ+inertiaTerm(box,rO,a));
}

/* ---------- Luftdrehmoment (RS _UpdateAirTorque) ----------
   Lokale Achsen: x = Nick (+ = Nase runter), y = Gier (+ = links), z = Roll (+ = nach rechts). Δω = (Eingabe·Drehmoment − ω·Dämpfung·(1−|Eingabe|)) · 0,0958738 je Achse.
   Flip: isFlip solange hasFlipped && flipT < 0,65 s; das Flip-Drehmoment wirkt bei < 3 Rädern (auch bei 1-2 Rädern: Wavedash), die Spieler-Steuerung (updateAir) nur bei 0 Rädern. */
function airTorque(c,dt,updateAir){
  const inp=c.input;
  T1.copy(c.ang).applyQuaternion(tq.copy(c.q).invert());
  let ax=0,ay=0,az=0,doAir=false;
  if(c.isFlip)c.isFlip=c.hasFlipped&&c.flipT<H.FLIP_TORQUE_T;
  if(c.isFlip){
    if(c.flipTx!==0||c.flipTz!==0){
      let tx=c.flipTx;
      if(tx!==0&&inp.pitch*tx<0){tx*=1-Math.min(1,Math.abs(inp.pitch));doAir=true;} // Flip-Cancel: Nick-Moment ×(1−|Gegen-Nick|)
      ax=tx;az=c.flipTz;
    }else doAir=true;                                                               // Stall: Luftsteuerung erlaubt
  }else doAir=true;
  if(c.autoFlipT>0)doAir=false;
  if(!updateAir)doAir=false;
  if(doAir){
    const pi=c.hasFlipped&&c.flipT<H.FLIP_PITCHLOCK_T?0:inp.pitch,yi=inp.slide?0:-inp.steer,ri=inp.roll||(inp.slide?inp.steer:0);
    const S=H.AIR_SCALE,Tq=H.AIR_TORQUE,D=H.AIR_DAMPING,m1=x=>1-Math.min(1,Math.abs(x));
    ax+=S*(Tq[0]*pi-D[0]*m1(pi)*T1.x);ay+=S*(Tq[1]*yi-D[1]*m1(yi)*T1.y);az+=S*(Tq[2]*ri-D[2]*T1.z);
  }
  if(ax!==0||ay!==0||az!==0){T1.set(ax*dt,ay*dt,az*dt).applyQuaternion(c.q);c.ang.add(T1);}
  if(inp.throttle!==0)ACC.addScaledVector(Z,inp.throttle*H.AIR_THROTTLE);            // Luft-Gas gilt bei jedem Zustand mit < 3 Rädern
}

/* ---------- ein Tick ---------- */
export function updateVehicle(c,dt,ball=null,others=null){
  if(c.eF===undefined)vehicleReset(c);
  if(c.contact===undefined){c.contact=0;c.autoFlipT=0;c.autoFlipS=1;c.didJump=0;}  // wie updateCar (alt): lazy initialisierte Felder
  if(c.wheels===undefined)c.wheels=0;
  if(c.xCd===undefined)c.xCd=0;
  const inp=c.input;
  X.set(1,0,0).applyQuaternion(c.q);Y.set(0,1,0).applyQuaternion(c.q);Z.set(0,0,1).applyQuaternion(c.q);
  const wasBoost=c.boosting;c.boosting=false;c.bumpCd-=dt;c.stickCd=0;
  const jp=!!inp.jumpPressed,hadContact=c.contact>0;
  /* Supersonic (RS _PostTickUpdate des Vorticks) */
  const spd0=c.vel.length();
  c.sup=c.sup&&c.superT<H.SUPER_KEEP_T?spd0>=H.SUPER_KEEP:spd0>=H.SUPER;
  if(c.sup)c.superT+=dt;else c.superT=0;
  const fs0=c.vel.dot(Z),fsAbs=Math.abs(fs0);                                       // Vorwärtstempo am Tickanfang (RS getForwardSpeed)
  ACC.set(0,-GRAV,0);

  /* ---- 1) updateVehicleFirst: Radstrahlen, Reibungsimpulse (aus Gas/Bremse/Haftung/Lenkwinkel des Vorticks) ---- */
  /* nahe andere Autos: nur deren Boxen kommen als Strahlenziel in Frage */
  let nO=0;
  if(others)for(const o of others){
    if(o===c||o.dead>0||nO>=OBOX.length)continue;
    if(!(RO.subVectors(o.pos,c.pos).length()<=RAYREACH))continue;                  // weit weg (oder ungültiger Zustand): kein Strahlenziel
    setBox(o,OBOX[nO]);OCAR[nO]=o;nO++;
  }
  let nW=0,nB=0,nN=0;MEAN.set(0,0,0);                                                 // nW = Räder mit Kontakt (Arena, Ball oder Auto), nB = davon am Ball, nN = davon an Ball oder Auto (kein Weltkontakt)
  for(let i=0;i<4;i++){
    const w=WH[i],r=WR[i];
    r.hp.copy(c.pos).addScaledVector(X,w.s).addScaledVector(Y,w.y).addScaledVector(Z,w.f);
    const th=w.front?-c.steerA:0,cs=Math.cos(th),sn=Math.sin(th);
    r.axle.copy(X).multiplyScalar(cs).addScaledVector(Z,-sn);                         // Radachse nach links, um die Karosserie-Oben gedreht (Lenkwinkel des Vorticks)
    r.fwd.copy(Z).multiplyScalar(cs).addScaledVector(X,sn);
    A.copy(Y).negate();
    r.extra=c[KP[i]];r.dv.set(0,0,0);r.onBall=false;r.onCar=false;
    const tA=trace(r.hp,A,w.len)?trT.t:-1;                                             // Arena
    const tB=ball?traceBall(r.hp,A,w.len,ball):-1;                                     // Ball (nächster Treffer gewinnt, wie btCollisionWorld::rayTest)
    let tK=-1,kk=-1;                                                                   // andere Autos: nächster Treffer
    for(let k=0;k<nO;k++){const t=rayBox(r.hp,A,w.len,OBOX[k]);if(t>=0&&(tK<0||t<tK)){tK=t;kk=k;CNV.copy(RAYN);}}
    let best=tA,kind=0;                                                                // nächster Treffer aller Körper: Arena 0, Ball 1, Auto 2
    if(tB>=0&&(best<0||tB<best)){best=tB;kind=1;}
    if(tK>=0&&(best<0||tK<best)){best=tK;kind=2;}
    if(best>=0){
      r.onBall=kind===1;r.onCar=kind===2;
      const t=best;
      r.hit=true;r.pt.copy(r.hp).addScaledVector(A,t);
      if(r.onCar){r.oc=OCAR[kk];r.ob=OBOX[kk];r.n.copy(CNV);}                          // Auto: Flächennormale der Box
      else if(r.onBall)r.n.copy(r.pt).sub(ball.pos).divideScalar(R);else normalAt(r.pt,r.n); // Ball: Normale vom Ballmittelpunkt zum Trefferpunkt
      r.sus=clamp(t-w.rad,w.rest-TRAVEL,w.rest+TRAVEL);r.x=w.rest-r.sus;
      r.rel.copy(r.pt).sub(c.pos);
      T1.crossVectors(c.ang,r.rel).add(c.vel);                                         // Geschwindigkeit des Karosserie-Punkts am Kontakt (RS m_velAtContactPoint: nur das Chassis, auch beim Ball)
      const den=r.n.dot(Y),pv=r.n.dot(T1);
      if(den>.1){r.inv=1/den;r.vrel=pv*r.inv;}else{r.vrel=0;r.inv=10;}
      const thr=w.rest+w.rad-SUB;                                                      // Nachschub bei starkem Einfedern (RS m_extraPushback, nur bei statischem Gegenstück = Arena, nicht beim Ball; bleibt bis zum nächsten Treffer-freien Tick stehen)
      if(kind===0&&t<thr){
        const me=meffOf(r.rel,r.n),err=ERP*(thr-t)/dt-pv;
        r.extra=Math.max(0,err*me)/4;c[KP[i]]=r.extra;
      }
      nW++;if(r.onBall)nB++;if(kind!==0)nN++;MEAN.add(r.n);
    }else{
      r.hit=false;r.sus=w.rest+TRAVEL;r.x=-TRAVEL;r.vrel=0;r.inv=1;r.extra=0;c[KP[i]]=0;
    }
    c[KS[i]]=r.sus;
  }
  if(nW>0)MEAN.normalize();else MEAN.set(0,1,0);
  const onGround=nW>=3;
  /* Reibungsimpulse je Rad (RS calcFrictionImpulses): Seitenimpuls wie resolveSingleBilateral, Längs = Motor oder Rollreibung/Bremse; wirkt erst in updateVehicleSecond */
  for(let i=0;i<4;i++){
    const r=WR[i];if(!r.hit)continue;
    A.copy(r.axle);A.addScaledVector(r.n,-A.dot(r.n));const al=A.length();if(al<1e-9)continue;A.divideScalar(al);   // Achse in die Kontaktebene projiziert
    T2.crossVectors(A,r.n);const fl=T2.length();if(fl<1e-9)continue;T2.divideScalar(fl);                           // Rad-Vorwärts (Achse × Normale)
    T1.crossVectors(c.ang,r.rel).add(c.vel);                                                                       // Geschwindigkeit am Kontaktpunkt
    let side,lon=0;
    if(r.onBall){                                                                                                  // Ball als zweiter Körper (resolveSingleBilateral): Relativgeschwindigkeit, Nenner mit Ball
      ballPointVel(ball,RP.copy(r.pt).sub(ball.pos),BV);
      side=-FRIC_SCALE*meffBall(r.rel,r.pt,A,ball)*A.dot(T1.sub(BV))*c[KL[i]]*dt;   // T1 = Relativgeschwindigkeit v1 − v2
      if(c.eF===0&&c.brk){                                                                                          // Rollreibung: v2 mit dem Auto-Hebel (RS-Eigenheit)
        ballPointVel(ball,r.rel,BV);T1.crossVectors(c.ang,r.rel).add(c.vel).sub(BV);
      }
    }else if(r.onCar){                                                                                              // anderes Auto als zweiter Körper: Relativgeschwindigkeit, Nenner mit dessen Masse und Trägheit
      const o=r.oc;RP.copy(r.pt).sub(o.pos);BV.crossVectors(o.ang,RP).add(o.vel);
      side=-FRIC_SCALE*meffCar(r.rel,RP,A,r.ob)*A.dot(T1.sub(BV))*c[KL[i]]*dt;
      if(c.eF===0&&c.brk){BV.crossVectors(o.ang,r.rel).add(o.vel);T1.crossVectors(c.ang,r.rel).add(c.vel).sub(BV);} // Rollreibung: v2 mit dem Hebel des eigenen Autos (RS-Eigenheit)
    }else side=-FRIC_SCALE*meffOf(r.rel,A)*A.dot(T1)*c[KL[i]]*dt;
    if(c.eF===0){
      if(c.brk){const lim=c.brk*H.BRAKE/4;lon=-clamp(T2.dot(T1)*ROLL_FRIC_MAGIC,-lim,lim)*c[KG[i]]*dt;}
    }else lon=c.eF*(H.ACCEL/4)*c[KG[i]]*dt;
    r.dv.copy(A).multiplyScalar(side).addScaledVector(T2,lon);
  }
  c.wheels=nW;c.ballWheels=nB;c.onSurf=onGround;c.n.copy(MEAN);                       // ballWheels: nur zur Anzeige/Prüfung, wird jeden Tick neu bestimmt (kein Zustand)

  /* ---- 2) _UpdateWheels: Gas, Bremse, Lenkwinkel, Haftung, Sticky-Kraft (gelten ab dem nächsten Tick) ---- */
  c.hb=inp.slide?Math.min(1,c.hb+H.HB_RISE*dt):Math.max(0,c.hb-H.HB_FALL*dt);
  const rt=inp.boost&&c.boost>0?1:inp.throttle;
  let realBrake=0,engT=rt,dsc=curve(H.DRIVE,fsAbs);
  if(!inp.slide){
    if(Math.abs(rt)>=H.THR_DEADZONE){if(fsAbs>H.STOP_SPD&&Math.sign(rt)!==Math.sign(fs0)){realBrake=1;engT=0;}}  // gegen die Fahrtrichtung: volle Bremse, kein Antrieb
    else{engT=0;realBrake=fsAbs<H.STOP_SPD?1:H.COAST_FACTOR;}                                                      // Ausrollen
  }
  if(nW<3)dsc/=4;
  c.eF=engT*dsc;c.brk=realBrake;
  c.steerA=inp.steer*steerAngle(fsAbs,c.hb);
  for(let i=0;i<4;i++){
    const r=WR[i];if(!r.hit)continue;
    T1.crossVectors(c.ang,T2.copy(r.hp).sub(c.pos)).add(c.vel);                      // RS: am Anbindungspunkt, nicht am Kontakt
    T3.crossVectors(r.axle,r.n);                                                    // longDir = latDir × Normale (nicht normiert wie RS)
    const base=Math.abs(T1.dot(r.axle));
    const inpC=base>H.SLIP_MIN?base/(Math.abs(T1.dot(T3))+base):0;
    let lat=curve(H.LAT,inpC),lng=1;
    if(c.hb>0){lat*=(H.HB_LAT-1)*c.hb+1;lng*=(curve(H.HB_LONG,inpC)-1)*c.hb+1;}
    if(rt===0){const sf=curve(H.NON_STICKY,r.n.y);lat*=sf;lng*=sf;}
    c[KL[i]]=lat;c[KG[i]]=lng;
  }
  if(nW>nN){ // Sticky-Kraft (RS _UpdateWheels: ab einem Rad mit Weltkontakt = m_isInContactWithWorld, Ball und andere Autos zählen nicht), Richtung = mittlere Normale aller Räder mit Kontakt
    const full=rt!==0||fsAbs>H.STOP_SPD,sc=H.STICKY_BASE+(full?1-Math.abs(MEAN.y):0);
    ACC.addScaledVector(MEAN,-sc*GRAV);
  }

  /* ---- 3) Luftdrehmoment ---- */
  if(nW<3)airTorque(c,dt,nW===0);else c.isFlip=false;

  /* ---- 4) Sprung (RS _UpdateJump) ---- */
  if(onGround&&!c.jumping){if(c.didJump&&c.jumpT<H.JUMP_RESET_T){/* Sprung noch nicht zurücksetzen (verlässt gerade den Boden) */}else{c.didJump=0;c.jumpT=0;}}
  if(c.jumping){c.jumping=c.jumpT<H.JUMP_MIN_T-1e-9||(inp.jumpHeld&&c.jumpT<H.JUMP_HOLD_T-1e-9);}
  else if(onGround&&jp){c.jumping=true;c.jumpT=0;c.vel.addScaledVector(Y,H.JUMP_IMPULSE);emit('jump',c);}
  if(c.jumping){c.didJump=1;ACC.addScaledVector(Y,H.JUMP_HOLD_ACC*(c.jumpT<H.JUMP_MIN_T-1e-9?H.JUMP_PRE_SCALE:1));}
  if(c.jumping||c.didJump)c.jumpT+=dt;

  /* ---- 5) Auto-Flip (RS _UpdateAutoFlip): Sprung-Flanke + Körperkontakt des Vorticks + Kontaktnormale fast waagerecht + fast umgedreht ---- */
  if(jp&&hadContact&&c.cNy>CAR_AUTOFLIP_NORMZ_THRESH){
    const roll=carRoll(c);
    if(roll>CAR_AUTOFLIP_ROLL_THRESH){
      CNV.set(c.cNx,c.cNy,c.cNz);const rn=-X.dot(CNV);
      c.autoFlipS=Math.abs(rn)<1e-3?(c.autoFlipS||1):Math.sign(rn);
      c.autoFlipT=CAR_AUTOFLIP_TIME*(roll/Math.PI);
      c.vel.addScaledVector(Y,-CAR_AUTOFLIP_IMPULSE*UU);emit('jump',c);
    }
  }
  if(c.autoFlipT>0){c.ang.addScaledVector(Z,CAR_AUTOFLIP_TORQUE*c.autoFlipS*dt);c.autoFlipT=Math.max(0,c.autoFlipT-dt);}

  /* ---- 6) Doppelsprung / Flip (RS _UpdateDoubleJumpOrFlip) ---- */
  if(onGround){c.canFlip=true;c.hasFlipped=false;c.airT=0;c.flipT=0;}
  else{
    if(c.didJump&&!c.jumping)c.airT+=dt;else c.airT=0;
    if(jp&&c.airT<H.FLIP_WINDOW&&c.canFlip&&!(c.autoFlipT>0)){const hf=c.hasFlipped;startFlip(c);if(c.hasFlipped&&!hf)c.isFlip=true;}
  }
  if(c.isFlip){
    c.flipT+=dt;
    if(c.flipT<=H.FLIP_TORQUE_T&&c.flipT>=H.FLIP_DAMP_FROM&&(c.vel.y<0||c.flipT<H.FLIP_DAMP_UNTIL_FALL))c.vel.y*=Math.pow(H.FLIP_DAMP_FACTOR,dt/DT); // senkrechtes Tempo dämpfen
  }else if(c.hasFlipped)c.flipT+=dt;

  /* ---- 7) AutoRoll (RS _UpdateAutoRoll) ---- */
  if(inp.throttle!==0&&((nW>0&&nW<4)||hadContact)){
    if(nW>0)autoRoll(c,MEAN,dt);else autoRoll(c,CNV.set(c.cNx,c.cNy,c.cNz),dt);
  }

  /* ---- 8) updateVehicleSecond: Federimpulse und Reibungsimpulse am Kontaktpunkt ---- */
  for(let i=0;i<4;i++){
    const w=WH[i],r=WR[i];if(!r.hit)continue;
    let a=(r.x*SUSP_SPRING*r.inv-(r.vrel<0?SUSP_DAMP_COMPRESS:SUSP_DAMP_REBOUND)*r.vrel)*w.scale/CAR_MASS;
    if(a<0)a=0;
    if(a!==0||r.extra!==0)impulse(c,r.rel,DV.copy(r.n).multiplyScalar(a*dt+r.extra));
  }
  for(let i=0;i<4;i++){
    const r=WR[i];if(!r.hit||(r.dv.x===0&&r.dv.y===0&&r.dv.z===0))continue;
    RP.copy(r.rel).addScaledVector(Y,-Y.dot(r.rel));                               // Angriffspunkt in der Fahrzeugebene (ohne Höhe)
    impulse(c,RP,r.dv);
  }

  /* ---- 9) Boost (RS _UpdateBoost) ---- */
  if(c.boost>0&&((inp.boost)||(wasBoost&&c.boostT<H.BOOST_MIN_T-1e-9))){
    c.boosting=true;c.boostT=(wasBoost?c.boostT:0)+dt;c.boost=Math.max(0,c.boost-H.BOOST_USE*dt);
    ACC.addScaledVector(Z,onGround?H.BOOST_GROUND:H.BOOST_AIR);
  }else c.boostT=0;

  /* ---- Bullet-Schritt: Kräfte, Lage und Ort, Hitbox gegen die Arena ---- */
  c.vel.addScaledVector(ACC,dt);
  const w=c.ang.length();
  if(w>1e-9)c.q.premultiply(tq.setFromAxisAngle(tv.copy(c.ang).divideScalar(w),w*dt)).normalize();
  c.pos.addScaledVector(c.vel,dt);
  let touch=false;
  const s2=sdf(c.pos.x,c.pos.y,c.pos.z);
  if(s2<CAR_REACH){
    normalAt(c.pos,CNV);const rc=reach(c,CNV,true);
    if(s2<rc+SPEC){ // Bullet legt Kontaktpunkte schon unter dem Kontakt-Abstand (Kontakt-Abstand SPEC, rund 2 uu) an; der Solver lässt die Annäherung bis gap/dt zu
      if(s2<rc)c.pos.addScaledVector(CNV,rc-s2);
      worldContact(c,CNV,dt,true,Math.max(0,s2-rc));touch=true;
      c.cNx=CNV.x;c.cNy=CNV.y;c.cNz=CNV.z;
    }
  }
  c.contact=touch?CONTACT_HOLD:0;
  /* RS _FinishPhysicsTick: Begrenzung erst jetzt */
  const sv=c.vel.length();if(sv>H.MAX_SPEED)c.vel.multiplyScalar(H.MAX_SPEED/sv);
  const aw=c.ang.length();if(aw>H.MAX_ANG)c.ang.multiplyScalar(H.MAX_ANG/aw);
  /* Felder für den Rest des Spiels (Kamera, Eingabe, Bots, Netz): Gierrate um die Radnormale, Vorwärtstempo */
  c.yawW=c.ang.dot(c.n);
  c.fs=c.vel.dot(Z.set(0,0,1).applyQuaternion(c.q));
  c.sprH=0;c.sprV=0;c.sprP=0;c.sprPw=0;c.sprR=0;c.sprRw=0;
}
