import * as THREE from '../vendor/three/three.module.js';
import {BALL_RA,UU} from './config/constants.js';
import {PAD_VIS_BIG,PAD_VIS_SMALL} from './config/rl.js';
import {scene,dotTex,mat,addMesh} from './render.js';
import {tex,lcg,speckle,getEnv} from './textures.js';
import {ball} from './ball.js';
import {initPadData} from './pads.js';

/* ---------- Ball (Mesh + Schattenring) ----------
   Sichtradius = Ruhehöhe 93,15 uu (BALL_RA), dann liegt der ruhende Ball sichtbar auf dem Boden */
export let ring=null;
/* Ballmuster (Equirect 1024×512): Sechseck-Raster mit dunklen Fünfeck-Feldern; einmal als Farb- und einmal als Höhenkarte (Nähte = Rillen) */
function drawBall(g,w,h,height){
  const r=lcg(81),R=34,q=Math.sqrt(3);
  g.fillStyle=height?'#b4b4b4':'#e4e8ee';g.fillRect(0,0,w,h);
  if(!height){speckle(g,w,h,1800,r,['#ffffff','#c3c9d2'],1,3,.1,.3);}
  const cells=[];
  for(let row=0,y=0;y<h+R;row++,y+=R*1.5)for(let col=0,x=-R;x<w+R;col++,x+=R*q){cells.push([x+(row%2)*R*q/2,y,(col+2*row)%3===0]);}
  const hex=(cx,cy,rr)=>{g.beginPath();for(let k=0;k<6;k++){const a=Math.PI/3*k+Math.PI/6;g.lineTo(cx+rr*Math.cos(a),cy+rr*Math.sin(a));}g.closePath();};
  for(const [cx,cy,dark] of cells){
    hex(cx,cy,R);
    if(dark){g.fillStyle=height?'#8a8a8a':'#26324e';g.fill();hex(cx,cy,R*.62);g.fillStyle=height?'#9c9c9c':'#33426a';g.fill();}
    else if(!height){const gr=g.createRadialGradient(cx-R*.3,cy-R*.3,0,cx,cy,R);gr.addColorStop(0,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(150,160,175,.22)');hex(cx,cy,R);g.fillStyle=gr;g.fill();}
  }
  g.lineJoin='round';
  for(const [cx,cy] of cells){hex(cx,cy,R);g.strokeStyle=height?'#000':'#59616f';g.lineWidth=height?9:6;g.stroke();if(!height){hex(cx,cy,R-3);g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=1.5;g.stroke();}}
}
const BALL_PX=1024;
export function buildBall(){
  const ballTex=tex('ball',BALL_PX,BALL_PX/2,(g,w,h)=>drawBall(g,w,h,false),{wrap:true});
  const ballBump=tex('ball-b',BALL_PX,BALL_PX/2,(g,w,h)=>drawBall(g,w,h,true),{wrap:true,linear:true,bump:true});
  ball.mesh=new THREE.Mesh(new THREE.SphereGeometry(BALL_RA,40,28),new THREE.MeshStandardMaterial({map:ballTex,bumpMap:ballBump,bumpScale:1.3,roughness:.3,metalness:.12,envMap:getEnv(),envMapIntensity:.9,emissive:0x223344,emissiveIntensity:.25}));
  ball.mesh.castShadow=true;scene.add(ball.mesh);
  ring=new THREE.Mesh(new THREE.RingGeometry(BALL_RA*.75,BALL_RA,36),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;scene.add(ring);
}

/* ---------- Boost-Pads (Meshes; die Daten liegen in pads.js) ----------
   Sichtgrößen aus rl.js (PAD_VIS_*, deutlich kleiner als der Aufnahme-Radius r, der nur die Physik betrifft) */
/* Boost-Pad-Texturen: Sockel (Scheibe mit Rillen und Kerben), Rippen am Rand, leuchtender Ring, Orb-Energie, Scheibe der kleinen Pads */
const padTop=()=>tex('pad-oben',256,256,(g,w,h)=>{
  const gr=g.createRadialGradient(128,128,10,128,128,128);gr.addColorStop(0,'#3a4458');gr.addColorStop(1,'#1b2233');g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.strokeStyle='#0a0d14';for(const [rad,lw] of [[120,6],[100,3],[84,3],[64,5]]){g.lineWidth=lw;g.beginPath();g.arc(128,128,rad,0,7);g.stroke();}
  g.strokeStyle='#5c6a88';g.lineWidth=1.5;for(const rad of[112,92,74]){g.beginPath();g.arc(128,128,rad,0,7);g.stroke();}
  g.fillStyle='#0a0d14';for(let i=0;i<8;i++){g.save();g.translate(128,128);g.rotate(i*Math.PI/4);g.fillRect(-5,-122,10,22);g.restore();}
});
const padTopBump=()=>tex('pad-oben-b',256,256,(g,w,h)=>{
  g.fillStyle='#b0b0b0';g.fillRect(0,0,w,h);g.strokeStyle='#000';for(const [rad,lw] of [[120,6],[100,3],[84,3],[64,5]]){g.lineWidth=lw;g.beginPath();g.arc(128,128,rad,0,7);g.stroke();}
  g.fillStyle='#000';for(let i=0;i<8;i++){g.save();g.translate(128,128);g.rotate(i*Math.PI/4);g.fillRect(-5,-122,10,22);g.restore();}
},{linear:true,bump:true});
const padRibs=()=>tex('pad-rippen',64,32,(g,w,h)=>{g.fillStyle='#2a3348';g.fillRect(0,0,w,h);g.fillStyle='#10141e';for(let x=0;x<w;x+=8)g.fillRect(x,0,3,h);g.fillStyle='#4e5c7c';g.fillRect(0,0,w,3);},{repeat:[8,1]});
const padRing=()=>tex('pad-ring',128,128,(g,w,h)=>{
  const gr=g.createRadialGradient(64,64,40,64,64,64);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.6,'rgba(255,255,255,.35)');gr.addColorStop(.78,'rgba(255,255,255,1)');gr.addColorStop(.9,'rgba(255,255,255,.25)');gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr;g.fillRect(0,0,w,h);
});
const orbEnergy=()=>tex('orb',256,128,(g,w,h)=>{
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#ffcf6a');gr.addColorStop(.5,'#fff0c0');gr.addColorStop(1,'#ffcf6a');g.fillStyle=gr;g.fillRect(0,0,w,h);
  const r=lcg(91);g.lineCap='round';for(let i=0;i<46;i++){g.strokeStyle=r()<.5?'rgba(255,120,20,.55)':'rgba(255,255,255,.7)';g.lineWidth=1+r()*2.2;g.beginPath();const x=r()*w,y=r()*h;g.moveTo(x,y);g.bezierCurveTo(x+20,y+10,x-10,y+25,x+14,y+40);g.stroke();}
},{wrap:true});
const orbDisc=()=>tex('orb-scheibe',128,128,(g,w,h)=>{
  const gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'#fffbe6');gr.addColorStop(.5,'#ffc060');gr.addColorStop(.85,'#ff8a1a');gr.addColorStop(1,'#b84a00');g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.beginPath();g.arc(64,64,40,0,7);g.stroke();
});

/* ---------- Boost-Pads (Meshes; die Daten liegen in pads.js) ----------
   Sichtgrößen aus rl.js (PAD_VIS_*, deutlich kleiner als der Aufnahme-Radius r, der nur die Physik betrifft) */
export function buildPads(){
  const metal=mat(0x3a4256,{metalness:.7,roughness:.35,envMap:getEnv(),envMapIntensity:.6});
  const sideM=new THREE.MeshStandardMaterial({map:padRibs(),color:0xffffff,metalness:.5,roughness:.5}),
    topM=new THREE.MeshStandardMaterial({map:padTop(),bumpMap:padTopBump(),bumpScale:1.5,metalness:.55,roughness:.45,envMap:getEnv(),envMapIntensity:.5}),
    botM=new THREE.MeshStandardMaterial({color:0x0e121a});
  const ringM=new THREE.MeshBasicMaterial({map:padRing(),color:0xff9a2a,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  const gm=new THREE.MeshStandardMaterial({map:orbEnergy(),color:0xffffff,emissive:0xff8a1a,emissiveMap:orbEnergy(),emissiveIntensity:.9,transparent:true,opacity:.82,roughness:.25});
  const gd=new THREE.MeshStandardMaterial({map:orbDisc(),color:0xffffff,emissive:0xff8a1a,emissiveMap:orbDisc(),emissiveIntensity:.85,roughness:.4});
  const core=new THREE.MeshBasicMaterial({color:0xfff1c0});
  const halo=new THREE.SpriteMaterial({map:dotTex,color:0xffa030,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false});
  initPadData((x,z,isBig)=>{
    const v=isBig?PAD_VIS_BIG:PAD_VIS_SMALL,rb=v.base*UU,rg=v.glow*UU,seg=isBig?32:24;
    addMesh(scene,new THREE.CylinderGeometry(rb*.88,rb,.12,seg),[sideM,topM,botM],x,.06,z);
    addMesh(scene,new THREE.TorusGeometry(rb*.94,.05,5,seg),metal,x,.12,z).rotation.x=Math.PI/2;
    const rg2=addMesh(scene,new THREE.RingGeometry(rb*.55,rb*.9,seg),ringM,x,.135,z);rg2.rotation.x=-Math.PI/2;
    let orb;
    if(isBig){
      orb=addMesh(scene,new THREE.SphereGeometry(rg,20,14),gm,x,v.hover*UU,z);
      orb.add(new THREE.Mesh(new THREE.SphereGeometry(rg*.5,12,8),core));
      const h=new THREE.Sprite(halo);h.scale.set(rg*3.4,rg*3.4,1);orb.add(h);
    }else orb=addMesh(scene,new THREE.CylinderGeometry(rg,rg,.14,20),gd,x,.14,z);
    orb.userData.y0=orb.position.y;
    return orb;});
}
