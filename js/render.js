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
scene.background=new THREE.Color(0x0a1230);scene.fog=new THREE.Fog(0x0a1230,400,1000); // Arena ca. 1,9× größer als vorher (Maßstab UU)
export const camera=new THREE.PerspectiveCamera(80,1,.2,1800);
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();
scene.add(new THREE.HemisphereLight(0xc8dcff,0x1c2a18,.55));
const sun=new THREE.DirectionalLight(0xffffff,1.15);sun.castShadow=true;
/* Die Arena ist groß; die Schattenkamera deckt nur den Bereich um das Spielgeschehen ab (±SH) und folgt ihm (followShadow, jeden Frame).
   So bleibt die Schattenschärfe wie vorher (Desktop 2048, Touch 1024), ohne zusätzliche Kosten. */
const SH=88,SUN_OFF=new THREE.Vector3(45,130,30);
Object.assign(sun.shadow.camera,{left:-SH,right:SH,top:SH,bottom:-SH,near:10,far:320});
const SM=IS_TOUCH?1024:2048;sun.shadow.mapSize.set(SM,SM);sun.shadow.bias=-.0006;scene.add(sun,sun.target);
sun.position.copy(SUN_OFF);
const sf=new THREE.Vector3(),sr=new THREE.Vector3(),su=new THREE.Vector3(),sUp=new THREE.Vector3(0,1,0);
/* Schattenkamera auf (x,z) zentrieren; die Mitte rastet im Lichtraum auf ganze Schatten-Pixel ein, damit die Schatten nicht flimmern */
export function followShadow(x,z){
  sf.copy(SUN_OFF).negate().normalize();sr.crossVectors(sf,sUp).normalize();su.crossVectors(sr,sf);
  const ts=2*SH/SM,a=Math.round((x*sr.x+z*sr.z)/ts)*ts,b=Math.round((x*su.x+z*su.z)/ts)*ts;
  // gesuchter Punkt t auf dem Boden (y=0) mit t·sr=a, t·su=b: 2x2-Gleichung in x,z
  const det=sr.x*su.z-sr.z*su.x,tx=(a*su.z-b*sr.z)/det,tz=(sr.x*b-su.x*a)/det;
  sun.target.position.set(tx,0,tz);sun.position.set(tx+SUN_OFF.x,SUN_OFF.y,tz+SUN_OFF.z);sun.target.updateMatrixWorld();
}

export function cv(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
export const dotTex=cv(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});

/* Material- und Mesh-Helfer */
export const mat=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.55},o));
export function addMesh(body,geo,m,x,y,z,rx=0,ry=0,rz=0){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);body.add(o);return o;}
