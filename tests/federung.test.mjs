/* Federung des Autos am Boden (RocketSim btVehicleRL.cpp): node tests/federung.test.mjs
   Geprüft: (a) Federwerte (Summe 500/s², Dämpfungsgrad 0,56, Ruhe-Einfederung 1,95 uu), (b) Ruhe bleibt Ruhe, (c) Fall schwingt aus, (d) Gas gibt kein Nicken,
   (e) Landung nimmt Tempo und Schräglage in die Federung, (f) Ballstoß aufs Dach federt, (g) Abheben setzt zurück, Zustandsfelder in CAR_SIM_FIELDS, (h) gefederte Pose. */
import assert from 'node:assert/strict';
import {UU,DT,CAR_HB,R,CARH} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import {V} from '../js/util.js';
import * as THREE from '../vendor/three/three.module.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU,uu=x=>x/UU;
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} (Toleranz ${tol})`);
function frisch(){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,u(2000),0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,-u(2000),0);rene.boost=0;rene.autoUpright=false;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
const run=(n,fn)=>{for(let i=0;i<n;i++){fn&&fn(i);P.step(DT);}};

/* (a) Werte: Summe der Federkonstanten 500/s² (RS 500 · Σ Skala / Masse 180), Dämpfungsgrad ≈ 0,56, Ruhe ≈ 2 uu, Ruhelage ohne Nickmoment */
{const S=H.SUSP,W=S.wheels;
  const k=W.reduce((a,w)=>a+w.k,0);near(k,500,.5,'Hub-Federkonstante');
  const w0=Math.sqrt(k),zeta=S.dc*W.reduce((a,w)=>a+w.cd,0)/(2*w0);near(zeta,.5,.07,'Dämpfungsgrad (einfedernd)');near(w0/(2*Math.PI),3.56,.05,'Eigenfrequenz');
  const x0=W.reduce((a,w)=>a+w.k*w.x0,0);near(x0,S.load0,1e-9,'Ruhe: Federkraft = Gewicht + Sticky');
  near(uu(W[0].x0),1.95,.05,'Ruhe-Einfederung vorn (uu)');near(uu(W[2].x0),1.95,.05,'Ruhe-Einfederung hinten (uu)');
  near(W.reduce((a,w)=>a+w.k*w.x0*w.f,0),0,1e-6,'Ruhe: kein Nickmoment');}

/* (b) Ruhe: nach 3 s noch genau CARH, keine Einfederung, kein Nicken/Rollen */
{const c=frisch();run(360);
  near(c.sprH,0,1e-9,'Ruhe: keine Einfederung');near(c.sprP,0,1e-9,'Ruhe: kein Nicken');near(c.sprR,0,1e-9,'Ruhe: kein Rollen');near(c.pos.y,CARH,1e-9,'Ruhe: Höhe');}

/* (c) Fall aus 20 uu (Einfedern ~3 uu, unter dem Anschlag): federt ein, klingt ohne nennenswertes Überschwingen aus (Ausfedern gedämpft mit 40, Dämpfungsgrad ≈ 0,9) */
{const c=frisch();c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.y=CARH+u(20);let pk=0,mn=0,landed=false;
  for(let i=0;i<Math.round(2.5/DT);i++){P.step(DT);if(c.onSurf){landed=true;const h=uu(c.sprH);pk=Math.max(pk,h);mn=Math.min(mn,h);}}
  assert.ok(landed&&c.onSurf,'gelandet');assert.ok(pk>2&&pk<=uu(H.SUSP.xmax),`Fall aus 20 uu federt weich ein (max ${pk.toFixed(2)} uu)`);
  assert.ok(mn>-.6,`kaum Überschwingen nach oben (${mn.toFixed(2)} uu)`);near(uu(c.sprH),0,.02,'nach 2,5 s ausgeschwungen');near(c.sprV,0,u(.5),'Einfedertempo klingt ab');}

/* (c2) Fall aus 300 uu: Anschlag ohne Rückprall, danach Ausschwingen, kein Dauerschwingen */
{const c=frisch();c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.y=CARH+u(300);let mx=0;
  for(let i=0;i<Math.round(3/DT);i++){P.step(DT);if(c.onSurf)mx=Math.max(mx,uu(c.sprH));}
  assert.ok(mx<=uu(H.SUSP.xmax)+1e-6,'Einfederung höchstens Federweg (12 uu minus Ruhe)');near(uu(c.sprH),0,.02,'nach 3 s ruhig');near(c.sprV,0,u(.5),'Tempo 0');
  near(c.pos.y,CARH,1e-6,'Basis steht auf CARH');}

/* (d) Gas, Bremse, Lenken erzeugen kein Nicken/Rollen (Antrieb am Schwerpunkt) */
{const c=frisch();let mp=0,mr=0,mh=0;
  run(240,i=>{c.input.throttle=1;c.input.steer=i>120?.6:0;});
  run(120,()=>{c.input.throttle=-1;});
  run(60,()=>{c.input.throttle=1;c.input.boost=true;});
  for(let i=0;i<10;i++){run(1);mp=Math.max(mp,Math.abs(c.sprP));mr=Math.max(mr,Math.abs(c.sprR));mh=Math.max(mh,Math.abs(c.sprH));}
  near(mp,0,1e-9,'kein Nicken beim Gasgeben');near(mr,0,1e-9,'kein Rollen beim Lenken');near(mh,0,1e-9,'keine Einfederung bei gleichmäßiger Fahrt');}

/* (e) Landung mit Schräglage und Nickdrehung: Winkel und Tempo gehen in die Federung (kein hartes Gerade-Setzen) */
{const c=frisch();c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.y=CARH+u(25);c.q.setFromAxisAngle(V(1,0,0),.12);c.ang.set(0,0,0);
  let first=null;for(let i=0;i<60&&first===null;i++){P.step(DT);if(c.onSurf)first={p:c.sprP,v:c.sprV};}
  assert.ok(first,'gelandet');assert.ok(first.p>.04,`Nickwinkel der Landung bleibt als Federnicken (${first.p.toFixed(3)} rad)`);assert.ok(first.v>u(50),'Landetempo wird Einfedertempo');
  run(180);near(c.sprP,0,.003,'Nicken klingt ab');near(c.sprH,0,u(.05),'Einfederung klingt ab');}

/* (f) Ball fällt aufs Dach: das Auto federt ein (Gegenimpuls), Ball wird gedämpft, nach dem Ausschwingen alles ruhig */
{const c=frisch();G.ballActive=true;run(10);
  const top=c.pos.y+CAR_HB.offU+CAR_HB.H/2+R;ball.pos.set(c.pos.x,top+u(150),c.pos.z);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);
  let mh=0;run(240,()=>{mh=Math.max(mh,uu(c.sprH));});
  assert.ok(mh>1,`Auto federt unter dem Ballstoß ein (${mh.toFixed(2)} uu)`);assert.ok(mh<uu(H.SUSP.xmax),'nicht am Anschlag');
  G.ballActive=false;run(240);near(uu(c.sprH),0,.02,'Auto schwingt wieder aus');}

/* (g) Abheben (Sprung) setzt die Federung zurück; Felder stehen in CAR_SIM_FIELDS; place() setzt alles 0 */
{const c=frisch();c.sprH=u(3);c.sprP=.1;c.sprPw=1;c.sprR=-.05;c.sprRw=1;c.sprV=u(20);c.input.jumpPressed=true;P.step(DT);
  assert.equal(c.onSurf,false);for(const f of ['sprH','sprV','sprP','sprPw','sprR','sprRw'])assert.equal(c[f],0,'Sprung setzt '+f+' zurück');
  for(const f of ['sprH','sprV','sprP','sprPw','sprR','sprRw'])assert.ok(P.CAR_SIM_FIELDS.includes(f),f+' in CAR_SIM_FIELDS');
  c.sprH=u(3);c.sprP=.2;P.place(c,0,0,0);assert.equal(c.sprH,0);assert.equal(c.sprP,0);}

/* (h) gefederte Pose: ohne Federung = Basis; mit Einfederung tiefer entlang Oben, mit Nicken gedreht; in der Luft = Basis */
{const c=frisch();const pp=V(),pq=new THREE.Quaternion();
  P.bodyPose(c,pp,pq);near(pp.y,c.pos.y,1e-12,'Ruhe: Pose = Basis');near(pq.angleTo(c.q),0,1e-12,'Ruhe: Drehung = Basis');
  c.sprH=u(2);c.sprP=.1;P.bodyPose(c,pp,pq);near(pp.y,c.pos.y-u(2),1e-9,'Einfederung senkt die Pose');near(pq.angleTo(c.q),.1,1e-9,'Nickwinkel in der Pose');
  c.onSurf=false;P.bodyPose(c,pp,pq);near(pp.y,c.pos.y,1e-12,'Luft: Pose = Basis');}

/* (i) Deterministisch: zweimal gleicher Ablauf, gleiche Zahlen */
{const lauf=()=>{const c=frisch();c.onSurf=false;c.canFlip=false;c.stickCd=0;c.pos.y=CARH+u(40);c.q.setFromAxisAngle(V(1,0,0),.1);run(200);return [c.sprH,c.sprP,c.sprR,c.sprV,c.pos.y].join(',');};
  assert.equal(lauf(),lauf(),'Federung nicht deterministisch');}
console.log('OK');
