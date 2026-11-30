import * as THREE from '../vendor/three/three.module.js';
import {IS_TOUCH} from './platform.js';
import {$} from './util.js';

/* ---------- Renderer ---------- */
export const canvas=$('#c');
export const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,IS_TOUCH?1.4:1.75));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
export const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0a1230);scene.fog=new THREE.Fog(0x0a1230,220,520);
export const camera=new THREE.PerspectiveCamera(80,1,.1,900);
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();
scene.add(new THREE.HemisphereLight(0xc8dcff,0x1c2a18,.55));
const sun=new THREE.DirectionalLight(0xffffff,1.15);sun.position.set(45,130,30);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-100,right:100,top:110,bottom:-110,near:10,far:320});
const SM=IS_TOUCH?1024:2048;sun.shadow.mapSize.set(SM,SM);sun.shadow.bias=-.0006;scene.add(sun);

export function cv(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
export const dotTex=cv(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});

/* Material- und Mesh-Helfer */
export const mat=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.55},o));
export function addMesh(body,geo,m,x,y,z,rx=0,ry=0,rz=0){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);body.add(o);return o;}
