import {OX,OZ,OD,RC,H,RT,B,GW,GH,GZ0,GZ1,GRR,GRL} from './config/constants.js';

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

/* Rundungsradius des Tor-Innenraums im Abstand w=|z| von der Mitte: 0 bis zur Torlinie (z=B), dann smoothstep auf GRR über die Länge GRL */
export function goalR(w){const t=Math.max(0,Math.min(1,(w-B)/GRL));return GRR*t*t*(3-2*t);}

/* ---------- Abstandsfeld der Arena (positiv = frei) ---------- */
export function sdf(x,y,z){
  const d2=octDist(x,z)-RC; // Abstand zum abgerundeten Achteck (Grundriss)
  const wx=d2+RT,wy=Math.abs(y-H/2)-H/2+RT;
  const a=-(Math.hypot(Math.max(wx,0),Math.max(wy,0))+Math.min(Math.max(wx,wy),0)-RT);
  /* Tor-Innenraum: abgerundete Box (innen exakter Abstand). Radius goalR(|z|): 0 an der Torlinie, wächst weich auf GRR; vorn endet die Box bei GZ0 (dort ist die Arena frei) */
  const w=Math.abs(z),r=goalR(w);
  const gx=Math.abs(x)-(GW-r),gy=Math.abs(y-GH/2)-(GH/2-r),gz=Math.max(GZ0-w,w-(GZ1-r));
  const g=-(Math.hypot(Math.max(gx,0),Math.max(gy,0),Math.max(gz,0))+Math.min(Math.max(gx,gy,gz),0)-r);
  return Math.max(a,g);
}
export function normalAt(p,out){const e=.04;out.set(sdf(p.x+e,p.y,p.z)-sdf(p.x-e,p.y,p.z),sdf(p.x,p.y+e,p.z)-sdf(p.x,p.y-e,p.z),sdf(p.x,p.y,p.z+e)-sdf(p.x,p.y,p.z-e));const l=out.length();return l>1e-6?out.divideScalar(l):out.set(0,1,0);}

/* Netz des Tors (Mesh-Daten ohne THREE, damit tests/tor.test.mjs die Punkte gegen sdf() prüfen kann). Fläche = Rand des Tor-Innenraums für das Tor bei +z
   (für -z: z spiegeln). Ringe (x,y) aus 4 Viertelkreisen (Radius goalR) werden von der Torlinie bis zur Rückwand gestapelt, zuletzt der Bogen zur Rückwand.
   Rückgabe: pos [x,y,w] mit w=|z|, uv, floor (Indizes Boden samt unterer Rundung), net (Seiten, Decke, Rückwand). k = Segmente je Viertelkreis. */
export function goalShell(k=6,cell=10.4){
  const rows=[],NT=12,NB=8,wFlat=GZ1-GRR;
  for(let i=0;i<=NT;i++){const w=B+GRL*i/NT;rows.push({w,r:goalR(w),s:1,v:w-B});}
  rows.push({w:wFlat,r:GRR,s:1,v:wFlat-B});
  for(let j=1;j<=NB;j++){const f=j/NB*Math.PI/2;rows.push({w:wFlat+GRR*Math.sin(f),r:GRR,s:Math.cos(f),v:wFlat-B+GRR*f});}
  const N=4*(k+1),pos=[],uv=[],floor=[],net=[];
  for(const row of rows){
    const pts=[];
    for(let c=0;c<4;c++){
      const cx=(c===0||c===3?1:-1)*(GW-row.r),cy=c<2?GH-row.r:row.r;
      for(let i=0;i<=k;i++){const a=(c+i/k)*Math.PI/2;pts.push([cx+row.r*row.s*Math.cos(a),cy+row.r*row.s*Math.sin(a)]);}
    }
    pts.push(pts[0]);let u=0;
    pts.forEach((q,i)=>{if(i)u+=Math.hypot(q[0]-pts[i-1][0],q[1]-pts[i-1][1]);pos.push(q[0],q[1],row.w);uv.push(u/cell,row.v/cell);});
  }
  const R1=N+1;
  for(let m=0;m<rows.length-1;m++)for(let i=0;i<N;i++){
    const a=m*R1+i,b=a+1,c=a+R1+1,d=a+R1;
    (i>=2*(k+1)&&i<4*(k+1)-1?floor:net).push(a,b,c,a,c,d);}
  /* Rückwand: der letzte Ring ist auf die 4 Eckpunkte zusammengezogen */
  const L=(rows.length-1)*R1,c0=L,c1=L+(k+1),c2=L+2*(k+1),c3=L+3*(k+1);
  net.push(c0,c1,c2,c0,c2,c3);
  return {pos,uv,floor,net};
}
