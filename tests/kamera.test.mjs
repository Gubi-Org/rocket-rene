/* Kamera-Test ohne Browser: node tests/kamera.test.mjs
   Prüft die Rechnung aus js/config/camera.js (FOV-Umrechnung, Sollposition, Blickwinkel, Ball-Cam); Werte aus CAM und UU berechnet. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {UU} from '../js/config/constants.js';
import {CAM,CAM_DEFAULT,setCam,camTarget,vfovFromHfov,camPosRate} from '../js/config/camera.js';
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
console.log('kamera.test: ok');
