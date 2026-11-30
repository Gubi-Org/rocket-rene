import * as THREE from '../vendor/three/three.module.js';
export const UP=new THREE.Vector3(0,1,0);
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const rnd=(a,b)=>a+Math.random()*(b-a);
export const pick=a=>a[Math.floor(Math.random()*a.length)];
export const $=s=>document.querySelector(s);
