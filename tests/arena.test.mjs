/* Arena-Test ohne Browser: node tests/arena.test.mjs (aus dem Projektordner)
   Alle Sollwerte werden aus js/config/rl.js (uu) und UU (constants.js) berechnet, nichts Fremdes hart codiert.
   Prüft: Abstandsfeld (Boden, Wand, Decke, Ecken, 45°-Schräge, Rampe), Normalen, Tor-Öffnung, Boost-Pads, Anstoß- und Respawn-Plätze. */
import assert from 'node:assert/strict';
import * as RL from '../js/config/rl.js';
import {UU,A,B,H,RT,RC,GW,GH,GOALZ,R,CARH} from '../js/config/constants.js';
import {kickoffSpots,KICK_BLUE,RESPAWN_SPOTS_BLUE,RESPAWN_SPOTS_ORANGE} from '../js/config/kickoff.js';
import {sdf,normalAt} from '../js/sdf.js';
import {on} from '../js/events.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,updateBall,respawn,place} from '../js/physics.js';
import {V} from '../js/util.js';

const near=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} statt ${b}`);
const EPS=1e-9;

/* ---- Maßstab ---- */
near(R,RL.BALL_RADIUS*UU,1e-12,'Ballradius = 91,25 uu');
near(A,RL.ARENA_HALF_X*UU,EPS,'A');near(B,RL.ARENA_HALF_Y*UU,EPS,'B');near(H,RL.ARENA_HEIGHT*UU,EPS,'Decke');
near(GW,RL.GOAL_HALF_WIDTH*UU,EPS,'Torbreite');near(GH,RL.GOAL_HEIGHT*UU,EPS,'Torhöhe');near(GOALZ,RL.GOAL_SCORE_Y*UU,EPS,'Torlinie');
assert.ok(RC>=RT,'Eckenrundung muss >= Rampe sein (sonst passt das Mesh nicht zum Abstandsfeld)');

/* ---- Abstandsfeld: Boden, Decke, Wände ---- */
const ym=H/2;
near(sdf(0,ym,0),Math.min(ym,A),EPS,'Mitte (Decke/Boden gleich weit)');
near(sdf(0,1,0),1,EPS,'Boden');
near(sdf(0,H-.5,0),.5,EPS,'Decke');
near(sdf(A-1,ym,0),1,EPS,'Seitenwand +x');near(sdf(-(A-1),ym,0),1,EPS,'Seitenwand -x');
near(sdf(3*GW,ym,B-1),1,EPS,'Rückwand +z');near(sdf(-3*GW,ym,-(B-1)),1,EPS,'Rückwand -z');
/* Rampe Boden->Wand: Viertelkreis (Radius RT), Mittelpunkt bei (A-RT, RT); Abstand = RT - Entfernung zum Mittelpunkt */
{const c=Math.SQRT1_2,r=RT-.5;
  near(sdf(A-RT+r*c,RT-r*c,0),.5,EPS,'Rampe Boden->Seitenwand');
  near(sdf(A-RT+r*c,H-RT+r*c,0),.5,EPS,'Rampe Seitenwand->Decke');
  near(sdf(3*GW,RT-r*c,B-RT+r*c),.5,EPS,'Rampe Boden->Rückwand');}

/* ---- 45°-Schräge: Ebene x+z = DIAG (RL: HALF_X + HALF_Y - Kathete) ---- */
const DIAGUU=RL.ARENA_HALF_X+RL.ARENA_HALF_Y-RL.CORNER_CATHETUS,D=DIAGUU*UU;
assert.equal(DIAGUU,8064,'Eckebene bei 8064 uu (RLBot-Wiki)');
/* Mitte der Schräge (zwischen den scharfen Ecken (A, DIAG-A) und (DIAG-B, B)) */
const FX=(A+D-B)/2,FZ=(D-A+B)/2;near(FX+FZ,D,EPS,'Mitte liegt auf der Schräge');
for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
  near(sdf(sx*FX,ym,sz*FZ),0,EPS,'Wand liegt auf der Schräge');
  near(sdf(sx*(FX-Math.SQRT1_2),ym,sz*(FZ-Math.SQRT1_2)),1,EPS,`1 Einheit von der Schräge ${sx},${sz}`);
}
/* Katheten: die scharfe Achteckecke (A, DIAG-A) liegt auf der Schräge; durch die Rundung (RC) sitzt die Wand dort um RC*(1/cos(22,5°)-1) weiter innen */
near(DIAGUU-RL.ARENA_HALF_X,RL.ARENA_HALF_Y-RL.CORNER_CATHETUS,0,'Kathete an der Seitenwand: y = 5120-1152');
near(sdf(A,ym,D-A),-RC*(1/Math.cos(Math.PI/8)-1),EPS,'scharfe Ecke (Seitenwand/Schräge) liegt außerhalb der Rundung');
near(sdf(D-B,ym,B),-RC*(1/Math.cos(Math.PI/8)-1),EPS,'scharfe Ecke (Rückwand/Schräge) liegt außerhalb der Rundung');
/* Mitte der Rundung (Bogenmitte): Abstand 0 genau bei Mittelpunkt + RC in Richtung der Winkelhalbierenden */
{const OXc=A-RC,OD=D-RC*Math.SQRT2,v1z=OD-OXc,a=Math.PI/8,px=OXc+RC*Math.cos(a),pz=v1z+RC*Math.sin(a);
  near(sdf(px,ym,pz),0,EPS,'Bogen Seitenwand/Schräge');near(sdf(px-.3*Math.cos(a),ym,pz-.3*Math.sin(a)),.3,EPS,'Abstand im Bogen');}
/* 1-Lipschitz (wichtig für Kugel-Rückführung): |sdf(p)-sdf(q)| <= |p-q| */
{let s=7;const rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  for(let i=0;i<30000;i++){
    const p=[(rn()*2-1)*(A+30),rn()*(H+20)-10,(rn()*2-1)*(RL.GOAL_BACK_Y*UU+30)],q=[p[0]+(rn()-.5)*6,p[1]+(rn()-.5)*6,p[2]+(rn()-.5)*6];
    const d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
    assert.ok(Math.abs(sdf(...p)-sdf(...q))<=d*(1+1e-9)+1e-9,'sdf nicht 1-Lipschitz bei '+p);}}

/* ---- Normalen zeigen nach innen ---- */
{const n=V();
  const chk=(p,e,msg)=>{normalAt(V(...p),n);assert.ok(n.distanceTo(V(...e))<1e-3,`${msg}: ${n.toArray()}`);};
  chk([0,.3,0],[0,1,0],'Boden');
  chk([0,H-.3,0],[0,-1,0],'Decke');
  chk([A-.3,ym,0],[-1,0,0],'Seitenwand +x');chk([-(A-.3),ym,0],[1,0,0],'Seitenwand -x');
  chk([3*GW,ym,B-.3],[0,0,-1],'Rückwand +z');chk([3*GW,ym,-(B-.3)],[0,0,1],'Rückwand -z');
  const q=.6*Math.SQRT1_2,u=Math.SQRT1_2;
  chk([FX-q,ym,FZ-q],[-u,0,-u],'Schräge +,+');chk([-(FX-q),ym,FZ-q],[u,0,-u],'Schräge -,+');
  chk([FX-q,ym,-(FZ-q)],[-u,0,u],'Schräge +,-');chk([-(FX-q),ym,-(FZ-q)],[u,0,u],'Schräge -,-');
  /* Rampe: Normale zeigt zum Kreismittelpunkt (A-RT, RT) */
  const c=Math.SQRT1_2,r=RT-.3;normalAt(V(A-RT+r*c,RT-r*c,0),n);assert.ok(n.distanceTo(V(-c,c,0))<1e-3,'Rampe: '+n.toArray());}

/* ---- Tor: Öffnung und Torlinie (Physik des Balls) ---- */
{const hits=[];on('ballInGoal',t=>hits.push(t));
  const schuss=(x,z,vz)=>{hits.length=0;ball.pos.set(x,GH/3,z);ball.vel.set(0,0,vz);for(let i=0;i<360;i++)updateBall(1/120);return {hits:hits.slice(),z:ball.pos.z};};
  const mitte=schuss(0,B-8,30);assert.deepEqual(mitte.hits.length>0,true,'Ball in der Torbreite muss ins Tor');assert.equal(mitte.hits[0],0,'Tor bei +z zählt für Team 0');
  assert.equal(schuss(0,-(B-8),-30).hits[0],1,'Tor bei -z zählt für Team 1');
  const knapp=schuss(GW-R*1.1,B-8,30);assert.ok(knapp.hits.length>0,'Ball knapp innerhalb der Pfosten (Ball ganz im Tor) trifft');
  const daneben=schuss(GW+R*1.2,B-8,30);assert.equal(daneben.hits.length,0,'Ball neben dem Pfosten darf nicht ins Tor');assert.ok(daneben.z<B,'Ball neben dem Pfosten bleibt im Feld');
  /* Torlinie: Ball-Mittelpunkt erst bei z > GOALZ */
  hits.length=0;ball.pos.set(0,GH/3,GOALZ-.05);ball.vel.set(0,0,0);updateBall(1/120);assert.equal(hits.length,0,'vor der Torlinie kein Tor');
  ball.pos.set(0,GH/3,GOALZ+.05);ball.vel.set(0,0,0);updateBall(1/120);assert.equal(hits.length,1,'hinter der Torlinie Tor');
  /* Tortiefe: hintere Netzwand bei GOAL_BACK_Y, der Ball bleibt davor */
  const tief=schuss(0,B,60);assert.ok(tief.z<RL.GOAL_BACK_Y*UU,'Ball bleibt vor der Netzwand');
  near(sdf(0,GH/2,RL.GOAL_BACK_Y*UU-R),R,EPS,'Netzwand liegt bei 6000 uu');
  near(sdf(0,GH-.5,B+1),.5,EPS,'Torhöhe: Latte');}

/* ---- Boost-Pads ---- */
initPadData(()=>({}));
{const big=pads.filter(p=>p.big),small=pads.filter(p=>!p.big);
  assert.equal(big.length,6);assert.equal(small.length,28);assert.equal(pads.length,34);
  for(const p of big){assert.equal(p.amount,100);assert.equal(p.cooldown,10);near(p.r,208*UU,EPS,'Radius groß');near(p.y,73*UU,EPS,'Höhe groß');}
  for(const p of small){assert.equal(p.amount,12);assert.equal(p.cooldown,4);near(p.r,144*UU,EPS,'Radius klein');near(p.y,70*UU,EPS,'Höhe klein');}
  for(const list of [big,small])for(const p of list){
    for(const [mx,mz] of [[-1,1],[1,-1],[-1,-1]])assert.ok(list.some(q=>Math.abs(q.x-mx*p.x)<1e-9&&Math.abs(q.z-mz*p.z)<1e-9),`Spiegelpad zu (${p.x},${p.z}) fehlt (${mx},${mz})`);
    assert.ok(sdf(p.x,p.y,p.z)>p.y*.9,'Pad liegt auf freiem Boden');}
  assert.ok(big.some(p=>Math.abs(p.x-3584*UU)<1e-9&&p.z===0),'große Pads an den Seitenwänden bei (±3584, 0)');
  /* Aufnahme: innerhalb des Zylinders ja, knapp außerhalb nein */
  G.ballActive=false;G.state='play';julius.dead=1e9;
  const test=(p,f)=>{for(const q of pads)q.t=0;place(rene,p.x+f*p.r,p.z,0);rene.boost=0;rene.input.throttle=0;rene.input.jumpPressed=false;step(1/120);return rene.boost;};
  assert.equal(test(big[0],.95),100,'große Pad gibt 100 Boost');
  assert.equal(test(big[0],1.05),0,'außerhalb des Radius kein Boost');
  assert.equal(test(small[3],.95),12,'kleines Pad gibt 12 Boost');
  assert.equal(test(small[3],1.05),0,'außerhalb des kleinen Radius kein Boost');
  /* Cooldown: nach Aufnahme inaktiv */
  for(const q of pads)q.t=0;place(rene,small[3].x,small[3].z,0);rene.boost=0;step(1/120);near(small[3].t,4,EPS,'Cooldown klein 4 s');
  place(rene,big[1].x,big[1].z,0);rene.boost=0;step(1/120);near(big[1].t,10,EPS,'Cooldown groß 10 s');
  /* zu hoch über dem Pad: keine Aufnahme (Zylinderhöhe 95 uu) */
  for(const q of pads)q.t=0;place(rene,big[0].x,big[0].z,0);rene.pos.y=big[0].y+RL.PAD_CYL_HEIGHT*UU+.5;rene.boost=0;rene.onSurf=false;rene.vel.set(0,0,0);step(1/120);assert.equal(rene.boost,0,'zu hoch über dem Pad');}

/* ---- Anstoß ---- */
{let s=99;const rand=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  const key=q=>q.x.toFixed(6)+','+q.z.toFixed(6);
  const gesehen=new Set();
  for(const n of [1,2,3]){
    for(let i=0;i<300;i++){
      const k=kickoffSpots(n,rand);
      assert.equal(k.blue.length,n);assert.equal(k.orange.length,n);
      assert.equal(new Set(k.blue.map(key)).size,n,`${n} verschiedene Plätze`);
      for(let j=0;j<n;j++){
        const b=k.blue[j],o=k.orange[j];
        assert.ok(KICK_BLUE.some(q=>key(q)===key(b)),'Blau-Platz stammt aus der RL-Liste');
        near(o.x,-b.x,EPS,'Orange x gespiegelt');near(o.z,-b.z,EPS,'Orange z gespiegelt');
        near(Math.cos(o.yaw),-Math.cos(b.yaw),1e-9,'Orange Blick gedreht');near(Math.sin(o.yaw),-Math.sin(b.yaw),1e-9,'Orange Blick gedreht');
        assert.ok(b.z<0&&o.z>0,'Blau steht bei -z, Orange bei +z');
        near(Math.hypot(b.x,b.z),Math.hypot(o.x,o.z),EPS,'gleicher Abstand zum Ball');
        assert.ok(sdf(b.x,CARH,b.z)>=CARH-1e-9&&sdf(o.x,CARH,o.z)>=CARH-1e-9,'Platz liegt in der Arena');
        if(n===1)gesehen.add(key(b));
      }
    }
  }
  assert.equal(gesehen.size,5,'1v1: alle 5 Plätze kommen vor');
  /* Abstand zum Ball und Blickrichtung gegen die RL-Tabelle (x, y, Yaw) */
  RL.KICKOFF_BLUE.forEach(([x,y,yaw],i)=>{
    const q=KICK_BLUE[i];near(Math.hypot(q.x,q.z),Math.hypot(x,y)*UU,EPS,'Abstand zum Ball');
    /* Blick (sin yaw, cos yaw) in x,z = (cos RL-Yaw, sin RL-Yaw) in RL x,y */
    near(Math.sin(q.yaw),Math.cos(yaw*Math.PI/180),1e-9,'Yaw x');near(Math.cos(q.yaw),Math.sin(yaw*Math.PI/180),1e-9,'Yaw z');
    assert.ok(Math.hypot(q.x,q.z)>R+3,'Platz weit genug vom Ball');});
  /* Spieler beim Anstoß: Boost und Höhe */
  const k=kickoffSpots(1,rand);place(rene,k.blue[0].x,k.blue[0].z,k.blue[0].yaw);
  near(rene.boost,RL.BOOST_SPAWN,1e-12,'Start-Boost 33,33');near(rene.pos.y,CARH,EPS,'Spawn-Höhe');}

/* ---- Respawn nach Demo: 4 RL-Plätze, Boost wie RL ---- */
{assert.equal(RESPAWN_SPOTS_BLUE.length,4);
  const seenB=new Set(),seenO=new Set();
  for(let i=0;i<8;i++){
    rene.team=0;respawn(rene);seenB.add(rene.pos.x.toFixed(5)+','+rene.pos.z.toFixed(5));
    assert.ok(RESPAWN_SPOTS_BLUE.some(q=>Math.abs(q.x-rene.pos.x)<1e-9&&Math.abs(q.z-rene.pos.z)<1e-9),'Respawn Blau an RL-Platz');
    near(rene.boost,RL.BOOST_SPAWN,1e-12,'Respawn-Boost');
    julius.team=1;respawn(julius);seenO.add(julius.pos.x.toFixed(5)+','+julius.pos.z.toFixed(5));
    assert.ok(RESPAWN_SPOTS_ORANGE.some(q=>Math.abs(q.x-julius.pos.x)<1e-9&&Math.abs(q.z-julius.pos.z)<1e-9),'Respawn Orange an RL-Platz');}
  assert.equal(seenB.size,4);assert.equal(seenO.size,4);
  RL.RESPAWN_BLUE.forEach(([x,y],i)=>near(RESPAWN_SPOTS_BLUE[i].z,y*UU,EPS,'Respawn z'));
  RESPAWN_SPOTS_ORANGE.forEach((q,i)=>{near(q.x,-RESPAWN_SPOTS_BLUE[i].x,EPS,'Respawn Orange x');near(q.z,-RESPAWN_SPOTS_BLUE[i].z,EPS,'Respawn Orange z');});
  rene.team=0;julius.team=1;}

console.log('OK');
