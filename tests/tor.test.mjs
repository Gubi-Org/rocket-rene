/* Tor-Test ohne Browser: node tests/tor.test.mjs (aus dem Projektordner)
   Tor-Innenraum mit Rampen (abgerundete Box, Radius wächst hinter der Torlinie, siehe sdf.js / rl.js GOAL_ROUND).
   Teil 1: Abstandsfeld (Boden, Seiten, Decke, Rückwand, Rampenradius, Normalen, freie Toröffnung, keine Stufe an der Öffnung, Netz-Mesh liegt auf sdf≈0).
   Teil 2: echte Physik (physics.js): Ball in vielen geseedeten Winkeln/Höhen/Tempi ins Tor, auch in Ecken und gegen die Latte von innen;
           Auto fährt mit Tempo in die Torecken, an die Rückwand und gegen die Pfosten und kommt wieder heraus. Alle Sollwerte aus den Konstanten. */
import assert from 'node:assert/strict';
import * as RL from '../js/config/rl.js';
import {UU,B,GW,GH,GZ0,GZ1,GRR,GRL,GOALZ,R,BALL_RA,BALL_MAX,BGRAV,CARH,DT,RT} from '../js/config/constants.js';
import {sdf,normalAt,goalR,goalShell} from '../js/sdf.js';
import {on} from '../js/events.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {updateBall,step,place} from '../js/physics.js';
import {V} from '../js/util.js';

const near=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} statt ${b}`);
const EPS=1e-9,u=x=>x*UU;
const wMid=B+GRL+u(80);              // Tiefe, in der die Rundung schon voll ist, weit vor der Rückwandrundung
const yMid=GH/2;
const n3=V();

/* ---- Konstanten ---- */
near(GRR,RL.GOAL_ROUND*UU,EPS,'Rundungsradius');near(GRL,RL.GOAL_ROUND_LEN*UU,EPS,'Länge der Rundungs-Rampe');
assert.ok(GRR>=BALL_RA*1.5,'Rundung größer als 1,5 Ballradien (Ball klemmt sonst in der Ecke)');
assert.ok(GRR<GH/2&&GRR<GW,'Rundung kleiner als die halbe Torhöhe');
assert.ok(B+GRL<GZ1-GRR,'Rundungs-Rampe endet vor der Rückwandrundung');
near(goalR(B),0,EPS,'Radius an der Torlinie 0');near(goalR(B-50),0,EPS,'vor der Torlinie 0');near(goalR(B+GRL),GRR,EPS,'Radius nach der Rampe voll');near(goalR(GZ1),GRR,EPS,'Radius bei der Rückwand voll');

/* ---- Abstandsfeld im Tor (beide Tore) ---- */
for(const sz of [1,-1]){
  const Z=w=>sz*w;
  near(sdf(0,1,Z(wMid)),1,EPS,'Torboden');
  near(sdf(0,GH-.5,Z(wMid)),.5,EPS,'Tordecke');
  near(sdf(GW-.7,yMid,Z(wMid)),.7,EPS,'Torseite +x');near(sdf(-(GW-.7),yMid,Z(wMid)),.7,EPS,'Torseite -x');
  near(sdf(0,yMid,Z(GZ1-1)),1,EPS,'Rückwand');
  near(sdf(0,yMid,Z(GZ1+5)),-5,EPS,'hinter der Rückwand ist es fest');
  /* Rampe Boden->Seitenwand (Viertelkreis, Mittelpunkt (GW-GRR, GRR)); Boden->Rückwand; Decke->Seite; Decke->Rückwand */
  {const c=Math.SQRT1_2,r=GRR-.5;
    near(sdf(GW-GRR+r*c,GRR-r*c,Z(wMid)),.5,EPS,'Rampe Boden/Seite');
    near(sdf(-(GW-GRR+r*c),GH-GRR+r*c,Z(wMid)),.5,EPS,'Rampe Decke/Seite');
    near(sdf(0,GRR-r*c,Z(GZ1-GRR+r*c)),.5,EPS,'Rampe Boden/Rückwand');
    near(sdf(0,GH-GRR+r*c,Z(GZ1-GRR+r*c)),.5,EPS,'Rampe Decke/Rückwand');
    /* Ecke (Kugel): Mittelpunkt (GW-GRR, GRR, GZ1-GRR) */
    const s3=Math.sqrt(1/3);near(sdf(GW-GRR+r*s3,GRR-r*s3,Z(GZ1-GRR+r*s3)),.5,EPS,'Innenecke (Kugel)');}
  /* ohne Rundung wäre die Ecke weiter hinten: die Rundung nimmt dem Ball wirklich die scharfe Ecke */
  assert.ok(sdf(GW-3,3,Z(wMid))<0||sdf(GW-3,3,Z(wMid))<3,'Ecke ist abgerundet');
  assert.ok(sdf(GW-.2*GRR,.2*GRR,Z(wMid))<.2*GRR*.99,'in der Ecke ist der Abstand zur Fläche kleiner als zur Kante');
  /* Normalen zeigen nach innen */
  const chk=(p,e,msg)=>{normalAt(V(...p),n3);assert.ok(n3.distanceTo(V(...e))<1e-3,`${msg}: ${n3.toArray()}`);};
  chk([0,.3,Z(wMid)],[0,1,0],'Torboden');chk([0,GH-.3,Z(wMid)],[0,-1,0],'Tordecke');
  chk([GW-.3,yMid,Z(wMid)],[-1,0,0],'Torseite +x');chk([-(GW-.3),yMid,Z(wMid)],[1,0,0],'Torseite -x');
  chk([0,yMid,Z(GZ1-.3)],[0,0,-sz],'Rückwand');
  {const c=Math.SQRT1_2,r=GRR-.3;chk([GW-GRR+r*c,GRR-r*c,Z(wMid)],[-c,c,0],'Rampe Boden/Seite');chk([0,GRR-r*c,Z(GZ1-GRR+r*c)],[0,c,-sz*c],'Rampe Boden/Rückwand');}
  /* Toröffnung: an der Torlinie (z=B) ist die volle Öffnung 892,755 × 642,775 uu frei (Abstand = Entfernung zum Rahmen, keine Rundung; nie größer als der Abstand zur Aussparungskante) */
  for(const [x,y] of [[0,yMid],[GW-.5,.5],[-(GW-.5),.5],[GW-.5,GH-.5],[-(GW-.5),GH-.5],[GW*.5,GH*.3],[-GW*.9,GH*.9]])
    near(sdf(x,y,Z(B)),Math.min(GW-Math.abs(x),y,GH-y,B-GZ0),EPS, // B-GZ0: Vorderkante der Aussparung (Untergrenze der Vereinigung, wie vor den Rampen)
    `Toröffnung frei bei ${x.toFixed(1)},${y.toFixed(1)}`);
  /* Keine Stufe: auf Linien durch die Öffnung bleibt sdf stetig (|Δ| <= Schritt·1,1) und der Gradient ist überall ~1 */
  for(const [x,y] of [[0,yMid],[GW-.6,.6],[GW-.6,GH-.6],[-(GW-1.5),1.5],[GW*.6,GH*.5],[0,GH-.4]]){
    let prev=null;for(let w=GZ0-20;w<GZ1;w+=.25){const s=sdf(x,y,Z(w));if(prev!==null)assert.ok(Math.abs(s-prev)<=.25*1.1+1e-9,`Stufe in sdf bei x=${x.toFixed(1)} y=${y.toFixed(1)} z=${w.toFixed(2)}: ${prev}->${s}`);prev=s;}}
}
/* Pfosten-/Latten-Kante bleibt als Kante: außerhalb des Rahmens an der Torlinie ist die Wand (Torlinienebene) fest */
near(sdf(GW+3,yMid,B+1),-1,EPS,'Wand neben dem Pfosten ist fest');
near(sdf(0,GH+3,B+1),-1,EPS,'Wand über der Latte ist fest');

/* ---- Netz-Mesh liegt auf der sdf-Fläche (alle Punkte, beide Tore) ---- */
{const sh=goalShell(6);let sum=0,mx=0,cnt=0;
  for(let i=0;i<sh.pos.length;i+=3)for(const sz of [1,-1]){const s=Math.abs(sdf(sh.pos[i],sh.pos[i+1],sz*sh.pos[i+2]));sum+=s;mx=Math.max(mx,s);cnt++;}
  assert.ok(mx<1e-6,`Netz-Punkt nicht auf sdf=0: max ${mx}`);
  assert.equal(sh.uv.length/2,sh.pos.length/3);
  for(const i of [...sh.floor,...sh.net])assert.ok(i<sh.pos.length/3);
  /* Boden-Dreiecke liegen unten (y <= Rundung), Netz-Dreiecke außerhalb der flachen Bodenmitte */
  const yAt=i=>sh.pos[i*3+1];for(let t=0;t<sh.floor.length;t+=3)assert.ok(Math.max(yAt(sh.floor[t]),yAt(sh.floor[t+1]),yAt(sh.floor[t+2]))<=GRR+1e-9,'Boden-Dreieck zu hoch');
  console.log(`Netz-Mesh: ${cnt} Punkte, mittlere |sdf| ${(sum/cnt).toExponential(1)}, max ${mx.toExponential(1)}`);}

/* ---- sdf bleibt (fast) 1-Lipschitz im Tor (der Radius wächst, daher bis 1,1 erlaubt) und die Arena bleibt es ---- */
{let s=11;const rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};let worst=0;
  for(let i=0;i<60000;i++){
    const p=[(rn()*2-1)*(GW+40),rn()*(GH+40)-20,(rn()<.5?1:-1)*(B-80+rn()*(GZ1-B+120))],q=[p[0]+(rn()-.5)*5,p[1]+(rn()-.5)*5,p[2]+(rn()-.5)*5];
    const d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),l=Math.abs(sdf(...p)-sdf(...q))/d;worst=Math.max(worst,l);
    assert.ok(l<=1.1,`Tor-sdf zu steil (${l}) bei ${p}`);}
  console.log(`sdf im Tor: größte Steigung ${worst.toFixed(3)}`);}

/* ================= Physik ================= */
let seed=2024;const rn=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const rr=(a,b)=>a+(b-a)*rn();
G.ballActive=true;G.state='play';initPadData(()=>({position:V()}));for(const p of pads)p.t=1e9;
let goals=[];on('ballInGoal',t=>goals.push(t));on('hit',()=>{});on('jump',()=>{});on('demo',()=>{});

/* ---- Ball: Läufe ---- */
{
  /* BGRAV ist die Fallbeschleunigung als positive Zahl in constants.js (v.y -= BGRAV·dt) */
  assert.ok(BGRAV>0);
  const eP=()=>.5*ball.vel.lengthSq()+BGRAV*ball.pos.y;
  let runs=0,scored=0,maxStuck=0,maxSpeedRatio=0,worstRun='';
  const lauf=(name,pos,vel,spin,T)=>{
    runs++;goals=[];
    ball.pos.set(...pos);ball.vel.set(...vel);ball.angVel.set(...spin);ball.q.identity();
    assert.ok(sdf(...pos)>=BALL_RA-1e-9,`${name}: Start im Fest`);
    const e0=eP(),n=Math.round(T/DT),sz=Math.sign(pos[2]||1);let still=0,maxStill=0,eMax=e0,wallBad=0;
    for(let i=0;i<n;i++){
      updateBall(DT);
      const sp=ball.vel.length();
      assert.ok(Number.isFinite(sp)&&sp<=BALL_MAX*1.001,`${name}: Tempo explodiert (${sp/UU} uu/s)`);
      assert.ok(sdf(ball.pos.x,ball.pos.y,ball.pos.z)>=BALL_RA-.05,`${name}: Ball steckt in der Fläche (sdf ${sdf(ball.pos.x,ball.pos.y,ball.pos.z)}) bei ${ball.pos.toArray()}`);
      assert.ok(Math.abs(ball.pos.z)<GZ1+.01,`${name}: Ball durch die Rückwand`);
      eMax=Math.max(eMax,eP());
      /* Feststecken = fast stillstehen, ohne auf ebenem Boden zu liegen */
      if(sp<u(8)){normalAt(ball.pos,n3);if(n3.y<.995||sdf(ball.pos.x,ball.pos.y,ball.pos.z)>BALL_RA+.5)still+=DT;else still=0;}else still=0;
      maxStill=Math.max(maxStill,still);
    }
    assert.ok(maxStill<.5,`${name}: Ball bleibt liegen/stecken (${maxStill.toFixed(2)} s) bei ${ball.pos.toArray().map(v=>(v/UU).toFixed(0))}`);
    /* keine Energie-Explosion: Bewegungs- plus Lageenergie wächst nie über den Start (Rundungstoleranz) */
    assert.ok(eMax<=e0*1.02+1e-6,`${name}: Energie wächst (${e0} -> ${eMax})`);
    maxStuck=Math.max(maxStuck,maxStill);if(goals.length)scored++;return goals.length>0;
  };
  /* a) Schüsse aus dem Feld auf Punkte der Toröffnung */
  for(let i=0;i<260;i++){
    const sz=rn()<.5?1:-1,sx=rr(-u(1900),u(1900)),sz0=sz*rr(B-u(3300),B-u(500)),sy=rr(BALL_RA,u(900));
    const tx=rr(-(GW-BALL_RA),GW-BALL_RA),ty=rr(BALL_RA,GH-BALL_RA),tz=sz*(B+u(300));
    const d=V(tx-sx,ty-sy,tz-sz0),dist=d.length();d.divideScalar(dist);
    const sp=rr(u(150),u(3500));
    /* Wurfparabel grob vorhalten: nur bei langen Schüssen nach oben zielen, sonst bleibt auch Boden-/Wandkontakt im Test */
    const v=[d.x*sp,d.y*sp+rr(0,u(300)),d.z*sp];
    const sp3=[rr(-6,6),rr(-6,6),rr(-6,6)];
    if(sdf(sx,sy,sz0)<BALL_RA)continue;
    lauf(`Schuss ${i}`,[sx,sy,sz0],v,sp3,9);
  }
  /* b) gezielt in die Ecken: Boden/Seite, Boden/Rückwand, Decke/Seite, Decke/Rückwand, Kugelecken */
  const ecken=[];for(const sx of [-1,1])for(const sy of [0,1])for(const sw of [0,1])ecken.push([sx*(GW-BALL_RA*.9),sy?GH-BALL_RA*.9:BALL_RA*.9,sw?GZ1-BALL_RA*.9:B+u(700)]);
  for(let i=0;i<ecken.length;i++)for(const sp of [u(300),u(1200),u(3000)])for(const sz of [1,-1]){
    const e=ecken[i],t=V(e[0],e[1],sz*e[2]),s0=V(rr(-u(400),u(400)),rr(BALL_RA,u(500)),sz*(B-u(1500)));
    const d=t.clone().sub(s0).normalize();lauf(`Ecke ${i} ${sp} ${sz}`,[s0.x,s0.y,s0.z],[d.x*sp,d.y*sp,d.z*sp],[0,0,0],8);}
  /* c) im Tor: aus zufälligen Stellen in zufällige Richtungen (auch nach oben gegen Latte/Decke von innen, in die Ecken, nach draußen) */
  for(let i=0;i<260;i++){
    const sz=rn()<.5?1:-1,px=rr(-(GW-BALL_RA*1.2),GW-BALL_RA*1.2),py=rr(BALL_RA*1.1,GH-BALL_RA*1.1),pz=sz*rr(B+u(60),GZ1-BALL_RA*1.1);
    if(sdf(px,py,pz)<BALL_RA)continue;
    const th=rr(0,2*Math.PI),ph=Math.acos(rr(-1,1)),sp=rr(u(100),u(3500)),v=[Math.sin(ph)*Math.cos(th)*sp,Math.cos(ph)*sp,Math.sin(ph)*Math.sin(th)*sp];
    lauf(`Innen ${i}`,[px,py,pz],v,[rr(-6,6),rr(-6,6),rr(-6,6)],9);
  }
  /* d) gegen die Latte von innen und von außen: Ball knapp unter der Latte nach oben/aussen, Ball über die Latte (kein Tor) */
  for(const sz of [1,-1])for(const vy of [u(300),u(900),u(2200)])for(const vz of [-u(600),u(0),u(800)]){
    lauf(`Latte innen ${sz} ${vy} ${vz}`,[0,GH-BALL_RA-2,sz*(B+u(200))],[0,vy,sz*vz],[0,0,0],8);}
  for(const sz of [1,-1])for(const x of [-.8,-.3,0,.4,.9]){
    /* von weit vorn flach gegen die Querlatte (Höhe GH + Ballradius streift die Latte) */
    lauf(`Latte außen ${sz} ${x}`,[x*GW,GH-u(30),sz*(B-u(1500))],[0,u(40),sz*u(1800)],[0,0,0],8);}
  console.log(`Ball: ${runs} Läufe, ${scored} davon mit Torerkennung, längste Standzeit außerhalb des ebenen Bodens ${maxStuck.toFixed(2)} s`);
  assert.ok(scored>200,'viele Schüsse müssen als Tor zählen');
  /* Torerkennung: Schuss in die Mitte, in Ecken des Tors und knapp am Pfosten */
  for(const sz of [1,-1])for(const [tx,ty] of [[0,GH/2],[GW-BALL_RA*1.05,BALL_RA*1.05],[-(GW-BALL_RA*1.05),GH-BALL_RA*1.05],[GW-BALL_RA*1.05,GH-BALL_RA*1.05]]){
    const s0=V(tx*.2,Math.max(BALL_RA*1.1,ty*.4),sz*(B-u(1600))),d=V(tx-s0.x,ty-s0.y,sz*(B+u(500))-s0.z).normalize();
    assert.ok(lauf(`Tor ${sz} ${tx.toFixed(0)},${ty.toFixed(0)}`,[s0.x,s0.y,s0.z],[d.x*u(1800),d.y*u(1800),d.z*u(1800)],[0,0,0],6),`Schuss ${tx},${ty} wird nicht als Tor erkannt`);
    assert.equal(goals[0],sz>0?0:1,'Tor zählt für das richtige Team');}
}

/* ---- Auto: Läufe ---- */
G.ballActive=false;julius.dead=1e9;
const inp=c=>Object.assign(c.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
const fw=V(),dd=V();
/* Lenkrichtung eichen: Vorzeichen der Drehung (Kreuzprodukt vorher x nachher) bei steer=+1 */
const lenkVz=(()=>{place(rene,0,0,0);inp(rene);rene.input.throttle=1;const f0=V(0,0,1);for(let i=0;i<60;i++){rene.input.steer=1;step(DT);}
  fw.set(0,0,1).applyQuaternion(rene.q);const c=f0.x*fw.z-f0.z*fw.x;assert.ok(Math.abs(c)>.05,'Lenken wirkt');return Math.sign(c);})();
/* Fährt mit Gas Richtung (dx,dz) (P-Regler auf die Blickrichtung) */
function lenken(c,dx,dz,gas){fw.set(0,0,1).applyQuaternion(c.q);const l=Math.hypot(dx,dz),cr=(fw.x*dz-fw.z*dx)/l,dt=(fw.x*dx+fw.z*dz)/l;
  c.input.throttle=gas;c.input.boost=false;c.input.steer=lenkVz*(dt<0?Math.sign(cr||1):Math.max(-1,Math.min(1,cr*3)));}
{
  let runs=0,exited=0,minAway=1e9,maxDepth=0,tRaus=0;
  const drive=(name,sz,startX,startZ,tx,tz,boost,mode)=>{
    runs++;
    place(rene,startX,startZ,Math.atan2(tx-startX,tz-startZ));rene.boost=boost?100:0;inp(rene);
    let t=0,tImp=null,deepest=0,posImp=V(),tOut=null,hold=0;
    for(let i=0;i<Math.round(30/DT);i++){
      t+=DT;const w=sz*rene.pos.z;
      if(tImp===null){
        rene.input.throttle=1;rene.input.boost=boost;
        deepest=Math.max(deepest,w);
        /* Anfahrt, bis das Auto tief im Tor ist (Rückwand) oder 4 s nach der Torlinie bzw. 7 s vergangen sind: dann Rückweg */
        if(w>GZ1-u(100)||(w>B-u(100)&&hold>1.2)||t>8||(w>B-u(100)&&rene.vel.length()<u(120)&&t>2)){tImp=t;posImp.copy(rene.pos);}
        if(w>B-u(100))hold+=DT;
      }else{
        const tt=t-tImp;
        if(mode==='rueckwaerts'&&tt<1.2){rene.input.throttle=-1;rene.input.boost=false;rene.input.steer=0;}
        else{lenken(rene,-rene.pos.x*.3,-sz,1);}
        /* Liegt das Auto ohne Räder an der Fläche (Dach/Seite, RocketSim-Verhalten), richtet es sich per Sprung auf (Auto-Flip), wie ein Mensch es täte */
        if(!rene.onSurf&&rene.contact&&tt>1.5){rene.input.steer=0;rene.input.throttle=0;if(Math.round(tt/DT)%100===0)rene.input.jumpPressed=true;}
        if(tOut===null&&sz*rene.pos.z<B-u(150))tOut=tt;
        if(tt>12)break;
      }
      step(DT);
      /* kein Durchrutschen / Tunneln, kein Einsinken */
      assert.ok(sdf(rene.pos.x,rene.pos.y,rene.pos.z)>=CARH*.5,`${name}: Auto im Fest bei ${rene.pos.toArray().map(v=>(v/UU).toFixed(0))}`);
      assert.ok(Math.abs(rene.pos.z)<GZ1,`${name}: Auto durch die Torrückwand`);
    }
    if(process.env.TORDBG)console.log(name,'Rückweg ab',tImp.toFixed(2),'tief',(deepest/UU).toFixed(0),'Aufprall',posImp.toArray().map(v=>(v/UU).toFixed(0)),'raus nach',tOut,'Ende',rene.pos.toArray().map(v=>(v/UU).toFixed(0)));
    maxDepth=Math.max(maxDepth,deepest);
    if(deepest>B+u(100)){assert.ok(tOut!==null,`${name}: Auto kommt nicht aus dem Tor (tiefster Punkt ${(deepest/UU).toFixed(0)} uu, Ende bei ${rene.pos.toArray().map(v=>(v/UU).toFixed(0))})`);exited++;tRaus=Math.max(tRaus,tOut);}
    else{const away=Math.hypot(rene.pos.x-posImp.x,rene.pos.z-posImp.z);minAway=Math.min(minAway,away);assert.ok(away>u(500),`${name}: Auto bewegt sich nach dem Aufprall nicht weg (${(away/UU).toFixed(0)} uu)`);}
  };
  /* Ziele: Rückwand-Mitte, beide Rückecken (Boden/Seite/Rückwand), Seitenwände schräg, an die Tor-Pfosten */
  const ziele=[[0,GZ1-u(60)],[GW-u(130),GZ1-u(60)],[-(GW-u(130)),GZ1-u(60)],[GW-u(40),B+u(500)],[-(GW-u(40)),B+u(500)],[GW*.5,GZ1],[-GW*.7,GZ1],[GW+u(120),B],[-(GW+u(120)),B],[GW-u(60),B-u(80)]];
  for(const sz of [1,-1])for(let zi=0;zi<ziele.length;zi++)for(const boost of [false,true])for(const mode of ['rueckwaerts','drehen']){
    const [tx,tz]=ziele[zi],sx=rr(-u(500),u(500));
    drive(`Auto ${sz} Ziel ${zi} ${boost?'Boost':'ohne'} ${mode}`,sz,sx,sz*(B-u(3300)),tx,sz*tz,boost,mode);}
  /* zusätzliche zufällige Anfahrten mit anderem Winkel (auch schräg von der Seite durch die Öffnung) */
  for(let i=0;i<40;i++){const sz=rn()<.5?1:-1,sx=rr(-u(1500),u(1500)),z0=sz*(B-rr(u(2500),u(3600)));
    drive(`Auto zufällig ${i}`,sz,sx,z0,rr(-(GW-u(100)),GW-u(100)),sz*rr(B+u(300),GZ1),rn()<.5,i%2?'rueckwaerts':'drehen');}
  console.log(`Auto: ${runs} Fahrten (davon ${exited} bis ins Tor, alle wieder herausgefahren, längstes Herausfahren ${tRaus.toFixed(1)} s), tiefster Punkt ${(maxDepth/UU).toFixed(0)} uu`);
}

console.log('OK');
