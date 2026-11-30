/* Test ohne Browser/WebGL: node tests/modell.test.mjs (aus dem Projektordner)
   Baut jedes Auto-Modell und prüft die Karosserie (ohne Fahrer/Flammen) gegen die Octane-Hitbox.
   render.js und car.js werden per Loader-Hook durch Attrappen ersetzt (kein DOM nötig). */
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const three=pathToFileURL(path.join(root,'vendor/three/three.module.js')).href;
const stubRender=`import * as THREE from '${three}';
export const scene=new THREE.Scene();
export const cv=()=>new THREE.Texture();
export const mat=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.55},o));
export function addMesh(body,geo,m,x,y,z,rx=0,ry=0,rz=0){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);body.add(o);return o;}`;
const stubCar='export const rene={},julius={};';
const hooks=`export async function resolve(spec,ctx,next){
  if(spec.endsWith("/render.js"))return{url:'data:text/javascript,'+encodeURIComponent(${JSON.stringify(stubRender)}),shortCircuit:true};
  if(spec.endsWith("/car.js"))return{url:'data:text/javascript,'+encodeURIComponent(${JSON.stringify(stubCar)}),shortCircuit:true};
  return next(spec,ctx);}`;
register('data:text/javascript,'+encodeURIComponent(hooks));

const THREE=await import(three);
const C=await import('../js/config/constants.js');
const M=await import('../js/carmodel.js');
const {HB,CAR_Y,buildModel,initCarAssets}=M;
if(!C.CAR_HB)console.log('Hinweis: CAR_HB fehlt in constants.js, Fallback-Werte (Octane) werden benutzt.');
else{assert.ok(C.CARH>0);assert.equal(HB,C.CAR_HB);}
const EXP={L:120.507*C.UU,W:86.6994*C.UU,H:38.6591*C.UU,offF:13.8757*C.UU,offU:20.755*C.UU};
for(const k of Object.keys(EXP))assert.ok(Math.abs(HB[k]-EXP[k])<.01,'Hitbox '+k+' '+HB[k]+' vs '+EXP[k]);
try{initCarAssets();}catch(e){}

/* Bounding-Box der Karosserie samt Rädern in Auto-Koordinaten (Ursprung = Schwerpunkt), ohne Flamme/Fahrer */
function bodyBox(m){m.root.updateMatrixWorld(true);const bb=new THREE.Box3(),t=new THREE.Box3();
  const walk=o=>{if(o.userData.nofit)return;if(o.isMesh){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);bb.union(t);}for(const k of o.children)walk(k);};
  walk(m.shell);return bb;}
const skins=['standard','rucksack','kippe','goldkippe','bobby','feuerzeug'];
const tol=.10;
for(const skin of [...skins,'orange']){
  const m=skin==='orange'?buildModel('standard','rene',true):buildModel(skin,'rene');
  const bb=bodyBox(m),sz=new THREE.Vector3();bb.getSize(sz);
  const mid=bb.getCenter(new THREE.Vector3());
  const rL=sz.z/HB.L,rW=sz.x/HB.W;
  console.log(skin.padEnd(10),'L',sz.z.toFixed(2),'('+(rL*100).toFixed(0)+'%)','B',sz.x.toFixed(2),'('+(rW*100).toFixed(0)+'%)','H',sz.y.toFixed(2),'Unterkante',bb.min.y.toFixed(3),'Mitte z',mid.z.toFixed(2),'x',mid.x.toFixed(2),'Maßstab',m.scale.toFixed(3));
  assert.ok(Math.abs(rL-1)<=tol,skin+' Länge '+rL);
  assert.ok(Math.abs(rW-1)<=tol,skin+' Breite '+rW);
  assert.ok(Math.abs(bb.min.y+CAR_Y)<.02,skin+' Räder auf der Fahrfläche: '+bb.min.y);
  assert.ok(Math.abs(mid.z-HB.offF)<.15*HB.L,skin+' Mitte z');
  assert.ok(Math.abs(mid.x)<.05*HB.W,skin+' Mitte x');
  assert.ok(sz.y>HB.H*.8&&sz.y<HB.H*2.2,skin+' Höhe '+sz.y);
  assert.ok(m.wheelR>.2&&m.wheelR<.7,skin+' Radradius '+m.wheelR);
  /* Fahrer sitzt im Auto, Flamme hinter dem Heck */
  const pb=new THREE.Box3().setFromObject(m.per.g);
  assert.ok(pb.min.z>bb.min.z&&pb.max.z<bb.max.z+.3,skin+' Fahrer im Auto');
  m.flame.updateWorldMatrix(true,false);const fp=new THREE.Vector3().setFromMatrixPosition(m.flame.matrixWorld);
  assert.ok(fp.z<bb.min.z+.8*HB.L*.25,skin+' Flamme hinten');
}
console.log('modell.test: OK');
