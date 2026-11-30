import * as THREE from '../vendor/three/three.module.js';
import * as C from './config/constants.js';
import {rnd,UP} from './util.js';
import {scene,cv,mat,addMesh} from './render.js';
import {rene,julius} from './car.js';
import {driverById} from './config/drivers.js';

/* ---------- Figuren ----------
   Baut die Person aus einem look-Block (siehe config/drivers.js). Alles Low-Poly. */
const FRISUREN=['kurz','locken','stachelig','seitenscheitel','glatze','lang'];
function frisur(headG,M,art,hairCol){
  const kappe=(rz=0)=>{const hr=new THREE.Mesh(new THREE.SphereGeometry(.6,20,12,0,Math.PI*2,0,Math.PI*.4),M(hairCol));hr.rotation.set(-.3,0,rz);hr.position.y=.04;headG.add(hr);return hr;};
  const hm=M(hairCol);
  if(art==='locken'){let n=0;while(n<40){const th=rnd(0,Math.PI*2),ph=rnd(0,1.3);const x=Math.sin(ph)*Math.cos(th)*.56,y=Math.cos(ph)*.56+.05,z=Math.sin(ph)*Math.sin(th)*.56;if(z>.2&&y<.4)continue;const b=new THREE.Mesh(new THREE.SphereGeometry(rnd(.16,.24),8,6),hm);b.position.set(x,y,z);headG.add(b);n++;}}
  else if(art==='glatze'){/* keine Haare */}
  else if(art==='stachelig'){kappe();const cg=new THREE.ConeGeometry(.11,.34,5),d=new THREE.Vector3();
    const list=[[0,0],[.62,.3],[.62,1.35],[.62,2.4],[.62,3.45],[.62,4.5],[.62,5.55],[1.05,.9],[1.05,2.9],[1.05,4.3]];
    for(const [ph,th] of list){d.set(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));const c=new THREE.Mesh(cg,hm);c.position.copy(d).multiplyScalar(.6);c.position.y+=.04;c.quaternion.setFromUnitVectors(UP,d);headG.add(c);}}
  else if(art==='seitenscheitel'){kappe(.1);const f=new THREE.Mesh(new THREE.BoxGeometry(.58,.16,.2),hm);f.position.set(-.16,.34,.43);f.rotation.set(-.35,0,.3);headG.add(f);}
  else if(art==='lang'){kappe();
    const b=new THREE.Mesh(new THREE.BoxGeometry(1.0,1.0,.28),hm);b.position.set(0,-.15,-.5);headG.add(b);
    for(const s of[-1,1]){const sd=new THREE.Mesh(new THREE.BoxGeometry(.2,.8,.5),hm);sd.position.set(s*.52,-.1,-.2);headG.add(sd);}}
  else kappe(); /* 'kurz' und alles Unbekannte */
}
export function person(look){
  const L=Object.assign({haut:0xe6b592,haare:0x2a1a10,frisur:'kurz',oberteil:0x17171b,oberteilArt:'hoodie',kordeln:false,groesse:1,accessoire:'keins'},look);
  const g=new THREE.Group();const M=c=>mat(c,{roughness:.7});
  const art=L.oberteilArt,akz=L.akzent!==undefined?L.akzent:0xeeeeee;
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(.48,.6,.95,14),M(L.oberteil));torso.position.y=.5;g.add(torso);
  if(art==='hoodie'){const hood=new THREE.Mesh(new THREE.SphereGeometry(.42,14,10,0,Math.PI*2,0,Math.PI/2),M(L.oberteil));hood.position.set(0,.95,-.2);hood.rotation.x=-.5;g.add(hood);
    if(L.kordeln)for(const s of[-1,1]){const st=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.35,5),M(0xeeeeee));st.position.set(s*.13,.82,.5);st.rotation.x=.25;g.add(st);}}
  else if(art==='jacke'){const kr=new THREE.Mesh(new THREE.TorusGeometry(.4,.1,6,12),M(L.oberteil));kr.rotation.x=Math.PI/2;kr.position.y=.98;g.add(kr);
    const zp=new THREE.Mesh(new THREE.BoxGeometry(.05,.85,.04),M(akz));zp.position.set(0,.5,.55);g.add(zp);}
  const headG=new THREE.Group();headG.position.y=1.48;g.add(headG);
  headG.add(new THREE.Mesh(new THREE.SphereGeometry(.56,24,18),M(L.haut)));
  for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),M(0x111111));e.position.set(s*.2,.06,.51);headG.add(e);
    const b=new THREE.Mesh(new THREE.BoxGeometry(.2,.04,.04),M(L.haare));b.position.set(s*.2,.2,.5);b.rotation.z=-s*.15;headG.add(b);}
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(.18,.04,.04),M(0x6a2f25));mouth.position.set(.05,-.2,.53);headG.add(mouth);
  frisur(headG,M,FRISUREN.includes(L.frisur)?L.frisur:'kurz',L.haare);
  const arms=[];
  for(const s of[-1,1]){const p=new THREE.Group();p.position.set(s*.55,.85,0);
    if(art==='tshirt'){const a=new THREE.Mesh(new THREE.CylinderGeometry(.13,.125,.3,8),M(L.oberteil));a.position.y=-.15;p.add(a);const u=new THREE.Mesh(new THREE.CylinderGeometry(.115,.1,.5,8),M(L.haut));u.position.y=-.5;p.add(u);}
    else{const a=new THREE.Mesh(new THREE.CylinderGeometry(.13,.12,.75,8),M(L.oberteil));a.position.y=-.35;p.add(a);}
    const hd=new THREE.Mesh(new THREE.SphereGeometry(.14,8,6),M(L.haut));hd.position.y=-.75;p.add(hd);g.add(p);arms.push(p);}
  const wheel=new THREE.Mesh(new THREE.TorusGeometry(.32,.05,8,20),M(0x1a1a1a));wheel.position.set(0,.55,.78);wheel.rotation.x=-.5;g.add(wheel);
  let tip=null;const acc=L.accessoire;
  if(acc==='zigarette'){const cg=new THREE.Group();cg.position.set(.14,-.2,.52);cg.rotation.set(.25,.35,0);
    const cig=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.42,8),M(0xf4f1ea));cig.rotation.x=Math.PI/2;cig.position.z=.21;cg.add(cig);
    const filt=new THREE.Mesh(new THREE.CylinderGeometry(.037,.037,.1,8),M(0xd59a4a));filt.rotation.x=Math.PI/2;filt.position.z=.04;cg.add(filt);
    tip=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),new THREE.MeshBasicMaterial({color:0xff5a1a}));tip.position.z=.43;cg.add(tip);headG.add(cg);}
  else if(acc==='cap'){const cm=M(L.akzent!==undefined?L.akzent:0xd7263d);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(.63,16,10,0,Math.PI*2,0,Math.PI*.46),cm);dome.rotation.x=-.12;dome.position.y=.06;headG.add(dome);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(.72,.05,.44),cm);brim.position.set(0,.2,.7);brim.rotation.x=.1;headG.add(brim);}
  else if(acc==='brille'){const bm=M(L.akzent!==undefined?L.akzent:0x222222);
    for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.TorusGeometry(.14,.025,6,14),bm);r.position.set(s*.2,.06,.54);headG.add(r);}
    const br=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,.025),bm);br.position.set(0,.08,.55);headG.add(br);}
  else if(acc==='sonnenbrille'){const sm=M(0x0d0d10);
    for(const s of[-1,1]){const l=new THREE.Mesh(new THREE.BoxGeometry(.32,.2,.05),sm);l.position.set(s*.2,.06,.54);l.rotation.z=-s*.08;headG.add(l);}
    const br=new THREE.Mesh(new THREE.BoxGeometry(.9,.04,.05),sm);br.position.set(0,.13,.53);headG.add(br);}
  else if(acc==='kopfhoerer'){const km=M(L.akzent!==undefined?L.akzent:0x2b2f3a);
    const band=new THREE.Mesh(new THREE.TorusGeometry(.68,.04,6,16,Math.PI),km);band.position.y=.02;headG.add(band);
    for(const s of[-1,1]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.14,10),km);c.rotation.z=Math.PI/2;c.position.set(s*.62,0,0);headG.add(c);}}
  g.scale.setScalar(L.groesse);
  return{g,arms,headG,tip,lookY:0};
}

/* ---------- Auto-Modelle ---------- */
const box=(body,sx,sy,sz,m,x,y,z,rx=0)=>addMesh(body,new THREE.BoxGeometry(sx,sy,sz),m,x,y,z,rx);
function wheelSet(body,list,r,w,tire,rim){const wheels=[],wg=new THREE.CylinderGeometry(r,r,w,20),rg=new THREE.CylinderGeometry(r*.58,r*.58,w+.02,12),tm=mat(tire,{roughness:.7}),rm=mat(rim,{metalness:.8,roughness:.3});
  for(const [x,y,z] of list){const g=new THREE.Group();g.position.set(x,y,z);const spin=new THREE.Group();const t=new THREE.Mesh(wg,tm);t.rotation.z=Math.PI/2;const rr=new THREE.Mesh(rg,rm);rr.rotation.z=Math.PI/2;const sp=new THREE.Mesh(new THREE.BoxGeometry(w+.04,r*1.05,r*.2),rm);spin.add(t,rr,sp);g.add(spin);body.add(g);wheels.push({w:g,spin,front:z>0});}
  wheels.r=r;return wheels;}
const W4=(x,y,z)=>[[x,y,z],[-x,y,z],[x,y,-z],[-x,y,-z]];
/* Texturen mit Zufall bzw. Schrift: erst nach dem Laden der Schriften bauen (initCarAssets) */
let filterTex=null,leerTex=null;
export function initCarAssets(){
  filterTex=cv(128,128,g=>{g.fillStyle='#cf8a3e';g.fillRect(0,0,128,128);for(let i=0;i<400;i++){g.fillStyle=Math.random()<.5?'#a8662a':'#e8b06a';g.fillRect(Math.random()*128,Math.random()*128,2,2);}});
  leerTex=cv(256,128,g=>{g.fillStyle='#f2c230';g.fillRect(0,0,256,128);g.fillStyle='#1b2130';g.font='900 italic 80px "Exo 2", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('LEER',128,68);});
}
export const BUILD={
  standard(body,col=0x1f7df0,acc=0x0d0f14){
    const pm=mat(col,{roughness:.35,metalness:.45}),am=mat(acc,{roughness:.5,metalness:.2}),dm=mat(0x15171c,{roughness:.6});
    box(body,2.2,.55,4.1,pm,0,.68,0);box(body,2.0,.3,1.5,pm,0,1.0,1.3,.16);box(body,2.26,.2,4.16,am,0,.46,0);box(body,2.0,.5,1.1,pm,0,1.1,-1.5);
    box(body,.12,.45,.2,dm,.7,1.5,-1.85);box(body,.12,.45,.2,dm,-.7,1.5,-1.85);box(body,2.45,.1,.65,am,0,1.75,-1.95,-.12);
    box(body,1.9,.55,.06,new THREE.MeshStandardMaterial({color:0x9fd0ff,transparent:true,opacity:.35,roughness:.05}),0,1.35,.62,-.5);
    const hl=new THREE.MeshBasicMaterial({color:0xfff6d0}),tl=new THREE.MeshBasicMaterial({color:0xff2a2a});
    for(const s of[-1,1]){box(body,.45,.14,.05,hl,s*.68,.8,2.06);box(body,.45,.12,.05,tl,s*.68,.85,-2.06);}
    addMesh(body,new THREE.CylinderGeometry(.28,.34,.4,12),dm,0,.75,-2.15,Math.PI/2);
    return{wheels:wheelSet(body,W4(1.15,.58,1.35),.58,.48,0x15171c,0xcfd5de),flameAt:[.75,-2.35],flameCol:col===0x1f7df0?0x6fc3ff:0xffa040,perAt:[0,.8,-.3,1]};
  },
  kippe(body,gold=false){
    const paper=gold?mat(0xe0b44a,{metalness:.85,roughness:.25,emissive:0x3a2a00}):mat(0xf6f3ec,{roughness:.8});
    const filt=gold?mat(0xfff8e6,{roughness:.6}):new THREE.MeshStandardMaterial({map:filterTex,roughness:.8});
    const cyl=(r,len,m,z)=>addMesh(body,new THREE.CylinderGeometry(r,r,len,28),m,0,.98,z,Math.PI/2);
    cyl(.8,2.9,paper,.45);cyl(.81,1.1,filt,-1.55);cyl(.815,.09,gold?mat(0xffffff):mat(0xd9b24a,{metalness:.7}),-.98);cyl(.79,.16,mat(0x6b6b6b,{roughness:1}),1.98);
    const ember=new THREE.Mesh(new THREE.SphereGeometry(.78,20,12),new THREE.MeshStandardMaterial({color:0xff5a10,emissive:0xff3a00,emissiveIntensity:1.5}));ember.scale.set(1,1,.22);ember.position.set(0,.98,2.07);body.add(ember);
    addMesh(body,new THREE.CircleGeometry(.48,20),mat(0x111111),0,1.785,.15,-Math.PI/2);
    return{wheels:wheelSet(body,W4(.84,.42,1.3),.42,.3,0x15171c,gold?0xe0b44a:0xcfd5de),flameAt:[.98,-2.15],flameCol:gold?0xffd54a:0xff7a2a,perAt:[0,1.15,.15,.7],extra:{ember}};
  },
  rucksack(body){
    const navy=mat(0x2b3445,{roughness:.85}),lite=mat(0x3d4a63,{roughness:.85}),yel=mat(0xf2c230,{metalness:.4,roughness:.4});
    box(body,2.3,1.3,3.8,navy,0,.98,0);box(body,2.0,.34,3.5,navy,0,1.78,0);
    box(body,1.7,.9,.45,lite,0,.88,2.1);box(body,1.5,.05,.05,yel,0,1.21,2.34);box(body,.08,.22,.04,yel,.5,1.1,2.35);
    for(const s of[-1,1]){box(body,.3,.7,1.2,lite,s*1.3,.85,0);
      const st=addMesh(body,new THREE.TorusGeometry(.55,.09,6,14,Math.PI),lite,s*.55,1.05,-1.92);st.rotation.set(0,Math.PI/2,-Math.PI/2);
      addMesh(body,new THREE.PlaneGeometry(1.2,.6),new THREE.MeshStandardMaterial({map:leerTex,roughness:.7}),s*1.46,1.05,-.2,0,s*Math.PI/2);}
    addMesh(body,new THREE.CircleGeometry(.55,20),mat(0x0b0d12),0,1.96,-.2,-Math.PI/2);
    return{wheels:wheelSet(body,W4(1.15,.5,1.35),.5,.4,0x15171c,0xcfd5de),flameAt:[.9,-2.05],flameCol:0x9be15d,perAt:[0,1.35,-.2,.8]};
  },
  bobby(body){
    const red=mat(0xe31d1d,{roughness:.3,metalness:.1}),wht=mat(0xffffff,{roughness:.4}),blk=mat(0x111111);
    box(body,1.6,.55,2.9,red,0,.8,-.1);
    const nose=addMesh(body,new THREE.SphereGeometry(.8,20,14),red,0,.85,1.3);nose.scale.set(1,.62,.9);
    box(body,.9,.28,1.0,blk,0,1.2,-.7);box(body,.9,.5,.15,red,0,1.4,-1.25);
    addMesh(body,new THREE.CylinderGeometry(.07,.07,.75,8),wht,0,1.3,1.0,-.3);
    addMesh(body,new THREE.CylinderGeometry(.06,.06,1.1,8),wht,0,1.65,.9,0,0,Math.PI/2);
    for(const s of[-1,1])addMesh(body,new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({color:0xfff2a0}),s*.45,.95,1.95);
    return{wheels:wheelSet(body,W4(.86,.45,1.15),.45,.36,0x111111,0xffffff),flameAt:[.8,-1.65],flameCol:0xff4a4a,perAt:[0,1.2,-.55,.88]};
  },
  feuerzeug(body){
    const plast=new THREE.MeshStandardMaterial({color:0xff6a00,transparent:true,opacity:.62,roughness:.15});
    const fuel=new THREE.MeshStandardMaterial({color:0xffc080,transparent:true,opacity:.5,roughness:.1});
    const metal=mat(0xc9ced6,{metalness:.9,roughness:.25});
    box(body,1.9,1.2,3.0,plast,0,1.0,-.5);box(body,1.6,.55,2.7,fuel,0,.72,-.5);box(body,1.95,1.25,1.0,metal,0,1.02,1.5);
    addMesh(body,new THREE.CylinderGeometry(.3,.3,.55,14),mat(0x555a62,{metalness:.8,roughness:.4}),0,1.8,1.25,0,0,Math.PI/2);
    box(body,.36,.18,.36,metal,0,1.73,1.8);
    const topFlame=new THREE.Group();topFlame.userData.nofit=true;topFlame.position.set(0,1.85,1.8);body.add(topFlame);
    const c1=new THREE.Mesh(new THREE.ConeGeometry(.24,1.1,12),new THREE.MeshBasicMaterial({color:0xff8a1a,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));c1.position.y=.55;topFlame.add(c1);
    const c2=new THREE.Mesh(new THREE.ConeGeometry(.11,.55,10),new THREE.MeshBasicMaterial({color:0xfff2b0,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));c2.position.y=.3;topFlame.add(c2);
    return{wheels:wheelSet(body,W4(1.05,.45,1.25),.45,.36,0x15171c,0xcfd5de),flameAt:[.9,-2.05],flameCol:0xff9a1a,perAt:[0,1.58,-.9,.75],extra:{topFlame}};
  },
  goldkippe(body){return BUILD.kippe(body,true);}
};
/* ---------- Passung an die Hitbox ----------
   Die Modelle sind oben in "Modell-Einheiten" gebaut (ca. 4,3 lang). buildModel misst die Karosserie samt Rädern
   (ohne Fahrer, Boost-Flamme, Feuerzeug-Flamme), skaliert sie gleichmäßig auf die Länge der Octane-Hitbox, setzt die
   Räderspur so, dass auch die Breite passt, und schiebt alles so, dass die Radunterkante auf der Fahrfläche steht
   (Ursprung = CARH darüber) und die Boxmitte auf der Hitbox-Mitte liegt. Fallback-Werte = Octane (RocketSim). */
const UU=C.UU||2.6/91.25;
export const HB=C.CAR_HB||{L:120.507*UU,W:86.6994*UU,H:38.6591*UU,offF:13.8757*UU,offU:20.755*UU};
export const CAR_Y=C.CAR_HB?C.CARH:17.0*UU;
const LEN_TOL=1.06,WID_TOL=.95;
function fitBox(root){root.updateMatrixWorld(true);const bb=new THREE.Box3(),t=new THREE.Box3();
  const walk=o=>{if(o.userData.nofit)return;if(o.isMesh){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);bb.union(t);}for(const k of o.children)walk(k);};
  walk(root);return bb;}
/* Debug: Hitbox als Drahtgitter, per ?hitbox in der URL oder Taste F9 (standardmäßig aus) */
const hbBoxes=[];let hbOn=false;
try{hbOn=/[?&]hitbox/.test(location.search);}catch(e){}
function hbToggle(){hbOn=!hbOn;for(const h of hbBoxes)h.visible=hbOn;}
try{addEventListener('keydown',e=>{if(e.code==='F9'){e.preventDefault();hbToggle();}});}catch(e){}
function hitboxLines(){const h=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(HB.W,HB.H,HB.L)),new THREE.LineBasicMaterial({color:0x00ff66,depthTest:false}));
  h.position.set(0,HB.offU,HB.offF);h.renderOrder=20;h.visible=hbOn;hbBoxes.push(h);return h;}
export function buildModel(skin,driverId,orange=false){
  const root=new THREE.Group(),body=new THREE.Group(),shell=new THREE.Group();root.add(body);body.add(shell);
  const r=orange?BUILD.standard(shell,0xff7a12,0xffffff):BUILD[skin](shell);
  /* 1) Länge bestimmt den Maßstab, 2) Räderspur zieht die Breite nach */
  let bb=fitBox(shell),sz=new THREE.Vector3();bb.getSize(sz);
  const s=HB.L*LEN_TOL/sz.z;
  const dx=(HB.W*WID_TOL/s-sz.x)/2;
  if(Math.abs(dx)>.01){for(const w of r.wheels)w.w.position.x+=Math.sign(w.w.position.x)*dx;bb=fitBox(shell);bb.getSize(sz);}
  const cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
  /* Reicht die Räderspur nicht (breite Seitentaschen): Hülle leicht in x strecken (nur Breite, Räder bleiben rund) */
  const sxr=Math.max(.9,Math.min(1.15,HB.W*WID_TOL/(sz.x*s)));
  shell.scale.set(s*sxr,s,s);
  shell.position.set(-cx*s,-CAR_Y-bb.min.y*s,HB.offF-cz*s);
  /* Fahrer und Flamme sitzen neben der Hülle (damit visuals.js sie frei skalieren darf) und folgen ihrer Transformation */
  const at=(x,y,z)=>new THREE.Vector3(x,y,z).multiplyScalar(s).add(shell.position);
  const per=person(driverById(driverId).look);per.g.position.copy(at(r.perAt[0],r.perAt[1],r.perAt[2]));per.g.scale.multiplyScalar(r.perAt[3]*s*1.12);body.add(per.g);
  const flameRoot=new THREE.Group();flameRoot.position.copy(at(0,r.flameAt[0],r.flameAt[1]));flameRoot.scale.setScalar(s);body.add(flameRoot);
  const flame=new THREE.Group();flameRoot.add(flame);
  const f1=new THREE.Mesh(new THREE.ConeGeometry(.34,1.9,12),new THREE.MeshBasicMaterial({color:r.flameCol,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));f1.rotation.x=-Math.PI/2;f1.position.z=-.95;flame.add(f1);
  const f2=new THREE.Mesh(new THREE.ConeGeometry(.17,1.1,10),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));f2.rotation.x=-Math.PI/2;f2.position.z=-.55;flame.add(f2);flame.visible=false;
  body.traverse(o=>{if(o.isMesh&&o.material.blending!==THREE.AdditiveBlending&&!o.material.transparent)o.castShadow=true;});
  root.add(hitboxLines());
  scene.add(root);
  return{root,body,shell,wheels:r.wheels,wheelR:r.wheels.r*s,scale:s,flame,per,flameCol:r.flameCol,extra:r.extra||{},skin,driver:driverId};
}
export function makeTag(text,col){const t=cv(512,128,(g,w,h)=>{g.font='italic 900 66px "Exo 2", sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineWidth=12;g.strokeStyle='rgba(0,0,0,.65)';g.strokeText(text,w/2,h/2);g.fillStyle=col;g.fillText(text,w/2,h/2);});
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.scale.set(5,1.25,1);s.renderOrder=10;scene.add(s);return s;}
/* Namensschilder pro Team; werden neu gebaut, wenn sich der Fahrer eines Autos ändert */
export const tags=[];
export function setTag(team,driverId){
  const d=driverById(driverId),old=tags[team];
  if(old){scene.remove(old);old.material.map.dispose();old.material.dispose();}
  tags[team]=makeTag(d.name,d.farbe);
}
export function buildTags(){setTag(0,rene.driver);setTag(1,julius.driver);}
/* Auto und Fahrer des Spielers setzen (baut nur neu, wenn sich etwas ändert) */
export function setLook(skin,driverId){
  const m=rene.model;
  if(rene.driver!==driverId){rene.driver=driverId;if(tags[0])setTag(0,driverId);}
  if(m&&m.skin===skin&&m.driver===driverId)return;
  if(m){scene.remove(m.root);m.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
  rene.model=buildModel(skin,driverId,false);
}
