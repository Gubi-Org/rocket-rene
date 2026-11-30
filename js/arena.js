import * as THREE from '../vendor/three/three.module.js';
import {A,B,H,RC,RT,GW,GH,GZ0,GZ1,GM,UU,OX,OZ,OD} from './config/constants.js';
import {V,rnd} from './util.js';
import {goalShell} from './sdf.js';
import {scene,cv,dotTex} from './render.js';

/* Umfangspfad der Arena: das um RC verkleinerte Achteck (sdf.js) um 'rad' aufgeweitet. rad=RC gibt die Wandlinie, kleinere Werte liegen weiter innen.
   Punkte [x,z,nx,nz] gegen den Uhrzeigersinn (von +x nach +z), n = Normale nach außen. Gleiche Form wie sdf(): 8 Ecken-Bögen zu je 45° und 8 Geraden. */
function outline(rad,step){
  const v1z=OD-OX,v2x=OD-OZ,pts=[];
  const ctr=[[OX,v1z],[v2x,OZ],[-v2x,OZ],[-OX,v1z],[-OX,-v1z],[-v2x,-OZ],[v2x,-OZ],[OX,-v1z]];
  const an=Math.PI/4,k=Math.max(4,Math.ceil(rad*an/step));
  for(let c=0;c<8;c++){
    const [cx,cz]=ctr[c],[nx2,nz2]=ctr[(c+1)%8];
    for(let i=0;i<k;i++){const a=(c+i/k)*an;pts.push([cx+rad*Math.cos(a),cz+rad*Math.sin(a),Math.cos(a),Math.sin(a)]);}
    const a=(c+1)*an,nx=Math.cos(a),nz=Math.sin(a),x1=cx+rad*nx,z1=cz+rad*nz,x2=nx2+rad*nx,z2=nz2+rad*nz;
    const n=Math.max(1,Math.round(Math.hypot(x2-x1,z2-z1)/step));
    const cuts=Math.abs(nz)>.99?[GW,-GW]:[]; // an der Rückwand genau bei den Pfosten teilen (saubere Tor-Aussparung)
    const ts=[];for(let i=0;i<n;i++)ts.push(i/n);
    for(const gx of cuts){const t=(gx-x1)/(x2-x1);if(t>0&&t<1)ts.push(t);}
    ts.sort((p,q)=>p-q);
    for(const t of ts)pts.push([x1+(x2-x1)*t,z1+(z2-z1)*t,nx,nz]);
  }
  return pts;
}

/* ---------- Arena bauen ---------- */
export function buildArena(){
  const FW=1536,FH=Math.round(FW*B/A);
  const fieldTex=cv(FW,FH,(g,w,h)=>{
    for(let i=0;i<22;i++){g.fillStyle=i%2?'#2c7a34':'#348a3b';g.fillRect(0,i*h/22,w,h/22+1);}
    const gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'rgba(40,140,255,.26)');gr.addColorStop(.42,'rgba(40,140,255,0)');gr.addColorStop(.58,'rgba(255,130,20,0)');gr.addColorStop(1,'rgba(255,130,20,.26)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    /* Markierungen in uu (Näherung, grob an RL angelehnt), s = Pixel pro Spiel-Einheit */
    const s=w/(2*A),u=UU*s;g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=8;
    g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
    g.beginPath();g.arc(w/2,h/2,1000*u,0,7);g.stroke();
    g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(w/2,h/2,55*u,0,7);g.fill();
    for(const top of[true,false]){const y0=RT*s;
      g.strokeRect(w/2-(GW/UU+700)*u,top?y0:h-y0-1500*u,(GW/UU+700)*2*u,1500*u);
      g.strokeRect(w/2-(GW/UU+250)*u,top?y0:h-y0-600*u,(GW/UU+250)*2*u,600*u);}
  });
  // flacher Boden (Rampenbeginn ausgespart)
  const shape=new THREE.Shape();
  shape.setFromPoints(outline(RC-RT,2).map(q=>new THREE.Vector2(q[0],-q[1])));
  const fg=new THREE.ShapeGeometry(shape);const pa=fg.attributes.position,uv=fg.attributes.uv;
  for(let i=0;i<pa.count;i++)uv.setXY(i,(pa.getX(i)+A)/(2*A),(pa.getY(i)+B)/(2*B));
  const floor=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({map:fieldTex,roughness:.85,side:THREE.DoubleSide}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(2200,2200),new THREE.MeshStandardMaterial({color:0x0c1610,roughness:1}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.05;scene.add(ground);
  // Rampen + Wände + Decke als Profil, das um den Rand gezogen wird
  const per=outline(RC,2.5);per.push(per[0]);
  const prof=[];
  for(let i=0;i<=12;i++){const t=i/12*Math.PI/2;prof.push([RT-RT*Math.sin(t),RT-RT*Math.cos(t),0]);}
  const ys=[];for(let y=RT+4;y<H-RT-1;y+=4)ys.push(y);ys.push(H-RT);if(GH>RT&&GH<H-RT)ys.push(GH);ys.sort((p,q)=>p-q);
  for(const y of ys)prof.push([0,y,1]);
  for(let i=1;i<=10;i++){const t=i/10*Math.PI/2;prof.push([RT-RT*Math.cos(t),H-RT+RT*Math.sin(t),2]);}
  const pos=[],uvs=[],nP=per.length,nJ=prof.length;
  let du=0;
  for(let i=0;i<nP;i++){if(i)du+=Math.hypot(per[i][0]-per[i-1][0],per[i][1]-per[i-1][1]);let dv=0;
    for(let j=0;j<nJ;j++){if(j)dv+=Math.hypot(prof[j][0]-prof[j-1][0],prof[j][1]-prof[j-1][1]);const [bx,bz2,nx,nz]=per[i],[u,y]=prof[j];pos.push(bx-nx*u,y,bz2-nz*u);uvs.push(du/14,dv/14);}}
  const idx=[[],[],[]];
  for(let i=0;i<nP-1;i++)for(let j=0;j<nJ-1;j++){
    const a=i*nJ+j,b=(i+1)*nJ+j,c=(i+1)*nJ+j+1,d=i*nJ+j+1;
    const cx=(pos[a*3]+pos[c*3])/2,cy=(pos[a*3+1]+pos[c*3+1])/2,cz=(pos[a*3+2]+pos[c*3+2])/2;
    if(Math.abs(cx)<GW&&cy<GH&&Math.abs(cz)>GZ0)continue; // Tor-Aussparung
    idx[prof[j+1][2]].push(a,b,c,a,c,d);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  const all=[...idx[0],...idx[1],...idx[2]];geo.setIndex(all);geo.addGroup(0,idx[0].length,0);geo.addGroup(idx[0].length,idx[1].length,1);geo.addGroup(idx[0].length+idx[1].length,idx[2].length,2);geo.computeVertexNormals();
  const hexTex=cv(256,222,(g,w,h)=>{g.fillStyle='rgba(150,200,255,.07)';g.fillRect(0,0,w,h);g.strokeStyle='rgba(170,215,255,.45)';g.lineWidth=2.5;const r=37,q=Math.sqrt(3);
    for(let row=-1;row<4;row++)for(let col=-1;col<5;col++){const x=col*r*3+(row%2?r*1.5:0),y=row*r*q/2*1.2;g.beginPath();for(let k=0;k<=6;k++){const a=Math.PI/3*k;g.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));}g.stroke();}});
  hexTex.wrapS=hexTex.wrapT=THREE.RepeatWrapping;
  const turf=new THREE.MeshStandardMaterial({color:0x2c7434,roughness:.9,side:THREE.DoubleSide});
  const glass=new THREE.MeshStandardMaterial({map:hexTex,color:0xbfe0ff,transparent:true,side:THREE.DoubleSide,depthWrite:false,roughness:.15,metalness:.2});
  const ceil=new THREE.MeshBasicMaterial({color:0x9fd2ff,transparent:true,opacity:.04,side:THREE.DoubleSide,depthWrite:false});
  const shell=new THREE.Mesh(geo,[turf,glass,ceil]);shell.receiveShadow=true;scene.add(shell);
  // Leuchtlinien
  const lp=[];const line=(u,y)=>{for(let i=0;i<nP-1;i++){const [x1,z1,n1x,n1z]=per[i],[x2,z2,n2x,n2z]=per[i+1];const ax1=x1-n1x*u,az1=z1-n1z*u,ax2=x2-n2x*u,az2=z2-n2z*u;if(y<GH&&Math.abs((ax1+ax2)/2)<GW&&Math.abs((az1+az2)/2)>GZ0)continue;lp.push(V(ax1,y,az1),V(ax2,y,az2));}};
  line(RT,.05);line(0,RT);line(0,H-RT);
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp),new THREE.LineBasicMaterial({color:0x9fd2ff,transparent:true,opacity:.6})));
  // Tore
  const netTex=cv(256,256,(g,w,h)=>{g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=3;for(let i=0;i<=8;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32,h);g.stroke();g.beginPath();g.moveTo(0,i*32);g.lineTo(w,i*32);g.stroke();}});
  netTex.wrapS=netTex.wrapT=THREE.RepeatWrapping; // Kachel = 8 Maschen, uv kommt aus goalShell (Masche ca. 1,3 Einheiten)
  const shellData=goalShell(6);
  for(const [sz,col] of [[-1,0x1f86ff],[1,0xff8a1a]]){
    const pm=new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.7,roughness:.4});
    const nm=new THREE.MeshBasicMaterial({map:netTex,color:col,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    const add=(g2,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(g2,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=m===pm;scene.add(o);return o;};
    for(const s of[-1,1])add(new THREE.CylinderGeometry(.8,.8,GH,12),pm,s*GW,GH/2,sz*B);
    add(new THREE.CylinderGeometry(.8,.8,2*GW+1.6,12),pm,0,GH,sz*B,0,0,Math.PI/2);
    /* Innenraum: gerundete Fläche passend zur sdf (goalShell). Boden samt unterer Rundung in Teamfarbe, Seiten/Decke/Rückwand als Netz */
    const gp=[];for(let i=0;i<shellData.pos.length;i+=3)gp.push(shellData.pos[i],shellData.pos[i+1],sz*shellData.pos[i+2]);
    const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(shellData.uv,2));
    gg.setIndex([...shellData.floor,...shellData.net]);gg.addGroup(0,shellData.floor.length,0);gg.addGroup(shellData.floor.length,shellData.net.length,1);gg.computeVertexNormals();
    /* Orange: in three r128 sind Hex-Werte linear und ACES hellt Orange zu Sand auf, daher dunkleres, gesättigteres Orange */
    const fm=new THREE.MeshStandardMaterial({color:sz>0?0xe03c00:col,roughness:.9,emissive:sz>0?0xff3c00:col,emissiveIntensity:.12,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const gm2=new THREE.Mesh(gg,[fm,nm]);gm2.receiveShadow=true;scene.add(gm2);
    add(new THREE.PlaneGeometry(2*GW,B-GZ0),fm,0,.04,sz*(GZ0+B)/2,-Math.PI/2).receiveShadow=true;  // Boden vor der Torlinie (Rampe aufgeschnitten)
    add(new THREE.PlaneGeometry(2*GW,1),new THREE.MeshBasicMaterial({color:col}),0,.08,sz*B,-Math.PI/2);
    // Seitenteile, wo die Rampe für das Tor aufgeschnitten ist
    const fs=new THREE.Shape();fs.moveTo(0,0);fs.lineTo(RT+GM,0);for(let i=0;i<=12;i++){const t=i/12*Math.PI/2;fs.lineTo(RT-RT*Math.sin(t),RT-RT*Math.cos(t));}fs.lineTo(0,GH);fs.lineTo(0,0);
    for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.ShapeGeometry(fs),turf);m.position.set(s*GW,0,sz*B);m.rotation.y=sz>0?Math.PI/2:-Math.PI/2;scene.add(m);}
  }
  // Tribünen, Masten, Banner
  const crowd=cv(512,256,(g,w,h)=>{g.fillStyle='#121830';g.fillRect(0,0,w,h);const cols=['#ff8a1a','#1f86ff','#ffffff','#ffd23f','#e04f5f','#7cd36b'];for(let i=0;i<3000;i++){g.fillStyle=cols[i%6];g.globalAlpha=rnd(.2,.8);g.fillRect(rnd(0,w),rnd(0,h),3,4);}g.globalAlpha=1;for(let y=0;y<h;y+=16){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,y,w,3);}});
  crowd.wrapS=THREE.RepeatWrapping;
  const stand=(len,x,z,ry)=>{const t=crowd.clone();t.needsUpdate=true;t.repeat.set(len/77,1);const m=new THREE.Mesh(new THREE.PlaneGeometry(len,75),new THREE.MeshBasicMaterial({map:t}));m.position.set(x,31,z);m.rotation.y=ry;m.rotateX(-.55);scene.add(m);};
  stand(2*B+100,A+52,0,-Math.PI/2);stand(2*B+100,-(A+52),0,Math.PI/2);stand(2*A+100,0,GZ1+36,Math.PI);stand(2*A+100,0,-(GZ1+36),0);
  for(const sx of[-1,1])for(const sz of[-1,1]){const x=sx*(A+72),z=sz*(B+72);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(1.7,2.4,120,8),new THREE.MeshStandardMaterial({color:0x2a3248}));pole.position.set(x,60,z);scene.add(pole);
    const hd=new THREE.Mesh(new THREE.BoxGeometry(20,10,2.5),new THREE.MeshBasicMaterial({color:0xffffff}));hd.position.set(x,122,z);hd.lookAt(0,0,0);scene.add(hd);
    const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:dotTex,color:0xcfe3ff,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));gl.scale.set(70,70,1);gl.position.copy(hd.position);scene.add(gl);}
}

/* Stadion-Banner "ROCKET RENÉ" (braucht die geladene Schrift) */
export function buildBanners(){
  for(const [z,ry] of [[GZ1+20,Math.PI],[-(GZ1+20),0]]){const t=cv(1024,160,(g,w,h)=>{g.fillStyle='#0b1022';g.fillRect(0,0,w,h);g.font='italic 400 112px "Russo One", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#1f86ff';g.fillText('ROCKET RENÉ',w/2-5,h/2+11);g.fillStyle='#ff8a1a';g.fillText('ROCKET RENÉ',w/2+5,h/2+3);g.fillStyle='#fff';g.fillText('ROCKET RENÉ',w/2,h/2+7);});
  const m=new THREE.Mesh(new THREE.PlaneGeometry(110,17),new THREE.MeshBasicMaterial({map:t}));m.position.set(0,H+20,z);m.rotation.y=ry;scene.add(m);}
}
