/* Test ohne Browser/WebGL: node tests/modell.test.mjs (aus dem Projektordner)
   Baut jedes Auto-Modell und prüft die Karosserie (ohne Fahrer/Flammen) gegen die Octane-Hitbox.
   render.js und car.js werden per Loader-Hook durch Attrappen ersetzt (kein DOM nötig). */
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

/* Canvas-Attrappe: textures.js zeichnet auf document.createElement('canvas'); hier ohne DOM, alle Zeichenbefehle sind Leerlauf */
const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(k==='measureText'?()=>({width:0}):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}),set:(t,k,v)=>{t[k]=v;return true;}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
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
const {SKINS}=await import('../js/config/skins.js');
const skins=SKINS.map(k=>k.id);
const NEU=['rollstuhl','laptop','uhr','rakete','ungarn','breitbau','buerostuhl'];
for(const id of NEU)assert.ok(skins.includes(id),'Skin fehlt: '+id);
for(const k of SKINS){assert.ok(k.name&&k.desc&&(k.id==='standard'||k.req),k.id+' braucht Name, Beschreibung, Freischalt-Text');if(k.need)assert.ok(typeof k.need[0]==='string'&&k.need[1]>0);}
const tol=.10;
for(const skin of [...skins.filter(k=>k!=='orange'),'orange']){
  const m=skin==='orange'?buildModel('standard','rene',true):buildModel(skin,'rene');
  const bb=bodyBox(m),sz=new THREE.Vector3();bb.getSize(sz);
  const mid=bb.getCenter(new THREE.Vector3());
  const rL=sz.z/HB.L,rW0=sz.x/HB.W,wide=m.wide||1,rW=rW0/wide; /* Breitbau darf (laut wide) breiter sein */
  console.log(skin.padEnd(10),'L',sz.z.toFixed(2),'('+(rL*100).toFixed(0)+'%)','B',sz.x.toFixed(2),'('+(rW*100).toFixed(0)+'%)','H',sz.y.toFixed(2),'Unterkante',bb.min.y.toFixed(3),'Mitte z',mid.z.toFixed(2),'x',mid.x.toFixed(2),'Maßstab',m.scale.toFixed(3));
  assert.ok(Math.abs(rL-1)<=tol,skin+' Länge '+rL);
  assert.ok(Math.abs(rW-1)<=tol,skin+' Breite '+rW);
  if(skin==='breitbau')assert.ok(wide>1.15&&rW0>1.15,'Breitbau ist breiter als die Hitbox');else assert.equal(wide,1,skin+' nicht breiter');
  for(const w of m.wheels){assert.ok(w.k===undefined||(w.k>0&&Number.isFinite(w.k)),skin+' Rad-Faktor');}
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

/* Team Orange: gewählter Skin bleibt (gleiche Passung), nur die Flamme wird orange; Standard wird orange lackiert */
for(const k of skins){
  const a=buildModel(k,'rene'),b=buildModel(k,'rene',true);
  assert.equal(b.skin,k,k+' bleibt im Team Orange');assert.ok(Math.abs(a.scale-b.scale)<1e-9||k==='standard',k+' gleiche Passung');
  if(k!=='standard')assert.equal(b.flameCol,0xff8a1a,k+' orange Flamme');else assert.equal(b.flameCol,0xffa040);
  let mc=0;b.shell.traverse(o=>{if(o.isMesh)mc++;});assert.ok(mc>3,k+' orange gebaut');
}
/* --- Fahrer: jeder Fahrer baut fehlerfrei in jedem Auto-Typ (Auswahl), Fahrer sitzt im Auto --- */
const {DRIVERS}=await import('../js/config/drivers.js');
const {person}=M;
for(const d of DRIVERS){
  const m=buildModel('standard',d.id),bb=bodyBox(m);
  const pb=new THREE.Box3().setFromObject(m.per.g);
  assert.ok(pb.min.z>bb.min.z&&pb.max.z<bb.max.z+.3,d.id+' sitzt im Auto');
  assert.ok(m.per.arms.length===2&&m.per.headG);
  assert.equal(!!m.per.phone,[].concat(d.look.accessoire).includes('handy'),d.id+' Handy nur mit Accessoire');
  assert.equal(!!m.per.jointTip,!!d.look.joint,d.id+' Joint nur wenn joint:true');
  let n=0;m.per.g.traverse(o=>{if(o.isMesh)n++;});assert.ok(n<260,d.id+' Low-Poly: '+n+' Meshes');
}
for(const sk of skins){const m=buildModel(sk,'raul');assert.ok(m.per.phone,sk+' mit Raúl');}
/* Bausteine einzeln */
const stat=l=>{const p=person(l),b=new THREE.Box3().setFromObject(p.g);return{p,b,sz:b.getSize(new THREE.Vector3())};};
const norm=stat({}),breit=stat({statur:'breit'});
assert.ok(breit.sz.x>norm.sz.x*1.15,'breite Statur ist breiter');
for(const fr of ['kurz','locken','stachelig','seitenscheitel','glatze','lang','mittelscheitel','wuschel','tolle','wellig'])assert.ok(stat({frisur:fr}).p.g.children.length>0,fr);
/* Mittelscheitel: Haare in sRGB angegeben -> Material-Farbe ist die linearisierte (dunklere) Haarfarbe */
{const p=stat({frisur:'mittelscheitel',haare:0x5a3a22}).p,hh=[];p.headG.traverse(o=>{if(o.isMesh&&o.material.side===THREE.DoubleSide)hh.push(o);});
  assert.ok(hh.length>=6,'Mittelscheitel: Halbschalen, Strähnen, Schläfen');const c=hh[0].material.color;assert.ok(c.r<.12&&c.r>.07&&c.b<.03,'Haarfarbe braun, nicht aufgehellt: '+c.getHexString());}
for(const art of ['hoodie','tshirt','jacke','hemd'])stat({oberteilArt:art});
assert.ok(stat({oberteilArt:'hemd'}).p.g.children.length>stat({oberteilArt:'tshirt'}).p.g.children.length,'Hemd hat Kragen und Knöpfe');
for(const a of ['zigarette','cap','brille','brille-eckig','sonnenbrille','kopfhoerer','uhr','handy','laptop','keins',['brille-eckig','uhr'],['brille','laptop']])stat({accessoire:a});
/* Joint abschaltbar: false (oder fehlend) = kein Joint, keine Rauchquelle */
assert.ok(stat({joint:true}).p.jointTip);assert.equal(stat({joint:false}).p.jointTip,null);assert.equal(stat({}).p.jointTip,null);
assert.equal(stat({joint:false}).p.g.children.length,stat({}).p.g.children.length);
assert.ok(stat({joint:true}).p.headG.children.length>stat({joint:false}).p.headG.children.length);
/* Sigma-Bot: Roboterkopf (eckig, Antenne), Sonnenbrille als Balken, keine Haare, nicht rund */
{const sg=DRIVERS.find(d=>d.id==='sigma'),p=person(sg.look);let bar=0,rund=0,box=0,haare=0;
  p.headG.traverse(o=>{if(!o.isMesh)return;if(o.userData.sonnenbrille)bar++;if(o.geometry.type==='BoxGeometry')box++;if(o.geometry.type==='SphereGeometry'&&o.geometry.parameters.radius>=.5)rund++;
    if(o.material.color&&o.material.color.getHex()===new THREE.Color(sg.look.haare).getHex())haare++;});
  assert.equal(bar,1,'Sonnenbrille als ein breiter Balken');assert.equal(rund,0,'kein runder Kopf');assert.ok(box>=5,'kantiger Kopf');assert.equal(haare,0,'keine Haare');
  const bb=new THREE.Box3().setFromObject(p.headG),sz=bb.getSize(new THREE.Vector3());assert.ok(sz.y>1.3,'Antenne ragt über den Kopf: '+sz.y);
  let m=0;p.g.traverse(o=>{if(o.isMesh)m++;});assert.ok(m<80,'Sigma-Bot Low-Poly: '+m);
  assert.ok(!stat({sonnenbrille:0,accessoire:'sonnenbrille'}).p.headG.children.some(o=>o.userData.sonnenbrille),'menschlicher Kopf: normale Sonnenbrille');}
/* Ben: wellig = flache Wellen (abgeflachte Ellipsoide), keine großen Locken-Kugeln; Julius: Tolle ragt deutlich nach vorn und oben */
{const ben=DRIVERS.find(d=>d.id==='ben'),jul=DRIVERS.find(d=>d.id==='julius');assert.equal(ben.look.frisur,'wellig');assert.equal(jul.look.frisur,'tolle');assert.equal(ben.look.haare,0x6b4423);
  const haarMeshes=(fr,farbe)=>{const p=person({frisur:fr,haare:farbe}),out=[];p.headG.traverse(o=>{if(o.isMesh&&o.geometry.type==='SphereGeometry'&&o.geometry.parameters.radius===1)out.push(o);});return out;};
  const wellen=haarMeshes('wellig',0x6b4423);assert.ok(wellen.length>=20,'viele Wellen: '+wellen.length);
  for(const w of wellen)assert.ok(w.scale.y<=.11&&w.scale.x>=2*w.scale.y,'flach und länglich');
  let kugel=0;person({frisur:'wellig',haare:0x6b4423}).headG.traverse(o=>{if(o.isMesh&&o.geometry.type==='SphereGeometry'&&o.geometry.parameters.radius>=.14&&o.geometry.parameters.radius<.5)kugel++;});
  assert.equal(kugel,0,'keine Locken-Kugeln');
  const hoch=f=>{const p=person({frisur:f,haare:0xe3c068});p.g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(p.headG);return b;};
  const mitT=hoch('tolle'),ohne=hoch('wuschel');
  assert.ok(mitT.max.z>ohne.max.z+.2,'Tolle ragt nach vorn: '+mitT.max.z+' vs '+ohne.max.z);assert.ok(mitT.max.z>.75,'Tolle weit vor dem Gesicht');
  assert.ok(mitT.max.y>ohne.max.y-.01);}
/* Raúl ist deutlich größer als alle anderen */
const gr=id=>DRIVERS.find(d=>d.id===id).look.groesse;
for(const d of DRIVERS)if(d.id!=='raul')assert.ok(gr('raul')>=d.look.groesse*1.25,'Raúl deutlich größer als '+d.id);
console.log('modell.test: OK');
