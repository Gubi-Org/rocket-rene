import {SUPER,MAXSPD} from './config/constants.js';
import {UP,V,clamp,rnd} from './util.js';
import {tq,tq2,tv,tA,tB,tC,fwd,upOf} from './scratch.js';
import {bodyPose} from './physics.js';
import {G} from './state.js';
import {cars,localCar} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {ring} from './world.js';
import {makeTag} from './carmodel.js';
import {emitPart,updParts} from './fx.js';
import {updEmote} from './emotes.js';
import {followShadow,scene} from './render.js';
import {driverById} from './config/drivers.js';

/* ---------- Grafik pro Frame ---------- */
let clock=0;
const TAGH=3.1; /* Namensschild über dem Auto: Fahrerkopf ragt bis ca. 2,2 über den Ursprung */
/* Namensschilder: eines pro Auto (c.tag), Text = Name des Platzes, Farbe = Teamfarbe. Neu bauen, wenn sich Autos oder Namen ändern (Spielstart, Menü) */
const TEAM_COL=['#5fb0ff','#ffa040'];
export function freeTag(c){const t=c.tag;if(!t)return;scene.remove(t);t.material.map.dispose();t.material.dispose();c.tag=null;}
export function refreshTags(list=cars){for(const c of list){freeTag(c);c.tag=makeTag(c.name||driverById(c.driver).name,TEAM_COL[c.team?1:0]);}}
export function visuals(dt){
  clock+=dt;
  const L=localCar();
  for(const c of cars){const m=c.model,inp=c.input;if(!m)continue;
    const hide=c.dead>0||G.state==='menu'||(G.state==='garage'&&c!==L); /* im Menü (Lobby) zeigt die Bühne die Figuren, nicht die Spiel-Autos */
    m.root.visible=!hide;if(hide){if(c.tag)c.tag.visible=false;continue;}
    if(G.state==='garage')c.q.setFromAxisAngle(UP,0);
    c.vq.slerp(c.q,1-Math.exp(-28*dt));
    bodyPose(c,tA,tq,c.vq);m.root.position.copy(tA);m.root.quaternion.copy(tq); /* gefederte Pose (Einfederung, Nick, Roll am Boden), Basis-Drehung geglättet */
    const sp=c.vel.length();
    c.spin+=(c.onSurf?c.fs:sp*.5)*dt/m.wheelR; /* Weg / Radradius */
    for(const w of m.wheels){w.spin.rotation.x=c.spin*(w.k||1);if(w.front)w.w.rotation.y=c.onSurf?-inp.steer*.42:0;}
    m.body.rotation.z+=((c.onSurf?-inp.steer*Math.min(sp/MAXSPD,1)*.07:0)-m.body.rotation.z)*Math.min(1,dt*8);
    m.flame.visible=c.boosting;
    if(c.boosting){const s=rnd(.85,1.2);m.flame.scale.set(s,s,rnd(.8,1.3));}
    const K=m.scale; /* Modellmaßstab: Partikel-Größe und -Tempo an die Autogröße anpassen */
    m.root.updateMatrixWorld(true);
    if(c.boosting){m.flame.getWorldPosition(tA);fwd(c,tB);for(let i=0;i<2;i++)emitPart(tA,tC.copy(tB).multiplyScalar(-rnd(6,11)*K).add(V(rnd(-1,1),rnd(-1,1),rnd(-1,1)).multiplyScalar(K)),rnd(.25,.45),.9*K,.2*K,i?m.flameCol:0xffffff,.9,true,0,2);}
    if(sp>SUPER){m.flame.getWorldPosition(tA);emitPart(tA,V(),.35,.5*K,.1*K,0xffffff,.6,true);}
    const ex=m.extra;
    if(ex.ember){ex.ember.material.emissiveIntensity=1.2+Math.sin(clock*9)*.3+(c.boosting?1:0);
      if(Math.random()<(c.boosting?.9:.35)){ex.ember.getWorldPosition(tA);emitPart(tA,V(rnd(-.5,.5),rnd(1,2),rnd(-.5,.5)).multiplyScalar(K).addScaledVector(c.vel,.2),rnd(1,1.8),.5*K,2.6*K,0xbfc3ca,.45,false,.4,.8);}}
    if(ex.topFlame){const s=rnd(.85,1.2);ex.topFlame.scale.set(s,rnd(.8,1.35),s);}
    tA.copy(ball.pos).sub(c.pos).applyQuaternion(tq2.copy(c.q).invert());
    const look=G.state==='garage'?Math.sin(clock*.8)*.6:clamp(Math.atan2(tA.x,tA.z),-1,1);
    m.per.lookY+=(look-m.per.lookY)*Math.min(1,dt*6);
    updEmote(c,m.per,dt,clock); /* Arme und Kopf, siehe emotes.js */
    if(m.per.tip){c.smokeT-=dt;m.per.tip.material.color.setHSL(.05,1,.45+Math.sin(clock*3)*.1);
      if(c.smokeT<=0){c.smokeT=.09;m.per.tip.getWorldPosition(tA);emitPart(tA,V(rnd(-.3,.3),rnd(1,1.6),rnd(-.3,.3)).multiplyScalar(K),rnd(1.2,1.8),.25*K,1.5*K,0xcfd3da,.42,false,.3,.8);}}
    if(m.per.jointTip){m.per.jointT=(m.per.jointT||0)-dt;m.per.jointTip.material.color.setHSL(.05,1,.45+Math.sin(clock*2.4)*.1); /* Joint: eigene, schwächere Rauchquelle */
      if(m.per.jointT<=0){m.per.jointT=.17;m.per.jointTip.getWorldPosition(tA);emitPart(tA,V(rnd(-.25,.25),rnd(.8,1.3),rnd(-.25,.25)).multiplyScalar(K),rnd(1.3,2),.22*K,1.4*K,0xe6e8ec,.3,false,.3,.8);}}
    if(c.tag){c.tag.visible=G.state!=='menu'&&c!==L&&G.state!=='garage'&&G.state!=='end';upOf(c,tB);c.tag.position.copy(c.pos).addScaledVector(tB,TAGH);}
  }
  if(G.state==='menu'||G.state==='garage')ball.mesh.visible=false; /* Lobby und Garage: kein Ball (resetKick macht ihn beim Anstoß wieder sichtbar) */
  ball.mesh.position.copy(ball.pos);
  ball.mesh.quaternion.copy(ball.q); // Drehung aus ball.angVel (in updateBall integriert), nicht mehr aus dem Tempo
  if(G.ballActive&&ball.vel.length()>36)emitPart(ball.pos,V(),.3,2,.2,0xbfe0ff,.35,true);
  ring.visible=G.ballActive&&G.state!=='garage'&&G.state!=='menu';ring.position.set(ball.pos.x,.05,ball.pos.z);const rs=1+Math.min(ball.pos.y/14,1)*.6;ring.scale.set(rs,rs,1);ring.material.opacity=.4-Math.min(ball.pos.y/36,.25);
  for(const p of pads){if(p.t>0)p.t-=dt;p.orb.visible=p.t<=0;if(p.big){p.orb.position.y=p.orb.userData.y0+Math.sin(clock*2+p.x)*.3;p.orb.rotation.y+=dt;}}
  /* Schattenkamera folgt dem Spielgeschehen (Arena ist groß): zwischen Spieler und Ball */
  if(G.state==='menu')followShadow(0,0);else followShadow(L.pos.x*.6+ball.pos.x*.4,L.pos.z*.6+ball.pos.z*.4);
  updParts(dt);
}
