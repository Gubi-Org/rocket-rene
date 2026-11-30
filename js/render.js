import * as THREE from '../vendor/three/three.module.js';
import {IS_TOUCH} from './platform.js';
import {$} from './util.js';
import {qualityParams,setPlatform,onQualityChange,refreshAniso,setEnv,envCanvas,QStd} from './textures.js';

/* ---------- Renderer ---------- */
export const canvas=$('#c');
export const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
setPlatform(IS_TOUCH,renderer.capabilities.getMaxAnisotropy());
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
export const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0a1230);scene.fog=new THREE.Fog(0x0a1230,400,1000); // Arena ca. 1,9× größer als vorher (Maßstab UU)
export const camera=new THREE.PerspectiveCamera(80,1,.2,1800);
let envTried=false; // Lack-Spiegelung schon gebaut (siehe ensureEnv am Ende)
/* Qualitätsstufe anwenden (wirkt sofort): Pixelratio, Schatten an/aus, Größe und Ausschnitt der Schattenkarte, Anisotropie, Lack-Spiegelung */
function applyQuality(){
  const p=qualityParams();
  renderer.setPixelRatio(Math.min(devicePixelRatio,p.pixelMax));
  SH=p.shadowHalf;const sc=sun.shadow.camera;sc.left=-SH;sc.right=SH;sc.top=SH;sc.bottom=-SH;sc.updateProjectionMatrix();
  if(SM!==p.shadowSize){SM=p.shadowSize;sun.shadow.mapSize.set(SM,SM);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  sun.castShadow=p.shadows; // niedrig: keine Schatten (spart auf dem iPad den ganzen Schattendurchgang)
  ensureEnv();refreshAniso();
}
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();
scene.add(new THREE.HemisphereLight(0xc8dcff,0x1c2a18,.55));
scene.add(new THREE.DirectionalLight(0x8fb0ff,.22).translateX(-60).translateY(40).translateZ(-50)); // schwaches kühles Gegenlicht (ohne Schatten), nimmt dem Schatten das Flache
const sun=new THREE.DirectionalLight(0xffffff,1.15);sun.castShadow=true;
/* Die Arena ist groß; die Schattenkamera deckt nur den Bereich um das Spielgeschehen ab (±SH) und folgt ihm (followShadow, jeden Frame).
   So bleibt die Schattenschärfe wie vorher (Desktop 2048, Touch 1024), ohne zusätzliche Kosten. */
let SH=88,SM=IS_TOUCH?1024:2048;const SUN_OFF=new THREE.Vector3(45,130,30);
Object.assign(sun.shadow.camera,{left:-SH,right:SH,top:SH,bottom:-SH,near:10,far:320});
sun.shadow.mapSize.set(SM,SM);sun.shadow.bias=-.0006;scene.add(sun,sun.target);
sun.position.copy(SUN_OFF);
applyQuality();onQualityChange(applyQuality);
const sf=new THREE.Vector3(),sr=new THREE.Vector3(),su=new THREE.Vector3(),sUp=new THREE.Vector3(0,1,0);
/* Schattenkamera auf (x,z) zentrieren; die Mitte rastet im Lichtraum auf ganze Schatten-Pixel ein, damit die Schatten nicht flimmern */
export function followShadow(x,z){
  sf.copy(SUN_OFF).negate().normalize();sr.crossVectors(sf,sUp).normalize();su.crossVectors(sr,sf);
  const ts=2*SH/SM,a=Math.round((x*sr.x+z*sr.z)/ts)*ts,b=Math.round((x*su.x+z*su.z)/ts)*ts;
  // gesuchter Punkt t auf dem Boden (y=0) mit t·sr=a, t·su=b: 2x2-Gleichung in x,z
  const det=sr.x*su.z-sr.z*su.x,tx=(a*su.z-b*sr.z)/det,tz=(sr.x*b-su.x*a)/det;
  sun.target.position.set(tx,0,tz);sun.position.set(tx+SUN_OFF.x,SUN_OFF.y,tz+SUN_OFF.z);sun.target.updateMatrixWorld();
}

export function cv(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=qualityParams().aniso;return t;}
export const dotTex=cv(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});

/* Material- und Mesh-Helfer */
export const mat=(c,o={})=>new QStd(Object.assign({color:c,roughness:.55},o));
export function addMesh(body,geo,m,x,y,z,rx=0,ry=0,rz=0){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);body.add(o);return o;}

/* Lack-Spiegelung: kleine Himmelskarte einmal in eine PMREM-Karte wandeln (nur ab Stufe mittel; scheitert das, bleibt der Lack ohne Spiegelung).
   Wird beim Start und bei jedem Stufenwechsel geprüft: erst wenn die Stufe sie braucht, wird sie gebaut (setEnv schaltet die QStd-Materialien um). */
function ensureEnv(){
  if(envTried||!qualityParams().env)return;
  envTried=true;
  try{
    const ec=new THREE.CanvasTexture(envCanvas());ec.encoding=THREE.sRGBEncoding;ec.mapping=THREE.EquirectangularReflectionMapping;
    const pm=new THREE.PMREMGenerator(renderer),rt=pm.fromEquirectangular(ec);setEnv(rt.texture);pm.dispose();ec.dispose();
  }catch(e){setEnv(null);}
}
