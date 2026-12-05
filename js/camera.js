import {A,B,H,SUPER,UU} from './config/constants.js';
import {CAM,camTarget,camPosRate,camLookRate,vfovFromHfov,camFlatFwd,camFollow,camTransDur,camTransRate,camBallAngRate,camBallLookRate} from './config/camera.js';
import {V,rnd} from './util.js';
import {tv,tv3,tD,fwd} from './scratch.js';
import {sdf,normalAt} from './sdf.js';
import {G} from './state.js';
import {localCar} from './car.js';
import {ball} from './ball.js';
import {camera} from './render.js';
import {readLookStick} from './gamepad.js';
import {getSetting} from './settings.js';
import {lookStep,applyLook,LOOK_ACTIVE} from './camlook.js';
import {stageFrame,stageOff} from './lobby/stage.js';
import {RP,shot,makeShot} from './replay.js';

/* ---------- Kamera ---------- Werte und Rechnung: config/camera.js (CAM, zur Laufzeit änderbar) */
const look3={yaw:0,pitch:0},stk={x:0,y:0};
let transT=0,lastBall=null;                     // Restzeit des Ball-Cam-Wechsels (Bogenschwenk), letzter Ball-Cam-Zustand
const BALL_NEAR=600*UU;                           // Ball näher als das (waagerecht) am Auto: Schwenk wird gedämpft, kein Zittern über dem Auto
const camPos=V(0,30,-110),camLook=V(),camFw=V(0,0,1),camPrevFw=V(0,0,1),camUp=V(0,1,0),want=V(),look=V();
export function camConfine(p){for(let i=0;i<3;i++){const s=sdf(p.x,p.y,p.z);if(s>=1.5)break;normalAt(p,tD);p.addScaledVector(tD,1.5-s);}}
/* Tor-Wiederholung: eigene Kameraführung (replay.js shot): harte Schnitte zwischen den Einstellungen, innerhalb einer Einstellung ruhig nachgeführt */
const rcShot=makeShot(),rcPos=V(),rcLook=V(),rcWant=V();let rcMode=-1,wasRP=false;
function replayCam(dt){
  shot(rcShot);
  const s=rcShot,cut=s.mode!==rcMode;rcMode=s.mode;
  rcWant.set(s.px,s.py,s.pz);if(s.mode<2)camConfine(rcWant);
  if(cut){rcPos.copy(rcWant);rcLook.set(s.lx,s.ly,s.lz);}
  else{
    if(s.smooth>0)rcPos.lerp(rcWant,1-Math.exp(-s.smooth*dt));else rcPos.copy(rcWant);
    rcLook.lerp(tv.set(s.lx,s.ly,s.lz),1-Math.exp(-9*dt));
  }
  camera.position.copy(rcPos);camUp.set(0,1,0);camera.up.copy(camUp);camera.lookAt(rcLook);
  G.shakeA=0;
  const tf=vfovFromHfov(s.fov,camera.aspect);
  camera.fov+=(tf-camera.fov)*(cut?1:1-Math.exp(-6*dt));camera.updateProjectionMatrix();
}
export function updCam(dt){
  /* Menü = Lobby: Kamera und Figuren steuert die Lobby-Bühne (lobby/stage.js); in jedem anderen Zustand wird ihr Bildausschnitt zurückgesetzt */
  if(G.state!=='menu')stageOff();
  if(G.state==='menu'){G.menuT+=dt;stageFrame(dt);G.camSnap=true;return;}
  /* Garage: Drehbühne um das Auto (Octane-Größe, Ursprung ca. 0,5 Einheiten über dem Boden) */
  if(G.state==='garage'){G.menuT+=dt;camera.up.set(0,1,0);const a=G.menuT*.35;camera.position.set(Math.sin(a)*6.8,2.9,Math.cos(a)*6.8);camera.lookAt(0,.56,0);camera.fov=50;camera.updateProjectionMatrix();G.camSnap=true;return;}
  if(RP.on){replayCam(dt);wasRP=true;return;}
  if(wasRP){wasRP=false;rcMode=-1;G.camSnap=true;}
  const c=localCar(),p=c.dead>0?c.deathPos:c.pos;
  const wantUp=tv3.set(0,1,0);
  const follow=CAM.followWall; // an: Kamera-Oben folgt der Fläche; aus: Kamera-Oben bleibt Welt-oben, Blickrichtung waagerecht
  if(c.onSurf&&c.dead<=0){fwd(c,tv);if(follow){if(c.n.y<.75)wantUp.copy(c.n);}else camFlatFwd(tv,camFw,tv);}
  else{tv.set(c.vel.x,0,c.vel.z);if(tv.length()>6)tv.normalize();else tv.copy(camFw);}
  camPrevFw.copy(camFw);
  camFw.lerp(tv,G.camSnap?1:1-Math.exp(-6*dt));
  if(!follow)camFw.y=0;
  if(camFw.lengthSq()<1e-6)camFw.copy(camPrevFw);
  camFw.normalize();
  camUp.lerp(wantUp,G.camSnap?1:1-Math.exp(-4*dt)).normalize();
  /* Umsehen: rechter Stick, rein lokal (liest direkt aus gamepad.js, nie über c.input). Ball-Cam pausiert solange man umschaut (Näherung nach RL). */
  readLookStick((getSetting('deadzone')??10)/100,undefined,stk);
  lookStep(look3,stk.x,stk.y,dt,CAM.swivel);
  const looking=Math.hypot(stk.x,stk.y)>LOOK_ACTIVE||Math.abs(look3.yaw)>.02||Math.abs(look3.pitch)>.02;
  const ballOn=G.ballCam&&G.ballActive&&!looking;
  const ballSw=G.ballCam&&G.ballActive;                // Wechsel zählt nur die Taste, nicht das Umsehen
  if(lastBall!==null&&ballSw!==lastBall&&!G.camSnap)transT=camTransDur();
  lastBall=ballSw;transT=Math.max(0,transT-dt);
  camTarget(p,camFw,camUp,c.dead>0?0:c.vel.length(),ballOn?ball.pos:null,want,look);
  if(Math.abs(look3.yaw)>1e-4||Math.abs(look3.pitch)>1e-4){applyLook(want,p,camUp,look3);applyLook(look,p,camUp,look3);want.addScaledVector(camUp,look3.pitch*CAM.distance*UU*.5);}
  camConfine(want);
  if(G.camSnap){camPos.copy(want);camLook.copy(look);G.camSnap=false;}
  else{
    /* Bogen um das Auto statt geradlinig: Winkelrate je nach Zustand (Wechsel > Ball-Cam > normal), Abstand/Höhe mit der Folgeweichheit */
    let pr=camPosRate(),ar=pr,lr=camLookRate();
    if(ballOn){
      ar=camBallAngRate();lr=camBallLookRate();
      tv.subVectors(ball.pos,p);tv.addScaledVector(camUp,-tv.dot(camUp));
      ar*=Math.min(1,Math.max(.15,tv.length()/BALL_NEAR));   // Ball fast über dem Auto: kaum Schwenk
    }
    if(transT>0){const t=camTransRate();ar=Math.max(ar,t);pr=Math.max(pr,t);lr=Math.max(lr,t);}
    camFollow(camPos,p,want,camUp,dt,pr,ar);camLook.lerp(look,1-Math.exp(-lr*dt));
    camConfine(camPos);
  }
  camera.position.copy(camPos);
  if(G.shakeA>.01){camera.position.x+=rnd(-1,1)*G.shakeA;camera.position.y+=rnd(-1,1)*G.shakeA;}
  G.shakeA*=Math.exp(-5*dt);
  camera.up.copy(camUp);camera.lookAt(camLook);
  /* FOV: Config ist horizontal, Three.js vertikal; Supersonic-Aufweitung nur über CAM.superFovBoost (Standard 0) */
  const tf=vfovFromHfov(CAM.fov+(CAM.superFovBoost&&c.vel.length()>SUPER?CAM.superFovBoost:0),camera.aspect);
  camera.fov+=(tf-camera.fov)*(G.camSnap?1:1-Math.exp(-8*dt));camera.updateProjectionMatrix();
}
