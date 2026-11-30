import {SUPER,A,B,H} from './config/constants.js';
import {V,rnd} from './util.js';
import {tv,tv3,tD,fwd} from './scratch.js';
import {sdf,normalAt} from './sdf.js';
import {G} from './state.js';
import {rene} from './car.js';
import {ball} from './ball.js';
import {camera} from './render.js';

/* ---------- Kamera ---------- */
const camPos=V(0,30,-110),camLook=V(),camFw=V(0,0,1),camUp=V(0,1,0);
export function camConfine(p){for(let i=0;i<3;i++){const s=sdf(p.x,p.y,p.z);if(s>=1.5)break;normalAt(p,tD);p.addScaledVector(tD,1.5-s);}}
export function updCam(dt){
  if(G.state==='menu'){G.menuT+=dt;camera.up.set(0,1,0);camera.position.set(Math.sin(G.menuT*.07)*A*1.33,H*1.18,Math.cos(G.menuT*.07)*B*1.34);camera.lookAt(ball.pos.x*.4,3.5,ball.pos.z*.4);camera.fov=58;camera.updateProjectionMatrix();G.camSnap=true;return;}
  if(G.state==='garage'){G.menuT+=dt;camera.up.set(0,1,0);const a=G.menuT*.35;camera.position.set(Math.sin(a)*8.5,3.6,Math.cos(a)*8.5);camera.lookAt(0,.7,0);camera.fov=50;camera.updateProjectionMatrix();G.camSnap=true;return;}
  const c=rene,p=c.dead>0?c.deathPos:c.pos;
  const wantUp=tv3.set(0,1,0);
  if(c.onSurf&&c.dead<=0){fwd(c,tv);if(c.n.y<.75)wantUp.copy(c.n);}
  else{tv.set(c.vel.x,0,c.vel.z);if(tv.length()>6)tv.normalize();else tv.copy(camFw);}
  camFw.lerp(tv,G.camSnap?1:1-Math.exp(-6*dt)).normalize();
  camUp.lerp(wantUp,G.camSnap?1:1-Math.exp(-4*dt)).normalize();
  const want=V(),look=V();
  if(G.ballCam&&G.ballActive){const d=V().subVectors(p,ball.pos);d.y*=.25;if(d.length()<.01)d.copy(camFw).negate();d.normalize();want.copy(p).addScaledVector(d,11.5).addScaledVector(camUp,4.6);look.copy(p).lerp(ball.pos,.55).addScaledVector(camUp,1);}
  else{want.copy(p).addScaledVector(camFw,-11.5).addScaledVector(camUp,4.6);look.copy(p).addScaledVector(camFw,6).addScaledVector(camUp,1.2);}
  camConfine(want);
  if(G.camSnap){camPos.copy(want);camLook.copy(look);G.camSnap=false;}
  else{camPos.lerp(want,1-Math.exp(-11*dt));camLook.lerp(look,1-Math.exp(-14*dt));}
  camera.position.copy(camPos);
  if(G.shakeA>.01){camera.position.x+=rnd(-1,1)*G.shakeA;camera.position.y+=rnd(-1,1)*G.shakeA;}
  G.shakeA*=Math.exp(-5*dt);
  camera.up.copy(camUp);camera.lookAt(camLook);
  const tf=80+(c.vel.length()>SUPER?7:0);camera.fov+=(tf-camera.fov)*(1-Math.exp(-4*dt));camera.updateProjectionMatrix();
}
