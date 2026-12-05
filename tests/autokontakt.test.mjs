/* Kontakte im Vier-Rad-Modell (H.MODEL 'rs4') ohne Browser: node tests/autokontakt.test.mjs
   Quellen (RocketSim, MIT): Ball gegen Auto wirkt voll auf den Starrkörper (Bullet), Auto gegen Auto ist ein Box-Kontakt mit Reibung 0,09 und Restitution 0,1
   (RLConst CARCAR_COLLISION_*, Arena.cpp _BtCallback_OnCarCarCollision: Bump/Demo), die Radstrahlen treffen auch andere Autos (btCollisionWorld::rayTest);
   Feder/Reibung wirken nur auf das eigene Chassis (btVehicleRL applyImpulse(m_chassisBody)).
   Geprüft: (1) Ballstoß am Boden seitlich vorn dreht das Auto (Gieren), (2) Rempler dreht beide Autos, Impuls und Drehimpuls bleiben erhalten, Restitution,
   (3) Strahl gegen Box, (4) Auto fällt auf ein anderes Auto: federt ab, steht darauf, Räder zählen als Kontakt, (5) Bump und Demo wie bisher (Bedingungen, Schub, Pause, still),
   (6) Determinismus. */
import assert from 'node:assert/strict';
import {UU,DT,CARH,CAR_HB,R,BALL_RA} from '../js/config/constants.js';
import * as RL from '../js/config/rl.js';
import {G} from '../js/state.js';
import {on} from '../js/events.js';
import {rene,julius,cars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import {newBox,setBox,rayBox,RAYN,boxContacts} from '../js/carbox.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
H.MODEL='rs4';
const u=x=>x*UU,uu=x=>x/UU;
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
let events=[];['demo'].forEach(n=>on(n,(...a)=>events.push([n,...a])));
const park=c=>{P.place(c,0,0);c.dead=1e9;};   // weggeparkt (zerstört = wird nicht gerechnet)
const fwdOf=c=>V(0,0,1).applyQuaternion(c.q);
function neu(){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);
  for(const p of pads)p.t=1e9;events=[];
  for(const c of [rene,julius]){P.place(c,0,0);c.dead=0;c.input.throttle=0;c.input.steer=0;c.input.jumpPressed=false;c.team=c===rene?0:1;}
}
/* Auto frei in der Luft (nur für direkte carCar-Aufrufe, ohne updateCar): Mittelpunkt der Box bei (x,y,z) */
const mitte=(c,x,y,z,yaw)=>{P.place(c,0,0,yaw);c.q.setFromAxisAngle(V(0,1,0),yaw);c.pos.set(x,y,z).addScaledVector(fwdOf(c),-CAR_HB.offF).addScaledVector(V(0,1,0),-CAR_HB.offU);c.vel.set(0,0,0);c.ang.set(0,0,0);c.onSurf=false;c.dead=0;c.bumpCd=0;c.bumpWho=null;c.sup=false;};
/* Impuls und Drehimpuls (je Masse) beider Autos um den Ursprung: Σ v, Σ (r × v + I ω), I = Box-Trägheit je Masse im Auto-System */
const IXYZ=[(CAR_HB.L**2+CAR_HB.H**2)/12,(CAR_HB.L**2+CAR_HB.W**2)/12,(CAR_HB.W**2+CAR_HB.H**2)/12];
function impuls(list){
  const p=V(),l=V();
  for(const c of list){
    p.add(c.vel);l.add(V().crossVectors(c.pos,c.vel));
    const ax=[V(1,0,0),V(0,1,0),V(0,0,1)].map(a=>a.applyQuaternion(c.q));
    ax.forEach((a,k)=>l.addScaledVector(a,c.ang.dot(a)*IXYZ[k]));
  }
  return {p,l};
}

/* ---- 1) Ballstoß am Boden seitlich vorn dreht das Auto ---- */
{
  neu();P.place(rene,0,u(-1000),0);for(let i=0;i<120;i++)P.step(DT);    // rs4 steht ruhig auf den Rädern
  assert.ok(rene.onSurf&&rene.ang.length()<.05,'Ausgangslage: steht');
  G.ballActive=true;
  const c=rene,p0=c.pos.clone();
  /* Ball links neben dem vorderen Teil (lokal x = +, z = 60 uu vor dem Ursprung), fliegt nach rechts (-x) in die Seite */
  const bx=u(CAR_HB.W/UU/2+R/UU*.9);
  ball.pos.set(p0.x+bx,p0.y+CAR_HB.offU,p0.z+u(60));ball.vel.set(-u(1200),0,0);ball.angVel.set(0,0,0);
  let maxYaw=0;
  for(let i=0;i<6;i++){P.step(DT);maxYaw=Math.max(maxYaw,Math.abs(c.ang.y));ball.vel.y=Math.max(ball.vel.y,0);}
  assert.ok(maxYaw>.5,'Ballstoß seitlich vorn dreht das Auto um die Hochachse ('+maxYaw+' rad/s)');
  assert.ok(Math.abs(c.vel.x)>u(20),'... und schiebt es zur Seite');
  /* rechts vorn gespiegelt: Gieren mit umgekehrtem Vorzeichen */
  neu();P.place(rene,0,u(-1000),0);for(let i=0;i<120;i++)P.step(DT);G.ballActive=true;
  ball.pos.set(rene.pos.x-bx,rene.pos.y+CAR_HB.offU,rene.pos.z+u(60));ball.vel.set(u(1200),0,0);
  let yawL=0,yawR=0;
  for(let i=0;i<6;i++){P.step(DT);yawR=Math.abs(rene.ang.y)>Math.abs(yawR)?rene.ang.y:yawR;}
  neu();P.place(rene,0,u(-1000),0);for(let i=0;i<120;i++)P.step(DT);G.ballActive=true;
  ball.pos.set(rene.pos.x+bx,rene.pos.y+CAR_HB.offU,rene.pos.z+u(60));ball.vel.set(-u(1200),0,0);
  for(let i=0;i<6;i++){P.step(DT);yawL=Math.abs(rene.ang.y)>Math.abs(yawL)?rene.ang.y:yawL;}
  assert.ok(yawL*yawR<0&&Math.abs(yawL)>.5&&Math.abs(yawR)>.5,'links/rechts drehen entgegengesetzt ('+yawL+' / '+yawR+')');
  /* Luft: gleiche Rechnung (immer volle Trägheit) */
  neu();P.place(rene,0,u(-1000),0);rene.pos.y=u(900);rene.onSurf=false;G.ballActive=true;
  ball.pos.set(rene.pos.x+bx,rene.pos.y+CAR_HB.offU,rene.pos.z+u(60));ball.vel.set(-u(1200),0,0);
  let yawA=0;for(let i=0;i<3;i++){P.step(DT);yawA=Math.max(yawA,Math.abs(rene.ang.y));}
  assert.ok(yawA>.5,'auch in der Luft dreht der Stoß ('+yawA+')');
  G.ballActive=false;
}

/* ---- 2) Rempler: beide Autos drehen, Impuls und Drehimpuls bleiben erhalten ---- */
{
  neu();const a=rene,b=julius;
  /* a fährt mit 1000 uu/s +z in die Front von b (blickt -z), b um 40 uu seitlich versetzt; Bump gesperrt, damit nur der Stoß wirkt */
  mitte(a,0,u(500),0,0);mitte(b,u(40),u(500),u(CAR_HB.L/UU-4),Math.PI);
  a.vel.set(0,0,u(1000));a.bumpWho=b;a.bumpCd=1;b.bumpWho=a;b.bumpCd=1;
  const i0=impuls([a,b]);
  P.carCar(a,b);
  const i1=impuls([a,b]);
  assert.ok(a.ang.length()>.2&&b.ang.length()>.2,'beide Autos drehen ('+a.ang.length()+', '+b.ang.length()+')');
  assert.ok(a.ang.y*b.ang.y>0,'außermittiger Stoß: beide drehen im gleichen Sinn (Kräftepaar)');
  assert.ok(a.vel.z<u(1000)&&b.vel.z>0,'a wird langsamer, b bekommt Tempo');
  near(i1.p.x,i0.p.x,1e-9,'Impuls x erhalten');near(i1.p.y,i0.p.y,1e-9,'Impuls y erhalten');near(i1.p.z,i0.p.z,1e-9,'Impuls z erhalten');
  /* der Drehimpuls bleibt erhalten, soweit sich die Positionen nicht ändern (das Auseinanderschieben um je die halbe Tiefe verschiebt ihn minimal) */
  const dl=i1.l.clone().sub(i0.l).length(),l0=i0.l.length();
  assert.ok(dl<=l0*.02+1e-6,'Drehimpuls erhalten ('+dl+' von '+l0+')');
  /* Restitution: zentraler Stoß, Trennungstempo ≈ 0,1 · Annäherung */
  mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);a.vel.set(0,0,u(1000));a.bumpWho=b;a.bumpCd=1;b.bumpWho=a;b.bumpCd=1;
  P.carCar(a,b);
  const sep=uu(b.vel.z-a.vel.z);
  assert.ok(sep>RL.CARCAR_RESTITUTION*1000*.8&&sep<RL.CARCAR_RESTITUTION*1000*1.2,'Trennungstempo ≈ 0,1 · 1000 uu/s ('+sep+')');
  near(uu(a.vel.z+b.vel.z),1000,1e-6,'Impuls zentral erhalten');
  /* Reibung: seitliches Gleiten an der Fläche wird gebremst (Reibung 0,09 · Normalimpuls) */
  mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);a.vel.set(u(300),0,u(1000));a.bumpWho=b;a.bumpCd=1;b.bumpWho=a;b.bumpCd=1;
  P.carCar(a,b);
  assert.ok(b.vel.x>0&&b.vel.x<u(300)*.5,'Reibung nimmt etwas Seitentempo mit ('+uu(b.vel.x)+')');
  /* ohne Überschneidung passiert nichts */
  mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(400),Math.PI);a.vel.set(0,0,u(1000));const v0=a.vel.clone();P.carCar(a,b);assert.ok(a.vel.equals(v0)&&b.vel.length()===0,'getrennt: kein Stoß');
  /* seitlicher Rempler (T-Stoß): Nase von a in die Seite von b; b bekommt Tempo und Drehung */
  mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU/2+CAR_HB.W/UU/2-3),Math.PI/2);a.vel.set(0,0,u(1000));a.bumpWho=b;a.bumpCd=1;
  const t0=impuls([a,b]);P.carCar(a,b);const t1=impuls([a,b]);
  assert.ok(b.vel.z>u(100)&&b.ang.length()>.2,'T-Stoß: Opfer bekommt Tempo und Drehung ('+uu(b.vel.z)+', '+b.ang.length()+')');
  near(t1.p.z,t0.p.z,1e-9,'T-Stoß: Impuls erhalten');
  assert.ok(Number.isFinite(a.pos.x+b.pos.x+a.ang.x+b.ang.x),'keine NaN');
}

/* ---- 3) Strahl gegen Box ---- */
{
  neu();mitte(julius,0,u(300),0,0);const bx=setBox(julius,newBox());
  const top=bx.c.y+CAR_HB.H/2;
  const t=rayBox(V(0,top+u(40),0),V(0,-1,0),u(100),bx);
  near(uu(t),40,1e-6,'senkrecht von oben trifft die Dachfläche');near(RAYN.y,1,1e-9,'Normale zeigt nach oben');
  assert.equal(rayBox(V(0,top+u(40),0),V(0,-1,0),u(30),bx),-1,'zu kurz: kein Treffer');
  assert.equal(rayBox(V(CAR_HB.W,top+u(40),0),V(0,-1,0),u(100),bx),-1,'daneben: kein Treffer');
  assert.equal(rayBox(V(0,bx.c.y,0),V(0,-1,0),u(100),bx),-1,'Start im Inneren: kein Treffer (Bullet)');
  const ts=rayBox(V(CAR_HB.W/2+u(10),bx.c.y,0),V(-1,0,0),u(100),bx);near(uu(ts),10,1e-6,'seitlich');near(RAYN.x,1,1e-9,'Normale zeigt zur Seite');
  /* gedreht um 90°: Breite liegt jetzt entlang z */
  mitte(julius,0,u(300),0,Math.PI/2);setBox(julius,bx);
  near(uu(rayBox(V(0,bx.c.y,u(80)),V(0,0,-1),u(100),bx)),80-CAR_HB.W/UU/2,1e-6,'gedrehte Box');
}

/* ---- 4) Auto fällt auf ein anderes Auto: federt ab, steht darauf, Räder zählen ---- */
{
  neu();P.place(julius,0,0,0);park(rene);
  for(let i=0;i<120;i++)P.step(DT);
  assert.ok(julius.onSurf,'unteres Auto steht');
  const top=julius.pos.y+CAR_HB.offU+CAR_HB.H/2;
  P.place(rene,0,0,0);rene.pos.set(0,top+u(160),0);rene.vel.set(0,-u(500),0);rene.onSurf=false;
  let minY=1e9,maxW=0,carWheels=0,w3=-1,y0=julius.pos.y;
  for(let i=0;i<600;i++){
    P.step(DT);minY=Math.min(minY,rene.pos.y);maxW=Math.max(maxW,rene.wheels);
    if(rene.wheels>=3&&w3<0)w3=i;
    assert.ok(Number.isFinite(rene.pos.y+julius.pos.y),'keine NaN');
  }
  assert.ok(maxW>=3&&w3>=0,'mindestens 3 Räder haben Kontakt (auf dem Auto)');
  assert.ok(rene.onSurf&&rene.wheels>=3,'steht am Ende auf dem Auto (Bodenkontakt über das Auto)');
  assert.ok(minY>top+u(5),'fällt nicht durch das Auto ('+uu(minY-top)+' uu über dem Dach)');
  /* Ruhelage: Ursprung = Dachhöhe + Radhöhe (wie auf dem Boden, nur auf dem Dach des anderen Autos) */
  near(uu(rene.pos.y-top),uu(CARH),4,'Ruhehöhe auf dem Dach ≈ Ruhehöhe auf dem Boden');
  assert.ok(rene.vel.length()<u(25),'kommt zur Ruhe ('+uu(rene.vel.length())+' uu/s)');
  /* das untere Auto bleibt stehen (RS: Federkräfte der Räder wirken nur auf das eigene Chassis) und rene kippt nicht */
  assert.ok(Math.abs(julius.pos.y-y0)<u(5),'unteres Auto bleibt am Boden');
  assert.ok(V(0,1,0).applyQuaternion(rene.q).y>.98,'steht gerade');
  /* Flip-Reset über ein Auto: 3 Räder = Boden */
  rene.hasFlipped=true;rene.canFlip=false;P.step(DT);assert.ok(!rene.hasFlipped&&rene.canFlip,'Radkontakt auf einem Auto setzt den Flip zurück');
  /* Sprung von dort möglich */
  rene.input.jumpHeld=true;rene.input.jumpPressed=true;P.step(DT);rene.input.jumpHeld=false;assert.ok(rene.jumping,'Sprung vom Auto aus');
  /* Fahren auf dem Auto: Gas beschleunigt (Strahl-Reibung gegen das Auto, am Anfang noch auf dem Dach) */
  neu();P.place(julius,0,0,0);park(rene);for(let i=0;i<120;i++)P.step(DT);
  const t2=julius.pos.y+CAR_HB.offU+CAR_HB.H/2;P.place(rene,0,0,0);rene.pos.set(0,t2+CARH+u(2),u(-30));rene.onSurf=false;
  for(let i=0;i<60;i++)P.step(DT);
  const z1=rene.pos.z;rene.input.throttle=1;for(let i=0;i<30;i++)P.step(DT);
  assert.ok(rene.pos.z>z1+u(8)||rene.pos.y<t2,'Gas auf dem Dach bewegt das Auto');
}

/* ---- 5) Bump und Demo wie RS (_BtCallback_OnCarCarCollision) ---- */
{
  neu();const a=rene,b=julius;
  const stoss=(vA,sup,teamB,seitlich=false)=>{
    events=[];a.team=0;b.team=teamB;
    if(seitlich)mitte(b,0,u(500),u(CAR_HB.L/UU/2+CAR_HB.W/UU/2-.5)+u(12),Math.PI/2);else mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);
    mitte(a,0,u(500),0,0);if(seitlich){a.q.setFromAxisAngle(V(0,1,0),Math.PI/2);a.pos.set(0,u(500),0).addScaledVector(fwdOf(a),-CAR_HB.offF).addScaledVector(V(0,1,0),-CAR_HB.offU);
      mitte(b,0,u(500),u(CAR_HB.L/UU/2+CAR_HB.W/UU/2-.5),Math.PI/2);}
    a.vel.set(0,0,u(vA));if(seitlich)a.vel.set(u(vA),0,0);a.sup=sup;b.vel.set(0,0,0);b.sup=false;
    P.carCar(a,b);return {demos:events.filter(e=>e[0]==='demo').length};};
  assert.equal(stoss(2250,true,1).demos,1,'Supersonic + Front + anderes Team: Demo');
  assert.ok(b.dead>0,'Opfer ist zerstört');
  assert.equal(stoss(2000,false,1).demos,0,'nicht supersonic: keine Demo');
  assert.equal(stoss(2250,true,0).demos,0,'gleiche Mannschaft: keine Demo');
  assert.equal(stoss(2250,true,1,true).demos,0,'Treffer mit der Seite statt der Front: keine Demo');
  /* still (Online-Vorhersage): keine Demo, keine Ereignisse, kein Zähler */
  {events=[];a.team=0;b.team=1;mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);a.vel.set(0,0,u(2250));a.sup=true;const d0=a.demos;
    P.carCar(a,b,true);assert.equal(events.length,0,'still: kein Ereignis');assert.equal(a.demos,d0,'still: Demo-Zähler unverändert');assert.ok(!(b.dead>0),'still: Opfer lebt');}
  /* Bump: Opfer bekommt Schub in Fahrtrichtung (Kurve), Pause 0,25 s */
  {events=[];a.team=0;b.team=1;mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);a.vel.set(0,0,u(1400));a.sup=false;b.onSurf=true;b.n.set(0,1,0);
    P.carCar(a,b);
    assert.ok(uu(b.vel.z)>.9*(RL.BUMP_GROUND_CURVE[1][1]+(1+RL.CARCAR_RESTITUTION)*1400/2*.5),'Bump: Schub ≈ 1100 uu/s plus Stoß ('+uu(b.vel.z)+')');
    assert.ok(b.vel.y/UU>RL.BUMP_UP_CURVE[1][1]*.5,'Bump hat Hoch-Anteil');
    assert.ok(a.bumpCd>0&&a.bumpCd<=RL.BUMP_COOLDOWN+1e-9&&a.bumpWho===b,'Bump-Pause gesetzt');
    const vz=b.vel.z;mitte(a,0,u(500),0,0);mitte(b,0,u(500),u(CAR_HB.L/UU-4),Math.PI);b.vel.set(0,0,0);a.vel.set(0,0,u(1400));a.bumpWho=b;a.bumpCd=.2;P.carCar(a,b);
    assert.ok(uu(b.vel.z)<(1+RL.CARCAR_RESTITUTION)*1400/2+30,'in der Bump-Pause nur der Stoß ohne Schub ('+uu(b.vel.z)+')');}
  /* nach einem Tick Demo-Respawn funktioniert (wie bisher) */
  {neu();P.place(rene,0,-50,0);P.place(julius,0,50,0);events=[];P.demo(julius,rene);assert.equal(julius.dead,RL.DEMO_RESPAWN_TIME);
    let t=0;while(julius.dead>0&&t<4){P.step(DT);t+=DT;}near(t,3,2*DT,'Respawn nach 3 s');
    for(let i=0;i<240&&!julius.onSurf;i++)P.step(DT);assert.ok(julius.onSurf,'Auto landet auf den Rädern');}
}

/* ---- 5b) Sechs Autos dicht beieinander (Boxen überlappen stark): kein NaN, keine Explosion, am Ende getrennt ---- */
{
  neu();
  const extra=[2,3,4,5].map(i=>makeState(i%2,null,'rene'));for(const e of extra)cars.push(e);
  try{
    cars.forEach((c,i)=>{P.place(c,(i%3)*u(30),(i>>1)*u(40),i*.7);c.input.throttle=0;});
    let maxv=0;
    for(let i=0;i<600;i++){P.step(DT);for(const c of cars){maxv=Math.max(maxv,uu(c.vel.length()));assert.ok(Number.isFinite(c.pos.x+c.vel.x+c.ang.x+c.q.w),'keine NaN im Gedränge (Tick '+i+')');}}
    assert.ok(maxv<RL.CAR_MAX_SPEED*1.01,'Tempo bleibt begrenzt ('+maxv+')');
    let ueber=0;for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)if(boxContacts(cars[i],cars[j]))ueber++;
    assert.equal(ueber,0,'nach 5 s überlappt keines der 6 Autos mehr');
  }finally{cars.length=2;}
}

/* ---- 6) Determinismus: zwei Läufe mit Rempler, Ball und Auto auf Auto sind bitgleich ---- */
{
  const lauf=()=>{
    neu();G.ballActive=true;ball.pos.set(0,BALL_RA,u(600));ball.vel.set(0,0,0);
    P.place(rene,u(-30),u(-1500),0);P.place(julius,u(40),u(1500),Math.PI);rene.boost=100;julius.boost=100;
    const out=[];
    for(let i=0;i<720;i++){
      rene.input.throttle=1;rene.input.boost=true;rene.input.steer=Math.sin(i/50)*.3;
      julius.input.throttle=1;julius.input.boost=i<400;julius.input.steer=Math.cos(i/70)*.3;
      rene.input.jumpPressed=i===300;julius.input.jumpPressed=i===320;
      P.step(DT);
      if(i%60===0)out.push(rene.pos.toArray(),rene.vel.toArray(),rene.ang.toArray(),julius.pos.toArray(),julius.vel.toArray(),julius.ang.toArray(),ball.pos.toArray());
    }
    return JSON.stringify(out);
  };
  const a=lauf(),b=lauf();
  assert.equal(a,b,'zwei Läufe bitgleich');
  assert.ok(!a.includes('null'),'keine NaN im Lauf');
  G.ballActive=false;
}
console.log('autokontakt.test.mjs OK');
