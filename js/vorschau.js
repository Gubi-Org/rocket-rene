/* Vorschau-Seite (vorschau.html): zeigt jeden Fahrer und jeden neuen Skin in einer eigenen Kachel.
   Ein gemeinsamer WebGLRenderer (der aus render.js) zeichnet per Viewport + Scissor in alle Kacheln.
   Fahrer und Autos kommen aus dem Spielcode (carmodel.js, drivers.js, skins.js), nichts ist nachgebaut. */
import * as THREE from '../vendor/three/three.module.js';
import {renderer} from './render.js';
import {loadFonts} from './platform.js';
import {initCarAssets,buildModel,CAR_Y} from './carmodel.js';
import {DRIVERS,spruchVon} from './config/drivers.js';
import {SKINS} from './config/skins.js';
import {neuerEmote,playEmote,updEmote} from './emotes.js';

const NEUE_SKINS=['rollstuhl','laptop','uhr','rakete','ungarn','breitbau','buerostuhl'];
const HINTERGRUND=0x0a1230,KACHEL=0x101c42;
const kacheln=[];

function szene(){
  const sc=new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xc8dcff,0x1c2a18,.95));
  const sun=new THREE.DirectionalLight(0xffffff,1.1);sun.position.set(3,7,5);sc.add(sun);
  const boden=new THREE.Mesh(new THREE.CircleGeometry(3.2,32),new THREE.MeshStandardMaterial({color:0x16224a,roughness:.9}));
  boden.rotation.x=-Math.PI/2;boden.position.y=-CAR_Y-.01;sc.add(boden);
  return sc;
}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}

/* Fahrer-Kachel: Fahrer im René-Mobil, Kamera nah am Oberkörper, das Auto schwenkt langsam hin und her (Gesicht bleibt sichtbar) */
function fahrerKachel(d,idx){
  const sc=szene(),m=buildModel('standard',d.id);sc.add(m.root); /* buildModel hängt in die Spielszene, hier umhängen */
  m.root.updateMatrixWorld(true);
  const pb=new THREE.Box3().setFromObject(m.per.g),ph=pb.max.y-pb.min.y,kopf=new THREE.Vector3();m.per.headG.getWorldPosition(kopf);
  const ziel=new THREE.Vector3(0,kopf.y-ph*.2,kopf.z),cam=new THREE.PerspectiveCamera(34,4/3,.05,60);
  cam.position.set(0,ziel.y+ph*.12,ziel.z+Math.max(1.6,ph*1.8));cam.lookAt(ziel);
  const car={emote:neuerEmote()};
  const k=el('div','kachel'),view=el('div','view'),fuss=el('div','fuss');
  fuss.append(el('h3','',d.name));
  const spr=el('div','spruch','');
  const knoepfe=el('div','knoepfe');
  for(const [typ,label] of [['jubel','Jubel'],['frust','Frust']]){
    const b=el('button',typ==='frust'?'frust':'',label);b.type='button';
    b.addEventListener('click',()=>{playEmote(car,d[typ].anim,2.6);const t=spruchVon(d[typ].spruch);spr.textContent=t?'„'+t+'“':'(kein Spruch)';});
    knoepfe.append(b);}
  fuss.append(knoepfe,spr);k.append(view,fuss);document.getElementById('fahrer').append(k);
  kacheln.push({view,sc,cam,tick:(t,dt)=>{m.root.rotation.y=Math.sin(t*.55+idx)*.9;updEmote(car,m.per,dt,t);}});
}

/* Skin-Kachel: Skin mit René, Auto dreht sich langsam um sich selbst */
function skinKachel(s,idx){
  const sc=szene(),m=buildModel(s.id,'rene');sc.add(m.root);
  const cam=new THREE.PerspectiveCamera(34,4/3,.1,80);cam.position.set(0,2.6,7.4);cam.lookAt(0,.3,0);
  const k=el('div','kachel'),view=el('div','view'),fuss=el('div','fuss');
  fuss.append(el('h3','',s.name),el('p','',s.desc),el('div','req',s.req||''));
  k.append(view,fuss);document.getElementById('skins').append(k);
  const car={emote:neuerEmote()};
  /* Die Uhr trägt Ziffern auf dem Display: sie schwingt um die Rückansicht (Blick des Fahrers), damit man sie lesen kann */
  const drehung=t=>s.id==='uhr'?Math.PI+Math.sin(t*.5)*.7:t*.45+idx;
  kacheln.push({view,sc,cam,tick:(t,dt)=>{m.root.rotation.y=drehung(t);updEmote(car,m.per,dt,t);}});
}

/* Größenvergleich: alle Fahrer stehend nebeneinander, ohne Auto. Jede Figur kommt mit genau dem Maßstab aus dem Auto-Modell (wie im Spiel). */
function vergleichKachel(){
  const sc=szene(),figuren=[];
  for(const d of DRIVERS){const m=buildModel('standard',d.id);const g=m.per.g;if(m.root.parent)m.root.parent.remove(m.root);g.position.set(0,0,0);g.rotation.set(0,0,0);sc.add(g);
    g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(g);figuren.push({d,g,b,w:b.max.x-b.min.x,h:b.max.y-b.min.y});}
  const gap=Math.max(...figuren.map(f=>f.w))*1.25,hm=Math.max(...figuren.map(f=>f.h)),n=figuren.length,breite=gap*(n-1);
  figuren.forEach((f,i)=>{f.g.position.set(-breite/2+i*gap,-f.b.min.y,0);f.x=f.g.position.x;});
  sc.children.find(o=>o.geometry&&o.geometry.type==='CircleGeometry').visible=false;
  const boden=new THREE.Mesh(new THREE.PlaneGeometry(breite+gap*2,gap*1.6),new THREE.MeshStandardMaterial({color:0x16224a,roughness:.9}));
  boden.rotation.x=-Math.PI/2;boden.position.y=-.01;sc.add(boden);
  const ASP=16/6,fov=30,t=Math.tan(fov*Math.PI/360),cam=new THREE.PerspectiveCamera(fov,ASP,.05,80);
  const dist=Math.max((breite/2+gap*.6)/(t*ASP),(hm/2*1.25)/t);cam.position.set(0,hm*.5,dist);cam.lookAt(0,hm*.45,0);cam.updateMatrixWorld(true);
  const k=el('div','kachel breit'),view=el('div','view breitview'),fuss=el('div','fuss');
  fuss.append(el('h3','','Größenvergleich'),el('p','','Alle Fahrer stehend im Maßstab des Spiels: René klein, Raúl sehr groß, Ben breit, Sigma-Bot mit Roboterkopf.'));
  k.append(view,fuss);document.getElementById('vergleich').append(k);
  const v=new THREE.Vector3();
  for(const f of figuren){v.set(f.x,0,0).project(cam);
    const l=el('div','name',f.d.name);l.style.left=((v.x+1)/2*100)+'%';l.style.top=((1-v.y)/2*100+2)+'%';l.style.color=f.d.farbe;view.append(l);}
  kacheln.push({view,sc,cam,tick:(tt)=>{for(const f of figuren)f.g.rotation.y=Math.sin(tt*.6+f.x)*.25;}});
}

function zeichnen(){
  const W=innerWidth,H=innerHeight;
  renderer.setScissorTest(false);renderer.setViewport(0,0,W,H);renderer.setClearColor(HINTERGRUND,1);renderer.clear();
  renderer.setScissorTest(true);renderer.setClearColor(KACHEL,1);
  for(const t of kacheln){
    const r=t.view.getBoundingClientRect();
    if(r.bottom<0||r.top>H||r.right<0||r.left>W||r.width<2||r.height<2)continue;
    const x=Math.round(r.left),y=Math.round(H-r.bottom),w=Math.round(r.width),h=Math.round(r.height);
    renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);
    t.cam.aspect=w/h;t.cam.updateProjectionMatrix();renderer.render(t.sc,t.cam);
  }
}

async function start(){
  await loadFonts();
  initCarAssets();
  DRIVERS.forEach(fahrerKachel);
  vergleichKachel();
  NEUE_SKINS.map(id=>SKINS.find(s=>s.id===id)).filter(Boolean).forEach(skinKachel);
  let letzte=performance.now();
  const frame=now=>{const dt=Math.min(.05,(now-letzte)/1000);letzte=now;
    for(const t of kacheln)t.tick(now/1000,dt);
    zeichnen();requestAnimationFrame(frame);};
  requestAnimationFrame(frame);
}
start().catch(e=>{const f=document.getElementById('fehler');f.style.display='block';f.textContent='Vorschau konnte nicht gestartet werden: '+e.message;console.error(e);});
