import * as THREE from '../vendor/three/three.module.js';
import {A,B,H,RC,RT,GW,GH,GZ0,GZ1,GM,UU,OX,OZ,OD} from './config/constants.js';
import {V,rnd} from './util.js';
import {goalShell} from './sdf.js';
import {scene,cv,dotTex} from './render.js';
import {tex,lcg,speckle,fibers,glow,qualityParams,QStd} from './textures.js';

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

/* ---------- Texturen der Arena (einmalig, gecacht; Größen je Qualitätsstufe siehe textures.js) ---------- */
const BLUE='#1f86ff',ORANGE='#ff8a1a';
/* Spielfeld: Mähstreifen, Grashalme, weiche Helligkeitsflecken, Teamfarben-Tönung je Hälfte, weiße leuchtende Linien (Maße in uu wie in RL) */
function fieldTexture(){
  const fsz=()=>{const FW=qualityParams().field;return [FW,Math.round(FW*B/A)];}; // hängt von der Stufe ab (Wechsel ohne Neuladen)
  return tex('feld',0,0,(g,w,h)=>{
    const r=lcg(21),N=22;
    for(let i=0;i<N;i++){
      const y=i*h/N,hh=h/N+1,c=i%2?[40,128,48]:[50,142,58],j=(r()-.5)*6;
      const gr=g.createLinearGradient(0,y,0,y+hh);const a=`rgb(${c[0]+j|0},${c[1]+j|0},${c[2]+j|0})`;
      gr.addColorStop(0,a);gr.addColorStop(.5,`rgb(${c[0]+j+5|0},${c[1]+j+7|0},${c[2]+j+4|0})`);gr.addColorStop(1,a);g.fillStyle=gr;g.fillRect(0,y,w,hh);}
    for(let i=0;i<46;i++){const x=r()*w,y=r()*h,rad=(.05+r()*.12)*w,gr=g.createRadialGradient(x,y,0,x,y,rad);const dark=r()<.5;
      gr.addColorStop(0,dark?'rgba(5,40,15,.16)':'rgba(190,255,150,.1)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,2*rad,2*rad);}
    fibers(g,w,h,Math.round(w*h/170),r,['#1f6a2a','#4ba84f','#6fc563','#195a24'],w/260,Math.PI/2,1.2,.12,.4,Math.max(1,w/1500));
    const gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'rgba(40,140,255,.3)');gr.addColorStop(.42,'rgba(40,140,255,0)');gr.addColorStop(.58,'rgba(255,130,20,0)');gr.addColorStop(1,'rgba(255,130,20,.3)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    /* Markierungen: s = Pixel pro Spiel-Einheit, u = Pixel pro uu */
    const s=w/(2*A),u=UU*s,lw=Math.max(3,45*u),L=fn=>glow(g,fn,'#bfe6ff','#ffffff',lw,lw*3.2);
    L(()=>{g.moveTo(0,h/2);g.lineTo(w,h/2);});
    L(()=>{g.arc(w/2,h/2,1000*u,0,7);});
    g.fillStyle='rgba(255,255,255,.92)';g.beginPath();g.arc(w/2,h/2,55*u,0,7);g.fill();
    for(const top of[true,false]){const y0=RT*s,sg=top?1:-1,yb=top?y0:h-y0;
      const bw=(GW/UU+700)*u,bd=1500*u,gw=(GW/UU+250)*u,gd=600*u;
      L(()=>{g.rect(w/2-bw,top?yb:yb-bd,2*bw,bd);});            // Strafraum
      L(()=>{g.rect(w/2-gw,top?yb:yb-gd,2*gw,gd);});            // Torraum
      g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(w/2,yb+sg*1000*u,34*u,0,7);g.fill(); // Elfmeterpunkt
    }
  },{size:fsz,px:()=>qualityParams().field});
}
/* Rampe: grüner Rasen-Sockel mit Plattenfugen, Nieten und hellem Leitstreifen (Kachel 14×14 Einheiten) */
function rampTexture(){
  return tex('rampe',256,256,(g,w,h)=>{
    const r=lcg(31);g.fillStyle='#2c7a35';g.fillRect(0,0,w,h);
    speckle(g,w,h,500,r,['#1d5a27','#3f9a47','#184a21'],2,5,.1,.3);fibers(g,w,h,700,r,['#164a1f','#58b05a'],7,Math.PI/2,1.2,.1,.3,1);
    g.fillStyle='rgba(0,0,0,.4)';g.fillRect(0,0,w,5);g.fillRect(0,0,5,h);g.fillStyle='rgba(255,255,255,.18)';g.fillRect(0,5,w,2);g.fillRect(5,0,2,h);
    g.fillStyle='rgba(20,40,25,.8)';for(const [x,y] of [[20,20],[w-20,20],[20,h-20],[w-20,h-20]]){g.beginPath();g.arc(x,y,4,0,7);g.fill();}
    g.fillStyle='rgba(170,235,255,.35)';g.fillRect(0,h*.5-2,w,4);
  },{wrap:true});
}
/* Wandband (unterste 8 Einheiten): dunkle Stahlpaneele mit Rahmen, Nieten, Lüftungsschlitzen, Lichtleiste oben und Schriftzug; Kachel = 3 Paneele (42×8) */
function bandTexture(){
  return tex('band',1024,192,(g,w,h)=>{
    const r=lcg(41),pw=w/3,bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#27324a');bg.addColorStop(1,'#141b2c');g.fillStyle=bg;g.fillRect(0,0,w,h);
    speckle(g,w,h,1200,r,['#3a4766','#0e1424'],1,3,.1,.3);
    for(let i=0;i<3;i++){const x=i*pw;
      g.fillStyle='#070a12';g.fillRect(x,0,6,h);g.fillStyle='rgba(180,200,255,.2)';g.fillRect(x+6,0,2,h); // Fuge
      g.strokeStyle='rgba(150,175,230,.35)';g.lineWidth=3;g.strokeRect(x+26,28,pw-52,h-44);g.strokeStyle='rgba(0,0,0,.5)';g.strokeRect(x+30,32,pw-60,h-52);
      g.fillStyle='#5b6a8c';for(const [rx,ry] of [[x+40,44],[x+pw-40,44],[x+40,h-24],[x+pw-40,h-24]]){g.beginPath();g.arc(rx,ry,5,0,7);g.fill();}
      if(i!==1){g.fillStyle='#05070d';for(let k=0;k<6;k++){g.fillRect(x+70,64+k*17,pw-140,7);}g.fillStyle='rgba(180,200,255,.18)';for(let k=0;k<6;k++)g.fillRect(x+70,71+k*17,pw-140,2);}}
    g.fillStyle='#8fe3ff';g.fillRect(0,2,w,10);g.globalAlpha=.25;g.fillRect(0,12,w,12);g.globalAlpha=1; // Lichtleiste
    g.font='italic 400 92px "Russo One", sans-serif';g.textAlign='center';g.textBaseline='middle';
    const cx=pw*1.5;g.fillStyle=BLUE;g.fillText('ROCKET RENÉ',cx-4,h/2+17);g.fillStyle=ORANGE;g.fillText('ROCKET RENÉ',cx+4,h/2+11);g.fillStyle='#f4f8ff';g.fillText('ROCKET RENÉ',cx,h/2+14);
  },{repeat:[1/3,14/8]});
}
function bandBump(){
  return tex('band-b',1024,192,(g,w,h)=>{const pw=w/3;g.fillStyle='#a0a0a0';g.fillRect(0,0,w,h);
    for(let i=0;i<3;i++){const x=i*pw;g.fillStyle='#000';g.fillRect(x,0,8,h);g.strokeStyle='#e0e0e0';g.lineWidth=4;g.strokeRect(x+26,28,pw-52,h-44);
      if(i!==1){g.fillStyle='#000';for(let k=0;k<6;k++)g.fillRect(x+70,64+k*17,pw-140,7);}}},{repeat:[1/3,14/8],linear:true,bump:true});
}
/* Glas: Sechseck-Raster (lückenlos kachelnd), je Zelle leicht anderer Schimmer, Doppelkante */
function hexTexture(){
  return tex('hex',222,128,(g,w,h)=>{
    const r=lcg(51),R=37,q=Math.sqrt(3)*R;g.clearRect(0,0,w,h);
    for(let col=-1;col<=4;col++)for(let row=-1;row<=2;row++){
      const x=col*1.5*R,y=row*q+(((col%2)+2)%2?q/2:0);
      g.beginPath();for(let k=0;k<=6;k++){const a=Math.PI/3*k;g.lineTo(x+R*Math.cos(a),y+R*Math.sin(a));}
      g.fillStyle=`rgba(150,200,255,${.03+r()*.07})`;g.fill();
      g.strokeStyle='rgba(120,180,255,.3)';g.lineWidth=4.5;g.stroke();g.strokeStyle='rgba(205,235,255,.6)';g.lineWidth=1.8;g.stroke();}
  },{repeat:[1,222/128]});
}
/* Netz: Schnüre mit kleinen Knoten, Maschen klar sichtbar (8 Maschen je Kachel) */
function netTexture(){
  return tex('netz',256,256,(g,w,h)=>{
    g.clearRect(0,0,w,h);
    for(const [c,lw,a] of [['#000',6,.28],['#fff',3.4,.95]]){g.globalAlpha=a;g.strokeStyle=c;g.lineWidth=lw;
      for(let i=0;i<=8;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32,h);g.stroke();g.beginPath();g.moveTo(0,i*32);g.lineTo(w,i*32);g.stroke();}}
    g.globalAlpha=1;g.fillStyle='#fff';for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){g.beginPath();g.arc(i*32,j*32,4.4,0,7);g.fill();}
  },{wrap:true});
}
/* Pfosten/Latte: Streifen in Teamfarbe und Weiß */
const postTexture=(col,rep)=>tex('pfosten:'+col,32,128,(g,w,h)=>{g.fillStyle='#f4f8ff';g.fillRect(0,0,w,h);g.fillStyle=col;g.fillRect(0,0,w,h/2);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,h/2-3,w,3);g.fillRect(0,h-3,w,3);},{repeat:[1,rep]});
/* Torboden: Teamfarbe mit hellem Rautenmuster und Fugenlinien */
const goalFloorTexture=(col,rx,ry)=>tex('torboden:'+col,128,128,(g,w,h)=>{
  const r=lcg(61);g.fillStyle=col;g.fillRect(0,0,w,h);g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,0,w,h);
  g.strokeStyle='rgba(255,255,255,.28)';g.lineWidth=3;for(let i=-4;i<=8;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32+h,h);g.stroke();g.beginPath();g.moveTo(i*32,h);g.lineTo(i*32+h,0);g.stroke();}
  speckle(g,w,h,200,r,['#fff','#000'],1,2,.05,.15);g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=4;g.strokeRect(0,0,w,h);
},{repeat:[rx,ry]});
/* Flutlicht-Blendung: Stern mit vier Strahlen statt Kreis (billiger Sprite) */
const flareTexture=()=>tex('flare',128,128,(g,w,h)=>{
  const gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.18,'rgba(220,235,255,.6)');gr.addColorStop(1,'rgba(200,225,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);
  for(const a of[0,Math.PI/2]){g.save();g.translate(64,64);g.rotate(a);const l=g.createLinearGradient(-64,0,64,0);l.addColorStop(0,'rgba(255,255,255,0)');l.addColorStop(.5,'rgba(255,255,255,.9)');l.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=l;g.fillRect(-64,-1.5,128,3);g.restore();}
});
const crowdTexture=rep=>tex('tribuene',512,256,(g,w,h)=>{
  const r=lcg(71);g.fillStyle='#121830';g.fillRect(0,0,w,h);const cols=['#ff8a1a','#1f86ff','#ffffff','#ffd23f','#e04f5f','#7cd36b'];
  for(let i=0;i<3000;i++){g.fillStyle=cols[i%6];g.globalAlpha=.2+r()*.6;g.fillRect(r()*w,r()*h,3,4);}
  g.globalAlpha=1;for(let y=0;y<h;y+=16){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,y,w,3);g.fillStyle='rgba(255,255,255,.05)';g.fillRect(0,y+3,w,1);}
},{repeat:[rep,1]});

/* ---------- Arena bauen ---------- */
export function buildArena(){
  const fieldTex=fieldTexture();
  // flacher Boden (Rampenbeginn ausgespart)
  const shape=new THREE.Shape();
  shape.setFromPoints(outline(RC-RT,2).map(q=>new THREE.Vector2(q[0],-q[1])));
  const fg=new THREE.ShapeGeometry(shape);const pa=fg.attributes.position,uv=fg.attributes.uv;
  for(let i=0;i<pa.count;i++)uv.setXY(i,(pa.getX(i)+A)/(2*A),(pa.getY(i)+B)/(2*B));
  const floor=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({map:fieldTex,roughness:.82,metalness:.02,side:THREE.DoubleSide}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(2200,2200),new THREE.MeshStandardMaterial({color:0x0c1610,roughness:1}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.05;scene.add(ground);
  // Rampen + Wände + Decke als Profil, das um den Rand gezogen wird
  const per=outline(RC,2.5);per.push(per[0]);
  const prof=[];
  for(let i=0;i<=12;i++){const t=i/12*Math.PI/2;prof.push([RT-RT*Math.sin(t),RT-RT*Math.cos(t),0]);}
  const ys=[];for(let y=RT+4;y<H-RT-1;y+=4)ys.push(y);ys.push(H-RT);if(GH>RT&&GH<H-RT)ys.push(GH);ys.sort((p,q)=>p-q);
  const BAND=RT+8; // unterstes Wandband (Stahlpaneele), darüber Glas
  for(const y of ys)prof.push([0,y,1]);
  for(let i=1;i<=10;i++){const t=i/10*Math.PI/2;prof.push([RT-RT*Math.cos(t),H-RT+RT*Math.sin(t),2]);}
  const pos=[],uvs=[],nP=per.length,nJ=prof.length;
  const dvs=[0];for(let j=1;j<nJ;j++)dvs.push(dvs[j-1]+Math.hypot(prof[j][0]-prof[j-1][0],prof[j][1]-prof[j-1][1]));
  const dvW=dvs[12]; // Wandbeginn: v=0, damit das Wandband (8 Einheiten) genau eine Kachelhöhe füllt
  let du=0;
  for(let i=0;i<nP;i++){if(i)du+=Math.hypot(per[i][0]-per[i-1][0],per[i][1]-per[i-1][1]);
    for(let j=0;j<nJ;j++){const [bx,bz2,nx,nz]=per[i],[u,y]=prof[j];pos.push(bx-nx*u,y,bz2-nz*u);uvs.push(du/14,(dvs[j]-dvW)/14);}}
  /* Teamfarben-Tönung je Hälfte über Vertex-Farben (blau bei -z, orange bei +z) */
  const cols=[];
  for(let k=0;k<pos.length/3;k++){const z=pos[k*3+2],kz=Math.max(-1,Math.min(1,z/(B*.85))),am=Math.pow(Math.abs(kz),1.4)*.55,tn=kz<0?[.55,.8,1]:[1,.7,.42];cols.push(1+(tn[0]-1)*am,1+(tn[1]-1)*am,1+(tn[2]-1)*am);}
  const idx=[[],[],[],[]];
  for(let i=0;i<nP-1;i++)for(let j=0;j<nJ-1;j++){
    const a=i*nJ+j,b=(i+1)*nJ+j,c=(i+1)*nJ+j+1,d=i*nJ+j+1;
    const cx=(pos[a*3]+pos[c*3])/2,cy=(pos[a*3+1]+pos[c*3+1])/2,cz=(pos[a*3+2]+pos[c*3+2])/2;
    if(Math.abs(cx)<GW&&cy<GH&&Math.abs(cz)>GZ0)continue; // Tor-Aussparung
    const ty=prof[j+1][2];idx[ty===1&&prof[j+1][1]<=BAND+.01?3:ty].push(a,b,c,a,c,d);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  geo.setIndex([...idx[0],...idx[1],...idx[2],...idx[3]]);let off=0;for(let m=0;m<4;m++){geo.addGroup(off,idx[m].length,m);off+=idx[m].length;}geo.computeVertexNormals();
  const turf=new THREE.MeshStandardMaterial({color:0x2c7434,roughness:.9,side:THREE.DoubleSide});
  const ramp=new QStd({map:rampTexture(),vertexColors:true,roughness:.85,side:THREE.DoubleSide});
  const glass=new THREE.MeshStandardMaterial({map:hexTexture(),color:0xbfe0ff,transparent:true,side:THREE.DoubleSide,depthWrite:false,roughness:.12,metalness:.25});
  const ceil=new THREE.MeshBasicMaterial({color:0x9fd2ff,transparent:true,opacity:.04,side:THREE.DoubleSide,depthWrite:false});
  const bandM=new QStd({map:bandTexture(),bumpMap:bandBump(),bumpScale:1.5,vertexColors:true,roughness:.5,metalness:.45,side:THREE.DoubleSide});
  const shell=new THREE.Mesh(geo,[ramp,glass,ceil,bandM]);shell.receiveShadow=true;scene.add(shell);
  // Leuchtlinien
  const lp=[];const line=(u,y)=>{for(let i=0;i<nP-1;i++){const [x1,z1,n1x,n1z]=per[i],[x2,z2,n2x,n2z]=per[i+1];const ax1=x1-n1x*u,az1=z1-n1z*u,ax2=x2-n2x*u,az2=z2-n2z*u;if(y<GH&&Math.abs((ax1+ax2)/2)<GW&&Math.abs((az1+az2)/2)>GZ0)continue;lp.push(V(ax1,y,az1),V(ax2,y,az2));}};
  line(RT,.05);line(0,RT);line(0,H-RT);line(0,BAND);
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp),new THREE.LineBasicMaterial({color:0x9fd2ff,transparent:true,opacity:.6})));
  // Tore
  const netTex=netTexture(); // Kachel = 8 Maschen, uv kommt aus goalShell (Masche ca. 1,3 Einheiten)
  const shellData=goalShell(6);
  const barLen=2*GW+1.6;
  for(const [sz,col,css] of [[-1,0x1f86ff,BLUE],[1,0xff8a1a,ORANGE]]){
    const mkPost=rep=>{const t=postTexture(css,rep);return new THREE.MeshStandardMaterial({map:t,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.55,roughness:.4,metalness:.2});};
    const pm=mkPost(GH/3),pmBar=mkPost(barLen/3);
    const strip=new THREE.MeshBasicMaterial({color:0xeaf6ff});
    const nm=new THREE.MeshBasicMaterial({map:netTex,color:col,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    const add=(g2,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(g2,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=m===pm||m===pmBar;scene.add(o);return o;};
    for(const s of[-1,1]){add(new THREE.CylinderGeometry(.8,.8,GH,12),pm,s*GW,GH/2,sz*B);add(new THREE.CylinderGeometry(.14,.14,GH,6),strip,s*(GW-.72),GH/2,sz*B);}
    add(new THREE.CylinderGeometry(.8,.8,barLen,12),pmBar,0,GH,sz*B,0,0,Math.PI/2);
    add(new THREE.CylinderGeometry(.14,.14,2*GW-1.4,6),strip,0,GH-.72,sz*B,0,0,Math.PI/2); // Lichtstreifen innen an Pfosten und Latte
    /* Innenraum: gerundete Fläche passend zur sdf (goalShell). Boden samt unterer Rundung in Teamfarbe, Seiten/Decke/Rückwand als Netz */
    const gp=[];for(let i=0;i<shellData.pos.length;i+=3)gp.push(shellData.pos[i],shellData.pos[i+1],sz*shellData.pos[i+2]);
    const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(shellData.uv,2));
    gg.setIndex([...shellData.floor,...shellData.net]);gg.addGroup(0,shellData.floor.length,0);gg.addGroup(shellData.floor.length,shellData.net.length,1);gg.computeVertexNormals();
    /* Orange: in three r128 sind Hex-Werte linear und ACES hellt Orange zu Sand auf, daher dunkleres, gesättigteres Orange */
    const fcol=sz>0?0xe03c00:col,femi=sz>0?0xff3c00:col;
    const fmat=m=>new THREE.MeshStandardMaterial(Object.assign({color:fcol,roughness:.9,emissive:femi,emissiveIntensity:.12,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1},m));
    const fm=fmat({map:goalFloorTexture(css,1,1)}),fmPlane=fmat({map:goalFloorTexture(css,2*GW/8,(B-GZ0)/8)});
    const gm2=new THREE.Mesh(gg,[fm,nm]);gm2.receiveShadow=true;scene.add(gm2);
    add(new THREE.PlaneGeometry(2*GW,B-GZ0),fmPlane,0,.04,sz*(GZ0+B)/2,-Math.PI/2).receiveShadow=true;  // Boden vor der Torlinie (Rampe aufgeschnitten)
    add(new THREE.PlaneGeometry(2*GW,1),new THREE.MeshBasicMaterial({color:col}),0,.08,sz*B,-Math.PI/2);
    // Seitenteile, wo die Rampe für das Tor aufgeschnitten ist
    const fs=new THREE.Shape();fs.moveTo(0,0);fs.lineTo(RT+GM,0);for(let i=0;i<=12;i++){const t=i/12*Math.PI/2;fs.lineTo(RT-RT*Math.sin(t),RT-RT*Math.cos(t));}fs.lineTo(0,GH);fs.lineTo(0,0);
    for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.ShapeGeometry(fs),turf);m.position.set(s*GW,0,sz*B);m.rotation.y=sz>0?Math.PI/2:-Math.PI/2;scene.add(m);}
  }
  // Tribünen, Masten, Banner
  const stand=(len,x,z,ry)=>{const t=crowdTexture(len/77);const m=new THREE.Mesh(new THREE.PlaneGeometry(len,75),new THREE.MeshBasicMaterial({map:t}));m.position.set(x,31,z);m.rotation.y=ry;m.rotateX(-.55);scene.add(m);};
  stand(2*B+100,A+52,0,-Math.PI/2);stand(2*B+100,-(A+52),0,Math.PI/2);stand(2*A+100,0,GZ1+36,Math.PI);stand(2*A+100,0,-(GZ1+36),0);
  for(const sx of[-1,1])for(const sz of[-1,1]){const x=sx*(A+72),z=sz*(B+72);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(1.7,2.4,120,8),new THREE.MeshStandardMaterial({color:0x2a3248}));pole.position.set(x,60,z);scene.add(pole);
    const hd=new THREE.Mesh(new THREE.BoxGeometry(20,10,2.5),new THREE.MeshBasicMaterial({color:0xffffff}));hd.position.set(x,122,z);hd.lookAt(0,0,0);scene.add(hd);
    const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:flareTexture(),color:0xcfe3ff,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));gl.scale.set(70,70,1);gl.position.copy(hd.position);scene.add(gl);}
}

/* Stadion-Banner "ROCKET RENÉ" (braucht die geladene Schrift) */
export function buildBanners(){
  for(const [z,ry] of [[GZ1+20,Math.PI],[-(GZ1+20),0]]){const t=cv(1024,160,(g,w,h)=>{g.fillStyle='#0b1022';g.fillRect(0,0,w,h);g.font='italic 400 112px "Russo One", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#1f86ff';g.fillText('ROCKET RENÉ',w/2-5,h/2+11);g.fillStyle='#ff8a1a';g.fillText('ROCKET RENÉ',w/2+5,h/2+3);g.fillStyle='#fff';g.fillText('ROCKET RENÉ',w/2,h/2+7);});
  const m=new THREE.Mesh(new THREE.PlaneGeometry(110,17),new THREE.MeshBasicMaterial({map:t}));m.position.set(0,H+20,z);m.rotation.y=ry;scene.add(m);}
}
