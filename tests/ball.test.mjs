/* Ball-Physik-Test ohne Browser: node tests/ball.test.mjs
   Alle Sollwerte werden aus den Konstanten (js/config/rl.js, constants.js) berechnet, nichts Fremdes ist hart codiert.
   Geprüft: freier Fall (mit Drag), Abprall (Restitution), Ruhe auf Ruhehöhe, Übergang Rutschen -> Rollen (5/7), Maximaltempo/-winkeltempo,
   Drag, Energie in Ecken, Determinismus, Auto-Treffer (Stoß + Extra-Impuls, Gegenimpuls im Massenverhältnis). */
import assert from 'node:assert/strict';
import {UU,R,BALL_RA,BGRAV,BALL_MAX,DT,CAR_HB} from '../js/config/constants.js';
import * as RL from '../js/config/rl.js';
import {G} from '../js/state.js';
import {on} from '../js/events.js';
import {rene} from '../js/car.js';
import {ball} from '../js/ball.js';
import {updateBall,carBall,hitFactor} from '../js/physics.js';
import {sdf} from '../js/sdf.js';
import {UP} from '../js/util.js';

on('ballInGoal',()=>{});
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
const rel=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol*Math.abs(b),`${msg}: ${a} vs ${b} (rel. Toleranz ${tol})`);
const u=x=>x*UU;                       // uu -> Spiel-Einheiten
const setBall=(p,v=[0,0,0],w=[0,0,0])=>{ball.pos.set(...p);ball.vel.set(...v);ball.angVel.set(...w);ball.q.identity();};
const stepN=(t,f)=>{const n=Math.round(t/DT);for(let i=0;i<n;i++){updateBall(DT);if(f&&f(i)===false)return i+1;}return n;};
const energy=()=>{const m=RL.BALL_MASS,I=.4*m*BALL_RA*BALL_RA;return .5*m*ball.vel.lengthSq()+.5*I*ball.angVel.lengthSq()+m*BGRAV*ball.pos.y;};

/* Konstanten-Konsistenz */
near(R,RL.BALL_RADIUS*UU,1e-12,'Kollisionsradius gegen Autos');
near(BALL_RA,RL.BALL_REST_Z*UU,1e-12,'Radius gegen Arena = Ruhehöhe');
near(BGRAV,-RL.GRAVITY_Z*UU,1e-12,'Gravitation');
const E=Math.max(RL.BALL_RESTITUTION,RL.ARENA_RESTITUTION),MU=Math.min(RL.BALL_FRICTION,RL.ARENA_FRICTION);
assert.equal(E,0.6);assert.equal(MU,0.35);              // Bullet-Combine laut RocketSim: max(Restitution), min(Reibung)
const K=Math.log(1-RL.BALL_DRAG);                       // v' = -g + K v
/* Fall mit Drag (geschlossen): v(t) = (g/K)(1-e^{Kt}), y(t) = (g/K)(t - (e^{Kt}-1)/K) (g > 0 nach unten, K < 0) */
const g=BGRAV,fallV=t=>(g/K)*(1-Math.exp(K*t)),fallY=t=>(g/K)*(t-(Math.exp(K*t)-1)/K);
const fallTime=h=>{let lo=0,hi=20;for(let i=0;i<80;i++){const m=(lo+hi)/2;(-fallY(m)<h?lo=m:hi=m);}return (lo+hi)/2;};

/* 1) Freier Fall aus 1500 uu: Fallzeit und Aufprall-Tempo */
{const y0=u(1500),h=y0-BALL_RA,tF=fallTime(h),vF=-fallV(tF);
  setBall([0,y0,0]);let tHit=null,vHit=0;
  for(let i=0;i<5*120;i++){const vy0=ball.vel.y;updateBall(DT);if(ball.vel.y>0){tHit=(i+1)*DT;vHit=-vy0;break;}}
  assert.ok(tHit!==null,'Ball ist nie aufgeprallt');
  rel(tHit,tF,.015,'Fallzeit (mit Drag)');
  rel(vHit,vF,.02,'Aufprall-Tempo (mit Drag)');
  const tVakuum=Math.sqrt(2*h/g);assert.ok(tHit>tVakuum,'Drag muss die Fallzeit leicht verlängern');
  console.log(`Fall: ${tHit.toFixed(3)} s (Soll ${tF.toFixed(3)}, ohne Drag ${tVakuum.toFixed(3)}), Aufprall ${(vHit/UU).toFixed(0)} uu/s (Soll ${(vF/UU).toFixed(0)})`);}

/* 2) Abprall: Rückprall-Tempo = e · Aufprall-Tempo, Höhe nach dem ersten Aufprall ≈ h·e² */
{const y0=u(1000),h=y0-BALL_RA;setBall([0,y0,0]);let vIn=0,vOut=0,apex=0,phase=0;
  for(let i=0;i<4*120;i++){const vy0=ball.vel.y;updateBall(DT);
    if(phase===0&&ball.vel.y>0){vIn=-vy0;vOut=ball.vel.y;phase=1;}
    if(phase===1){apex=Math.max(apex,ball.pos.y-BALL_RA);if(ball.vel.y<0)break;}}
  rel(vOut/vIn,E,.01,'Rückprall-Verhältnis = Restitution');
  rel(apex,h*E*E,.08,'Höhe nach dem ersten Aufprall ≈ h·e²');
  console.log(`Abprall: e=${(vOut/vIn).toFixed(3)}, Höhe ${(apex/UU).toFixed(0)} uu (Soll ≈ ${(h*E*E/UU).toFixed(0)})`);}

/* 3) Ruhe: kommt auf Ruhehöhe zur Ruhe, kein Zittern */
{setBall([0,u(600),0]);stepN(20); // senkrechter Fall: ohne Rollreibung rollt ein Ball mit Seitentempo sonst lange weiter (nur Drag bremst, wie in RL)
  let maxV=0,maxDy=0;stepN(2,()=>{maxV=Math.max(maxV,ball.vel.length());maxDy=Math.max(maxDy,Math.abs(ball.pos.y-BALL_RA));});
  near(ball.pos.y,BALL_RA,1e-3,'Ruhehöhe 93,15 uu');
  assert.ok(maxV<u(5),`Ball zittert in Ruhe: max. Tempo ${maxV/UU} uu/s`);
  assert.ok(maxDy<1e-3,'Ballhöhe schwankt in Ruhe');
  setBall([0,BALL_RA,0]);stepN(10);near(ball.pos.y,BALL_RA,1e-3,'ruhender Ball bleibt auf 93,15 uu');
  assert.ok(ball.vel.length()<u(1),'ruhender Ball bleibt in Ruhe');
  console.log(`Ruhe: Höhe ${(ball.pos.y/UU).toFixed(3)} uu, Tempo ${(ball.vel.length()/UU).toFixed(3)} uu/s`);}

/* 4) Rutschen -> Rollen: v0 ohne Drehung; Reibung μ·g bremst bis v·r = ω, Endtempo ≈ 5/7·v0 */
{const v0=u(400),tRoll=(2/7)*v0/(MU*g);
  setBall([0,BALL_RA,0],[v0,0,0]);stepN(tRoll*.5);
  assert.ok(Math.abs(ball.vel.x-ball.angVel.z*-BALL_RA)>.05*v0,'während des Rutschens ist v·r ≠ ω');
  setBall([0,BALL_RA,0],[v0,0,0]);stepN(tRoll+.25);
  rel(ball.vel.x,v0*5/7,.04,'Endtempo ≈ 5/7·v0');
  rel(-ball.angVel.z*BALL_RA,ball.vel.x,.03,'Rollen: v·r ≈ ω');
  assert.ok(Math.abs(ball.angVel.x)<.05&&Math.abs(ball.angVel.y)<.05,'Drehung nur um die Querachse');
  console.log(`Rollen: v=${(ball.vel.x/UU).toFixed(1)} uu/s (5/7·v0 = ${(v0*5/7/UU).toFixed(1)}), v·r=${(-ball.angVel.z*BALL_RA/UU).toFixed(1)}, ω=${ball.angVel.z.toFixed(3)} rad/s`);}

/* 5) Maximaltempo und Maximal-Winkeltempo */
{setBall([0,u(1000),0],[u(9000),u(5000),0],[40,-30,20]);updateBall(DT);
  assert.ok(ball.vel.length()<=BALL_MAX*(1+1e-9),'Maximaltempo überschritten');
  assert.ok(ball.angVel.length()<=RL.BALL_MAX_ANG_SPEED*(1+1e-9),'Maximal-Winkeltempo überschritten');
  near(ball.angVel.length(),RL.BALL_MAX_ANG_SPEED,1e-6,'Winkeltempo wird auf den Maximalwert gekappt');
  setBall([0,BALL_RA,0],[u(5000),0,0]);stepN(3,()=>{assert.ok(ball.angVel.length()<=RL.BALL_MAX_ANG_SPEED*(1+1e-9));});}

/* 6) Drag: Horizontaltempo in 1 s ohne Kontakt nimmt um (1-0,03)^t ab */
{setBall([0,u(1800),0],[u(1000),0,0]);stepN(1);rel(ball.vel.x,u(1000)*Math.pow(1-RL.BALL_DRAG,1),1e-9,'Drag nach 1 s');
  assert.ok(ball.angVel.length()===0,'ohne Kontakt keine Drehung (kein Magnus)');}

/* 7) Energie: in Ecken und Rampen entsteht keine Energie, Ball bleibt in der Arena */
{let s=987654321;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  for(let k=0;k<12;k++){
    setBall([u((rnd()-.5)*5000),u(300+rnd()*1200),u((rnd()-.5)*8000)],[u((rnd()-.5)*5000),u((rnd()-.5)*2000),u((rnd()-.5)*5000)],[(rnd()-.5)*10,(rnd()-.5)*10,(rnd()-.5)*10]);
    ball.angVel.clampLength(0,RL.BALL_MAX_ANG_SPEED);
    const e0=energy();let eMax=e0;
    stepN(25,()=>{eMax=Math.max(eMax,energy());assert.ok(Number.isFinite(ball.pos.x+ball.vel.x+ball.angVel.x),'NaN');
      if(Math.abs(ball.pos.z)<RL.GOAL_SCORE_Y*UU)assert.ok(sdf(ball.pos.x,ball.pos.y,ball.pos.z)>BALL_RA-.05,'Ball steckt in der Wand');});
    assert.ok(eMax<=e0*1.03+1e-6,`Energie wächst: ${eMax} > ${e0} (Lauf ${k})`);
  }}

/* 8) Determinismus: gleicher Start, gleiches Ergebnis */
{const run=()=>{setBall([u(300),u(900),u(-200)],[u(800),u(100),u(1500)],[1,2,3]);stepN(10);return [ball.pos.x,ball.pos.y,ball.pos.z,ball.vel.x,ball.vel.y,ball.vel.z,ball.angVel.x,ball.angVel.y,ball.angVel.z].join(',');};
  assert.equal(run(),run(),'Physik nicht deterministisch');}

/* 9) Auto-Treffer. Ruhendes Auto (Drehlage = Welt, Vorderseite +z), Ball fliegt mit Tempo v frontal an.
   Stoß mit Restitution 0: beide haben danach das gleiche Tempo entlang der Normalen (Impulserhaltung, Massen 30 / 180);
   dann Extra-Impuls dv = v · Kurve(v) vorwärts (Richtung aus Ballposition, Z·0,35, Vorwärts·0,65). */
G.state='play';
const car=rene;
const setCar=()=>{car.sprH=car.sprV=car.sprP=car.sprPw=car.sprR=car.sprRw=0;car.ang.set(0,0,0);car.pos.set(0,u(300),0);car.vel.set(0,0,0);car.q.identity();car.xCd=0;car.hitCd=0;car.touches=0;car.dead=0;};
/* Octane-Hitbox (rl.js/constants.js): Boxmittelpunkt = Auto-Ursprung + vorwärts·offF + hoch·offU. Ball frontal auf Höhe der Boxmitte:
   Abstand Ursprung -> Ballmittelpunkt = offF + L/2 + R (leicht eingedrungen). Die Extra-Impuls-Richtung rechnet vom Ursprung (nicht von der Boxmitte). */
const HBH=CAR_HB.H/2,OFFU=CAR_HB.offU,front=CAR_HB.offF+CAR_HB.L/2+R-.01;
const hitDir=(dx,dy,dz)=>{ // RS _OnHit: relPos·(1,0,35 hoch,1), Vorwärts-Anteil auf 65 %, normalisieren (Auto zeigt nach +z)
  let y=dy*RL.BALL_HIT_Z_SCALE;const l=Math.hypot(dx,y,dz);const v=[dx/l,y/l,dz/l];v[2]*=RL.BALL_HIT_FWD_SCALE;const m=Math.hypot(...v);return v.map(a=>a/m);};
let hitEv=0;on('hit',()=>hitEv++);
for(const vUU of [300,500,1000,2300,3000,4600]){
  setCar();setBall([0,car.pos.y+OFFU,front],[0,0,-u(vUU)]);hitEv=0;
  const mb=RL.BALL_MASS,mc=RL.CAR_MASS,v=u(vUU);
  carBall(car);
  const f=hitFactor(Math.min(v,RL.BALL_HIT_MAX_REL_SPEED*UU)),rs=Math.min(v,RL.BALL_HIT_MAX_REL_SPEED*UU);
  /* Stoß am Berührpunkt (Box-Vorderseite, offU über dem Schwerpunkt): das Auto nickt dabei (Trägheit IX der Box, am Boden in die Federung), daher wirkt eine größere Gesamtmasse-Kehrwert-Summe:
     1/m_eff = 1/mb + 1/mc + a²/(IX·mc), a = Hebel offU (Drehachse quer). Restitution 0: Normaltempo am Berührpunkt nach dem Stoß 0 */
  const IXb=(CAR_HB.L*CAR_HB.L+CAR_HB.H*CAR_HB.H)/12,invM=1/mb+1/mc+OFFU*OFFU/(IXb*mc),Jn=v/invM;
  const vCom=-Jn/mc;                                  // Auto-Tempo nach dem Stoß (Gegenimpuls)
  const vBall=-v+Jn/mb;                               // Ball nach dem Stoß (ohne Extra-Impuls)
  const hd=hitDir(0,OFFU,front);                      // Richtung des Extra-Impulses (Ball liegt offU über dem Ursprung)
  near(car.vel.z,vCom,1e-9,`Auto bekommt Gegenimpuls im Massenverhältnis (v=${vUU})`);
  near(ball.vel.z,vBall+rs*f*hd[2],1e-9,`Ball: Stoß + Extra-Impuls (v=${vUU})`);
  near(ball.vel.y,rs*f*hd[1],1e-9,`Ball: Extra-Impuls hat kleinen Hoch-Anteil (v=${vUU})`);
  near(mb*(ball.vel.z-rs*f*hd[2])+mc*car.vel.z,mb*-v,1e-9,'Impulserhaltung beim Stoß');
  near(ball.vel.x,0,1e-9,'keine Seitenabweichung bei frontalem Treffer');
  assert.equal(hitEv,1,'hit-Ereignis');assert.equal(car.touches,1,'Ballkontakt gezählt');
  console.log(`Treffer v=${vUU}: Faktor ${f.toFixed(3)}, Ball ${(ball.vel.z/UU).toFixed(0)} uu/s, Auto ${(car.vel.z/UU).toFixed(0)} uu/s`);
}
/* Kurvenwerte: Stützstellen und Zwischenwerte */
for(const [x,y] of RL.BALL_HIT_CURVE)near(hitFactor(x*UU),y,1e-12,'Kurven-Stützstelle '+x);
near(hitFactor(1400*UU),.65+(.55-.65)*((1400-500)/1800),1e-12,'Kurve bei 1400 uu/s (linear)');
near(hitFactor(9000*UU),RL.BALL_HIT_CURVE.at(-1)[1],1e-12,'Kurve oberhalb 4600 geklemmt');
/* Treffer von unten/oben: Z-Anteil wird auf 0,35 gestaucht (RS), Richtung nur aus der Position */
{setCar();const d=OFFU+HBH+R-.01;setBall([0,car.pos.y+d,CAR_HB.offF],[0,-u(1000),0]);carBall(car);
  assert.ok(ball.vel.y>0,'Ball von oben getroffen springt nach oben weg');const hd=hitDir(0,d,CAR_HB.offF),rs=u(1000),f=hitFactor(rs);   // Richtung vom Ursprung aus: Ball liegt offF vor und d über dem Ursprung
  near(ball.vel.z,rs*f*hd[2],1e-9,'Treffer auf das Dach: Vorwärts-Anteil nur aus dem Extra-Impuls (Richtung vom Ursprung, Z·0,35, vorwärts·0,65)');}
/* Cooldown: nur alle 2 Ticks ein Extra-Impuls pro Auto */
{setCar();setBall([0,car.pos.y+OFFU,front],[0,0,-u(1000)]);carBall(car);const v1=ball.vel.z;
  ball.pos.set(0,car.pos.y+OFFU,front);ball.vel.set(0,0,-u(1000));car.vel.set(0,0,0);car.sprPw=car.sprRw=car.sprV=0;carBall(car);   // nächster Tick: gesperrt
  assert.ok(ball.vel.z<v1-.1,'Extra-Impuls darf im Folgetick nicht erneut wirken');
  ball.pos.set(0,car.pos.y+OFFU,front);ball.vel.set(0,0,-u(1000));car.vel.set(0,0,0);car.sprPw=car.sprRw=car.sprV=0;carBall(car);   // zwei Ticks später: wieder erlaubt
  near(ball.vel.z,v1,1e-9,'nach 2 Ticks wirkt der Extra-Impuls wieder');}
/* Gleitreibung am Auto (μ = 2,0): ohne Begrenzung haftet der Berührpunkt, Impulse bleiben erhalten */
{setCar();car.xCd=1e9;const vt0=u(60),vn0=u(150);setBall([0,car.pos.y+OFFU+HBH+R-.01,CAR_HB.offF],[vt0,-vn0,0],[0,0,0]);
  const mb=RL.BALL_MASS,mc=RL.CAR_MASS,p0x=mb*vt0,p0y=mb*-vn0;
  carBall(car);
  /* Berührpunktgeschwindigkeit tangential (x): v + ω×r mit r = (0,-R,0) -> v_x + (ω_y·0 - ω_z·(-R))... aus cross: x = ω_y·r_z - ω_z·r_y = ω_z·R */
  /* Auto-Berührpunkt: v + ω × r; am Boden dreht das Auto im Federsystem (Roll um z: ω = (0,0,sprRw)), Hebel r_y = offU + H/2 -> x-Anteil = -sprRw · r_y */
  const vcx=ball.vel.x+ball.angVel.z*R-(car.vel.x-car.sprRw*(OFFU+HBH));
  near(vcx,0,1e-9,'Berührpunkt haftet (Reibung < μ·Normalimpuls)');
  near(mb*ball.vel.x+mc*car.vel.x,p0x,1e-9,'Impuls in x bleibt erhalten');near(mb*ball.vel.y+mc*(car.vel.y-car.sprV),p0y,1e-9,'Impuls in y bleibt erhalten (Auto am Boden: Normaltempo = -Einfedertempo)');
  assert.ok(ball.angVel.length()>0,'Reibung setzt den Ball in Drehung');}
/* Auto-Hitbox ist eine orientierte Box: gedrehtes Auto, Ball seitlich */
{setCar();car.q.setFromAxisAngle(UP,Math.PI/2);setBall([front,car.pos.y+OFFU,0],[-u(1000),0,0]);carBall(car);
  assert.ok(ball.vel.x>0,'Auto um 90° gedreht: Vorderseite zeigt nach +x, Ball wird weggeschossen');}

/* RS _OnHit läuft bei jedem Kontakt, auch ohne Annäherung: Ball berührt die Front, fliegt aber schneller weg als das Auto fährt (vn >= 0) -> trotzdem Extra-Impuls */
{setCar();car.vel.set(0,0,u(500));setBall([0,car.pos.y+OFFU,front],[0,0,u(900)]);carBall(car);
  const rs=u(400),dv=rs*hitFactor(rs),zEnd=u(900)+dv*hitDir(0,OFFU,front)[2];
  near(ball.vel.z,zEnd,1e-9,'Extra-Impuls auch bei Kontakt ohne Annäherung');}

console.log('OK');
