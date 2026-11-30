import {OX,OZ,OD,RC,H,RT,GW,GH,GZC,GHZ} from './config/constants.js';

/* Abstand eines Punkts zur Strecke (ax,az)-(bx,bz) */
function segDist(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(px-ax-dx*t,pz-az-dz*t);
}
/* Vorzeichenbehafteter 2D-Abstand zum Achteck (Box mit 45°-Eckschrägen), das um RC verkleinert ist (negativ innen, euklidisch).
   Wegen der Symmetrie reicht der erste Quadrant: Seiten x=OX und z=OZ, Schräge x+z=OD. */
const V1X=OX,V1Z=OD-OX,V2X=OD-OZ,V2Z=OZ;
function octDist(x,z){
  const a=Math.abs(x),b=Math.abs(z),m=Math.max(a-OX,b-OZ,(a+b-OD)*Math.SQRT1_2);
  if(m<=0)return m;
  return Math.min(segDist(a,b,OX,0,V1X,V1Z),segDist(a,b,V1X,V1Z,V2X,V2Z),segDist(a,b,V2X,V2Z,0,OZ));
}

/* ---------- Abstandsfeld der Arena (positiv = frei) ---------- */
export function sdf(x,y,z){
  const d2=octDist(x,z)-RC; // Abstand zum abgerundeten Achteck (Grundriss)
  const wx=d2+RT,wy=Math.abs(y-H/2)-H/2+RT;
  const a=-(Math.hypot(Math.max(wx,0),Math.max(wy,0))+Math.min(Math.max(wx,wy),0)-RT);
  const gx=Math.abs(x)-GW,gy=Math.abs(y-GH/2)-GH/2,gz=Math.abs(Math.abs(z)-GZC)-GHZ;
  const g=-(Math.hypot(Math.max(gx,0),Math.max(gy,0),Math.max(gz,0))+Math.min(Math.max(gx,gy,gz),0));
  return Math.max(a,g);
}
export function normalAt(p,out){const e=.04;out.set(sdf(p.x+e,p.y,p.z)-sdf(p.x-e,p.y,p.z),sdf(p.x,p.y+e,p.z)-sdf(p.x,p.y-e,p.z),sdf(p.x,p.y,p.z+e)-sdf(p.x,p.y,p.z-e));const l=out.length();return l>1e-6?out.divideScalar(l):out.set(0,1,0);}
