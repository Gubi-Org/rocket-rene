import {BOOSTSPD} from '../config/constants.js';
import {H,steerYawRate,curve} from '../config/handling.js';

/* ---------- Fahrregler ----------
   Nach VirxERLU (Unlicense, util/utils.py defaultThrottle/curvature, util/routines.py ground_shot) nach JavaScript übertragen und an unser Spiel angepasst:
   - speedCtl: Tempo-Regler mit Gas, Bremse und Boost (Boost nur, wenn Gas allein nicht reicht), Wunschtempo = Rest-Weg / Rest-Zeit, damit der Bot genau zur Ballzeit ankommt
   - aimPoint: Zielpunkt auf der Schusslinie (Verfolgungskurve), die Fahrt läuft aus der Kurve genau in Schussrichtung auf den Treffpunkt; maxTurnSpeed: größtes Tempo, das der Wendekreis noch erlaubt
   Einheiten: Spiel-Einheiten, Tempo in Einheiten/s; Kurswinkel psi = atan2(vorwärts.x, vorwärts.z) (wächst nach links). */
export const REACT=.04;                       // Reaktionszeit des Tempo-Reglers (s)
const COAST=H.BRAKE*H.COAST_FACTOR;           // Ausrollen ohne Gas
const BR_COAST=-(.45*H.BRAKE+.55*COAST),COAST_THR=-.5*COAST;
export const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
export const thrAcc=v=>H.ACCEL*curve(H.DRIVE,Math.abs(v));
/* Größte Gierrate (rad/s) bei Vorwärtstempo v (ohne Powerslide) und Wendekreis-Radius */
export const yawMax=v=>steerYawRate(Math.abs(v),0);
export const turnRad=v=>{const y=yawMax(v);return y>1e-4?Math.abs(v)/y:1e6;};

/* Größtes Tempo, bei dem der Wendekreis noch zum Zielpunkt reicht: Kreis durch den Zielpunkt, der die Fahrtrichtung berührt, hat den Radius d / (2 sin e) (e = Winkel zum Ziel, d = Abstand) */
export function maxTurnSpeed(d,e){
  const ae=Math.min(Math.abs(e),2.6);if(ae<.2)return BOOSTSPD;
  const rReq=d/(2*Math.sin(ae));
  let v=BOOSTSPD;while(v>8&&turnRad(v)>rReq*.92)v-=3;
  return v;
}

/* Tempo-Regler: Ergebnis in out.thr (-1..1) und out.boost. fs = Vorwärtstempo (mit Vorzeichen), ts = Wunschtempo (mit Vorzeichen), boostOk = Boost erlaubt, angOk = Auto zeigt etwa zum Ziel */
const O={thr:0,boost:false};
export function speedCtl(fs,ts,boostOk,angOk,out=O){
  out.thr=0;out.boost=false;
  let acc=(ts-fs)/REACT;
  const back=fs<0;if(back)acc=-acc;
  const ta=thrAcc(fs),tb=ta+.5*H.BOOST_GROUND;
  if(acc<=BR_COAST)out.thr=-1;
  else if(acc<COAST_THR)out.thr=0;
  else if(acc<=tb)out.thr=ta<=1e-6?1:Math.min(1,Math.max(.02,acc/ta));
  else{out.thr=1;if(ts-fs>0&&angOk&&boostOk)out.boost=true;}
  if(back)out.thr=-out.thr;
  return out;
}

/* Zielpunkt der Verfolgungskurve zum Treffpunkt P (px,pz) mit Schussrichtung h (hx,hz, Länge 1) aus Sicht des Autos (x,z):
   along = Abstand längs der Schusslinie bis P (positiv = Auto liegt davor), lat = Seitenabstand zur Linie; der Zielpunkt liegt auf der Linie, LA vor dem Fußpunkt des Autos,
   bei großem Seitenabstand mindestens sMin hinter P (erst an die Linie heranfahren, dann hineindrehen). */
const AIMO={x:0,z:0,along:0,lat:0,loop:false};
export function aimPoint(x,z,px,pz,hx,hz,v=0,out=AIMO){
  const dx=px-x,dz=pz-z,along=dx*hx+dz*hz,lat=dx*hz-dz*hx;
  const al=Math.abs(lat),Rq=Math.max(turnRad(Math.max(v,14))*1.15,12);
  out.along=along;out.lat=lat;out.loop=false;
  /* Auto liegt nicht hinter dem Treffpunkt (neben oder vor ihm): erst in weitem Bogen auf der eigenen Seite herumfahren, dann hinter dem Punkt auf die Schusslinie einschwenken */
  if(along<Rq*.5&&al<Rq*2.2&&(al>Math.max(along,0)*.9+4||along<-1.5)){
    const sg=lat<=0?1:-1,qx=px-hx*Rq*1.1,qz=pz-hz*Rq*1.1;   // lat<=0: Auto liegt auf der Seite n=(hz,-hx)
    out.x=qx+hz*sg*Rq*1.1;out.z=qz-hx*sg*Rq*1.1;out.loop=true;return out;
  }
  const LA=Math.min(Math.max(al*2.2,4),90),sMin=Math.min(al*1.1,40);
  let s=Math.max(sMin,along-LA);
  if(al<1.2&&along<LA)s=0; // schon nah an der Linie und am Treffpunkt: gerade drauf
  out.x=px-hx*s;out.z=pz-hz*s;return out;
}

/* Lenken auf einen Zielpunkt: Winkelfehler e (rad, positiv = Ziel links) und Gierrate w (rad/s, positiv = dreht nach links) -> Lenkausschlag (positiv = rechts, wie c.input.steer).
   Voller Ausschlag ab etwa 0,33 rad Fehler; die Gierrate dämpft das Überschwingen */
export const steerFromErr=(e,w=0)=>Math.max(-1,Math.min(1,-3*(e-.1*w)));
