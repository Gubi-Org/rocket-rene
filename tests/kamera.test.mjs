/* Kamera-Test ohne Browser: node tests/kamera.test.mjs
   Prüft die Rechnung aus js/config/camera.js (FOV-Umrechnung, Sollposition, Blickwinkel, Ball-Cam); Werte aus CAM und UU berechnet. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {UU} from '../js/config/constants.js';
import {CAM,CAM_DEFAULT,setCam,camTarget,vfovFromHfov,camPosRate,camTempo,camTransDur,camTransRate,camFollow,camBallAngRate} from '../js/config/camera.js';
import {V} from '../js/util.js';
const near=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} statt ${b}`);
const D=Math.PI/180;

/* Standardwerte */
assert.deepEqual([CAM.fov,CAM.distance,CAM.height,CAM.angle,CAM.stiffness,CAM.swivel,CAM.ballCam],[110,270,100,-3,.45,4.7,true]);
assert.equal(CAM.superFovBoost,0);

/* FOV: horizontal 110 bei 16:9 -> vertikal 2*atan(tan(55°)/(16/9)) */
const v169=2*Math.atan(Math.tan(55*D)/(16/9))/D;
near(vfovFromHfov(110,16/9),v169,1e-9,'vfov 16:9');near(v169,77.6,.2,'ca. 77,6°');
/* Gegenprobe über die Three.js-Kamera: horizontale Halbweite am Bildrand */
const cam=new THREE.PerspectiveCamera(80,16/9,.2,1800);cam.fov=vfovFromHfov(CAM.fov,cam.aspect);cam.updateProjectionMatrix();
const th=Math.tan(cam.fov*D/2)*cam.aspect;near(Math.atan(th)/D*2,110,1e-6,'horizontal wieder 110°');
assert.ok(vfovFromHfov(110,.5)<=100,'Hochformat begrenzt');assert.ok(vfovFromHfov(110,1)<=100);

/* Auto-Cam bei ruhendem Auto: Abstand/Höhe/Winkel */
const p=V(10,.5,-20),fw=V(0,0,1),up=V(0,1,0),want=V(),look=V();
camTarget(p,fw,up,0,null,want,look);
near(want.z-p.z,-CAM.distance*UU,1e-9,'Abstand hinter dem Auto');near(want.y-p.y,CAM.height*UU,1e-9,'Höhe');near(want.x-p.x,0,1e-9,'seitlich');
const dir=V().subVectors(look,want).normalize();
near(Math.asin(dir.y)/D,CAM.angle,1e-9,'Neigung -3°');near(dir.z,Math.cos(CAM.angle*D),1e-9,'vorwärts');
/* Einschwingen wie in updCam (Lerp mit camPosRate) landet exakt dort */
const pos=V(50,20,50);for(let i=0;i<600;i++){camTarget(p,fw,up,0,null,want,look);pos.lerp(want,1-Math.exp(-camPosRate()/60));}
near(pos.distanceTo(want),0,1e-6,'eingeschwungen');

/* Steifheit: bei Tempo fällt die Kamera zurück, 1 = starr */
const top=2300*UU,w2=V();
camTarget(p,fw,up,top,null,w2,look);near(p.z-w2.z,(270+.55*110)*UU,1e-9,'zurückgefallen bei 0,45');
setCam({stiffness:1});camTarget(p,fw,up,top,null,w2,look);near(p.z-w2.z,270*UU,1e-9,'starr');
setCam({stiffness:0});camTarget(p,fw,up,top,null,w2,look);near(p.z-w2.z,380*UU,1e-9,'locker');
setCam({stiffness:CAM_DEFAULT.stiffness});

/* Ball-Cam: Kamera (waagerecht) auf der Linie Ball->Auto, hinter dem Auto; Blickpunkt zwischen Auto und Ball */
const ball=V(40,3,80),pc=V(0,.5,0),wb=V(),lb=V();
camTarget(pc,fw,up,0,ball,wb,lb);
const ax=V(ball.x-pc.x,0,ball.z-pc.z).normalize();
near(V(wb.x-pc.x,0,wb.z-pc.z).length(),CAM.distance*UU,1e-6,'Ball-Cam Abstand');
near(V(wb.x-pc.x,0,wb.z-pc.z).normalize().dot(ax),-1,1e-9,'hinter dem Auto, auf der Linie');
near(wb.y-pc.y,CAM.height*UU,1e-9,'Höhe');
assert.ok(lb.z>pc.z&&lb.z<ball.z&&lb.x>pc.x&&lb.x<ball.x,'Blickpunkt zwischen Auto und Ball');

/* Übergangstempo: Standard 1,2, begrenzt auf 1..2, Dauer 0,35 s bei 1,0 und halb so lang bei 2,0 */
assert.equal(CAM.transition,1.2);
setCam({transition:1});near(camTransDur(),.35,1e-9,'Dauer bei 1,0');
setCam({transition:2});near(camTransDur(),.175,1e-9,'Dauer bei 2,0');
setCam({transition:5});assert.equal(camTempo(),2);setCam({transition:.2});assert.equal(camTempo(),1);setCam({transition:NaN});assert.equal(camTempo(),CAM_DEFAULT.transition);
setCam({transition:CAM_DEFAULT.transition});

/* Ball-Cam-Wechsel im Bogen: Auto-Cam hinten -> Ball hinter dem Auto (180° Schwenk). Abstand bleibt nahe am Sollwert, Dauer sinkt mit dem Tempo */
function swing(tempo){
  setCam({transition:tempo});
  const pc=V(0,.5,0),f=V(0,0,1),u=V(0,1,0),w=V(),l=V(),pos=V();
  camTarget(pc,f,u,0,null,pos,l);                       // Start: Auto-Cam
  const b=V(0,.5,-60);                                  // Ball hinter dem Auto: Ziel liegt auf der Gegenseite
  let t=0,minD=1e9,maxD=0;const dt=1/120;
  for(;t<2;t+=dt){
    camTarget(pc,f,u,0,b,w,l);camFollow(pos,pc,w,u,dt,camTransRate(),camTransRate());
    const d=Math.hypot(pos.x-pc.x,pos.z-pc.z);minD=Math.min(minD,d);maxD=Math.max(maxD,d);
    if(pos.distanceTo(w)<.05*CAM.distance*UU)break;
  }
  const d0=CAM.distance*UU;assert.ok(minD>=d0*.85&&maxD<=d0*1.15,`Abstand im Bogen ${minD/d0}..${maxD/d0}`);
  return t;
}
const t1=swing(1),t2=swing(2);
assert.ok(t2<t1,`bei 2,0 schneller (${t2} < ${t1})`);assert.ok(t1<.45,'bei 1,0 unter 0,45 s: '+t1);
setCam({transition:CAM_DEFAULT.transition});
/* Ball-Cam im Fahren: höheres Tempo = höhere Winkelrate; Auto-Cam-Folgeweichheit unberührt */
setCam({transition:1});const r1=camBallAngRate();setCam({transition:2});assert.ok(camBallAngRate()>r1);
setCam({transition:CAM_DEFAULT.transition});assert.ok(camBallAngRate()>camPosRate(),'Ball-Cam schneller als Folge');near(camPosRate(),5+20*CAM.stiffness,1e-9,'camPosRate unverändert');
/* Ziel genau über dem Auto: kein NaN, geradliniger Rückfall */
{const pc=V(0,.5,0),u=V(0,1,0),pos=V(0,3,0),w=V(5,3,0);camFollow(pos,pc,w,u,1/60,10,10);assert.ok(Number.isFinite(pos.x+pos.y+pos.z));}
console.log('kamera.test: ok');
