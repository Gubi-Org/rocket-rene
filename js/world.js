import * as THREE from '../vendor/three/three.module.js';
import {R} from './config/constants.js';
import {scene,cv,mat,addMesh} from './render.js';
import {ball} from './ball.js';
import {initPadData} from './pads.js';

/* ---------- Ball (Mesh + Schattenring) ---------- */
export let ring=null;
export function buildBall(){
  const ballTex=cv(1024,512,(g,w,h)=>{g.fillStyle='#d9dde3';g.fillRect(0,0,w,h);g.strokeStyle='#7f8996';g.lineWidth=5;const r=34,q=Math.sqrt(3);
  for(let row=0,y=0;y<h+r;row++,y+=r*1.5)for(let x=-r;x<w+r;x+=r*q){const ox=(row%2)*r*q/2;g.beginPath();for(let k=0;k<6;k++){const a=Math.PI/3*k+Math.PI/6;g.lineTo(x+ox+r*Math.cos(a),y+r*Math.sin(a));}g.closePath();g.stroke();}});
  ball.mesh=new THREE.Mesh(new THREE.SphereGeometry(R,40,28),new THREE.MeshStandardMaterial({map:ballTex,roughness:.4,metalness:.15,emissive:0x223344,emissiveIntensity:.25}));
  ball.mesh.castShadow=true;scene.add(ball.mesh);
  ring=new THREE.Mesh(new THREE.RingGeometry(R*.75,R,36),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;scene.add(ring);
}

/* ---------- Boost-Pads (Meshes; die Daten liegen in pads.js) ---------- */
export function buildPads(){
  const bm=mat(0x1b2233,{roughness:.6});
  initPadData((x,z,isBig)=>{
    addMesh(scene,new THREE.CylinderGeometry(isBig?1.9:1.05,isBig?2.1:1.15,.12,24),bm,x,.06,z);
    const gm=new THREE.MeshStandardMaterial({color:0xffb347,emissive:0xff8a1a,emissiveIntensity:.8});
    const orb=isBig?addMesh(scene,new THREE.SphereGeometry(.95,20,14),gm,x,1.5,z):addMesh(scene,new THREE.CylinderGeometry(.65,.65,.14,20),gm,x,.14,z);
    return orb;});
}
