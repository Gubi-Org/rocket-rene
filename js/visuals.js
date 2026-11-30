import {SUPER,MAXSPD,R} from './config/constants.js';
import {UP,V,clamp,rnd} from './util.js';
import {tq2,tv,tA,tB,tC,fwd,upOf} from './scratch.js';
import {G} from './state.js';
import {cars,rene,julius} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {ring} from './world.js';
import {tags} from './carmodel.js';
import {emitPart,updParts} from './fx.js';

/* ---------- Grafik pro Frame ---------- */
let clock=0;
export function visuals(dt){
  clock+=dt;
  for(const c of cars){const m=c.model,inp=c.input;
    const hide=c.dead>0||(G.state==='garage'&&c===julius);
    m.root.visible=!hide;if(hide){if(tags[c.team])tags[c.team].visible=false;continue;}
    if(G.state==='garage')c.q.setFromAxisAngle(UP,0);
    c.vq.slerp(c.q,1-Math.exp(-28*dt));
    m.root.position.copy(c.pos);m.root.quaternion.copy(c.vq);
    const sp=c.vel.length();
    c.spin+=(c.onSurf?c.fs:sp*.5)*dt/.55;
    for(const w of m.wheels){w.spin.rotation.x=c.spin;if(w.front)w.w.rotation.y=c.onSurf?-inp.steer*.42:0;}
    c.squash*=Math.exp(-8*dt);
    m.body.scale.set(1+c.squash*.15,1-c.squash*.35,1+c.squash*.1);
    m.body.rotation.z+=((c.onSurf?-inp.steer*Math.min(sp/MAXSPD,1)*.07:0)-m.body.rotation.z)*Math.min(1,dt*8);
    m.flame.visible=c.boosting;
    if(c.boosting){const s=rnd(.85,1.2);m.flame.scale.set(s,s,rnd(.8,1.3));}
    m.root.updateMatrixWorld(true);
    if(c.boosting){m.flame.getWorldPosition(tA);fwd(c,tB);for(let i=0;i<2;i++)emitPart(tA,tC.copy(tB).multiplyScalar(-rnd(6,11)).add(V(rnd(-1,1),rnd(-1,1),rnd(-1,1))),rnd(.25,.45),.9,.2,i?m.flameCol:0xffffff,.9,true,0,2);}
    if(sp>SUPER){m.flame.getWorldPosition(tA);emitPart(tA,V(),.35,.5,.1,0xffffff,.6,true);}
    const ex=m.extra;
    if(ex.ember){ex.ember.material.emissiveIntensity=1.2+Math.sin(clock*9)*.3+(c.boosting?1:0);
      if(Math.random()<(c.boosting?.9:.35)){ex.ember.getWorldPosition(tA);emitPart(tA,V(rnd(-.5,.5),rnd(1,2),rnd(-.5,.5)).addScaledVector(c.vel,.2),rnd(1,1.8),.5,2.6,0xbfc3ca,.45,false,.4,.8);}}
    if(ex.topFlame){const s=rnd(.85,1.2);ex.topFlame.scale.set(s,rnd(.8,1.35),s);}
    tA.copy(ball.pos).sub(c.pos).applyQuaternion(tq2.copy(c.q).invert());
    const look=G.state==='garage'?Math.sin(clock*.8)*.6:clamp(Math.atan2(tA.x,tA.z),-1,1);
    m.per.headG.rotation.y+=(look-m.per.headG.rotation.y)*Math.min(1,dt*6);
    c.shrug-=dt;c.shrugK+=((c.shrug>0?1:0)-c.shrugK)*Math.min(1,dt*10);
    const k=c.shrugK,wob=Math.sin(clock*14)*.18*k;
    m.per.arms.forEach((a,i)=>{const s=i?1:-1;a.rotation.x=-1.15*(1-k)-.3*k;a.rotation.z=s*(1.3*k+wob);});
    m.per.headG.rotation.z=Math.sin(clock*7)*.12*k;m.per.headG.position.y=1.48-.12*k;
    if(m.per.tip){c.smokeT-=dt;m.per.tip.material.color.setHSL(.05,1,.45+Math.sin(clock*3)*.1);
      if(c.smokeT<=0){c.smokeT=.09;m.per.tip.getWorldPosition(tA);emitPart(tA,V(rnd(-.3,.3),rnd(1,1.6),rnd(-.3,.3)),rnd(1.2,1.8),.25,1.5,0xcfd3da,.42,false,.3,.8);}}
    if(tags[c.team]){tags[c.team].visible=G.state==='menu'||(c!==rene&&G.state!=='garage');upOf(c,tB);tags[c.team].position.copy(c.pos).addScaledVector(tB,3.6);}
  }
  ball.mesh.position.copy(ball.pos);
  const hv=Math.hypot(ball.vel.x,ball.vel.z);if(hv>.1){tv.set(ball.vel.z,0,-ball.vel.x).normalize();ball.mesh.rotateOnWorldAxis(tv,hv/R*dt);}
  if(G.ballActive&&ball.vel.length()>36)emitPart(ball.pos,V(),.3,2,.2,0xbfe0ff,.35,true);
  ring.visible=G.ballActive&&G.state!=='garage';ring.position.set(ball.pos.x,.05,ball.pos.z);const rs=1+Math.min(ball.pos.y/14,1)*.6;ring.scale.set(rs,rs,1);ring.material.opacity=.4-Math.min(ball.pos.y/36,.25);
  for(const p of pads){if(p.t>0)p.t-=dt;p.orb.visible=p.t<=0;if(p.big){p.orb.position.y=1.5+Math.sin(clock*2+p.x)*.2;p.orb.rotation.y+=dt;}}
  updParts(dt);
}
