/* Vier-Rad-Modell (js/vehicle.js, H.MODEL 'rs4') ohne Browser: node tests/vehicle.test.mjs
   Geprüft: Standard bleibt 'alt'; Ruhe (Höhe, Stillstand, 4 Räder); Beschleunigen, Lenken, Sprung, Landung auf den Rädern, Wandauffahrt, Flip, Dach,
   Zustandsfelder (CAR_SIM_FIELDS) und Determinismus (zwei Läufe bitgleich). Vergleich mit RocketSim: tools/rsvergleich (vergleich.mjs --model=rs4). */
import assert from 'node:assert/strict';
import {UU,DT,CARH} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import {V} from '../js/util.js';
import {sdf} from '../js/sdf.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU,uu=x=>x/UU,rad=d=>d*Math.PI/180;
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
assert.equal(H.MODEL,'alt','Standard-Modell bleibt alt (kein location im Node-Test)');
H.MODEL='rs4';
const fw=c=>V(0,0,1).applyQuaternion(c.q),up=c=>V(0,1,0).applyQuaternion(c.q);
function frisch(x=0,z=-u(2000),yaw=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,u(2000),0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,x,z,yaw);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
const run=(n,fn)=>{for(let i=0;i<n;i++){fn&&fn(i);P.step(DT);}};
const inp=(c,o)=>Object.assign(c.input,o);

/* (1) Ruhe: nach 2 s Höhe ≈ CARH, steht still, alle vier Räder am Boden, gerade */
{const c=frisch();run(240);
  near(uu(c.pos.y),uu(CARH),2,'Ruhehöhe');assert.ok(c.vel.length()<u(.5),'steht still ('+uu(c.vel.length())+' uu/s)');assert.ok(c.ang.length()<.01,'dreht nicht');
  assert.equal(c.wheels,4,'vier Räder am Boden');assert.ok(c.onSurf,'onSurf = mindestens 3 Räder');
  assert.ok(up(c).y>.999,'liegt waagerecht');near(c.n.y,1,1e-6,'mittlere Kontaktnormale = oben');
  assert.ok(c.sprH===0&&c.sprP===0&&c.sprR===0,'alte Federfelder bleiben 0');
  for(const f of ['ws0','ws1','ws2','ws3'])assert.ok(c[f]>0,f+' Federweg gesetzt');}

/* (2) Beschleunigen: Vollgas 1 s ≈ 1600 uu/s² bei kleinem Tempo (RS THROTTLE 1600, Kurve fällt zu 1400 hin), Boost schneller; kein Nicken-Kippen */
{const c=frisch();inp(c,{throttle:1});run(120);
  const v=uu(c.vel.dot(fw(c)));assert.ok(v>1000&&v<1400,'Beschleunigung 1 s: '+v);assert.ok(Math.abs(fw(c).y)<.05,'kein Kippen beim Gasgeben');assert.equal(c.wheels,4);
  const c2=frisch();c2.boost=100;inp(c2,{throttle:1,boost:true});run(120);
  assert.ok(uu(c2.vel.dot(fw(c2)))>v+300,'Boost beschleunigt mehr');assert.ok(c2.boost<100,'Boost verbraucht');}
/* Rückwärts und Bremsen */
{const c=frisch();c.vel.set(0,0,u(1000));inp(c,{throttle:-1});run(60);assert.ok(uu(c.vel.z)<500,'Bremsen: '+uu(c.vel.z));
  run(240);assert.ok(uu(c.vel.z)<-500,'danach rückwärts: '+uu(c.vel.z));}
/* Ausrollen ohne Gas: langsamer, aber nicht sofort stehen */
{const c=frisch();c.vel.set(0,0,u(1800));run(120);const v=uu(c.vel.z);assert.ok(v<1500&&v>1200,'Ausrollen: '+v);}

/* (3) Lenken: Vollausschlag rechts bei 1000 uu/s -> dreht nach rechts (Gierrate um die Normale negativ), Fahrtrichtung folgt, bleibt auf 4 Rädern */
{const c=frisch();c.vel.set(0,0,u(1000));inp(c,{throttle:1,steer:1});run(120);
  const f=fw(c);assert.ok(f.x<-.5,'Fahrzeug dreht nach rechts (-x): '+f.x);assert.ok(c.yawW<-.5,'Gierrate negativ: '+c.yawW);
  const vd=c.vel.clone().normalize();assert.ok(vd.dot(f)>.9,'Tempo folgt der Blickrichtung (Haftung)');assert.equal(c.wheels,4);
  const c2=frisch();c2.vel.set(0,0,u(1000));inp(c2,{throttle:1,steer:-1});run(120);assert.ok(fw(c2).x>.5,'links: +x');
  /* Powerslide: mehr Drehung, mehr Rutschen */
  const c3=frisch();c3.vel.set(0,0,u(1400));inp(c3,{throttle:1,steer:1,slide:true});run(90);
  const sl=c3.vel.clone().normalize().dot(fw(c3));assert.ok(sl<.97&&c3.hb>.9,'Powerslide rutscht (Tempo ≠ Blickrichtung '+sl+', hb '+c3.hb+')');}

/* (4) Sprung: nur mit >= 3 Rädern; landet auf den Rädern; Doppelsprung nach Absprung; Flip */
{const c=frisch();run(30);let ev=0;
  inp(c,{jumpPressed:true,jumpHeld:true});P.step(DT);inp(c,{jumpHeld:true});for(let i=0;i<40;i++)P.step(DT);inp(c,{jumpHeld:false});
  assert.ok(c.vel.y>u(100)||c.pos.y>u(60),'springt hoch (vy '+uu(c.vel.y)+', y '+uu(c.pos.y)+')');
  let maxY=0,landed=-1;for(let i=0;i<360;i++){P.step(DT);maxY=Math.max(maxY,c.pos.y);if(landed<0&&c.wheels>=3&&i>20)landed=i;}
  near(uu(maxY),uu(CARH)+230,60,'Sprunghöhe langer Sprung');assert.ok(landed>=0,'landet wieder');
  assert.ok(c.onSurf&&c.wheels===4&&up(c).y>.995&&Math.abs(uu(c.pos.y)-uu(CARH))<2,'steht nach der Landung auf vier Rädern');}
/* Landung aus der Luft, leicht schräg: kippt auf die Räder */
{const c=frisch();c.pos.set(0,u(150),0);c.q.setFromAxisAngle(V(1,0,0),rad(15));c.onSurf=false;c.vel.set(0,0,u(400));run(300);
  assert.ok(c.onSurf&&c.wheels===4,'Landung schräg: auf vier Rädern ('+c.wheels+')');assert.ok(up(c).y>.995,'Auto wieder waagerecht');near(uu(c.pos.y),uu(CARH),2,'Höhe nach der Landung');}
/* Flip: Doppelsprung-Fenster, danach Drehung um die Querachse und wieder Landung auf den Rädern */
{const c=frisch();c.vel.set(0,0,u(1000));run(10);
  inp(c,{jumpPressed:true,jumpHeld:true});P.step(DT);inp(c,{jumpPressed:false,jumpHeld:true});run(20);inp(c,{jumpHeld:false});run(5);
  assert.ok(c.canFlip&&!c.hasFlipped,'Flip noch frei');
  inp(c,{jumpPressed:true,pitch:1});P.step(DT);inp(c,{pitch:0});
  assert.ok(c.hasFlipped&&c.isFlip,'Flip läuft');let minUp=1;run(100,()=>{minUp=Math.min(minUp,up(c).y);});
  assert.ok(minUp<-.5,'Auto dreht sich im Flip über Kopf ('+minUp+')');run(240);assert.ok(c.onSurf&&c.wheels===4&&up(c).y>.99,'Flip: Landung auf den Rädern');}

/* (5) Wand: 1400 uu/s im Winkel von 65 Grad auf die Seitenwand, Vollgas -> fährt hinauf (Rampe), hält an der Wand */
{const c=frisch(u(2400),-u(1500),rad(65));c.vel.set(Math.sin(rad(65)),0,Math.cos(rad(65))).multiplyScalar(u(1400));inp(c,{throttle:1});
  let maxY=0,wallN=0;run(264,()=>{maxY=Math.max(maxY,c.pos.y);if(c.onSurf&&c.n.y<.3)wallN++;});
  assert.ok(uu(maxY)>800,'fährt die Wand hinauf (Höhe '+uu(maxY)+' uu)');assert.ok(wallN>20,'Räder halten am Wandstück ('+wallN+' Ticks mit n.y < 0,3)');
  assert.ok(sdf(c.pos.x,c.pos.y,c.pos.z)>0,'Auto steckt nicht in der Wand');}

/* (6) Dach: auf den Kopf fallen gelassen -> bleibt als Starrkörper liegen (kein Rad-Kontakt), Sprung = Auto-Flip */
{const c=frisch();c.pos.set(0,u(150),0);c.q.setFromAxisAngle(V(0,0,1),Math.PI);c.onSurf=false;run(180);
  assert.ok(up(c).y<-.99&&c.wheels===0&&!c.onSurf,'liegt auf dem Dach ohne Radkontakt');assert.ok(c.vel.length()<u(40),'ruht');
  inp(c,{jumpPressed:true,jumpHeld:true});P.step(DT);inp(c,{jumpHeld:false});assert.ok(c.autoFlipT>0,'Auto-Flip startet');
  run(300);assert.ok(up(c).y>.9&&c.wheels>=3,'Auto-Flip bringt das Auto wieder auf die Räder');}

/* (7) Zustandsfelder des Modells stehen in CAR_SIM_FIELDS, place() setzt sie zurück, alles Zahlen/Bool */
{for(const f of ['eF','brk','isFlip','cNx','cNy','cNz','wl0','wl3','wg0','wg3','wp0','wp3','ws0','ws3','steerA','yawW','wheels'])assert.ok(P.CAR_SIM_FIELDS.includes(f),f+' in CAR_SIM_FIELDS');
  const c=frisch();inp(c,{throttle:1,steer:1});run(30);P.place(c,0,0,0);
  assert.ok(c.eF===0&&c.brk===0&&c.wl0===0&&c.wg0===0&&c.wp0===0&&!c.isFlip&&c.steerA===0,'place() setzt zurück');
  for(const f of P.CAR_SIM_FIELDS){const v=c[f];assert.ok(v!==undefined&&(typeof v==='number'||typeof v==='boolean'||v.isVector3||v.isQuaternion),f+' hat gültigen Typ');}}

/* (8) Determinismus: dasselbe Drehbuch zweimal -> bitgleicher Zustand (kein Zufall, feste Schrittweite) */
{const lauf=()=>{const c=frisch();c.boost=100;
    run(600,i=>{const t=i/120;inp(c,{throttle:t<4?1:-.5,steer:Math.sin(t*2),boost:t>1&&t<2,slide:t>2.5&&t<3,jumpPressed:i===200||i===230,jumpHeld:i>=200&&i<215,pitch:i>=230&&i<236?1:0,roll:0});});
    return [c.pos,c.vel,c.ang].flatMap(v=>[v.x,v.y,v.z]).concat([c.q.x,c.q.y,c.q.z,c.q.w,c.boost,c.flipT,c.hb,c.steerA,c.ws0,c.wp1,c.wl2,c.wg3]);};
  const a=lauf(),b=lauf();assert.equal(a.length,b.length);
  for(let i=0;i<a.length;i++)assert.ok(Object.is(a[i],b[i]),'Feld '+i+' bitgleich: '+a[i]+' vs '+b[i]);
  assert.ok(a.every(Number.isFinite),'alles endlich');}

H.MODEL='alt';
console.log('vehicle.test.mjs OK');
