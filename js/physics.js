/* Physik: kein DOM, keine Sounds/Partikel/UI. Ereignisse laufen synchron über den Event-Bus (events.js):
   jump(c), hit(c,punkt,tempo), pad(c,pad), demo(opfer,killer), ballInGoal(team)
   Autos wie in RocketSim (MIT, github.com/ZealanL/RocketSim; Werte in config/rl.js und config/handling.js, Maßstab UU): Der Boden ist ein Abstandsfeld (sdf),
   das Auto sitzt als Punkt (Ursprung = Schwerpunkt) CARH über der Fläche; Fahren, Lenken, Sprung, Flip (Drehmoment) und Luftsteuerung rechnen mit den RL-Zahlen.
   Hitbox = orientierte Box (CAR_HB) für Ball und Autos. Eine Physik für Offline, Online und Bots, ohne Zufall. */
import {GW,GOALZ,UU,R,BALL_RA,BALL_MAX,BALL_REST_SPD,BGRAV,CARH,CAR_HB,CAR_WHEELS,CAR_REACH,CAR_RAYS,CAR_RAY_REACH,BOOSTSPD,GRAV,DT} from './config/constants.js';
import {PAD_CYL_HEIGHT,BOOST_SPAWN,CAR_RESPAWN_Z,BALL_DRAG,BALL_MASS,CAR_MASS,BALL_FRICTION,BALL_RESTITUTION,ARENA_FRICTION,ARENA_RESTITUTION,BALL_MAX_ANG_SPEED,CARBALL_FRICTION,CARBALL_RESTITUTION,BALL_HIT_Z_SCALE,BALL_HIT_FWD_SCALE,BALL_HIT_MAX_REL_SPEED,BALL_HIT_CURVE,BALL_HIT_MIN_TICKS,CAR_AUTOFLIP_IMPULSE,CAR_AUTOFLIP_TORQUE,CAR_AUTOFLIP_TIME,CAR_AUTOFLIP_NORMZ_THRESH,CAR_AUTOFLIP_ROLL_THRESH,CARWORLD_FRICTION,CARWORLD_RESTITUTION} from './config/rl.js';
import {RESPAWN_SPOTS_BLUE,RESPAWN_SPOTS_ORANGE,kickoffSpots} from './config/kickoff.js';
import {UP,V,clamp} from './util.js';
import {sdf,normalAt} from './sdf.js';
import {tq,tq2,tv,tv2,tv3,tA,tB,tC,tD,tN,fwd,upOf} from './scratch.js';
import {emit} from './events.js';
import {G} from './state.js';
import {cars} from './car.js';
import {ball as ballMain} from './ball.js';
import {pads} from './pads.js';
import {H,AX,curve,steerAngle} from './config/handling.js';
import {boxContacts,solveBoxes,CT} from './carbox.js'; // Box-Kontakte Auto gegen Auto (rs4)
import {updateVehicle,vehicleReset} from './vehicle.js'; // Vier-Rad-Modell (H.MODEL 'rs4'); Zyklus mit vehicle.js ist ok: beide Module nutzen die Importe nur innerhalb von Funktionen

/* ---------- Auto ---------- */
const aF=V(),aU=V(),aR=V(),aW=V();
function alignTo(c,n){upOf(c,tv3);if(tv3.dot(n)>.99999)return;c.q.premultiply(tq.setFromUnitVectors(tv3,n)).normalize();}
/* Landung: Auto richtet sich an der Fläche aus (Dach-Landung kommt später) und sitzt danach CARH über ihr */
function land(c,n){
  const s0=sdf(c.pos.x,c.pos.y,c.pos.z),vn=c.vel.dot(n);lQ.copy(c.q);lW.copy(c.ang);{const m=lW.length();if(m>H.MAX_ANG)lW.multiplyScalar(H.MAX_ANG/m);} // RS begrenzt am Tickende (Car.cpp _FinishPhysicsTick)
  c.onSurf=true;c.n.copy(n);alignTo(c,n);c.hasFlipped=false;c.flipT=0;c.jumping=false;c.didJump=0;c.autoFlipT=0;c.contact=0;
  springLand(c,n,s0,vn);c.yawW=lW.dot(n);c.ang.set(0,0,0); // Gierrate bleibt als Zustand erhalten (RS: Winkelgeschwindigkeit läuft weiter)
  c.pos.addScaledVector(n,CARH-s0);if(vn<0)c.vel.addScaledVector(n,-vn);}
/* ---------- Federung (RS btVehicleRL.cpp updateSuspension; Werte rl.js / handling.js H.SUSP) ----------
   Das Auto am Boden bleibt als Basis-Pose (c.pos, c.q) starr CARH über der Fläche, damit Fahren, Lenken und Wände unverändert bleiben. Zusätzlich federt der Aufbau:
   sprH = Einfederung entlang der Flächen-Normale (Spiel-Einheiten, + = tiefer), sprV = Einfedertempo, sprP/sprPw = Nickwinkel (+ = Nase runter) und -tempo, sprR/sprRw = Rollwinkel und -tempo
   (kleine Winkel relativ zur Fläche, lokale Achsen x/z der Basis-Pose). Vier Radfedern (Anbindung = Radstrahl-Lage) wie in RS: F = max(0, k·Einfederung + Dämpfung·Tempo), Dämpfung 25 einfedernd / 40 ausfedernd;
   Last = Gravitation entlang der Normale + Sticky-Kraft; Trägheit der Hitbox-Box (IX Nick, IZ Roll). Antrieb und Reibung wirken am Schwerpunkt: kein Nicken beim Gasgeben.
   Die gefederte Pose (bodyPose) nutzen Ball-Kontakt, Auto-Auto-Kontakt und die Darstellung. In der Luft ist alles 0. */
const lQ=tq.clone(),lW=V(),lR=tq.clone(),lX=V(),lZ=V();
const SU=H.SUSP,SW=SU.wheels,SPR_MAX_ANG=.35,SPR_MAX_RATE=8,SPR_SUB=2;
function springOff(c){c.sprH=0;c.sprV=0;c.sprP=0;c.sprPw=0;c.sprR=0;c.sprRw=0;}
/* Landung: Einfedertempo = Annäherungstempo an die Fläche, Höhe/Schräglage/Nick- und Rolltempo der Luftlage werden in die Federung übernommen (statt hart auf CARH/flach zu setzen) */
function springLand(c,n,s0,vn){
  springOff(c);
  c.sprV=-vn;
  c.sprH=clamp(CARH-s0,-SU.lift,SU.xmax);
  lR.copy(c.q).invert().multiply(lQ);const sg=lR.w<0?-2:2;                    // Drehung Basis -> alte Lage, klein: Drehvektor ≈ 2·(x,y,z)
  c.sprP=clamp(sg*lR.x,-SPR_MAX_ANG,SPR_MAX_ANG);c.sprR=clamp(sg*lR.z,-SPR_MAX_ANG,SPR_MAX_ANG);
  lX.set(1,0,0).applyQuaternion(c.q);lZ.set(0,0,1).applyQuaternion(c.q);
  c.sprPw=clamp(lW.dot(lX),-SPR_MAX_RATE,SPR_MAX_RATE);c.sprRw=clamp(lW.dot(lZ),-SPR_MAX_RATE,SPR_MAX_RATE);
}
/* Ein Schritt der Federung; load = Last entlang der Normale (Spiel-Einheiten/s², Gravitation-Anteil + Sticky) */
function springStep(c,dt,load){
  if(c.sprH===undefined)springOff(c);
  const h=dt/SPR_SUB;let hh=c.sprH,hv=c.sprV,p=c.sprP,pw=c.sprPw,r=c.sprR,rw=c.sprRw;
  if(load<0)load=0;
  for(let it=0;it<SPR_SUB;it++){
    let a=0,tp=0,tr=0;
    for(const w of SW){
      const x=w.x0+hh+w.f*p-w.s*r,v=hv+w.f*pw-w.s*rw;
      let F=w.k*Math.min(x,SU.xmax)+w.cd*(v>0?SU.dc:SU.dr)*v;if(F<0)F=0;
      a+=F;tp+=F*w.f;tr+=F*w.s;}
    hv+=(load-a)*h;pw-=tp/IX*h;rw+=tr/IZ*h;
    hh+=hv*h;p+=pw*h;r+=rw*h;
    let m=-Infinity;for(const w of SW)m=Math.max(m,w.x0+hh+w.f*p-w.s*r);
    if(m>SU.xmax){hh-=m-SU.xmax;if(hv>0)hv=0;}                                   // voll eingefedert: Anschlag ohne Rückprall
    if(hh<-SU.lift){hh=-SU.lift;if(hv<0)hv=0;}                                   // Räder heben ab: Ende des Federwegs
    p=clamp(p,-SPR_MAX_ANG,SPR_MAX_ANG);r=clamp(r,-SPR_MAX_ANG,SPR_MAX_ANG);
  }
  c.sprH=hh;c.sprV=hv;c.sprP=p;c.sprPw=clamp(pw,-SPR_MAX_RATE,SPR_MAX_RATE);c.sprR=r;c.sprRw=clamp(rw,-SPR_MAX_RATE,SPR_MAX_RATE);
}
const bpX=tq.clone(),bpZ=tq.clone(),AXX=V(1,0,0),AXZ=V(0,0,1),bpU=V();
/* Gefederte Pose des Aufbaus: Lage = Basis · Nick · Roll, Ursprung um die Einfederung entlang der Basis-Oben-Achse versenkt. baseQ = Basis-Drehung (Standard c.q; die Darstellung gibt die geglättete c.vq) */
export function bodyPose(c,outPos,outQ,baseQ=c.q){
  const hh=c.onSurf?c.sprH||0:0,p=c.onSurf?c.sprP||0:0,r=c.onSurf?c.sprR||0:0;
  outQ.copy(baseQ);outPos.copy(c.pos);
  if(!hh&&!p&&!r)return;
  outPos.addScaledVector(bpU.set(0,1,0).applyQuaternion(baseQ),-hh);
  if(p)outQ.multiply(bpX.setFromAxisAngle(AXX,p));
  if(r)outQ.multiply(bpZ.setFromAxisAngle(AXZ,r));
}
/* Wie weit der Ursprung mindestens von einer Fläche mit der Normalen n entfernt sein muss, damit weder Hitbox noch Räder sie schneiden
   (Stützfunktion von Box und Radkugeln in Richtung zur Fläche; ein flach stehendes Auto ergibt genau CARH) */
/* Bullet rundet jede Box mit einem Rand von 0,04 BT = 2 uu (RS btBoxShape-Standard): die ebene Auflagefläche ist an jedem Rand 2 uu kleiner, Kanten sind gerundet */
const BOX_MARGIN=2*UU;
const WHEEL_MIN_UP=.1; // Auto-Oben · Fläche, ab dem die Räder als Auflagepunkte zählen (wie wheelsDown)
export function reach(c,n,noWheels=false){
  const d=aW.copy(n).negate().applyQuaternion(tq2.copy(c.q).invert());
  let s=CAR_HB.offU*d.y+CAR_HB.offF*d.z+(CAR_HB.W/2-BOX_MARGIN)*Math.abs(d.x)+(CAR_HB.H/2-BOX_MARGIN)*Math.abs(d.y)+(CAR_HB.L/2-BOX_MARGIN)*Math.abs(d.z)+BOX_MARGIN; // Box mit Rundung (Bullet-Rand)
  if(d.y<=-WHEEL_MIN_UP&&!noWheels)for(const w of CAR_WHEELS)s=Math.max(s,w.s*d.x+w.y*d.y+w.f*d.z+w.r); // Räder stützen nur, wenn das Auto nicht auf der Seite/dem Dach liegt (RL: Räder sind nur Strahlen, keine Körper)
  return s;
}
/* Luftsteuerung und Flip-Drehmoment (RS Car.cpp _UpdateAirTorque). Lokale Achsen: x = Nick (+ = Nase runter), y = Gier (+ = nach links), z = Roll (+ = nach rechts rollen).
   Winkelbeschleunigung = (Eingabe·Drehmoment − Winkeltempo·Dämpfung·(1−|Eingabe|)) · 0,0958738 je Achse (Dämpfung bei Roll ohne Eingabe-Faktor), Betrag der Winkelgeschwindigkeit ≤ 5,5 rad/s.
   Während das Flip-Drehmoment (0,65 s) wirkt, ist die Luftsteuerung aus; nur Nick-Eingabe gegen die Flip-Richtung schwächt das Nick-Moment um (1−|Eingabe|) und schaltet sie ein (Flip-Cancel).
   Pitch-Eingabe ist bis 0,95 s nach dem Flip gesperrt.
   Reihenfolge wie RS (Arena::Step): Das Drehmoment wirkt VOR stepSimulation, Bullet dreht die Lage mit dem unbegrenzten Winkeltempo (ω_alt + Δω) und erst _FinishPhysicsTick begrenzt |ω| auf 5,5 rad/s
   (Car.cpp:198-199). Folge: Im Flip dreht die Lage effektiv mit bis zu ~7,4 rad/s (Δω = 224/120 bzw. 260/120 kommt auf ein ω von 5,5 obendrauf), nur das gespeicherte ω bleibt ≤ 5,5.
   Hier: ω beim Eintritt auf 5,5 begrenzen (Stand nach dem letzten Tick, auch nach Stößen), Δω unbegrenzt addieren, Lage drehen; die Begrenzung nach dem Tick steht in limitAng (Ende des Luft-Zweigs). */
function limitAng(c){const m=c.ang.length();if(m>H.MAX_ANG)c.ang.multiplyScalar(H.MAX_ANG/m);}
function airTorque(c,dt){
  limitAng(c);
  if(c.autoFlipT>0){ // Auto-Flip (RS _UpdateAutoFlip): Winkeltempo wächst um 50 rad/s² um die Längsachse (Begrenzung erst nach dem Tick), Luftsteuerung aus
    fwd(c,aF);c.ang.addScaledVector(aF,CAR_AUTOFLIP_TORQUE*c.autoFlipS*dt);
    c.autoFlipT=Math.max(0,c.autoFlipT-dt);
  }else airControl(c,dt);
  const w=c.ang.length();if(w>1e-6)c.q.premultiply(tq.setFromAxisAngle(tv.copy(c.ang).divideScalar(w),w*dt)).normalize();
  return false;
}
function airControl(c,dt){
  const inp=c.input;
  aW.copy(c.ang).applyQuaternion(tq2.copy(c.q).invert());
  let ax=0,ay=0,az=0,doAir=true;
  if(c.hasFlipped&&c.flipT<H.FLIP_TORQUE_T&&(c.flipTx!==0||c.flipTz!==0)){
    doAir=false;let tx=c.flipTx;
    if(tx!==0&&inp.pitch*tx<0){tx*=1-Math.min(1,Math.abs(inp.pitch));doAir=true;}
    ax=tx;az=c.flipTz;
  }
  if(doAir&&!(c.wheels>0)){ // 1-4 Radstrahlen am Boden: keine Spieler-Luftsteuerung und keine Dämpfung (RS updateAirControl nur bei 0 Rädern), das Flip-Drehmoment oben wirkt trotzdem
    const pi=c.hasFlipped&&c.flipT<H.FLIP_PITCHLOCK_T?0:inp.pitch,yi=inp.slide?0:-inp.steer,ri=inp.roll||(inp.slide?inp.steer:0);
    const S=H.AIR_SCALE,T=H.AIR_TORQUE,D=H.AIR_DAMPING,m1=x=>1-Math.min(1,Math.abs(x));
    ax+=S*(T[0]*pi-D[0]*m1(pi)*aW.x);ay+=S*(T[1]*yi-D[1]*m1(yi)*aW.y);az+=S*(T[2]*ri-D[2]*aW.z);
  }
  aW.x+=ax*dt;aW.y+=ay*dt;aW.z+=az*dt; // Luftsteuerung wirkt voll, solange keine 3 Räder Kontakt haben (RS _UpdateAirTorque), auch bei Körperkontakt
  c.ang.copy(aW).applyQuaternion(c.q); // unbegrenzt: die Lage dreht damit, begrenzt wird nach dem Tick (limitAng)
}
/* Flip oder Doppelsprung (RS _UpdateDoubleJumpOrFlip): Eingabe (nicken, lenken+roll) >= 0,5 -> Flip, sonst Doppelsprung nach oben.
   Flip-Impuls nur waagerecht: 500 uu/s · (vorwärts 1,0 | seitlich 1,9 | rückwärts 2,5 jeweils bis Höchsttempo wachsend), rückwärts zusätzlich × 16/15 */
export function startFlip(c){
  const inp=c.input,side=clamp(inp.steer+inp.roll,-1,1),pit=inp.pitch;
  c.canFlip=false;
  /* RS: Flip, wenn |gieren| + |nicken| + |rollen| >= 0,5 (Einzelbeträge, nicht die Summe lenken+roll); Powerslide macht aus Lenken Rollen */
  const mag=(inp.slide?0:Math.abs(inp.steer))+Math.abs(pit)+Math.abs(inp.roll||(inp.slide?inp.steer:0));
  if(mag>=H.FLIP_DEADZONE){
    c.hasFlipped=true;c.flipT=0;c.flipTx=0;c.flipTz=0;
    /* Richtung = normalisiert (nicken, lenken+roll); das Drehmoment nimmt diese Richtung, der Impuls erst danach mit Komponenten < 0,1 auf 0 gesetzt (nicht neu normalisiert), wie RS */
    if(Math.abs(side)>=H.FLIP_COMP_DEAD||Math.abs(pit)>=H.FLIP_COMP_DEAD){
      const m=Math.hypot(pit,side);let dx=pit/m,dy=side/m;
      c.flipTx=dx*H.FLIP_TORQUE_PITCH;c.flipTz=dy*H.FLIP_TORQUE_ROLL;
      if(Math.abs(dx)<H.FLIP_COMP_DEAD)dx=0;if(Math.abs(dy)<H.FLIP_COMP_DEAD)dy=0;
      if(dx!==0||dy!==0){
      const fs=c.vel.dot(fwd(c,aU));
      const f=fwd(c,aF);f.y=0;if(f.lengthSq()<.01)f.set(0,0,1).applyQuaternion(c.q).setY(0);if(f.lengthSq()<.01)f.set(0,0,1);f.normalize();
      const rt=aR.set(-f.z,0,f.x),ratio=Math.min(Math.abs(fs)/H.MAX_SPEED,1);
      const back=Math.abs(fs)<H.FLIP_BACK_MIN_SPD?dx<0:((dx>=0)!==(fs>=0));
      let vx=dx*H.FLIP_IMPULSE*(((back?H.FLIP_BACK:H.FLIP_FWD)-1)*ratio+1);const vy=dy*H.FLIP_IMPULSE*((H.FLIP_SIDE-1)*ratio+1);
      if(back)vx*=H.FLIP_BACK_X;
      c.vel.x+=f.x*vx+rt.x*vy;c.vel.z+=f.z*vx+rt.z*vy;
      }
    }
  }else c.vel.addScaledVector(upOf(c,aU),H.DOUBLEJUMP_IMPULSE);
  emit('jump',c);
}
/* Haftfaktoren einer Achse (RS Car.cpp _UpdateWheels "Update friction"): vlat = Quer-, vlong = Längsgeschwindigkeit des Rads (Spiel-Einheiten/s); Ergebnis out.lat / out.lng */
function axleGrip(hb,hasGas,ny,vlat,vlong,out){
  const bl=Math.abs(vlat),slip=bl>H.SLIP_MIN?bl/(bl+Math.abs(vlong)):0;let lat=curve(H.LAT,slip),lng=1;
  if(hb>0){lat*=(H.HB_LAT-1)*hb+1;lng*=(curve(H.HB_LONG,slip)-1)*hb+1;}
  if(!hasGas){const sf=curve(H.NON_STICKY,ny);lat*=sf;lng*=sf;}
  out.lat=lat;out.lng=lng;
}
const GF={lat:0,lng:1},GR={lat:0,lng:1};
/* ball = Ball-Objekt, gegen das im Modell rs4 die Radstrahlen prüfen (Flip-Reset, auf dem Ball fahren); null = Ball ignorieren (Anstoß-Pause, Menü). Das alte Modell ignoriert den Ball. */
/* Die anderen lebenden Autos (für die Radstrahlen in rs4): Standard-Liste aller Autos in cars ohne c und ohne Zerstörte, in der Reihenfolge von cars. Wiederverwendeter Puffer, nur bis zum nächsten Aufruf gültig. */
const OTH=[];
export function othersOf(c,list=cars){OTH.length=0;for(const o of list)if(o!==c&&!(o.dead>0))OTH.push(o);return OTH;}
/* others: Liste der anderen Autos, die die Radstrahlen treffen können (nur rs4, Standard: othersOf(c)); das alte Modell ignoriert sie */
export function updateCar(c,dt,ball=ballMain,others){
  if(H.MODEL==='rs4'){updateVehicle(c,dt,ball,others===undefined?othersOf(c):others);return;}
  if(c.contact===undefined){c.contact=0;c.autoFlipT=0;c.autoFlipS=1;c.didJump=0;}
  if(c.wheels===undefined)c.wheels=0;
  if(c.xCd===undefined)c.xCd=0; // Sperre des Extra-Impulses (carBall), steht in CAR_SIM_FIELDS
  const inp=c.input,wasBoost=c.boosting;c.boosting=false;c.stickCd-=dt;c.bumpCd-=dt;
  /* Sprung wie RocketSim: nur die Flanke dieses Ticks (input.js hält sie bis zum nächsten Physik-Schritt), kein Eingabepuffer; wirkt nur, wenn die Bedingung in diesem Tick erfüllt ist */
  let jp=!!inp.jumpPressed;
  /* Supersonic (RS Car.cpp _PostTickUpdate): ab 2200 uu/s; wer schon supersonic ist, bleibt es bis 2100 uu/s, aber nur solange die Supersonic-Zeit unter 1 s liegt
     (die Zeit zählt ab dem Start weiter, auch über 2200 uu/s; danach gilt wieder die Startschwelle) */
  const spd0=c.vel.length();
  c.sup=c.sup&&c.superT<H.SUPER_KEEP_T?spd0>=H.SUPER_KEEP:spd0>=H.SUPER;
  if(c.sup)c.superT+=dt;else c.superT=0;
  /* Boost: einmal gestartet mindestens 0,1 s */
  if((inp.boost||(wasBoost&&c.boostT<H.BOOST_MIN_T-1e-9))&&c.boost>0){c.boosting=true;c.boostT=(wasBoost?c.boostT:0)+dt;c.boost=Math.max(0,c.boost-H.BOOST_USE*dt);}else c.boostT=0;
  const gas=c.boosting?1:inp.throttle,hasGas=Math.abs(gas)>=H.THR_DEADZONE;
  if(c.onSurf){
    const n=c.n;alignTo(c,n);
    const f=fwd(c,tv),asp0=Math.abs(c.vel.dot(f));
    /* Sticky-Kraft (RS): (0,5 + (Gas oder |v| > 25 uu/s ? 1−|n.hoch| : 0)) · Gravitation in die Fläche. Netto in die Fläche = Sticky + n.hoch·Gravitation:
       Decke-nahe Flächen halten nicht; ohne Gas und Tempo fällt das Auto auch von Wänden (Haftfaktor < 0,5) */
    const held=hasGas||asp0>H.STOP_SPD;
    if(n.y+H.STICKY_BASE+(held?1-Math.abs(n.y):0)<=0||(!held&&n.y<H.NON_STICKY_HOLD)){
      c.onSurf=false;c.airT=0;c.canFlip=true;c.jumping=false;c.hasFlipped=false;c.flipT=0;c.stickCd=.35;c.didJump=0;c.ang.copy(n).multiplyScalar(c.yawW);springOff(c);
    }
  }
  if(c.onSurf){
    const n=c.n;
    const f=fwd(c,tv);let fs=c.vel.dot(f);const fs0=fs;
    const hbF=c.hb;                                                              // Haftung nutzt den Powerslide-Wert vom Ende des vorigen Ticks (RS: updateVehicleFirst läuft vor _UpdateWheels)
    c.hb=inp.slide?Math.min(1,c.hb+H.HB_RISE*dt):Math.max(0,c.hb-H.HB_FALL*dt);
    const rt=tv2.crossVectors(f,n);let ls=c.vel.dot(rt);const asp=Math.abs(fs);
    /* Lenken und Gieren (Zwei-Achsen-Modell, RS btVehicleRL.cpp; Herleitung der Faktoren: config/handling.js AX). Die Gierrate w ist ein Zustand (c.yawW = −w, w > 0 = nach rechts) und entsteht nur aus den Rad-Impulsen:
       Vorderachse (um den Lenkwinkel d gedreht) und Hinterachse bekommen je einen Seitenimpuls gegen ihre Quergeschwindigkeit (Relaxation, Haftfaktor je Achse aus dem eigenen Rutschanteil),
       Motor und Bremse wirken je zur Hälfte auf Vorder- (entlang d) und Hinterachse. Alle Impulse rechnen mit dem Zustand vom Anfang des Ticks und wirken gleichzeitig; danach wird die Lage mit dem neuen w gedreht.
       Der Lenkwinkel d stammt wie in RS aus dem vorigen Tick (c.steerA: _UpdateWheels setzt ihn, updateVehicleFirst nutzt ihn erst im nächsten Tick). */
    let w=-c.yawW;const d=c.steerA||0,cd=Math.cos(d),sd=Math.sin(d);
    const vF=ls+w*AX.a,latF=-fs*sd+vF*cd,lonF=fs*cd+vF*sd,latR=ls-w*AX.b;       // Rad-Geschwindigkeit quer / längs zur Radachse, vorn und hinten (Hinterrad längs = fs)
    /* Haftfaktor je Achse (RS _UpdateWheels): Rutschanteil -> Seitenhaftung; Powerslide verringert sie ×0,1 und die Längsreibung; ohne Gas Haftfaktor der Fläche */
    axleGrip(hbF,hasGas,n.y,latF,lonF,GF);axleGrip(hbF,hasGas,n.y,latR,fs,GR);
    /* Gas gegen die Fahrtrichtung bremst (3500 uu/s²), ohne Gas rollt es aus (15 % davon, unter 25 uu/s volle Bremse), Powerslide: keine Bremse */
    let motor=0,brake=0;
    if(inp.slide){if(hasGas)motor=gas;}
    else if(hasGas){if(asp>H.STOP_SPD&&Math.sign(gas)!==Math.sign(fs))brake=1;else motor=gas;}
    else brake=asp<H.STOP_SPD?1:H.COAST_FACTOR;
    /* Längskraft je Achse (Betrag der Geschwindigkeits-Änderung, vorwärts +): halbe Motor-/Bremskraft mit dem Längs-Haftfaktor der Achse */
    let lonFr=0,lonRr=0;
    if(brake>0){const sg=-Math.sign(fs);lonFr+=sg*Math.min(asp/2,H.BRAKE*brake*GF.lng*dt/2);lonRr+=sg*Math.min(asp/2,H.BRAKE*brake*GR.lng*dt/2);}
    if(motor!==0){const a0=motor*H.ACCEL*curve(H.DRIVE,asp)*dt/2;lonFr+=a0*GF.lng;lonRr+=a0*GR.lng;}
    /* Seitenimpuls je Achse: Δv = rate · m_eff · Haftfaktor · v_quer · dt gegen die Quergeschwindigkeit, am Radort ⇒ Giermoment (Hebelarm a vorn, b hinten, Trägheit Izz) */
    const sF=AX.rateF(Math.abs(d))*GF.lat*latF*dt,sR=AX.rateR*GR.lat*latR*dt;
    fs+=sF*sd+lonFr*cd+lonRr;ls+=-sF*cd+lonFr*sd-sR;
    w+=AX.YAW_PER_V*(-AX.a*sF*cd+AX.a*lonFr*sd+AX.b*sR);
    if(c.boosting)fs+=H.BOOST_GROUND*dt;
    w=clamp(w,-H.MAX_ANG,H.MAX_ANG);c.yawW=-w;                                   // |w| ≤ 5,5 rad/s (RS CAR_MAX_ANG_SPEED, Car.cpp _FinishPhysicsTick)
    c.steerA=inp.steer*steerAngle(Math.abs(fs0),c.hb);                          // Lenkwinkel für den nächsten Tick (Tempo vom Tick-Anfang wie RS)
    c.vel.set(f.x*fs+rt.x*ls,f.y*fs+rt.y*ls,f.z*fs+rt.z*ls);
    c.q.premultiply(tq.setFromAxisAngle(n,-w*dt));                               // erst nach den Impulsen drehen (RS: Bullet integriert mit der neuen Winkelgeschwindigkeit)
    c.vel.y-=GRAV*dt;const gn=c.vel.dot(n);c.vel.addScaledVector(n,-gn);
    const sv=c.vel.length();if(sv>H.MAX_SPEED)c.vel.multiplyScalar(H.MAX_SPEED/sv);
    c.fs=fs;
    if(jp){c.onSurf=false;c.vel.addScaledVector(n,H.JUMP_IMPULSE);c.jumping=true;c.didJump=1;c.jumpT=0;c.airT=0;c.canFlip=true;c.hasFlipped=false;c.flipT=0;c.stickCd=.2;c.ang.copy(n).multiplyScalar(c.yawW);springOff(c);inp.jumpPressed=false;jp=false;emit('jump',c);}
    else{
      const sp1=c.vel.length();c.pos.addScaledVector(c.vel,dt);
      groundSide(c);   // erst herausschieben, dann die Fläche unter dem (neuen) Ursprung bestimmen
      const s2=sdf(c.pos.x,c.pos.y,c.pos.z);normalAt(c.pos,tN);
      if(tN.dot(n)>.6){c.pos.addScaledVector(tN,CARH-s2);n.copy(tN);alignTo(c,n);const vn=c.vel.dot(n);c.vel.addScaledVector(n,-vn);const l=c.vel.length();if(l>1e-4)c.vel.multiplyScalar(sp1/l);}
      /* Die nächste Fläche ist eine andere als die, auf der das Auto fährt (Normale springt um > 53°: Pfosten/Latte und Aussparung des Tors, wo sdf = max(Arena, Tor) eine Kante hat):
         Das Auto verlässt die Fläche (Luft-Logik: Körperkontakt, Landung richtet es an der neuen Fläche aus). Früher blieb es mit der alten Normale "am Boden" und sackte, bis die Hitbox im Boden steckte. */
      else{if(s2<CARH)c.pos.addScaledVector(tN,CARH-s2);c.onSurf=false;c.airT=0;c.canFlip=true;c.jumping=false;c.didJump=0;c.hasFlipped=false;c.flipT=0;c.ang.copy(n).multiplyScalar(c.yawW);springOff(c);}
      if(c.onSurf&&s2>CARH*2){c.onSurf=false;c.airT=0;c.canFlip=true;c.jumping=false;c.didJump=0;c.hasFlipped=false;c.flipT=0;c.ang.copy(n).multiplyScalar(c.yawW);springOff(c);} // Abfallen ohne Sprung: Flip bleibt erlaubt (RL)
      if(c.onSurf)springStep(c,dt,GRAV*(c.n.y+H.STICKY_BASE+(hasGas||Math.abs(fs)>H.STOP_SPD?1-Math.abs(c.n.y):0)));
      return;
    }
  }
  // Luft
  c.hb=Math.max(0,c.hb-H.HB_FALL*dt);
  c.steerA=inp.steer*steerAngle(Math.abs(c.vel.dot(fwd(c,tv))),c.hb); // RS _UpdateWheels läuft auch in der Luft: der Lenkwinkel ist bei der Landung aktuell
  if(c.jumping){ // Sprung halten: 0,025 s Pflicht (×0,62), danach solange gehalten bis 0,2 s; Richtung = Auto-Oben (RS _UpdateJump)
    const pre=c.jumpT<H.JUMP_MIN_T-1e-9; // 1e-9: Zeitzähler in Schritten (3 bzw. 24 Ticks) nicht an Rundungsfehlern scheitern lassen
    if(pre||(inp.jumpHeld&&c.jumpT<H.JUMP_HOLD_T-1e-9)){c.vel.addScaledVector(upOf(c,aU),H.JUMP_HOLD_ACC*(pre?H.JUMP_PRE_SCALE:1)*dt);c.jumpT+=dt;}
    else c.jumping=false;
  }
  if(!c.jumping&&c.didJump)c.airT+=dt; // Flip-Fenster zählt ab Ende des Haltens; ohne Sprung (abgefallen) läuft es nicht ab (RS airTimeSinceJump = 0, wenn hasJumped nicht gesetzt)
  if(jp&&c.contact&&!c.jumping&&!c.autoFlipT&&autoFlip(c)){inp.jumpPressed=false;jp=false;}
  if(jp&&c.canFlip&&!c.jumping&&!c.autoFlipT&&c.airT<H.FLIP_WINDOW){startFlip(c);inp.jumpPressed=false;}
  /* senkrechtes Tempo wird beim Flip gedämpft (0,15–0,65 s, nach 0,21 s nur beim Fallen), RS FLIP_Z_DAMP */
  if(c.hasFlipped&&c.flipT>=H.FLIP_DAMP_FROM&&c.flipT<H.FLIP_TORQUE_T&&(c.vel.y<0||c.flipT<H.FLIP_DAMP_UNTIL_FALL))c.vel.y*=Math.pow(H.FLIP_DAMP_FACTOR,dt/DT);
  if(airTorque(c,dt)===true)return;
  if(c.hasFlipped)c.flipT+=dt;
  fwd(c,aF);
  if(inp.throttle!==0)c.vel.addScaledVector(aF,inp.throttle*H.AIR_THROTTLE*dt);
  if(c.boosting)c.vel.addScaledVector(aF,H.BOOST_AIR*dt);
  c.vel.y-=GRAV*dt;
  const s=c.vel.length();if(s>H.MAX_SPEED)c.vel.multiplyScalar(H.MAX_SPEED/s);
  c.pos.addScaledVector(c.vel,dt);
  const s2=sdf(c.pos.x,c.pos.y,c.pos.z);let touch=false,nw=0;
  if(s2<RAY_NEAR){normalAt(c.pos,tN);let sh=s2;
    if(s2<CAR_REACH){const rc=reach(c,tN);
      if(s2<rc){c.pos.addScaledVector(tN,rc-s2);sh=rc;
        /* Landung nur mit mindestens 3 Radstrahlen am Boden (RS isOnGround), nicht schon bei Karosserie oder 1-2 Rädern: dann bleibt das Auto in der Luft-Logik (kein Bodensprung), die Hitbox stützt als Starrkörper
           und kippt selbst auf die Räder; Bodenkontakt in den ersten 0,05 s nach dem Absprung zählt nicht (RS JUMP_RESET_TIME_PAD) */
        if(c.stickCd<=0&&c.vel.dot(tN)<=.5&&!(c.didJump&&c.jumpT+c.airT<H.JUMP_RESET_T)){const k=wheelsDown(c,tN,rc);if(k>=H.GROUND_WHEELS){land(c,tN);c.wheels=k;return;}}
        touch=true;worldContact(c,tN,dt);}}
    nw=wheelsDown(c,tN,sh);
    /* AutoRoll (RS _UpdateAutoRoll): mit Gas und 1-3 Radstrahlen oder Körperkontakt drückt es das Auto zur Fläche und dreht es mit den Rädern nach unten */
    if(hasGas&&(touch||(c.stickCd<=0&&nw>0)))autoRoll(c,tN,dt);}
  limitAng(c); // RS _FinishPhysicsTick: |ω| ≤ 5,5 erst nach Drehung und Kontakt-Solver
  c.wheels=nw; // Radstrahlen am Boden in diesem Schritt: im nächsten gilt bei > 0 keine Spieler-Luftsteuerung (RS: nur bei 0 Rädern)
  c.contact=touch?CONTACT_HOLD:Math.max(0,c.contact-dt); // Restzeit: Berührung flackert, wenn das Auto sich dreht; RS nimmt ebenfalls den Kontakt des Vorticks
}
/* Seitenkontakt am Boden: Das Fahrmodell folgt nur der EINEN Fläche unter dem Ursprung (Punkt-Modell). Fährt das Auto seitlich/schräg an eine andere Fläche (Torpfosten, Seitenwand im Tor, Rückwand an der Torecke),
   merkt der Ursprung davon erst, wenn er selbst nahe genug ist; bis dahin steckte die Hitbox bis zu 55 uu in der Wand (gemessen auch ohne Rückprall: Ausfahrt aus dem Tor im Winkel 30 Grad, tests/torecke.test.mjs).
   Jetzt: Liegt eine untere Hitbox-Ecke tiefer als SIDE_TOL in einer Fläche, deren Normale deutlich von der Fahrfläche abweicht (Winkel > 45 Grad; die gleiche Fläche mit Wandrampe erzeugt bis 5,3 uu und zählt nicht),
   wird das Auto in der Fahrebene (Normale ohne Anteil entlang n) um die Tiefe herausgeschoben und verliert das Tempo in die Fläche (rutscht an ihr entlang, keine Reibung, kein Rückprall). */
const SIDE_TOL=3*UU,SIDE_COS=.7071;
const gsX=V(),gsY=V(),gsZ=V(),gsP=V(),gsN=V(),gsB=V();
function groundSide(c){
  const n=c.n;gsX.set(1,0,0).applyQuaternion(c.q);gsY.set(0,1,0).applyQuaternion(c.q);gsZ.set(0,0,1).applyQuaternion(c.q);
  gsB.copy(c.pos).addScaledVector(gsZ,CAR_HB.offF).addScaledVector(gsY,CAR_HB.offU);
  let worst=-SIDE_TOL,found=false;
  for(let m=0;m<8;m++){
    gsP.copy(gsB).addScaledVector(gsX,m&1?CAR_HB.W/2:-CAR_HB.W/2).addScaledVector(gsY,m&2?CAR_HB.H/2:-CAR_HB.H/2).addScaledVector(gsZ,m&4?CAR_HB.L/2:-CAR_HB.L/2);
    const s=sdf(gsP.x,gsP.y,gsP.z);if(s>=worst)continue;
    normalAt(gsP,tN);if(tN.dot(n)>=SIDE_COS)continue;
    worst=s;found=true;gsN.copy(tN);}
  if(!found)return;
  gsN.addScaledVector(n,-gsN.dot(n));const l=gsN.length();if(l<.3)return;gsN.divideScalar(l);   // in die Fahrebene projiziert
  c.pos.addScaledVector(gsN,-worst/l);
  const vn=c.vel.dot(gsN);if(vn<0)c.vel.addScaledVector(gsN,-vn);
}
export const CONTACT_HOLD=.1;
const wX=V(),wU=V(),wF=V(),RAY_NEAR=Math.max(CAR_REACH,CAR_RAY_REACH);
/* Wie viele der vier Radstrahlen (RS rayCast: Anbindung + Strahllänge) die Fläche mit Normale n treffen, wenn der Ursprung s über ihr liegt */
function wheelsDown(c,n,s){
  wX.set(1,0,0).applyQuaternion(c.q);wU.set(0,1,0).applyQuaternion(c.q);wF.set(0,0,1).applyQuaternion(c.q);
  const dn=wU.dot(n);if(dn<.1)return 0;
  let k=0;for(const w of CAR_RAYS){const h=s+w.f*wF.dot(n)+w.s*wX.dot(n)+w.y*dn;if(h/dn<=w.len)k++;}
  return k;
}
/* Starrkörper-Kontakt der Hitbox mit der Arena (Sequential Impulses, Masse 1; RS: Bullet-Starrkörper, Schwerpunkt = Ursprung, Hitbox-Box um offU nach oben versetzt, daher
   liegt die Auflagefläche von Seite/Nase/Heck NICHT unter dem Schwerpunkt und das Auto kippt von selbst über die Kante auf die Räder; auf dem Dach liegt es stabil).
   Kontaktpunkte: die 8 Box-Ecken und (bei nicht seitlicher/umgedrehter Lage) die 4 Rad-Unterpunkte, soweit sie höchstens CONTACT_TOL über dem tiefsten liegen. Das Herausschieben
   (reach) hat den tiefsten Punkt schon auf die Fläche gesetzt. Trägheit: Box (L,W,H) um die Boxmitte je Masse (RS btBoxShape::calculateLocalInertia), keine Winkeldämpfung.
   Normalimpuls mit akkumuliertem Clamping, Reibung CARWORLD_FRICTION (Coulomb-Kreis), Restitution H.BODY_E nur im ersten Berührtick (auf die tiefsten Punkte verteilt, siehe unten) und nur über BALL_REST_SPD. */
const IX=(CAR_HB.L*CAR_HB.L+CAR_HB.H*CAR_HB.H)/12,IY=(CAR_HB.L*CAR_HB.L+CAR_HB.W*CAR_HB.W)/12,IZ=(CAR_HB.W*CAR_HB.W+CAR_HB.H*CAR_HB.H)/12;
const CONTACT_TOL=1.5*UU,SOLVE_ITERS=8;
const kP=Array.from({length:12},()=>({r:V(),h:0,kn:1,jn:0,jt:V(),bias:0,gap:0}));
const kX=V(),kY=V(),kZ=V(),kB=V(),kA=V(),kB2=V(),kC=V(),kD=V(),kT=V(),kW=V();
const kInv=tq2.clone();
/* out = I⁻¹ · v in Weltkoordinaten (I diagonal im Auto-System) */
function invI(v,out){out.copy(v).applyQuaternion(kInv);out.x/=IX;out.y/=IY;out.z/=IZ;return out.applyQuaternion(contactQ);}
let contactQ=null;
/* rs4 = Vier-Rad-Modell (vehicle.js): Räder sind Strahlen und keine Körper (keine Rad-Unterpunkte), c.n bleibt die Radnormale */
/* gap (nur rs4): Abstand des tiefsten Punkts über der Fläche (spekulativer Kontakt wie Bullet: Annäherung bis gap/dt ist erlaubt, kein Eindringen nötig) */
export function worldContact(c,n,dt,rs4=false,gap=0){
  if(!rs4)c.n.copy(n);contactQ=c.q;kInv.copy(c.q).invert();
  kX.set(1,0,0).applyQuaternion(c.q);kY.set(0,1,0).applyQuaternion(c.q);kZ.set(0,0,1).applyQuaternion(c.q);
  kB.copy(kZ).multiplyScalar(CAR_HB.offF).addScaledVector(kY,CAR_HB.offU);   // Boxmitte relativ zum Ursprung
  const useW=!rs4&&kY.dot(n)>=WHEEL_MIN_UP;let cnt=0,lo=Infinity;
  const cand=(rx,ry,rz)=>{const p=kP[cnt<12?cnt:11];p.r.set(rx,ry,rz);p.h=p.r.dot(n);if(p.h<lo)lo=p.h;if(cnt<12)cnt++;};
  for(let m=0;m<8;m++){const sx=m&1?1:-1,sy=m&2?1:-1,sz=m&4?1:-1;
    kA.copy(kB).addScaledVector(kX,sx*(CAR_HB.W/2-BOX_MARGIN)).addScaledVector(kY,sy*(CAR_HB.H/2-BOX_MARGIN)).addScaledVector(kZ,sz*(CAR_HB.L/2-BOX_MARGIN)).addScaledVector(n,-BOX_MARGIN);cand(kA.x,kA.y,kA.z);}
  if(useW)for(const w of CAR_WHEELS){kA.set(0,0,0).addScaledVector(kX,w.s).addScaledVector(kY,w.y).addScaledVector(kZ,w.f).addScaledVector(n,-w.r);cand(kA.x,kA.y,kA.z);}
  let k=0;for(let i=0;i<cnt;i++)if(kP[i].h<=lo+CONTACT_TOL){const t=kP[k];if(t!==kP[i]){t.r.copy(kP[i].r);t.h=kP[i].h;}t.gap=gap>0?gap+(t.h-lo):0;k++;}
  if(!k)return;
  /* Rückprall: Bullet legt für Box gegen Fläche je Tick nur EINEN neuen Kontaktpunkt an (die tiefste Ecke), die anderen Ecken kommen erst in den Folgeticks dazu. Im ersten Berührtick bekommt daher nur diese Ecke die Restitution (0,3);
     der Schwerpunkt erhält davon nur einen Teil, der Rest geht in Drehung, und in den Folgeticks (jetzt mit mehreren Punkten) ist der Rückprall weg. Gemessen mit RocketSim (tools/rsvergleich, Szenarien dach150/300/600):
     Rückprall nur 13-20 uu/s, Hub 2,6-5,3 uu; mit Restitution an allen Ecken zugleich wären es 115-259 uu/s und 10-50 uu Hub.
     EIGENE Näherung: Restitution nur im ersten Berührtick, und zwar auf die k tiefsten Punkte (innerhalb CONTACT_TOL) zu je 1/k verteilt (flach fallendes Auto: 4 Ecken zu je 1/4; schräg: eine Ecke voll). Eine einzelne willkürlich gewählte Ecke
     wäre RS-näher beim Drehen, macht die Physik aber seitenabhängig (links/rechts): Bot-Tests zeigten dann Orange-Vorteil. Ergebnis gegen RS: Rückprall 29-66 uu/s, Hub 0,5-3 uu (RS 13-20 uu/s, 2,6-5,3 uu). */
  const eK=c.contact<CONTACT_HOLD?H.BODY_E/k:0;   // c.contact = Berührung im Vortick (CONTACT_HOLD): dann kein erster Berührtick
  const mu=CARWORLD_FRICTION,v=c.vel,w=c.ang;
  for(let i=0;i<k;i++){const p=kP[i];
    kC.crossVectors(p.r,n);invI(kC,kD);kA.crossVectors(kD,p.r);p.kn=1+n.dot(kA);p.jn=0;p.jt.set(0,0,0);
    kA.crossVectors(w,p.r).add(v);const vn=kA.dot(n);p.bias=((eK>0&&-vn>BALL_REST_SPD)?-eK*vn:0)-(p.gap>0?p.gap/dt:0);}
  for(let it=0;it<SOLVE_ITERS;it++)for(let i=0;i<k;i++){const p=kP[i];
    kA.crossVectors(w,p.r).add(v);let vn=kA.dot(n);
    let nj=Math.max(0,p.jn+(p.bias-vn)/p.kn),dj=nj-p.jn;p.jn=nj;
    if(dj!==0){v.addScaledVector(n,dj);kC.crossVectors(p.r,n).multiplyScalar(dj);w.add(invI(kC,kD));}
    kA.crossVectors(w,p.r).add(v);kA.addScaledVector(n,-kA.dot(n));const vt=kA.length();
    if(vt>1e-9){kT.copy(kA).divideScalar(vt);kC.crossVectors(p.r,kT);invI(kC,kD);kB2.crossVectors(kD,p.r);const kt=1+kT.dot(kB2);
      kW.copy(p.jt).addScaledVector(kT,-vt/kt);const lim=mu*p.jn,l=kW.length();if(l>lim)kW.multiplyScalar(lim/l);
      kW.sub(p.jt);p.jt.add(kW);                       // kW = Zuwachs
      v.add(kW);kC.crossVectors(p.r,kW);w.add(invI(kC,kD));}
  }
  // keine Begrenzung hier: RS begrenzt |ω| erst am Tickende (limitAng am Ende des Luft-Zweigs)
}
/* AutoRoll (RS Car.cpp _UpdateAutoRoll): Kraft 100 uu/s² in die Fläche, Winkelbeschleunigung 80 rad/s² (RS: · Trägheit, also direkt rad/s²) so, dass sich das Auto mit den Rädern zur Fläche hin dreht.
   RS-Achsen forward/right/up bilden dort ein Rechtssystem (forward × right = up); bei uns ist (lokal +z, lokal +x, lokal +y) so ein Rechtssystem (lokal +x = links), darum steht "right" der RS-Formeln hier für lokal +x.
   Vorzeichen per Test geprüft (tests/kante.test.mjs): Das Roll-Vorzeichen (Drehung um forward) stimmt wie in RS; das Nick-Vorzeichen (Drehung um right) musste umgekehrt werden (RS: forward·up >= 0 -> -1, bei uns +1),
   sonst kippt das Auto mit Gas weiter weg von der Fläche statt zu ihr hin. */
const arF=V(),arR=V(),arU=V(),arCR=V(),arCF=V(),arD=V();
export function autoRoll(c,n,dt){
  arF.set(0,0,1).applyQuaternion(c.q);arR.set(1,0,0).applyQuaternion(c.q);
  arD.copy(n).negate();
  arCR.crossVectors(n,arF);arCF.crossVectors(arD,arCR);
  const rf=1-clamp(arR.dot(arCR),0,1),ff=1-clamp(arF.dot(arCF),0,1);
  const tr=arR.dot(n)>=0?-1:1,tf=arF.dot(n)>=0?1:-1;
  c.vel.addScaledVector(arD,H.AUTOROLL_FORCE*dt);
  c.ang.addScaledVector(arF,tr*rf*H.AUTOROLL_TORQUE*dt).addScaledVector(arR,tf*ff*H.AUTOROLL_TORQUE*dt);
}
/* Auto-Flip (RS Car.cpp _UpdateAutoFlip), genau wie RocketSim: nur bei Sprung-Flanke + Weltkontakt, Kontakt-Normale mit Hoch-Anteil > 0,707 (CAR_AUTOFLIP_NORMZ_THRESH)
   und |Roll| > 2,8 rad (fast umgedreht). Roll = Winkel zwischen Auto-Oben und dem Oben ohne Roll (Welt-Oben senkrecht zur Längsachse); steht die Nase senkrecht, ist der Roll undefiniert (kein Auto-Flip).
   Dann: Stoß 200 uu/s entgegen Auto-Oben, Drehung um die Längsachse (50 rad/s², Dauer 0,4 s · |Roll|/π). Auf der Seite liegend gibt es keinen Auto-Flip (RS), dort kippt das Auto von selbst. */
const afF=V(),afR=V();
/* Roll des Autos in rad (0..π) wie oben beschrieben, 0 bei senkrechter Nase */
export function carRoll(c){
  upOf(c,aU);fwd(c,afF);afR.set(0,1,0).addScaledVector(afF,-afF.y);const l=afR.length();if(l<1e-3)return 0;afR.divideScalar(l);
  return Math.acos(clamp(afR.dot(aU),-1,1));
}
/* Würde ein Sprung jetzt einen Auto-Flip auslösen (RS-Bedingungen ohne die Sprung-Flanke)? Auch für die Bots. */
export function autoFlipPossible(c){return c.n.y>CAR_AUTOFLIP_NORMZ_THRESH&&carRoll(c)>CAR_AUTOFLIP_ROLL_THRESH;}
function autoFlip(c){
  if(!autoFlipPossible(c))return false;
  const n=c.n,roll=carRoll(c);upOf(c,aU);
  const rn=-wX.set(1,0,0).applyQuaternion(c.q).dot(n);                 // lokal +x = links, also rechts · n = -x · n
  c.autoFlipS=Math.abs(rn)<1e-3?(c.autoFlipS||1):Math.sign(rn);
  c.autoFlipT=CAR_AUTOFLIP_TIME*(roll/Math.PI);
  c.vel.addScaledVector(aU,-CAR_AUTOFLIP_IMPULSE*UU);emit('jump',c);return true;
}
/* ---------- Ball ----------
   Starre Vollkugel (Trägheit 2/5·m·r², Bullet-Kugel wie RocketSim) mit Drehung ball.angVel.
   Gravität -650 uu/s², Dämpfung v *= (1-0,03)^dt (Bullet setDamping, RS Arena.cpp), kein Magnus, keine Winkeldämpfung.
   Arena-Kontakt (Abstandsfeld): Normalimpuls mit Restitution max(0,6; 0,3) = 0,6, Coulomb-Reibung mit min(0,35; 0,6) = 0,35 am Berührpunkt,
   wirkt auf Linear- UND Winkelgeschwindigkeit -> Rollen entsteht von selbst (Rutschen mit v0 endet bei 5/7·v0). Kollisionsradius gegen die Arena
   BALL_RA = 93,15 uu (= Ruhehöhe, RS BALL_REST_Z), gegen Autos R = 91,25 uu (RS BALL_COLLISION_RADIUS). Aufprall langsamer als BALL_REST_SPD
   (Bullet-Schwelle) prallt nicht ab -> kein Zittern in Ruhe. Deterministisch, ohne Zufall. */
const DRAG_LN=Math.log(1-BALL_DRAG);
const E_ARENA=Math.max(BALL_RESTITUTION,ARENA_RESTITUTION),MU_ARENA=Math.min(BALL_FRICTION,ARENA_FRICTION);
const K_SPH=2/5; // Trägheit je Masse und r²
/* Impuls J (pro Ballmasse) am Berührpunkt r (vom Mittelpunkt aus): v += J, w += (r × J) / (2/5 r²) */
const sI=V();
function spinImpulse(w,r,J,rr){sI.crossVectors(r,J);w.addScaledVector(sI,1/(K_SPH*rr));}
function clampBall(ball){
  const s=ball.vel.length();if(s>BALL_MAX)ball.vel.multiplyScalar(BALL_MAX/s);
  const a=ball.angVel.length();if(a>BALL_MAX_ANG_SPEED)ball.angVel.multiplyScalar(BALL_MAX_ANG_SPEED/a);
}
/* ball = Ball-Objekt {pos,vel,angVel,q} (Standard: der Spielball). still = Vorhersage-Lauf des Clients: kein ballInGoal-Ereignis */
export function updateBall(dt,ball=ballMain,still=false){
  const p=ball.pos,v=ball.vel,w=ball.angVel;
  v.y-=BGRAV*dt;v.multiplyScalar(Math.exp(DRAG_LN*dt));p.addScaledVector(v,dt);
  for(let k=0;k<4;k++){ // mehrere Durchgänge für Ecken und Rampen
    const s=sdf(p.x,p.y,p.z);if(s>=BALL_RA)break;
    normalAt(p,tN);p.addScaledVector(tN,BALL_RA-s);
    tv2.copy(tN).multiplyScalar(-BALL_RA);                         // Berührpunkt relativ zum Mittelpunkt
    tA.crossVectors(w,tv2).add(v);                                 // Geschwindigkeit des Berührpunkts
    const vn=tA.dot(tN);if(vn>=0)continue;
    const jn=-(1+(-vn>BALL_REST_SPD?E_ARENA:0))*vn;                // Normalimpuls je Masse
    v.addScaledVector(tN,jn);
    tv.copy(tA).addScaledVector(tN,-vn);const vt=tv.length();      // Gleitgeschwindigkeit
    if(vt>1e-9){const jt=Math.min(vt*K_SPH/(1+K_SPH),MU_ARENA*jn); // Haftung bis Coulomb-Grenze; effektive Masse 2/7
      tv.multiplyScalar(-jt/vt);v.add(tv);spinImpulse(w,tv2,tv,BALL_RA*BALL_RA);}
  }
  clampBall(ball);
  const a=w.length();if(a>1e-6)ball.q.premultiply(tq.setFromAxisAngle(tv.copy(w).divideScalar(a),a*dt)).normalize();
  if(!still&&Math.abs(p.z)>GOALZ&&Math.abs(p.x)<GW)emit('ballInGoal',p.z>0?0:1); // Tor: Ball-Mittelpunkt hinter der Torlinie (RL 5124,25 uu). Menü: resetKick, Spiel: scored (Handler in wiring.js)
}
/* Ball gegen Auto (Hitbox = orientierte Octane-Box CAR_HB, Mittelpunkt = c.pos + vorwärts·offF + hoch·offU). Wie RocketSim Ball.cpp:
   1) Stoß mit Restitution 0 und Reibung 2,0, Massen Ball 30 / Auto 180 am Berührpunkt der gefederten Pose (Auto bekommt den Gegenimpuls samt Drehung: am Boden in die Federung, in der Luft in c.ang)
   2) Extra-Impuls dv = hitDir · min(relTempo,4600) · Kurve(relTempo): hitDir = normalize((p_ball - p_auto)·(1,0,35 hoch,1)), davon der Vorwärtsanteil auf 65 %.
      relTempo = |v_ball - v_auto| vor dem Stoß; höchstens alle BALL_HIT_MIN_TICKS Ticks pro Auto (c.xCd) */
const HIT_CURVE=BALL_HIT_CURVE.map(([x,y])=>[x*UU,y]);
export function hitFactor(relSpd){ // relSpd in Spiel-Einheiten/s
  const cv=HIT_CURVE;if(relSpd<=cv[0][0])return cv[0][1];
  for(let i=1;i<cv.length;i++)if(relSpd<=cv[i][0]){const t=(relSpd-cv[i-1][0])/(cv[i][0]-cv[i-1][0]);return cv[i-1][1]+t*(cv[i][1]-cv[i-1][1]);}
  return cv[cv.length-1][1];
}
const REL_MAX=BALL_HIT_MAX_REL_SPEED*UU;
const HBX=CAR_HB.W/2,HBY=CAR_HB.H/2,HBZ=CAR_HB.L/2;                                              // Halbkanten der Hitbox (lokal x = seitlich, y = hoch, z = vorwärts)
const cn=V(),cp=V(),cr=V(),cj=V(),cd=V(),ct=V();
const bP=V(),bQ=tq.clone(),bW=V(),bRc=V(),bVc=V(),bVp=V(),bTq=V(),bIw=V(),bJ=V(),bT=V(),bDv=V(),bIq=tq.clone(),bAx=V(),bAz=V();
/* Drehgeschwindigkeit des Autos (Welt): am Boden Gieren um die Normale + Federung Nick/Roll, in der Luft c.ang */
function carOmega(c,out){
  if(!c.onSurf||H.MODEL==='rs4')return out.copy(c.ang);   // rs4: Starrkörper, immer volle Drehgeschwindigkeit
  out.copy(c.n).multiplyScalar(c.yawW||0);
  if(c.sprPw)out.addScaledVector(bAx.set(1,0,0).applyQuaternion(c.q),c.sprPw);
  if(c.sprRw)out.addScaledVector(bAz.set(0,0,1).applyQuaternion(c.q),c.sprRw);
  return out;
}
/* I⁻¹ · v (je Masse) in Weltkoordinaten für die Auto-Box; am Boden ohne Gieren (die Lenkung bestimmt es) */
function invICar(v,out,q,ground){
  out.copy(v).applyQuaternion(bIq.copy(q).invert());
  out.x/=IX;out.z/=IZ;if(ground)out.y=0;else out.y/=IY;
  return out.applyQuaternion(q);
}
/* Stoß (Linear dv, Dreh dw als Tempoänderung) auf das Auto: am Boden geht der Normalanteil in die Federung, Nick/Roll in die Federdrehung, in der Luft in c.vel/c.ang */
function applyToCar(c,dv,dw){
  if(c.onSurf&&H.MODEL!=='rs4'){   // rs4: Gegenimpuls voll auf vel und ang (RS: Bullet-Starrkörper), keine Federfelder
    const n=c.n,dn=dv.dot(n);c.sprV=(c.sprV||0)-dn;c.vel.add(dv).addScaledVector(n,-dn);
    bAx.set(1,0,0).applyQuaternion(c.q);bAz.set(0,0,1).applyQuaternion(c.q);
    c.sprPw=clamp((c.sprPw||0)+dw.dot(bAx),-SPR_MAX_RATE,SPR_MAX_RATE);c.sprRw=clamp((c.sprRw||0)+dw.dot(bAz),-SPR_MAX_RATE,SPR_MAX_RATE);
  }else{c.vel.add(dv);c.ang.add(dw);}
}
/* Treffer-Info des letzten carBall-Aufrufs, der "true" zurückgab: Berührpunkt cp (Weltkoordinaten) und Relativtempo rs (wie im hit-Ereignis) */
export const HIT={p:V(),rs:0};
/* ball = Ball-Objekt (Standard: der Spielball). still = Vorhersage-Lauf des Clients: keine Ereignisse, kein G (kickoff, lastBy), kein touches-Zähler;
   hitCd/xCd und die Impulse (Ball und Gegenimpuls auf das Auto) laufen wie auf dem Host. Rückgabe: true, wenn ein Treffer registriert wurde (der Host meldet 'hit') */
export function carBall(c,ball=ballMain,still=false){
  c.xCd=(c.xCd||0)-DT;
  bodyPose(c,bP,bQ);                                                // gefederte Pose des Aufbaus
  tA.copy(ball.pos).sub(bP).applyQuaternion(tq2.copy(bQ).invert());tA.y-=CAR_HB.offU;tA.z-=CAR_HB.offF;           // lokal, relativ zum Boxmittelpunkt
  tB.set(clamp(tA.x,-HBX,HBX),clamp(tA.y,-HBY,HBY),clamp(tA.z,-HBZ,HBZ));tB.y+=CAR_HB.offU;tB.z+=CAR_HB.offF;tB.applyQuaternion(bQ).add(bP);   // nächster Punkt der Box
  tC.copy(ball.pos).sub(tB);let d=tC.length();
  if(d>=R)return false;
  if(d<1e-4){tC.copy(ball.pos).sub(bP);d=tC.length()||1;}
  cn.copy(tC).divideScalar(d);cp.copy(tB);
  /* Richtung des Extra-Impulses aus der Position vor dem Herausschieben (RS: relPos = Ball - Auto-Ursprung) */
  cj.copy(ball.pos).sub(bP);cj.y*=BALL_HIT_Z_SCALE;const hl=cj.length();
  if(hl>1e-6){cj.divideScalar(hl);cd.set(0,0,1).applyQuaternion(bQ);cj.addScaledVector(cd,-cj.dot(cd)*(1-BALL_HIT_FWD_SCALE));cj.normalize();}else cj.set(0,0,0);
  ball.pos.copy(tB).addScaledVector(cn,R);
  const v=ball.vel,w=ball.angVel,grd=c.onSurf&&H.MODEL!=='rs4';   // grd: altes Federmodell am Boden; rs4 rechnet immer mit voller Box-Trägheit (inkl. Gieren)
  /* Tempo des Auto-Mittelpunkts (mit Federhub) und des Kontaktpunkts (plus ω × Hebel; am Boden Gieren + Federdrehung, in der Luft c.ang) */
  bVc.copy(c.vel);if(grd)bVc.addScaledVector(c.n,-(c.sprV||0));
  carOmega(c,bW);bRc.copy(cp).sub(bP);bVp.crossVectors(bW,bRc).add(bVc);
  cd.copy(v).sub(bVc);const relSpd=cd.length();                   // Relativtempo der Mittelpunkte vor dem Stoß
  cr.copy(cn).multiplyScalar(-R);                                 // Berührpunkt relativ zum Ballmittelpunkt
  ct.crossVectors(w,cr).add(v).sub(bVp);                          // Relativgeschwindigkeit am Berührpunkt
  const vn=ct.dot(cn);
  /* RS Arena.cpp _BtCallback_OnCarBallCollision -> Ball::_OnHit läuft bei JEDEM Kontakt, auch ohne Annäherung (Ball liegt auf dem Dach, Auto bremst): Extra-Impuls
     und Zeitsperre gelten deshalb vor der Prüfung auf Annäherung. Der Impuls wird (wie RS _velocityImpulseCache) nach dem Stoß addiert; Ball.cpp _OnHit: tick > letzterTick + 1 */
  const extra=c.xCd<=0&&relSpd>0;if(extra)c.xCd=(BALL_HIT_MIN_TICKS-.5)*DT;
  if(vn>=0){if(extra){const rs=Math.min(relSpd,REL_MAX);v.addScaledVector(cj,rs*hitFactor(rs));clampBall(ball);}return false;}
  /* Stoß am Berührpunkt mit der Trägheit des Autos (Box, am Boden nur Nick/Roll): Normalimpuls (Restitution 0), Coulomb-Reibung μ = 2,0, Ball dreht tangential mit */
  bTq.crossVectors(bRc,cn);invICar(bTq,bIw,bQ,grd);
  const J=-(1+CARBALL_RESTITUTION)*vn/(1/BALL_MASS+1/CAR_MASS+bTq.dot(bIw)/CAR_MASS);
  bJ.copy(cn).multiplyScalar(J);bT.set(0,0,0);
  ct.addScaledVector(cn,-vn);const vt=ct.length();
  if(vt>1e-9){ct.divideScalar(vt);bTq.crossVectors(bRc,ct);invICar(bTq,bIw,bQ,grd);
    const Jt=Math.min(vt/(1/BALL_MASS+1/(K_SPH*BALL_MASS)+1/CAR_MASS+bTq.dot(bIw)/CAR_MASS),CARBALL_FRICTION*J);
    bT.copy(ct).multiplyScalar(-Jt);bJ.add(bT);}
  v.addScaledVector(bJ,1/BALL_MASS);if(vt>1e-9)spinImpulse(w,cr,bT.multiplyScalar(1/BALL_MASS),R*R);
  bTq.crossVectors(bRc,bJ).negate();invICar(bTq,bIw,bQ,grd);bIw.multiplyScalar(1/CAR_MASS);
  applyToCar(c,bDv.copy(bJ).multiplyScalar(-1/CAR_MASS),bIw);     // Gegenimpuls auf das Auto am Berührpunkt
  if(extra){const rs=Math.min(relSpd,REL_MAX);v.addScaledVector(cj,rs*hitFactor(rs));}
  let hit=false;
  if(c.hitCd<=0&&vn<-1.5){
    c.hitCd=.12;hit=true;HIT.p.copy(cp);HIT.rs=Math.min(relSpd,BOOSTSPD);
    if(!still){c.touches++;G.kickoff=false;G.lastBy[c.team]=c;emit('hit',c,cp,HIT.rs);} // Sound, Kamerawackeln, Funken
  }
  clampBall(ball);return hit;
}
/* ---------- Auto gegen Auto: orientierte Boxen (SAT, 15 Achsen), Rempler und Demo (RS Arena.cpp _BtCallback_OnCarCarCollision) ---------- */
const mkObb=()=>({c:V(),ax:[V(),V(),V()],h:[0,0,0]});
const oA=mkObb(),oB=mkObb(),satN=V(),sT=V(),sL=V();
const oQ=tq.clone(),oP=V();
function setObb(car,o){
  bodyPose(car,oP,oQ);
  o.ax[0].set(1,0,0).applyQuaternion(oQ);o.ax[1].set(0,1,0).applyQuaternion(oQ);o.ax[2].set(0,0,1).applyQuaternion(oQ);
  o.c.copy(oP).addScaledVector(o.ax[2],CAR_HB.offF).addScaledVector(o.ax[1],CAR_HB.offU);
  o.h[0]=CAR_HB.W/2;o.h[1]=CAR_HB.H/2;o.h[2]=CAR_HB.L/2;
}
let satD=0,avoid=null;
function separated(L,bias){ // L normalisiert; true = Achse trennt die Boxen
  let rA=0,rB=0;for(let i=0;i<3;i++){rA+=oA.h[i]*Math.abs(L.dot(oA.ax[i]));rB+=oB.h[i]*Math.abs(L.dot(oB.ax[i]));}
  const d=sT.dot(L),ov=rA+rB-Math.abs(d);if(ov<=0)return true;
  if(avoid&&Math.abs(L.dot(avoid))>.8)return false; // beide Autos auf derselben Fläche: nicht senkrecht auseinanderschieben (die Fläche hält sie), sondern seitlich
  if(ov<satD*bias){satD=ov;satN.copy(L);if(d<0)satN.negate();}
  return false;
}
/* true bei Überschneidung; satN = Normale von A nach B, satD = Eindringtiefe. Kantenachsen müssen deutlich kleiner sein als Flächenachsen (Faktor 0,95), sonst gewinnt die Flächenachse */
export function sat(a,b){
  setObb(a,oA);setObb(b,oB);sT.subVectors(oB.c,oA.c);satD=Infinity;avoid=a.onSurf&&b.onSurf&&a.n.dot(b.n)>.9?a.n:null;
  for(let i=0;i<3;i++)if(separated(oA.ax[i],1))return false;
  for(let i=0;i<3;i++)if(separated(oB.ax[i],1))return false;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){sL.crossVectors(oA.ax[i],oB.ax[j]);const l=sL.length();if(l<1e-6)continue;if(separated(sL.divideScalar(l),.95))return false;}
  return satD<Infinity;
}
export const satResult=()=>({normal:satN.clone(),depth:satD});
const inObb=(o,p)=>{sT.subVectors(p,o.c);for(let i=0;i<3;i++)if(Math.abs(sT.dot(o.ax[i]))>o.h[i]+1e-6)return false;return true;};
const vtx=V();
/* Näherung des Kontaktpunkts: Mittel der Eckpunkte jeder Box, die in der anderen liegen (sonst Mitte zwischen den Boxen) */
function contactPoint(out){
  out.set(0,0,0);let k=0;
  for(const [p,q] of [[oA,oB],[oB,oA]])for(let m=0;m<8;m++){
    vtx.copy(p.c).addScaledVector(p.ax[0],m&1?p.h[0]:-p.h[0]).addScaledVector(p.ax[1],m&2?p.h[1]:-p.h[1]).addScaledVector(p.ax[2],m&4?p.h[2]:-p.h[2]);
    if(inObb(q,vtx)){out.add(vtx);k++;}}
  if(k)out.divideScalar(k);else out.copy(oA.c).add(oB.c).multiplyScalar(.5);
  return out;
}
const bd=V(),bv=V(),bu=V(),bf=V();
/* a rammt b: Bedingungen laut RocketSim (Kontakt vorn am Angreifer, Angreifer fährt auf b zu und schneller als b in seine Richtung, Pause je Paar) */
function bumper(a,b,cp){
  if(a.bumpCd>0&&a.bumpWho===b)return false;
  const sp=a.vel.length();if(sp<1e-3)return false;
  bd.subVectors(b.pos,a.pos);bv.copy(a.vel).divideScalar(sp);
  if(bv.dot(bd)<=0||sp<=b.vel.dot(bv))return false;
  return bu.subVectors(cp,a.pos).dot(fwd(a,bf))>H.BUMP_FRONT;
}
function bumpDv(a,b,out){ // Schub für Opfer b: Fahrtrichtung von a · Kurve(Tempo auf b zu) plus Hoch-Anteil; wird (wie RocketSim) nach dem Stoß addiert, aber mit dem Tempo davor berechnet
  a.bumpCd=H.BUMP_COOLDOWN;a.bumpWho=b;
  bd.subVectors(b.pos,a.pos).normalize();bv.copy(a.vel).normalize();
  const s=a.vel.dot(bd),base=curve(b.onSurf?H.BUMP_GROUND:H.BUMP_AIR,s),hi=curve(H.BUMP_UP,s);
  if(b.onSurf)upOf(b,bu);else bu.set(0,1,0);
  return out.copy(bv).multiplyScalar(base).addScaledVector(bu,hi);
}
const dvAB=V(),dvBA=V();
function addBump(c,dv){c.vel.add(dv);const sv=c.vel.length();if(sv>H.MAX_SPEED)c.vel.multiplyScalar(H.MAX_SPEED/sv);}
/* still = Vorhersage-Lauf (Client): keine Demo (kein Ereignis, kein Demo-Zähler), sonst gleiche Stoß-Rechnung; ein Demo-Treffer macht dort nichts, der Host entscheidet */
/* rs4: Kontakt zweier Box-Starrkörper (carbox.js), Bump und Demo nach denselben RS-Bedingungen (Arena.cpp _BtCallback_OnCarCarCollision läuft je Kontaktpunkt VOR dem Lösen:
   Zustand = Tempo vor dem Stoß; der erste Punkt, der die Bedingungen erfüllt, löst Bump/Demo aus und setzt die Pause, weitere Punkte sind dann in der Pause) */
function bumperPts(a,b,mine){ // mine: 'pa' (Punkte auf A) oder 'pb'; true = a rammt b mit der Front an irgendeinem Kontaktpunkt
  if(a.bumpCd>0&&a.bumpWho===b)return false;
  const sp=a.vel.length();if(sp<1e-3)return false;
  bd.subVectors(b.pos,a.pos);bv.copy(a.vel).divideScalar(sp);
  if(bv.dot(bd)<=0||sp<=b.vel.dot(bv))return false;
  fwd(a,bf);
  for(let k=0;k<nCt;k++)if(bu.subVectors(CT[k][mine],a.pos).dot(bf)>H.BUMP_FRONT)return true;
  return false;
}
let nCt=0;
function carCarRs4(a,b,still){
  nCt=boxContacts(a,b);if(!nCt)return;
  const ab=bumperPts(a,b,'pa'),ba=bumperPts(b,a,'pb');let dem=false;
  if(ab&&a.sup&&a.team!==b.team){if(!still)demo(b,a);dem=true;}
  if(ba&&b.sup&&a.team!==b.team){if(!still)demo(a,b);dem=true;}
  if(dem)return;
  if(ab)bumpDv(a,b,dvAB);if(ba)bumpDv(b,a,dvBA);
  solveBoxes(a,b);
  if(ab)addBump(b,dvAB);if(ba)addBump(a,dvBA);
}
export function carCar(a,b,still=false){
  if(a.dead>0||b.dead>0)return;
  if(tD.subVectors(b.pos,a.pos).length()>2*CAR_REACH)return;
  if(H.MODEL==='rs4'){carCarRs4(a,b,still);return;}
  if(!sat(a,b))return;
  const depth=satD,n=tC.copy(satN),cp=contactPoint(tB);
  /* Demo: Angreifer ist supersonic, trifft mit der Front, anderes Team. Beide können sich gegenseitig zerstören */
  const ab=bumper(a,b,cp),ba=bumper(b,a,cp);let dem=false;
  if(ab&&a.sup&&a.team!==b.team){if(!still)demo(b,a);dem=true;}
  if(ba&&b.sup&&a.team!==b.team){if(!still)demo(a,b);dem=true;}
  if(dem)return;
  if(ab)bumpDv(a,b,dvAB);if(ba)bumpDv(b,a,dvBA);
  a.pos.addScaledVector(n,-depth/2);b.pos.addScaledVector(n,depth/2);
  const rv=b.vel.dot(n)-a.vel.dot(n);if(rv<0){const j=-(1+H.CARCAR_E)*rv/2;a.vel.addScaledVector(n,-j);b.vel.addScaledVector(n,j);}
  if(ab)addBump(b,dvAB);if(ba)addBump(a,dvBA);
}
/* Felder, die updateCar zwischen zwei Schritten braucht (Online-Vorhersage kopiert damit den Host-Zustand). Nur Vector3, Quaternion, Bool und Zahlen. */
export const CAR_SIM_FIELDS=['pos','vel','q','ang','n','onSurf','boosting','boost','boostT','sup','superT','jumping','jumpT','airT','canFlip','hasFlipped','flipT','flipTx','flipTz',
  'hb','yawW','stickCd','bumpCd','didJump','autoFlipT','autoFlipS','contact','sprH','sprV','sprP','sprPw','sprR','sprRw','wheels','hitCd','xCd','steerA',
  /* Vier-Rad-Modell (vehicle.js): Gas/Bremse und Haftung je Rad vom Vortick, Federweg und Nachschub je Rad, Körper-Kontaktnormale, Flip läuft */
  'eF','brk','isFlip','cNx','cNy','cNz','wl0','wl1','wl2','wl3','wg0','wg1','wg2','wg3','wp0','wp1','wp2','wp3','ws0','ws1','ws2','ws3'];
export function demo(victim,killer){
  victim.dead=H.DEMO_RESPAWN;victim.deathPos.copy(victim.pos);killer.demos++;
  emit('demo',victim,killer); // Explosion, Sound, Wackeln, Chat, Schulterzucken
}
export function place(c,x,z,yaw){c.pos.set(x,CARH,z);c.vel.set(0,0,0);c.q.setFromAxisAngle(UP,yaw===undefined?Math.atan2(-x,-z):yaw);c.vq.copy(c.q);c.n.set(0,1,0);c.onSurf=true;
  c.flipT=0;c.hasFlipped=false;c.jumping=false;c.jumpT=0;c.canFlip=false;c.airT=0;c.hb=0;c.boostT=0;c.sup=false;c.superT=0;c.bumpCd=0;c.bumpWho=null;c.yawW=0;c.steerA=0;c.didJump=0;c.autoFlipT=0;c.autoFlipS=1;c.contact=0;c.wheels=0;vehicleReset(c);
  springOff(c);c.ang.set(0,0,0);c.boost=BOOST_SPAWN;c.dead=0;c.ai.js=0;c.ai.t=0;c.stickCd=0;}
/* Respawn nach Demo an einem der 4 RL-Plätze (rl.js). RL würfelt; hier reihum, damit die Physik deterministisch bleibt (Online).
   Das Auto fällt aus 36 uu Höhe auf die Räder (RS CAR_RESPAWN_Z) */
const RESPAWN_ORDER=[1,2,0,3];
/* Zähler je Team (G.respawns, wird beim Spielstart auf 0 gesetzt): mehrere Autos eines Teams nehmen nacheinander verschiedene Plätze */
export function respawn(c){const t=c.team?1:0,n=G.respawns[t]++;const s=(t?RESPAWN_SPOTS_ORANGE:RESPAWN_SPOTS_BLUE)[RESPAWN_ORDER[n%4]];place(c,s.x,s.z,s.yaw);c.pos.y=CAR_RESPAWN_Z*UU;c.onSurf=false;}
/* Anstoß für alle Autos: Teams dürfen verschieden groß sein; jedes Team nimmt die ersten Plätze aus kickoffSpots(größtes Team), Orange punktgespiegelt (rand: Zufall, im Test fest) */
export function kickoffPlace(list=cars,rand){
  let nb=0,no=0;for(const c of list)if(c.team)no++;else nb++;
  const k=kickoffSpots(Math.max(1,nb,no),rand);let ib=0,io=0;
  for(const c of list){const s=c.team?k.orange[io++]:k.blue[ib++];place(c,s.x,s.z,s.yaw);}
  return k;
}
const PAD_H=PAD_CYL_HEIGHT*UU;
export function step(dt){
  for(const c of cars){
    if(c.dead>0){c.dead-=dt;c.input.jumpPressed=false;if(c.dead<=0)respawn(c);continue;}
    updateCar(c,dt,G.ballActive?ballMain:null,othersOf(c));c.hitCd-=dt;c.input.jumpPressed=false;
    for(const p of pads){if(p.t>0||c.boost>=100)continue;if(Math.abs(c.pos.y-p.y)<PAD_H&&Math.hypot(c.pos.x-p.x,c.pos.z-p.z)<p.r){c.boost=Math.min(100,c.boost+p.amount);p.t=p.cooldown;emit('pad',c,p);}} // Zylinder um das Pad wie RocketSim (Radius/Höhe in rl.js)
  }
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)carCar(cars[i],cars[j]);
  if(G.ballActive){updateBall(dt);for(const c of cars)if(c.dead<=0&&G.ballActive)carBall(c);}
}
/* Ein Bildschirm-Frame: sammelt die Zeit und rechnet feste 1/120-s-Schritte. Gibt die Zahl der Schritte zurück.
   Eine Sprung-Flanke (input.jumpPressed) bleibt stehen, bis ein Schritt sie verbraucht hat (step() löscht sie). */
let acc=0;
export function simulate(dt){let n=0;acc+=dt;while(acc>=DT){step(DT);acc-=DT;n++;}return n;}
export function resetSimClock(){acc=0;}
