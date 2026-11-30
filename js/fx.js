import * as THREE from '../vendor/three/three.module.js';
import {scene,dotTex} from './render.js';
import {V,rnd} from './util.js';
import {QUALITY_FACTOR} from './textures.js';

/* ---------- Partikel ---------- */
const parts=[];
export function buildParticles(){
  for(let i=0;i<560;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dotTex,transparent:true,depthWrite:false}));s.visible=false;scene.add(s);parts.push({s,v:V(),life:0,max:1,s0:1,s1:1,g:0,o:1,drag:0,add:null});}
}
let pi=0,skipAcc=0;
/* Qualität Niedrig: QUALITY_FACTOR.particles (0,5) = nur jede zweite Emission wird ausgegeben (Sammler überspringt gleichmäßig) */
export function emitPart(p,v,life,s0,s1,col,op=1,add=true,grav=0,drag=1){const f=QUALITY_FACTOR.particles;if(f<1){skipAcc+=f;if(skipAcc<1)return;skipAcc-=1;}const q=parts[pi=(pi+1)%parts.length];q.s.position.copy(p);q.v.copy(v);q.life=q.max=life;q.s0=s0;q.s1=s1;q.o=op;q.g=grav;q.drag=drag;q.s.material.color.set(col);
  if(q.add!==add){q.s.material.blending=add?THREE.AdditiveBlending:THREE.NormalBlending;q.add=add;} // Mischmodus ist Zeichenzustand: kein needsUpdate (das würde das Programm jedes Mal neu prüfen)
  q.s.visible=true;}
export function updParts(dt){for(const q of parts){if(!q.s.visible)continue;q.life-=dt;if(q.life<=0){q.s.visible=false;continue;}const t=1-q.life/q.max;q.v.y+=q.g*dt;q.v.multiplyScalar(Math.exp(-q.drag*dt));q.s.position.addScaledVector(q.v,dt);const sc=q.s0+(q.s1-q.s0)*t;q.s.scale.set(sc,sc,1);q.s.material.opacity=q.o*(1-t);}}
const _bd=V(); // wiederverwendet: kein neuer Vektor pro Partikel
export function boom(p,col,n=160){for(let i=0;i<n;i++){const d=_bd.set(rnd(-1,1),rnd(-.2,1),rnd(-1,1)).normalize().multiplyScalar(rnd(8,40));emitPart(p,d,rnd(.6,1.6),rnd(1,2.2),rnd(4,8),i%4?col:0xffffff,1,true,-9,1.6);}}
