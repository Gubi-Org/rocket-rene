/* ---------- Lobby-Bühne ----------
   Im Hintergrund der Lobby stehen alle Mitglieder (und Bots als Sigma-Bots): hinten das Auto, davor der Fahrer, darüber der Name.
   Ich stehe vorn in der Mitte (stageLayout in logic.js). Die Arena bleibt sichtbar; die Spiel-Autos und der Ball sind ausgeblendet.
   Kosten: je Platz ein Podest (2 Meshes), ein Auto (Klon einer zwischengespeicherten Vorlage: gleiche Geometrie und Materialien),
   eine stehende Figur (ca. 25 Meshes, nur bei Wechsel des Fahrers neu gebaut) und ein Namensschild (1 Sprite).
   Aufruf: camera.js ruft stageFrame(dt) im Zustand 'menu' und stageOff() sonst; lobby.js füttert stageSet(entries, myPid). */
import * as THREE from '../../vendor/three/three.module.js';
import {scene,camera,cv} from '../render.js';
import {buildModel,person,CAR_Y} from '../carmodel.js';
import {driverById} from '../config/drivers.js';
import {SKINS} from '../config/skins.js';
import {G} from '../state.js';
import {cars,rene,julius} from '../car.js';
import {ball} from '../ball.js';
import {SETTINGS} from '../settings.js';
import {freeTag} from '../visuals.js';
import {stageLayout,layoutBounds} from './logic.js';

const TEAM_HEX=[0x1f86ff,0xff8a1a],TEAM_TXT=['#5fb0ff','#ffa040'];
const FIG_SCALE=.72,LEG=1.15,TAG_Y=3.35,FOV=36;
const root=new THREE.Group();root.visible=false;root.name='lobbyStage';scene.add(root);

/* gemeinsame Teile der Podeste */
const DISC=new THREE.CylinderGeometry(3.05,3.05,.12,36),RING=new THREE.RingGeometry(2.78,3.0,48);
const DISC_MAT=new THREE.MeshStandardMaterial({color:0x0d1730,roughness:.4,metalness:.35});
const RING_MAT=TEAM_HEX.map(c=>new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide}));
const ME_MAT=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.9});
const ME_RING=new THREE.RingGeometry(3.08,3.2,48);
const LEG_GEO=new THREE.CylinderGeometry(.2,.17,1,10),SHOE_GEO=new THREE.BoxGeometry(.36,.2,.62);
const PANTS=new THREE.MeshStandardMaterial({color:0x232a3d,roughness:.7}),SHOE=new THREE.MeshStandardMaterial({color:0x111318,roughness:.6});

let active=false,entries=[],myId=null,layout=[],dirty=true,t=0,snap=true,enterHook=null;
const insts=new Map();        // id -> Platz
const tpl=new Map();          // Auto-Vorlagen: key -> {m, refs}
let holeEl=null,holeRect=null,holeDirty=true,holeAge=0;
let camX=0,camD=70,viewKey='',lastShadow=null;
let mode='team';              // 'team' (alle Spieler), 'solo' (nur ich, groß), 'garage' (wie solo, Auto dreht sich langsam)
let offX=0,offY=0;            // weich nachgeführter Bildausschnitt (setViewOffset), springt nicht beim Seitenwechsel

const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}};
const lowQ=()=>SETTINGS.quality==='niedrig';
const calm=()=>lowQ()||reduced();

/* ---------- Auto-Vorlagen ---------- */
/* Wie im Spiel (match.js modelFor): immer der gewählte Skin; Team Orange nur mit orange-Flag (René-Mobil orange lackiert, sonst orange Boost-Flamme).
   Cache-Schlüssel enthält das Flag ("skin" bzw. "skin:o"); der sitzende Fahrer wird auf der Bühne nicht gezeigt */
const carKey=e=>(SKINS.some(s=>s.id===e.skin)?e.skin:'standard')+(e.team===1?':o':'');
function disposeTree(o){o.traverse(x=>{if(x.geometry)x.geometry.dispose();if(x.material){for(const m of [].concat(x.material)){if(m.map&&m.map.dispose&&!m.map.userData.keep)m.map.dispose();m.dispose();}}});}
function acquireCar(key){
  let v=tpl.get(key);
  if(!v){
    const orange=key.endsWith(':o'),skin=orange?key.slice(0,-2):key;
    let m;try{m=buildModel(skin,'rene',orange);}catch(e){m=buildModel('standard','rene',orange);}
    scene.remove(m.root);if(m.per&&m.per.g)m.per.g.visible=false;
    v={m,refs:0};tpl.set(key,v);
    if(tpl.size>10)for(const [k,o] of tpl)if(o.refs===0&&k!==key){disposeTree(o.m.root);tpl.delete(k);if(tpl.size<=10)break;}
  }
  v.refs++;
  const c=v.m.root.clone(true);c.visible=true;c.userData.tplKey=key;
  return c;
}
function releaseCar(c){if(!c)return;if(c.parent)c.parent.remove(c);const v=tpl.get(c.userData.tplKey);if(v)v.refs=Math.max(0,v.refs-1);}

/* ---------- stehende Figur (Fahrer aus carmodel.person, dazu Beine und Schuhe) ---------- */
function buildFigure(driverId){
  const d=driverById(driverId),p=person(d.look);
  /* Lenkrad der sitzenden Figur entfernen (Torus bei y .55, z .78) */
  const wheel=p.g.children.find(o=>o.isMesh&&o.geometry&&o.geometry.type==='TorusGeometry'&&Math.abs(o.position.z-.78)<1e-3&&Math.abs(o.position.y-.55)<1e-3);
  if(wheel){p.g.remove(wheel);wheel.geometry.dispose();wheel.material.dispose();}
  const k=p.g.scale.y||1,fig=new THREE.Group();
  p.g.position.y=LEG*k;fig.add(p.g);
  for(const s of[-1,1]){
    const leg=new THREE.Mesh(LEG_GEO,PANTS);leg.scale.y=LEG*k;leg.position.set(s*.3*k,LEG*k/2,0);fig.add(leg);
    const sh=new THREE.Mesh(SHOE_GEO,SHOE);sh.scale.setScalar(k);sh.position.set(s*.3*k,.1*k,.12*k);fig.add(sh);
  }
  fig.scale.setScalar(FIG_SCALE);
  p.arms.forEach((a,i)=>{a.rotation.x=0;a.rotation.z=i?.12:-.12;});
  return{g:fig,per:p,k,driver:driverId};
}
function freeFigure(f){
  if(!f)return;if(f.g.parent)f.g.parent.remove(f.g);
  f.g.traverse(o=>{if(o.geometry&&o.geometry!==LEG_GEO&&o.geometry!==SHOE_GEO)o.geometry.dispose();if(o.material&&o.material!==PANTS&&o.material!==SHOE)o.material.dispose();});
}

/* ---------- Namensschild ---------- */
function makeNameTag(text,col){
  const tx=cv(512,128,(g,w,h)=>{
    let fs=72;g.font=`italic 900 ${fs}px "Exo 2",sans-serif`;
    while(fs>28&&g.measureText(text).width>w-40){fs-=4;g.font=`italic 900 ${fs}px "Exo 2",sans-serif`;}
    g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=12;g.strokeStyle='rgba(0,0,0,.72)';g.strokeText(text,w/2,h/2);g.fillStyle=col;g.fillText(text,w/2,h/2);});
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,depthTest:false,transparent:true,fog:false}));
  s.scale.set(4.6,1.15,1);s.renderOrder=10;return s;
}
function freeTagSprite(s){if(!s)return;if(s.parent)s.parent.remove(s);s.material.map.dispose();s.material.dispose();}

/* ---------- Plätze ---------- */
function shadows(inst,on){inst.g.traverse(o=>{if(o.isMesh&&o!==inst.disc)o.castShadow=on&&o.material!==ME_MAT&&!o.material.transparent;});}
function createInst(e){
  const g=new THREE.Group();root.add(g);
  const disc=new THREE.Mesh(DISC,DISC_MAT);disc.position.set(0,.06,-.3);disc.receiveShadow=true;g.add(disc);
  const ring=new THREE.Mesh(RING,RING_MAT[0]);ring.rotation.x=-Math.PI/2;ring.position.set(0,.13,-.3);g.add(ring);
  const meRing=new THREE.Mesh(ME_RING,ME_MAT);meRing.rotation.x=-Math.PI/2;meRing.position.set(0,.13,-.3);g.add(meRing);
  return{id:e.id,g,disc,ring,meRing,carKey:'',car:null,figDriver:'',fig:null,tagKey:'',tag:null,x:0,z:0,yaw:0,tx:0,tz:0,tyaw:0,ph:Math.random()*6.28,fresh:true,e};
}
function syncInst(inst,e,lay){
  inst.e=e;
  inst.ring.material=RING_MAT[e.team===1?1:0];inst.meRing.visible=!!lay.me;
  const ck=carKey(e);
  if(inst.carKey!==ck){releaseCar(inst.car);inst.car=acquireCar(ck);inst.carKey=ck;inst.g.add(inst.car);inst.car.position.set(1.0,CAR_Y,-1.5);shadows(inst,!lowQ());}
  if(inst.figDriver!==e.driver||!inst.fig){freeFigure(inst.fig);inst.fig=buildFigure(e.driver);inst.figDriver=e.driver;inst.g.add(inst.fig.g);inst.fig.g.position.set(-1.3,0,1.2);shadows(inst,!lowQ());}
  const tk=e.name+'|'+(e.team===1?1:0);
  if(inst.tagKey!==tk){freeTagSprite(inst.tag);inst.tag=makeNameTag(e.name,TEAM_TXT[e.team===1?1:0]);inst.tagKey=tk;inst.g.add(inst.tag);inst.tag.position.set(-.3,TAG_Y,.4);}
  inst.tx=lay.x;inst.tz=lay.z;inst.tyaw=lay.yaw;
  if(inst.fresh||calm()){inst.x=inst.tx;inst.z=inst.tz;inst.yaw=inst.tyaw;inst.fresh=false;}
}
function freeInst(inst){
  releaseCar(inst.car);freeFigure(inst.fig);freeTagSprite(inst.tag);
  root.remove(inst.g);
}
/* Figuren abgleichen: neue anlegen, nicht mehr vorhandene entfernen, Änderungen übernehmen */
function sync(){
  dirty=false;
  layout=stageLayout(entries,myId);
  const ids=new Set(entries.map(e=>e.id));
  for(const [id,inst] of insts)if(!ids.has(id)){freeInst(inst);insts.delete(id);}
  for(const e of entries){
    const lay=layout.find(l=>l.id===e.id);if(!lay)continue;
    let inst=insts.get(e.id);if(!inst){inst=createInst(e);insts.set(e.id,inst);}
    syncInst(inst,e,lay);
  }
}

/* ---------- öffentliche Schnittstelle ---------- */
/* Figuren setzen (aus lobby.js, bei jeder Änderung); gebaut wird erst, wenn die Bühne sichtbar ist */
export function stageSet(list,myPid){entries=list||[];myId=myPid;dirty=true;holeDirty=true;}
/* Das Element, in dessen Rechteck die Figuren erscheinen sollen (der freie Bereich zwischen den Panels) */
export function stageHole(el){holeEl=el;holeDirty=true;}
export function stageOnEnter(fn){enterHook=fn;}
/* Ansicht je Menüseite: Startseite/Einstellungen 'solo', Lobby 'team', Garage 'garage' */
export function stageMode(m){if(m!==mode){mode=m;holeDirty=true;}}
export const stageActive=()=>active;
/* Kosten: Anzahl Plätze und Meshes unter der Bühne */
export function stageStats(){let meshes=0,sprites=0;root.traverse(o=>{if(o.isMesh)meshes++;else if(o.isSprite)sprites++;});return{slots:insts.size,meshes,sprites,templates:tpl.size};}

function enter(){
  active=true;root.visible=true;snap=true;
  /* Spiel-Autos, Namensschilder und Ball der Menü-Autos wegsetzen; ohne Autos rechnet die Physik im Hintergrund fast nichts */
  for(const c of new Set([...cars,rene,julius])){if(c.model)c.model.root.visible=false;freeTag(c);}
  cars.length=0;G.inMenuCars=false;
  ball.mesh.visible=false;G.camSnap=true;
  dirty=true;holeDirty=true;
  if(enterHook)enterHook();
}
export function stageOff(){
  if(!active)return;
  active=false;root.visible=false;
  camera.clearViewOffset();viewKey='';
}
addEventListener('resize',()=>{holeDirty=true;});

function readHole(dt){
  holeAge+=dt;
  if(!holeDirty&&holeAge<.6)return;
  holeDirty=false;holeAge=0;
  const W=innerWidth,H=innerHeight;let r=null;
  if(holeEl){const b=holeEl.getBoundingClientRect();/* Nur ein sinnvolles Loch zählt (Größe und Lage im Bild); sonst die ganze Fläche statt eines leeren Ausschnitts */
    const ok=b.width>120&&b.height>120&&b.right>0&&b.bottom>0&&b.left<W&&b.top<H&&isFinite(b.left+b.top);
    if(ok)r={w:Math.min(b.width,W),h:Math.min(b.height,H),cx:Math.max(W*.15,Math.min(W*.9,b.left+b.width/2)),cy:Math.max(H*.12,Math.min(H*.9,b.top+b.height/2))};}
  holeRect=r||{w:W,h:H,cx:W/2,cy:H/2};
}
/* Kamera: Abstand so, dass alle Figuren in das freie Rechteck passen; der Bildausschnitt wird dorthin verschoben (setViewOffset) */
function frameCamera(dt){
  const W=innerWidth,H=innerHeight,b=layoutBounds(layout);
  const tight=mode!=='team';
  const worldW=Math.max(tight?6.4:11,(b.maxX-b.minX)+7),worldH=(tight?4.4:5.6)+(b.rows-1)*2.2;
  const tanH=Math.tan(FOV*Math.PI/360);
  const ppu=Math.min(holeRect.w*.94/worldW,holeRect.h*.94/worldH,H/(2*tanH*(tight?8.5:17)));
  const d=H/(2*tanH*ppu);
  const k=snap?1:1-Math.exp(-5*dt);
  camD+=(d-camD)*k;camX+=(b.cx-camX)*k;
  const sway=calm()?0:Math.sin(t*.22)*.1;
  const midY=(tight?1.3:1.9)+(b.rows-1)*.3,zc=b.rows>1?-2.4:0;
  const az=sway+(tight?-.32:0); /* Start und Garage: leichter Blick von schräg vorne */
  camera.up.set(0,1,0);
  camera.position.set(camX+Math.sin(az)*camD,midY+camD*(tight?.03:.07)+(tight?.35:.8),zc+Math.cos(az)*camD);
  camera.lookAt(camX,midY,zc);
  camera.fov=FOV;
  const tx=W/2-holeRect.cx,ty=H/2-holeRect.cy;
  if(snap||calm()){offX=tx;offY=ty;}else{offX+=(tx-offX)*k;offY+=(ty-offY)*k;if(Math.abs(tx-offX)<.5)offX=tx;if(Math.abs(ty-offY)<.5)offY=ty;}
  const ox=Math.round(offX),oy=Math.round(offY),key=ox+'|'+oy+'|'+W+'|'+H;
  if(key!==viewKey){viewKey=key;camera.setViewOffset(W,H,ox,oy,W,H);}
  else camera.updateProjectionMatrix();
}
/* Idle: Atmen, Armpendeln, Kopf schaut sich um, Auto schwingt leicht; bei Qualität niedrig oder "Bewegung reduzieren" alles still */
function animate(dt){
  const still=calm();
  for(const inst of insts.values()){
    if(!still){const k=1-Math.exp(-6*dt);inst.x+=(inst.tx-inst.x)*k;inst.z+=(inst.tz-inst.z)*k;inst.yaw+=(inst.tyaw-inst.yaw)*k;}
    else{inst.x=inst.tx;inst.z=inst.tz;inst.yaw=inst.tyaw;}
    inst.g.position.set(inst.x,0,inst.z);
    const f=inst.fig,ph=inst.ph;
    if(inst.tag)inst.tag.visible=mode==='team'; /* Name steht auf Start und Garage in der Spielerkarte bzw. im Feld */
    if(inst.car)inst.car.rotation.y=mode==='garage'&&!still?inst.yaw+t*.5:inst.yaw+(still?0:Math.sin(t*.45+ph)*.16);
    if(f){
      const per=f.per;
      per.g.scale.y=f.k*(1+(still?0:Math.sin(t*1.9+ph)*.012));
      per.headG.rotation.y=still?-.15:Math.sin(t*.5+ph)*.32-.1;
      if(!still){per.arms[0].rotation.x=Math.sin(t*1.3+ph)*.05;per.arms[1].rotation.x=Math.sin(t*1.3+ph+1.4)*.05;}
      f.g.rotation.y=-inst.yaw*.35; /* Fahrer dreht sich ein wenig zur Mitte */
    }
  }
}
/* Pro Frame im Zustand 'menu' (camera.js): Bühne bereit machen, Figuren abgleichen, bewegen, Kamera setzen */
export function stageFrame(dt){
  if(!active)enter();
  t+=dt;
  const low=lowQ();
  if(lastShadow!==low){lastShadow=low;for(const i of insts.values())shadows(i,!low);}
  if(dirty)sync();
  readHole(dt);
  animate(dt);
  frameCamera(dt);
  snap=false;
}
