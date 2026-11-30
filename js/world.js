import * as THREE from '../vendor/three/three.module.js';
import {BALL_RA,UU} from './config/constants.js';
import {PAD_VIS_BIG,PAD_VIS_SMALL} from './config/rl.js';
import {scene,cv,mat,addMesh} from './render.js';
import {ball} from './ball.js';
import {initPadData} from './pads.js';

/* ---------- Ball (Mesh + Schattenring) ----------
   Sichtradius = Ruhehöhe 93,15 uu (BALL_RA), dann liegt der ruhende Ball sichtbar auf dem Boden */
export let ring=null;
export function buildBall(){
  const ballTex=cv(1024,512,(g,w,h)=>{g.fillStyle='#d9dde3';g.fillRect(0,0,w,h);g.strokeStyle='#7f8996';g.lineWidth=5;const r=34,q=Math.sqrt(3);
  for(let row=0,y=0;y<h+r;row++,y+=r*1.5)for(let x=-r;x<w+r;x+=r*q){const ox=(row%2)*r*q/2;g.beginPath();for(let k=0;k<6;k++){const a=Math.PI/3*k+Math.PI/6;g.lineTo(x+ox+r*Math.cos(a),y+r*Math.sin(a));}g.closePath();g.stroke();}});
  ball.mesh=new THREE.Mesh(new THREE.SphereGeometry(BALL_RA,40,28),new THREE.MeshStandardMaterial({map:ballTex,roughness:.4,metalness:.15,emissive:0x223344,emissiveIntensity:.25}));
  ball.mesh.castShadow=true;scene.add(ball.mesh);
  ring=new THREE.Mesh(new THREE.RingGeometry(BALL_RA*.75,BALL_RA,36),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;scene.add(ring);
}

/* ---------- Boost-Pads (Meshes; die Daten liegen in pads.js) ----------
   Sichtgrößen aus rl.js (PAD_VIS_*, deutlich kleiner als der Aufnahme-Radius r, der nur die Physik betrifft) */
export function buildPads(){
  const bm=mat(0x1b2233,{roughness:.6});
  const ringM=new THREE.MeshBasicMaterial({color:0xff8a1a,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false});
  initPadData((x,z,isBig)=>{
    const v=isBig?PAD_VIS_BIG:PAD_VIS_SMALL,rb=v.base*UU,rg=v.glow*UU;
    addMesh(scene,new THREE.CylinderGeometry(rb*.88,rb,.12,isBig?32:24),bm,x,.06,z);
    const gm=new THREE.MeshStandardMaterial({color:0xffb347,emissive:0xff8a1a,emissiveIntensity:.8});
    if(isBig){const rg2=addMesh(scene,new THREE.RingGeometry(rb*.7,rb*.82,32),ringM,x,.13,z);rg2.rotation.x=-Math.PI/2;}
    const orb=isBig?addMesh(scene,new THREE.SphereGeometry(rg,20,14),gm,x,v.hover*UU,z):addMesh(scene,new THREE.CylinderGeometry(rg,rg,.14,20),gm,x,.14,z);
    orb.userData.y0=orb.position.y;
    return orb;});
}
