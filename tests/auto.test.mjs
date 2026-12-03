/* Auto-Physik-Test ohne Browser: node tests/auto.test.mjs
   Alle Sollwerte werden aus den Rohwerten in js/config/rl.js (RocketSim-Zahlen in uu) und UU selbst berechnet; keine Zahl aus der Physik wird übernommen.
   Geprüft: Beschleunigung (Antriebskurve), Boost bis 2300, Supersonic-Fenster, Bremsweg/Ausrollen, Sprunghöhen (Tap und gehalten), Doppelsprung-Fenster ab Halte-Ende,
   Flip-Impulse (vorwärts/seitlich/rückwärts bei Tempo v), Gierrate/Wenderadius, Powerslide, Luftsteuerung (Höchstwinkeltempo), Flip-Cancel und Half-Flip,
   Demo nur bei Supersonic mit Frontkontakt, Auto-Auto-Boxen (SAT) für mehrere Autos, Demo-Respawn. */
import assert from 'node:assert/strict';
import {UU,DT,CARH,CAR_HB,A,B} from '../js/config/constants.js';
import * as RL from '../js/config/rl.js';
import {AX,steerYawRate} from '../js/config/handling.js';
import {G} from '../js/state.js';
import {on} from '../js/events.js';
import {rene,julius,cars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
const rel=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol*Math.abs(b),`${msg}: ${a} vs ${b} (rel. Toleranz ${tol})`);
const u=x=>x*UU;
const curve1=(pts,x)=>{for(let i=1;i<pts.length;i++)if(x<=pts[i][0])return pts[i-1][1]+(x-pts[i-1][0])/(pts[i][0]-pts[i-1][0])*(pts[i][1]-pts[i-1][1]);return pts.at(-1)[1];};
const G_UU=RL.CAR_GRAVITY;           // uu/s²
const lerp=(pts,x)=>{if(x<=pts[0][0])return pts[0][1];for(let i=1;i<pts.length;i++)if(x<=pts[i][0])return pts[i-1][1]+(x-pts[i-1][0])/(pts[i][0]-pts[i-1][0])*(pts[i][1]-pts[i-1][1]);return pts.at(-1)[1];};

let events=[];['jump','demo'].forEach(n=>on(n,(...a)=>events.push([n,...a])));
function frisch(z=-140){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);
  for(const p of pads)p.t=1e9;                       // keine Boost-Pads
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,z,0);rene.boost=100;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
function luft(y=45,vel=[0,0,0]){const c=frisch(0);c.onSurf=false;c.pos.set(0,y,0);c.vel.set(...vel);c.canFlip=true;c.airT=0;c.jumping=false;c.hasFlipped=false;c.stickCd=1e9;return c;}
const fwdOf=c=>V(0,0,1).applyQuaternion(c.q),upOfC=c=>V(0,1,0).applyQuaternion(c.q);

/* ---- Konstanten ---- */
near(CARH,17*UU,1e-12,'CARH = 17 uu');
near(CAR_HB.L,120.507*UU,1e-12,'Hitbox Länge');near(CAR_HB.W,86.6994*UU,1e-12,'Hitbox Breite');near(CAR_HB.H,38.6591*UU,1e-12,'Hitbox Höhe');
near(CAR_HB.offF,13.8757*UU,1e-12,'Hitbox-Offset vorwärts');near(CAR_HB.offU,20.755*UU,1e-12,'Hitbox-Offset hoch');

/* ---- 1) Beschleunigung ohne Boost: dv/dt = 1600 · Kurve(v), Kurve linear 1,0 (0) -> 0,1 (1400): t(v) = -ln(1 - k·v) / (1600·k), k = 0,9/1400 ---- */
{
  const k=(1-.1)/1400,tAn=v=>-Math.log(1-k*v)/(RL.THROTTLE_ACCEL*k);
  for(const v of [500,1000,1300]){
    const c=frisch();c.input.throttle=1;let t=0;
    while(c.vel.length()<u(v)&&t<10){P.step(DT);t+=DT;}
    near(t,tAn(v),1.5*DT,`Zeit bis ${v} uu/s ohne Boost (Messung auf Schrittraster, daher 1,5 Schritte Toleranz)`);
  }
  /* Höchsttempo ohne Boost: die Kurve endet bei 1410 uu/s */
  const c=frisch(-140);c.input.throttle=1;for(let i=0;i<Math.round(8/DT);i++){P.step(DT);if(c.pos.z>B-20)P.place(c,0,-140,0),c.vel.set(0,0,c.fs);} // Platz sparen
  near(c.vel.length()/UU,1410,3,'Höchsttempo ohne Boost');
}
/* ---- 2) Boost bis 2300: dv/dt = 1600·Kurve(v) + 991,67 (Boden), Anschlag bei 2300; Referenz mit feinem Schritt ---- */
{
  const dt=1e-4;let v=0,t=0,t2200=null,t2300=null;
  while(t2300===null){v+=(RL.THROTTLE_ACCEL*lerp(RL.DRIVE_CURVE,v)+RL.BOOST_ACCEL_GROUND)*dt;t+=dt;if(t2200===null&&v>=RL.SUPERSONIC_START)t2200=t;if(v>=RL.CAR_MAX_SPEED)t2300=t;}
  const c=frisch();c.input.throttle=1;c.input.boost=true;let g=0,s2200=null,s2300=null,vMax=0;
  for(let i=0;i<Math.round(4/DT);i++){P.step(DT);g+=DT;const v=c.vel.length()/UU;vMax=Math.max(vMax,v);
    if(s2200===null&&v>=2200){s2200=g;}if(s2300===null&&v>=2300-1e-6)s2300=g;}
  rel(s2200,t2200,.02,'Zeit bis 2200 uu/s mit Boost');rel(s2300,t2300,.02,'Zeit bis 2300 uu/s mit Boost');
  assert.ok(vMax<=2300+1e-6,'Höchsttempo 2300 wird nicht überschritten: '+vMax);
  /* Boost-Verbrauch: 100/3 je Sekunde. Gestartet bei 100, nach s2300 verbraucht */
  near(100-c.boost,Math.min(100,RL.BOOST_USED_PER_SECOND*4),.35,'Boost-Verbrauch nach 4 s (max. 100)');
  assert.ok(c.sup,'bei 2300 uu/s ist das Auto supersonic');
}
/* ---- 3) Supersonic: Start >= 2200, hält bis 2100 für höchstens 1 s. Auf dem Boden mit Gas und Tempo über 1410 bleibt das Tempo konstant (Antriebskurve 0) ---- */
{
  const run=(v0,sup0,sek)=>{const c=frisch();c.vel.set(0,0,u(v0));c.input.throttle=1;c.sup=sup0;c.superT=0;let supAt=[];
    for(let i=0;i<Math.round(sek/DT);i++){P.step(DT);supAt.push(c.sup);}return {c,supAt};};
  assert.equal(run(2199,false,.1).c.sup,false,'2199 uu/s: noch nicht supersonic');
  assert.equal(run(2201,false,.1).c.sup,true,'2201 uu/s: supersonic');
  const r=run(2150,true,1.3),t=i=>Math.round(i/DT)-1;
  assert.equal(r.supAt[t(.9)],true,'2150 uu/s: Supersonic hält im Fenster (0,9 s)');
  assert.equal(r.supAt[t(1.1)],false,'nach 1 s im Fenster endet Supersonic');
  assert.equal(run(2090,true,.05).c.sup,false,'unter 2100 uu/s endet Supersonic sofort');
  assert.equal(run(2150,false,.5).c.sup,false,'ohne vorherigen Start gibt es im Fenster kein Supersonic');
  /* RS: die Supersonic-Zeit zählt auch über 2200 uu/s weiter; war sie schon >= 1 s, fällt Supersonic beim Unterschreiten von 2200 sofort weg */
  {const c=frisch();c.vel.set(0,0,u(2250));c.input.throttle=1;for(let i=0;i<Math.round(1.5/DT);i++)P.step(DT);assert.equal(c.sup,true);c.vel.set(0,0,u(2150));P.step(DT);P.step(DT);
   assert.equal(c.sup,false,'nach 1,5 s über 2200 uu/s: bei 2150 kein Fenster mehr');}
}
/* ---- 4) Bremsen, Ausrollen, Rückwärts ---- */
{
  const strecke=(v0,gas)=>{const c=frisch(-140);c.vel.set(0,0,u(v0));c.input.throttle=gas;const z0=c.pos.z;let t=0;
    while(c.vel.z>u(RL.STOPPING_FORWARD_VEL)&&t<10){P.step(DT);t+=DT;}return {d:(c.pos.z-z0)/UU,t};};
  const v0=1400,v1=RL.STOPPING_FORWARD_VEL;
  const br=strecke(v0,-1),dBr=(v0*v0-v1*v1)/(2*RL.BRAKE_ACCEL);
  /* Das Spiel integriert halb-implizit (Tempo, dann Ort): der Weg ist um ½·a·dt·t kürzer als die stetige Formel */
  rel(br.d,dBr-.5*RL.BRAKE_ACCEL*DT*br.t,.003,'Bremsweg mit Gegengas (3500 uu/s²)');rel(br.t,(v0-v1)/RL.BRAKE_ACCEL,.02,'Bremszeit');
  const co=strecke(v0,0),aC=RL.BRAKE_ACCEL*RL.COASTING_BRAKE_FACTOR;
  rel(co.d,(v0*v0-v1*v1)/(2*aC)-.5*aC*DT*co.t,.003,'Ausrollweg ohne Gas (525 uu/s²)');
  /* Rückwärts: gleiche Kurve auf |v|, Höchsttempo 1410 */
  const c=frisch(130);c.input.throttle=-1;for(let i=0;i<Math.round(6/DT);i++){P.step(DT);if(c.pos.z<-B+25)break;}
  assert.ok(c.fs<0&&Math.abs(c.fs)>u(1400)&&Math.abs(c.fs)<=u(1410)+1e-9,'Rückwärts erreicht den Höchstwert der Antriebskurve (~1410 uu/s): '+c.fs/UU);
}
/* ---- 5) Sprung: Sofort-Impuls 291,67, danach 1458,33 uu/s² solange gehalten (min. 0,025 s mit ×0,62, max. 0,2 s). Scheitelhöhe analytisch ---- */
{
  const J=RL.JUMP_IMMEDIATE,Ah=RL.JUMP_ACCEL,g=G_UU,tm=RL.JUMP_MIN_TIME,tM=RL.JUMP_MAX_TIME;
  const apex=halten=>{
    let v=J,y=0;const t1=tm,a1=Ah*RL.JUMP_PRE_MIN_ACCEL_SCALE-g;y+=v*t1+.5*a1*t1*t1;v+=a1*t1;
    if(halten){const t2=tM-tm,a2=Ah-g;y+=v*t2+.5*a2*t2*t2;v+=a2*t2;}
    return y+v*v/(2*g);};
  const hoehe=halten=>{const c=frisch();c.input.jumpPressed=true;let max=0,t=0;
    for(let i=0;i<600;i++){c.input.jumpHeld=halten?t<.3:false;P.step(DT);t+=DT;max=Math.max(max,c.pos.y-CARH);if(i>5&&c.onSurf)break;}return max/UU;};
  /* halb-implizites Euler (Tempo, dann Ort): der Scheitel liegt um ½·dt·(v_Anfang − v_Scheitel) = ½·dt·291,67 uu tiefer als die stetige Rechnung */
  const korr=.5*DT*J;
  rel(hoehe(false),apex(false)-korr,.004,'Scheitelhöhe Tap-Sprung');
  rel(hoehe(true),apex(true)-korr,.004,'Scheitelhöhe voll gehaltener Sprung');
  assert.ok(hoehe(true)>2.5*hoehe(false));
  /* Sofort-Impuls im ersten Schritt */
  const c=frisch();c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);
  near(c.vel.y/UU,J+Ah*RL.JUMP_PRE_MIN_ACCEL_SCALE*DT-g*DT,1e-6,'Geschwindigkeit nach dem ersten Schritt');
}
/* ---- 6) Doppelsprung-Fenster: 1,25 s ab Ende des Haltens (nicht ab Absprung) ---- */
{
  const versuch=tPress=>{const c=frisch();c.input.jumpPressed=true;let t=0,vy0=0,res=null,gedrueckt=false;
    for(let i=0;i<Math.round(1.7/DT)&&res===null;i++){c.input.jumpHeld=t<.3;
      if(!gedrueckt&&t>=tPress){c.input.jumpPressed=true;vy0=c.vel.y;gedrueckt=true;}
      P.step(DT);t+=DT;
      if(gedrueckt)res={dvy:c.vel.y-vy0,canFlip:c.canFlip,air:!c.onSurf};}
    return res;};
  const hold=RL.JUMP_MAX_TIME,W=RL.DOUBLEJUMP_MAX_DELAY;
  let r=versuch(hold+W-.08);
  assert.ok(r.air&&!r.canFlip,'Doppelsprung 0,08 s vor Fensterende möglich');
  near(r.dvy/UU,RL.JUMP_IMMEDIATE-G_UU*DT,.01,'Doppelsprung-Impuls 291,67 uu/s (minus ein Schritt Gravitation)');
  r=versuch(hold+W+.08);
  assert.ok(r.air&&r.canFlip,'0,08 s nach Fensterende kein Doppelsprung mehr (Fenster zählt ab Halte-Ende, nicht ab Absprung)');
  near(r.dvy/UU,-G_UU*DT,1e-6,'ohne Doppelsprung nur Gravitation');
}
/* ---- 7) Flip-Impulse bei Tempo v (waagerecht): vorwärts 500·1,0, seitlich 500·(1+0,9·v/2300), rückwärts 500·(1+1,5·v/2300)·16/15 ---- */
{
  const dv=(vFwd,pitch,steer)=>{const c=luft(45,[0,0,u(vFwd)]);c.input.jumpPressed=true;c.input.pitch=pitch;c.input.steer=steer;const v0=c.vel.clone();P.updateCar(c,DT);return c.vel.clone().sub(v0).divideScalar(UU);};
  const I=RL.FLIP_INITIAL_VEL;
  for(const v of [0,1000,1700]){   // bis 1700: darüber würde schon der Höchsttempo-Anschlag (2300 uu/s) den Impuls kappen
    const r=Math.abs(v)/RL.CAR_MAX_SPEED;
    let d=dv(v,1,0);near(d.z,I*1,1e-6,`Flip vorwärts bei ${v}: Impuls 500`);near(d.x,0,1e-6,'vorwärts: seitlich 0');
    d=dv(v,0,1);near(-d.x,I*((RL.FLIP_SIDE_SCALE-1)*r+1),1e-6,`Flip seitlich (rechts) bei ${v}`);near(d.z,0,1e-6,'seitlich: vorwärts 0');
    d=dv(v,-1,0);near(-d.z,I*((RL.FLIP_BACKWARD_SCALE-1)*r+1)*RL.FLIP_BACKWARD_SCALE_X,1e-6,`Flip rückwärts bei ${v}`);
    d=dv(v,1,1);const m=Math.SQRT1_2;near(d.z,I*m,1e-6,'schräg vorwärts: Anteil vorwärts');near(-d.x,I*((RL.FLIP_SIDE_SCALE-1)*r+1)*m,1e-6,'schräg: Anteil seitlich');
    near(d.y,-G_UU*DT,1e-6,'Flip-Impuls ist rein waagerecht (nur Gravitation senkrecht)');
  }
  /* rückwärts fahren und vorwärts nicken zählt als "rückwärts" (gegen die Fahrtrichtung) */
  const d=dv(-1000,1,0),r=1000/2300;near(d.z,I*((RL.FLIP_BACKWARD_SCALE-1)*r+1)*RL.FLIP_BACKWARD_SCALE_X,1e-6,'Flip entgegen der Fahrtrichtung zählt als rückwärts');
  /* Totzone: Eingabesumme < 0,5 -> Doppelsprung (senkrecht), kein Flip */
  const c=luft(45);c.input.jumpPressed=true;c.input.pitch=.3;c.input.steer=.15;const vy0=c.vel.y;P.updateCar(c,DT);
  assert.ok(!c.hasFlipped,'unter der Totzone kein Flip');near((c.vel.y-vy0)/UU,RL.JUMP_IMMEDIATE-G_UU*DT,1e-6,'Doppelsprung nach oben');
}
/* ---- 8) Lenken: Zwei-Achsen-Modell (Gierrate als Zustand aus Rad-Impulsen, RS btVehicleRL). Faktoren aus RS-Konstanten hergeleitet (handling.js AX), Vergleichswerte aus tools/rsvergleich (vergleich.mjs, RocketSim c2baacb) ---- */
{
  /* Faktoren: m_eff vorn/hinten (je Achse, 2 Räder) · contactDamping/3 je Tick, und Gier-Hebel m/Izz · a */
  const dtt=1/120,[L,W]=RL.CAR_HB_SIZE;
  near(AX.rateF(0)*dtt,.07105,2e-4,'Vorderachse: Δv je Tick und v_quer · Haftfaktor (0,2/3 · m_eff 127,9 / 120)');
  near(AX.rateR*dtt,.09975,2e-4,'Hinterachse: Δv je Tick (m_eff 179,7)');
  near(AX.YAW_PER_V*AX.a*UU,12*RL.CAR_WHEELS[0][0]/(L*L+W*W),1e-9,'Giermoment-Hebel m/Izz · a (rad/s je uu/s, Izz = m/12 (L²+B²))');
  assert.ok(AX.rateF(.5)>AX.rateF(0),'eingeschlagene Vorderachse hat größere effektive Masse (kleinerer Hebel/Höhe-Anteil)');
  /* Lenkwinkel kommt aus dem vorigen Tick (RS _UpdateWheels -> nächster Tick): der erste Tick mit Lenkung dreht noch nicht, der zweite schon */
  {const c=frisch(0);c.vel.set(0,0,u(1000));c.input.throttle=1;c.input.steer=1;P.updateCar(c,DT);near(c.yawW,0,1e-12,'erster Tick: noch keine Drehung');
   P.updateCar(c,DT);assert.ok(c.yawW<0,'zweiter Tick: Drehung nach rechts (yawW < 0)');near(c.steerA,lerp(RL.STEER_ANGLE_CURVE,1000),.01,'Lenkwinkel nach RS-Kurve');}
  /* Eindrehen: die Gierrate baut sich über einige Ticks auf (RS: ω folgt dem Lenkwinkel mit Relaxation), sie springt nicht auf den Endwert */
  {const c=frisch(0);c.vel.set(0,0,u(1200));c.input.throttle=1;c.input.steer=1;const w=[];for(let i=0;i<60;i++){P.updateCar(c,DT);w.push(-c.yawW);}
   assert.ok(w[3]<.5*w[59],'nach 4 Ticks erst unter der halben Endgierrate');assert.ok(w[19]>.9*w[59],'nach 20 Ticks (0,17 s) nahe am Endwert');}
  /* stationäre Kurve: RS dreht bei konstantem Lenkwinkel etwa 9 % schneller als das kinematische Einspurmodell v·tan(d)/Radstand (gemessen mit tools/rsvergleich: RS 1,087-1,095, unser Modell 1,07-1,09) */
  for(const [v,k] of [[500,1],[1200,.3],[1200,1],[1400,.5],[2000,1]]){
    const c=frisch(0);c.vel.set(0,0,u(v));c.input.throttle=1;c.input.steer=k;for(let i=0;i<150;i++)P.updateCar(c,DT);
    const fs=c.vel.dot(fwdOf(c)),kin=fs/UU*Math.tan(k*lerp(RL.STEER_ANGLE_CURVE,Math.abs(fs)/UU))/RL.CAR_WHEELBASE,w=-c.yawW;
    const q=w/kin;assert.ok(q>1.05&&q<1.13,`Gierrate/kinematisch bei ${v} uu/s, Lenkung ${k}: ${q.toFixed(3)}`);
  }
  /* rückwärts: derselbe Lenkwinkel kehrt die Drehrichtung um (Einspurmodell, ohne Sonderfall) */
  {const c=frisch(0);c.vel.set(0,0,-u(600));c.input.throttle=-1;c.input.steer=1;for(let i=0;i<100;i++)P.updateCar(c,DT);assert.ok(c.yawW>0,'rückwärts mit Lenkung rechts dreht nach links');}
  /* Gierrate der Bots: stationärer Wert des Modells (ohne Schlupf) */
  near(steerYawRate(u(1000),0),1000*Math.tan(lerp(RL.STEER_ANGLE_CURVE,1000))/RL.CAR_WHEELBASE,1e-9,'steerYawRate = v·tan(d)/Radstand');
  /* Gierrate ist ein Zustand: ohne Lenkung klingt sie über die Räder ab (RS: Eigendämpfung ≈ 0,16 je Tick), sie bleibt nicht stehen */
  {const c=frisch(0);c.vel.set(0,0,u(1000));c.yawW=-2;c.input.throttle=1;for(let i=0;i<120;i++)P.updateCar(c,DT);assert.ok(Math.abs(c.yawW)<.05,'Gierrate klingt ohne Lenkung ab');}
  /* Gesamtdrehung (RS-Messung, 3 s, 1200 uu/s, Vollgas, volle Lenkung): RS 394°, Toleranz 3 % */
  {const c=frisch(0);c.vel.set(0,0,u(1200));c.input.throttle=1;c.input.steer=1;let th=0,f0=fwdOf(c),h0=Math.atan2(f0.x,f0.z),hp=h0;
   for(let i=0;i<360;i++){P.updateCar(c,DT);const f=fwdOf(c),h=Math.atan2(f.x,f.z);let d=h-hp;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;th+=d;hp=h;}
   near(-th*180/Math.PI,394,12,'Kurve 3 s bei 1200 uu/s: Gesamtdrehung (RS 394°)');}
}
/* ---- 9) Powerslide: Handbremsen-Wert steigt 5/s, fällt 2/s; Seitenhaftung ×0,1; keine Bremse/kein Ausrollen -> Schwung bleibt ---- */
{
  const c=frisch();c.input.slide=true;c.vel.set(0,0,u(1000));for(let i=0;i<Math.round(.1/DT);i++)P.step(DT);near(c.hb,.5,.02,'Handbremse steigt mit 5/s');
  for(let i=0;i<Math.round(.2/DT);i++)P.step(DT);near(c.hb,1,1e-9,'Handbremse bis 1');
  c.input.slide=false;for(let i=0;i<Math.round(.25/DT);i++)P.step(DT);near(c.hb,.5,.02,'Handbremse fällt mit 2/s');
  /* Seitenimpuls in einem Schritt (ohne Gas, Lenkwinkel 0, nur Quergeschwindigkeit q; +x ist links vom Auto, also ls = -q): Slip = 1 -> Haftfaktor 0,2 · 0,1 (Powerslide); Δv_quer = -(rateF + rateR) · 0,02 · q · dt, Gieren aus den Hebeln a und b */
  const d=frisch(0);d.input.slide=true;d.hb=1;d.vel.set(u(100),0,0);d.input.throttle=0;
  const lat=curve1(RL.LAT_FRICTION_CURVE,1)*RL.HANDBRAKE_LAT_FACTOR,qv=d.vel.x;
  P.updateCar(d,DT);
  near(d.vel.x/qv,1-(AX.rateF(0)+AX.rateR)*DT*lat,1e-9,'Seitenimpuls im Powerslide: Haftfaktor 0,2·0,1 auf beide Achsen');
  near(-d.yawW,-AX.YAW_PER_V*(-AX.a*AX.rateF(0)+AX.b*AX.rateR)*DT*lat*qv,1e-9,'Giermoment der Seitenimpulse (vorn und hinten gegenläufig)');
  /* Powerslide-Gesamtdrehung (RS-Messung tools/rsvergleich, 1400 uu/s, Vollgas, volle Lenkung): 2 s: RS 387°, 0,75 s: RS 120° (vorher unser Modell 210° / 119°) */
  const turn=(T,thr)=>{const c=frisch(0);c.vel.set(0,0,u(1400));c.input.throttle=thr;c.input.steer=1;c.input.slide=true;let th=0,f0=fwdOf(c),hp=Math.atan2(f0.x,f0.z);
    for(let i=0;i<Math.round(T/DT);i++){P.updateCar(c,DT);const f=fwdOf(c),h=Math.atan2(f.x,f.z);let dd=h-hp;while(dd>Math.PI)dd-=2*Math.PI;while(dd<-Math.PI)dd+=2*Math.PI;th+=dd;hp=h;}return -th*180/Math.PI;};
  near(turn(2,1),387,20,'Powerslide 2 s mit Gas: Drehung (RS 387°)');near(turn(.75,1),120,6,'Powerslide 0,75 s: Drehung (RS 120°)');
  near(turn(3,0),81,10,'Powerslide 3 s ohne Gas: Drehung (RS 81°; Drehung bleibt auch bei niedrigem Tempo, die Räder lenken weiter)');
  /* Schwung: mit Powerslide und ohne Gas rollt das Auto nicht aus */
  const e=frisch();e.vel.set(0,0,u(1200));e.input.slide=true;e.hb=1;for(let i=0;i<Math.round(1/DT);i++)P.step(DT);
  near(e.vel.length()/UU,1200,2,'Powerslide ohne Gas: Tempo bleibt (kein Ausrollen)');
  const f=frisch();f.vel.set(0,0,u(1200));for(let i=0;i<Math.round(1/DT);i++)P.step(DT);
  near(f.vel.length()/UU,1200-RL.BRAKE_ACCEL*RL.COASTING_BRAKE_FACTOR,3,'ohne Powerslide rollt es mit 525 uu/s² aus');
}
/* ---- 10) Boost: Mindestdauer 0,1 s, Luftbeschleunigung 1058,33 ---- */
{
  const c=frisch();c.input.boost=true;P.step(DT);c.input.boost=false;let t=DT;for(let i=0;i<40;i++){P.step(DT);t+=DT;}
  near(100-c.boost,RL.BOOST_MIN_TIME*RL.BOOST_USED_PER_SECOND,RL.BOOST_USED_PER_SECOND*DT*1.5,'einmal gestartet läuft Boost mindestens 0,1 s');
  const d=luft(45);d.q.identity();d.input.boost=true;for(let i=0;i<Math.round(.3/DT);i++)P.step(DT);
  near(d.vel.z/UU,RL.BOOST_ACCEL_AIR*.3,RL.BOOST_ACCEL_AIR*DT*2,'Boost in der Luft: 1058,33 uu/s² entlang der Nase');
}
/* ---- 11) Luftsteuerung: Winkelbeschleunigung 12,46 / 9,11 / 38,34 rad/s² bei Vollausschlag, Höchstwinkeltempo 5,5 rad/s, Dämpfung ohne Eingabe ---- */
{
  const SC=RL.AIR_TORQUE_SCALE,lokal=c=>V().copy(c.ang).applyQuaternion(c.q.clone().invert());
  const lauf=(set,achse,T)=>{const c=luft(48);set(c.input);let tReach=null,max=0;
    for(let i=0;i<Math.round(T/DT);i++){P.updateCar(c,DT);const w=Math.abs(lokal(c)[achse]);max=Math.max(max,c.ang.length());if(tReach===null&&w>=RL.CAR_MAX_ANG_SPEED-1e-6)tReach=(i+1)*DT;}
    return {tReach,max,c};};
  const P0=RL.AIR_TORQUE[0]*SC,Y0=RL.AIR_TORQUE[1]*SC;
  let r=lauf(i=>{i.pitch=1;},'x',1);near(r.tReach,RL.CAR_MAX_ANG_SPEED/P0,2*DT,'Nicken: Zeit bis 5,5 rad/s (12,46 rad/s²)');assert.ok(r.max<=RL.CAR_MAX_ANG_SPEED+1e-9,'nie über 5,5 rad/s');
  assert.ok(lokal(r.c).x>0,'Nick-Eingabe > 0 dreht um +x lokal');
  {const c=luft(48);c.input.pitch=1;for(let i=0;i<Math.round(.2/DT);i++)P.updateCar(c,DT);assert.ok(fwdOf(c).y<-.1,'Nick-Eingabe > 0: Nase zeigt nach unten');}
  r=lauf(i=>{i.steer=1;},'y',1.2);near(r.tReach,RL.CAR_MAX_ANG_SPEED/Y0,2*DT,'Gieren: Zeit bis 5,5 rad/s (9,11 rad/s²)');
  assert.ok(lokal(r.c).y<0,'Lenken nach rechts dreht nach rechts');
  /* Roll: Dämpfung 50·SC bleibt immer -> w(t) = (T/D)(1-e^{-D t}), T = 400·SC, D = 50·SC */
  const Tr=RL.AIR_TORQUE[2]*SC,Dr=RL.AIR_DAMPING[2]*SC,tR=-Math.log(1-RL.CAR_MAX_ANG_SPEED*Dr/Tr)/Dr;
  r=lauf(i=>{i.roll=1;},'z',1);near(r.tReach,tR,3*DT,'Rollen: Zeit bis 5,5 rad/s mit Dämpfung');assert.ok(r.max<=RL.CAR_MAX_ANG_SPEED+1e-9);
  assert.ok(lokal(r.c).z>0,'Air Roll rechts (+) rollt nach rechts');
  /* Air Roll per Powerslide + Lenken */
  r=lauf(i=>{i.slide=true;i.steer=1;},'z',.5);assert.ok(r.tReach!==null&&lokal(r.c).z>0,'Powerslide + Lenken = Air Roll');
  /* Dämpfung ohne Eingabe: w' = -D·SC·w (Nick), exponentiell */
  const c=luft(48);c.ang.copy(V(3,0,0).applyQuaternion(c.q));for(let i=0;i<Math.round(.5/DT);i++)P.updateCar(c,DT);
  rel(Math.abs(lokal(c).x),3*Math.pow(1-RL.AIR_DAMPING[0]*SC*DT,Math.round(.5/DT)),.002,'Nick-Drehung klingt mit 30·SC je Sekunde ab (Schrittformel (1−k·dt)^n; stetig e^(−k·t) liegt 1,7 % darüber)');
  /* Dämpfung bei Vollausschlag Nick entfällt: Tempo bleibt bei 5,5 (nicht darunter) */
}
/* ---- 12) Flip-Cancel und Half-Flip (RocketSim-Drehmomentmodell) ---- */
{
  const SC=RL.AIR_TORQUE_SCALE,kP=RL.AIR_DAMPING[0]*SC,W=RL.CAR_MAX_ANG_SPEED,t1=W/RL.FLIP_TORQUE_Y;
  const lokal=c=>V().copy(c.ang).applyQuaternion(c.q.clone().invert());
  /* Vorwärts-Flip (Nase runter), Cancel (Nick-Stick zurück, Vollausschlag) nach tc: Gesamtwinkel = Hochlauf + 5,5·(tc - t1) + 5,5/k (Abklingen mit k = 30·SC) */
  const flip=(pitch0,tc,t)=>{const c=luft(48);c.input.jumpPressed=true;c.input.pitch=pitch0;let wink=0,ws=[];
    for(let i=0;i<Math.round(t/DT);i++){if(i===1){c.input.pitch=0;}
      if(tc!==null&&i*DT>=tc&&i*DT<RL.FLIP_TORQUE_TIME+.05)c.input.pitch=-pitch0;else if(i>1)c.input.pitch=0;   // Cancel gegen das Flip-Moment halten, bis es endet (0,65 s), danach neutral
      P.updateCar(c,DT);c.input.jumpPressed=false;const w=lokal(c).x;wink+=w*DT;ws.push(w);}
    return {c,wink,ws};};
  const tc=.2;
  let r=flip(1,tc,1.6);
  rel(r.wink,.5*W*t1+W*(tc-t1)+W/kP,.04,'Gesamtdrehung mit Cancel nach 0,2 s');
  const ohne=flip(1,null,1.6);
  /* ohne Cancel: Drehmoment hält 5,5 rad/s bis 0,65 s, danach (Pitch-Sperre bis 0,95 s, Dämpfung ohne Eingabe) klingt es ab */
  near(ohne.ws[Math.round(.6/DT)],W,1e-6,'ohne Cancel liegt die Drehung bei 0,6 s am Höchstwert');
  rel(ohne.wink,.5*W*t1+W*(RL.FLIP_TORQUE_TIME-t1)+W/kP,.04,'Gesamtdrehung ohne Cancel (0,65 s Drehmoment, dann Abklingen)');
  assert.ok(r.wink<ohne.wink*.7,'Cancel verkürzt die Drehung deutlich');
  /* Teil-Cancel: Nick-Eingabe 0,5 gegen die Flip-Richtung halbiert das Flip-Moment (1-|Eingabe|) */
  {const c=luft(48);c.input.jumpPressed=true;c.input.pitch=1;P.updateCar(c,DT);c.input.jumpPressed=false;c.input.pitch=-.5;const w0=lokal(c).x;P.updateCar(c,DT);
    const eff=(lokal(c).x-w0)/DT;near(eff,.5*RL.FLIP_TORQUE_Y-RL.AIR_DAMPING[0]*SC*w0,.01,'Flip-Moment bei Eingabe 0,5 gegen die Richtung halbiert; dazu volle Nick-Dämpfung (Pitch-Sperre: Eingabe zählt 0)');}
  /* Seit-Flip: Eingabe in Nick-Richtung ändert nichts am Roll-Moment */
  {const c=luft(48);c.input.jumpPressed=true;c.input.steer=1;P.updateCar(c,DT);c.input.jumpPressed=false;c.input.steer=0;c.input.pitch=-1;const w0=lokal(c).z;P.updateCar(c,DT);
    near((lokal(c).z-w0)/DT,RL.FLIP_TORQUE_X,1,'Seit-Flip: Roll-Moment 260 rad/s² unabhängig von Nick-Eingabe');}
  /* Half-Flip: Rückwärts-Flip (Nase hoch, pitch = -1), Cancel so, dass die Drehung bei ~180° endet, dann Air Roll um 180° -> Auto steht auf den Rädern und blickt entgegen der Ausgangsrichtung */
  const tcH=(Math.PI-W/kP)/W+.5*t1;
  const c=luft(55);c.input.jumpPressed=true;c.input.pitch=-1;let wink=0,rollA=0,t=0,fertig=false;
  for(let i=0;i<Math.round(1.7/DT);i++){
    if(i===1)c.input.pitch=0;if(t>=tcH&&t<RL.FLIP_TORQUE_TIME+.05)c.input.pitch=1;else if(i>1)c.input.pitch=0;
    const wl=lokal(c);
    /* nach dem Cancel: Roll bis ~(180° - Auslauf), Auslauf = 5,5 / (50·SC) */
    if(t>=tcH+.45){if(rollA<Math.PI-W/(RL.AIR_DAMPING[2]*SC)){c.input.roll=1;rollA+=wl.z*DT;}else c.input.roll=0;}
    P.updateCar(c,DT);c.input.jumpPressed=false;wink+=lokal(c).x*DT;t+=DT;
    assert.ok(!c.onSurf,'Test-Aufbau: noch in der Luft');
  }
  const f=fwdOf(c),up=upOfC(c);
  console.log('Half-Flip: Nicken gesamt',(wink*180/Math.PI).toFixed(0),'°, Roll',(rollA*180/Math.PI).toFixed(0),'°, Nase',f.toArray().map(x=>x.toFixed(2)).join(','),'Oben',up.toArray().map(x=>x.toFixed(2)).join(','));
  assert.ok(f.z<-.85,'Half-Flip: Auto blickt entgegen der Ausgangsrichtung (+z -> -z)');
  assert.ok(up.y>.9,'Half-Flip: Auto steht nach dem Air Roll wieder auf den Rädern');
}
/* ---- 13) Auto-Auto: Boxen (SAT), Bump, Demo ---- */
{
  const mitte=(c,x,y,z,yaw)=>{P.place(c,0,0,yaw);c.q.setFromAxisAngle(V(0,1,0),yaw);const f=fwdOf(c),up=V(0,1,0);c.pos.set(x,y,z).addScaledVector(f,-CAR_HB.offF).addScaledVector(up,-CAR_HB.offU);c.vel.set(0,0,0);c.onSurf=false;c.dead=0;};
  const a=rene,b=julius;
  const hit=(sep)=>{mitte(a,0,5,0,0);mitte(b,0,5,sep,Math.PI);const r=P.sat(a,b);return r?P.satResult():null;};
  /* Nase an Nase: Boxen berühren sich bei 2·(offF + L/2)... Die Boxmitten liegen jeweils offF vor dem Ursprung; Abstand der Mitten = L bei Berührung */
  assert.equal(hit(CAR_HB.L+.02),null,'Nase an Nase knapp getrennt');
  let r=hit(CAR_HB.L-.02);assert.ok(r,'Nase an Nase knapp überlappt');near(r.depth,.02,1e-6,'Eindringtiefe');near(Math.abs(r.normal.z),1,1e-9,'Normale längs');
  r=(()=>{mitte(a,0,5,0,0);mitte(b,CAR_HB.W-.02,5,0,0);return P.sat(a,b)?P.satResult():null;})();assert.ok(r&&Math.abs(r.normal.x)>.999&&Math.abs(r.depth-.02)<1e-6,'Seite an Seite überlappt (Normale quer)');
  assert.ok(!(mitte(a,0,5,0,0),mitte(b,CAR_HB.W+.02,5,0,0),P.sat(a,b)),'Seite an Seite knapp getrennt');
  r=(()=>{mitte(a,0,5,0,0);mitte(b,0,5+CAR_HB.H-.02,0,0);return P.sat(a,b)?P.satResult():null;})();assert.ok(r&&Math.abs(r.normal.y)>.999,'übereinander überlappt (Normale hoch)');
  /* 90° gedreht: Nase von a gegen die Seite von b: Boxmitte b liegt bei z = L/2 + W/2 (b blickt +x, Breite entlang z) */
  assert.ok(!(mitte(a,0,5,0,0),mitte(b,0,5,CAR_HB.L/2+CAR_HB.W/2+.02,Math.PI/2),P.sat(a,b)),'T-Stoß getrennt');
  r=(()=>{mitte(a,0,5,0,0);mitte(b,0,5,CAR_HB.L/2+CAR_HB.W/2-.02,Math.PI/2);return P.sat(a,b)?P.satResult():null;})();assert.ok(r&&Math.abs(r.normal.z)>.999&&Math.abs(r.depth-.02)<1e-6,'T-Stoß überlappt');
  /* Kugeln wären hier falsch: seitlich ist die Box schmaler als lang. Auf 1,5 Boxbreiten (Mitte zu Mitte, quer) darf noch nichts kollidieren, längs schon */
  assert.ok(!(mitte(a,0,5,0,0),mitte(b,CAR_HB.W*1.05,5,0,0),P.sat(a,b)),'quer 1,05 Breiten: keine Kollision');
  assert.ok((mitte(a,0,5,0,0),mitte(b,0,5,CAR_HB.W*1.05,0),P.sat(a,b)),'längs 1,05 Breiten: Kollision (Box ist länger als breit)');

  /* Demo nur bei Supersonic und Front-Kontakt; gleiche Mannschaft: nie */
  const stoss=(vA,sup,teamB,seitlich=false)=>{
    events=[];a.team=0;b.team=teamB;
    mitte(a,0,5,0,seitlich?Math.PI/2:0);mitte(b,0,5,CAR_HB.L-.5,Math.PI);
    if(seitlich){mitte(a,0,5,0,Math.PI/2);mitte(b,0,5,CAR_HB.L/2+CAR_HB.W/2-.5,Math.PI/2);}  // a blickt +x, b steht quer vor ihm in +z
    a.vel.set(0,0,vA*UU);a.sup=sup;b.vel.set(0,0,0);a.bumpCd=0;a.dead=0;b.dead=0;a.hitCd=0;
    P.carCar(a,b);return {demos:events.filter(e=>e[0]==='demo').length,b};};
  assert.equal(stoss(2250,true,1).demos,1,'Supersonic + Front + anderes Team: Demo');
  assert.equal(stoss(2000,false,1).demos,0,'nicht supersonic: keine Demo');
  assert.equal(stoss(2250,true,0).demos,0,'gleiche Mannschaft: keine Demo');
  assert.equal(stoss(2250,true,1,true).demos,0,'Treffer mit der Seite statt der Front: keine Demo');
  /* Bump: Opfer bekommt Schub in Fahrtrichtung laut Kurve (Boden: 1100 uu/s bei 1400 uu/s Tempo), Hoch-Anteil 278; Cooldown 0,25 s je Paar */
  {events=[];a.team=0;b.team=1;mitte(a,0,5,0,0);mitte(b,0,5,CAR_HB.L-.5,Math.PI);a.vel.set(0,0,u(1400));b.vel.set(0,0,0);a.sup=false;a.bumpCd=0;b.onSurf=true;b.n.set(0,1,0);
    P.carCar(a,b);
    near(b.vel.z/UU,(1+RL.CARCAR_RESTITUTION)*1400/2+lerp(RL.BUMP_GROUND_CURVE,1400),1,'Bump Boden: Stoß (Restitution 0,1, gleiche Massen) plus Schub 1100 uu/s nach der Kurve');
    assert.ok(b.vel.y/UU>lerp(RL.BUMP_UP_CURVE,1400)*.9,'Bump hat Hoch-Anteil ~278 uu/s');
    assert.ok(a.bumpCd>0&&a.bumpCd<=RL.BUMP_COOLDOWN+1e-9,'Bump-Pause gesetzt');
    const vz=b.vel.z;mitte(a,0,5,0,0);mitte(b,0,5,CAR_HB.L-.5,Math.PI);b.vel.set(0,0,0);a.vel.set(0,0,u(1400));a.bumpWho=b;a.bumpCd=.2;P.carCar(a,b);
    near(b.vel.z/UU,(1+RL.CARCAR_RESTITUTION)*1400/2,1,'in der Bump-Pause nur normaler Stoß ohne Bump-Schub');}
  /* Demo-Respawn nach 3 s: Opfer fällt aus 36 uu Höhe auf die Räder */
  {P.place(rene,0,-50,0);P.place(julius,0,50,0);G.ballActive=false;events=[];P.demo(julius,rene);assert.equal(julius.dead,RL.DEMO_RESPAWN_TIME);
    let t=0;while(julius.dead>0&&t<4){P.step(DT);t+=DT;}near(t,3,2*DT,'Respawn nach 3 s');
    near(julius.pos.y,RL.CAR_RESPAWN_Z*UU,.2,'Respawn-Höhe 36 uu');assert.ok(!julius.onSurf);
    for(let i=0;i<120&&!julius.onSurf;i++)P.step(DT);assert.ok(julius.onSurf,'Auto landet auf den Rädern');near(julius.pos.y,CARH,.05,'... in Ruhehöhe');}
  rene.team=0;julius.team=1;
}
/* ---- 14) Mehrere Autos (bis 6): die Paar-Schleife in step() trennt alle überlappenden Boxen ---- */
{
  const extra=[2,3,4,5].map(i=>makeState(i%2,null,'rene'));
  for(const e of extra)cars.push(e);
  try{
    G.ballActive=false;for(const c of cars){c.dead=0;}
    cars.forEach((c,i)=>{P.place(c,(i%3)*1.0,(i>>1)*1.0,0);c.input.throttle=0;});   // alle dicht beisammen, Boxen überlappen stark
    for(let i=0;i<240;i++)P.step(DT);
    let ueberlappt=0;
    for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){if(P.sat(cars[i],cars[j]))ueberlappt++;}
    assert.equal(ueberlappt,0,'nach 2 s überlappt keines der 6 Autos mehr');
    for(const c of cars)assert.ok(Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z));
  }finally{cars.length=2;}
}
console.log('OK');
