import {A,B,H,RC,RT,GW,GH,GZC,GHZ} from './config/constants.js';

/* ---------- Abstandsfeld der Arena (positiv = frei) ---------- */
export function sdf(x,y,z){
  const qx=Math.abs(x)-(A-RC),qz=Math.abs(z)-(B-RC);
  const d2=Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-RC;
  const wx=d2+RT,wy=Math.abs(y-H/2)-H/2+RT;
  const a=-(Math.hypot(Math.max(wx,0),Math.max(wy,0))+Math.min(Math.max(wx,wy),0)-RT);
  const gx=Math.abs(x)-GW,gy=Math.abs(y-GH/2)-GH/2,gz=Math.abs(Math.abs(z)-GZC)-GHZ;
  const g=-(Math.hypot(Math.max(gx,0),Math.max(gy,0),Math.max(gz,0))+Math.min(Math.max(gx,gy,gz),0));
  return Math.max(a,g);
}
export function normalAt(p,out){const e=.04;out.set(sdf(p.x+e,p.y,p.z)-sdf(p.x-e,p.y,p.z),sdf(p.x,p.y+e,p.z)-sdf(p.x,p.y-e,p.z),sdf(p.x,p.y,p.z+e)-sdf(p.x,p.y,p.z-e));const l=out.length();return l>1e-6?out.divideScalar(l):out.set(0,1,0);}
