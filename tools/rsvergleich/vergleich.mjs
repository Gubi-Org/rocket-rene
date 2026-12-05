/* Vergleich unserer Fahrphysik (js/physics.js updateCar) mit RocketSim (btVehicleRL, vier Rad-Strahlen) bei gleichen Eingaben.
   Aufruf aus dem Projektordner:  node tools/rsvergleich/vergleich.mjs [--model=alt|rs4] [szenario ...]      (ohne Namen: alle; Standard-Modell 'alt' = Punkt-Modell, 'rs4' = Vier-Rad-Modell js/vehicle.js)
   Voraussetzung: tools\rsvergleich\build.cmd ist gelaufen (build\bin\rs_main.exe). Ausgabe: Tabelle auf der Konsole und in
   tools/rsvergleich/out/tabelle.md, Zeitreihen je Szenario als out/<name>.ours.csv und out/<name>.rs.csv (beide in unseren Achsen, uu).
   Einheiten im ganzen Skript: uu (Rocket-League-Einheiten), Tempo uu/s, Winkel Grad. Unsere Spiel-Einheiten sind uu * UU.
   Achsen: unser (x, y hoch, z) = RocketSim (x, z, y hoch), die Umrechnung macht rs_main.cpp (Kopf der Datei). */
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import * as THREE from '../../vendor/three/three.module.js';
import {UU,DT,CARH,A,RT} from '../../js/config/constants.js';
import {sdf} from '../../js/sdf.js';
import {makeState} from '../../js/car.js';
import * as P from '../../js/physics.js';
import {H} from '../../js/config/handling.js';

const HERE=dirname(fileURLToPath(import.meta.url));
const EXE=join(HERE,'build','bin','rs_main.exe');
const OUT=join(HERE,'out');
/* Fahrmodell: --model=alt (Standard) oder --model=rs4; Ausgabedateien des rs4-Laufs tragen die Endung -rs4 (die RocketSim-Seite ist bei beiden gleich) */
const MODEL=((process.argv.find(a=>a.startsWith('--model='))||'--model=alt').slice(8)==='rs4')?'rs4':'alt';
H.MODEL=MODEL;
const SUF=MODEL==='rs4'?'-rs4':'';
mkdirSync(OUT,{recursive:true});
const RAD=Math.PI/180;

/* ---------- Szenarien ----------
   Start: pos [x,z] uu, yaw Grad (0 = +z, 90 = +x), speed = Vorwaertstempo uu/s, y = Hoehe des Ursprungs (Standard 17 = am Boden).
   vdir: Richtung des Tempo-Vektors in Grad (0 = +z, 90 = +x), Standard = yaw (Tempo in Fahrtrichtung); ein anderer Wert = Auto rutscht seitlich.
   air: true = Start in der Luft (canFlip, noch nicht gesprungen). pitch/roll Grad: Lage beim Start (Nase runter / nach rechts).
   in(t): Eingaben im Tick t (0-basiert): throttle, steer, pitch (> 0 = Nase runter), roll, boost, slide, jump (gehalten). */
const hold=(t,a,b)=>t>=a&&t<b;
const S=[];
const add=s=>S.push({geom:'floor',boost:100,yaw:0,speed:0,y:17,pos:[0,0],air:false,pitch:0,roll:0,...s});
const Z0=-4400;
add({name:'beschleunigen',txt:'Beschleunigen ohne Boost (3 s Vollgas)',boost:0,pos:[0,Z0],ticks:360,in:()=>({throttle:1})});
add({name:'boost',txt:'Beschleunigen mit Boost (3 s)',boost:100,pos:[0,Z0],ticks:360,in:()=>({throttle:1,boost:true})});
add({name:'bremsen',txt:'Bremsen aus 1800 uu/s (Gas rueckwaerts, 2 s)',boost:0,pos:[0,-3000],speed:1800,ticks:240,in:()=>({throttle:-1})});
add({name:'ausrollen',txt:'Ausrollen aus 1800 uu/s ohne Gas (2 s)',boost:0,pos:[0,-3000],speed:1800,ticks:240,in:()=>({})});
for(const v of [500,1200,2000])add({name:`kurve${v}`,txt:`Kurve rechts, volle Lenkung, ${v} uu/s, Vollgas (3 s)`,boost:0,pos:[0,0],speed:v,ticks:360,in:()=>({throttle:1,steer:1})});
add({name:'powerslide',txt:'Powerslide-Kurve rechts aus 1400 uu/s (2 s)',boost:0,pos:[0,0],speed:1400,ticks:240,in:()=>({throttle:1,steer:1,slide:true})});
add({name:'powerslide_kurz',txt:'Powerslide-Kurve rechts aus 1400 uu/s, nur 0,75 s (Anfangsphase)',boost:0,pos:[0,0],speed:1400,ticks:90,in:()=>({throttle:1,steer:1,slide:true})});
/* Zusätzliche, NICHT abgestimmte Kurven-/Powerslide-Szenarien (Punkt 2/4): andere Tempi, halbe Lenkung, Lenkwechsel, Powerslide ohne Gas / mit Boost, Kurve mit Boost */
for(const v of [300,900,1700])add({name:`kurve${v}`,txt:`Kurve rechts, volle Lenkung, ${v} uu/s, Vollgas (3 s)`,boost:0,pos:[0,0],speed:v,ticks:360,in:()=>({throttle:1,steer:1})});
for(const k of [0.5,0.3])add({name:`kurve1200_${k*10}`,txt:`Kurve rechts, ${k} Lenkung, 1200 uu/s, Vollgas (3 s)`,boost:0,pos:[0,0],speed:1200,ticks:360,in:()=>({throttle:1,steer:k})});
add({name:'lenkwechsel',txt:'Lenkwechsel: 1 s rechts, dann 1,5 s links, 1200 uu/s, Vollgas',boost:0,pos:[0,0],speed:1200,ticks:300,in:t=>({throttle:1,steer:t<120?1:-1})});
add({name:'lenkwechsel_langsam',txt:'Lenkwechsel: 0,5 s rechts, dann 1,5 s links, 500 uu/s, Vollgas',boost:0,pos:[0,0],speed:500,ticks:240,in:t=>({throttle:1,steer:t<60?1:-1})});
add({name:'powerslide_1s_ohne',txt:'Powerslide rechts aus 1400 uu/s ohne Gas (1 s)',boost:0,pos:[0,0],speed:1400,ticks:120,in:()=>({steer:1,slide:true})});
add({name:'powerslide_3s_ohne',txt:'Powerslide rechts aus 1400 uu/s ohne Gas (3 s)',boost:0,pos:[0,0],speed:1400,ticks:360,in:()=>({steer:1,slide:true})});
add({name:'powerslide_1s_boost',txt:'Powerslide rechts aus 1400 uu/s mit Boost (1 s)',boost:100,pos:[0,0],speed:1400,ticks:120,in:()=>({throttle:1,steer:1,slide:true,boost:true})});
add({name:'powerslide_3s_boost',txt:'Powerslide rechts aus 1400 uu/s mit Boost (3 s)',boost:100,pos:[0,0],speed:1400,ticks:360,in:()=>({throttle:1,steer:1,slide:true,boost:true})});
add({name:'powerslide_halb',txt:'Powerslide rechts, halbe Lenkung, aus 1400 uu/s, Vollgas (2 s)',boost:0,pos:[0,0],speed:1400,ticks:240,in:()=>({throttle:1,steer:.5,slide:true})});
add({name:'kurve_boost',txt:'Kurve rechts, volle Lenkung, 1400 uu/s mit Boost (3 s)',boost:100,pos:[0,0],speed:1400,ticks:360,in:()=>({throttle:1,steer:1,boost:true})});
add({name:'kurve2000_boost',txt:'Kurve rechts, volle Lenkung, 2000 uu/s mit Boost (3 s)',boost:100,pos:[0,0],speed:2000,ticks:360,in:()=>({throttle:1,steer:1,boost:true})});
add({name:'kurve_rueck',txt:'Rückwärts-Kurve rechts, volle Lenkung, -600 uu/s, Gas rückwärts (2 s)',boost:0,pos:[0,0],speed:-600,ticks:240,in:()=>({throttle:-1,steer:1})});
add({name:'wand',txt:'Wandauffahrt: 1400 uu/s im Winkel 65 Grad auf die Seitenwand mit Rampe (2,2 s)',geom:'wall',boost:0,pos:[2400,-1500],yaw:65,speed:1400,ticks:264,in:()=>({throttle:1})});
add({name:'wand_steil',txt:'Wandauffahrt: 1400 uu/s fast senkrecht (85 Grad) auf die Seitenwand (1,9 s)',geom:'wall',boost:0,pos:[2400,-1000],yaw:85,speed:1400,ticks:228,in:()=>({throttle:1})});
/* Auto rutscht seitlich: Blick +z, Tempo 800 uu/s im Winkel 45 Grad dazu (Richtung +x/+z, auf die Wand zu), ohne Eingaben, ueber die Rampenkante Boden -> Wand (Rampe beginnt bei x = 3840) */
add({name:'rampenkante_seitlich',txt:'Rampenkante: Auto rutscht seitlich (45 Grad zur Blickrichtung) mit 800 uu/s diagonal ueber die Kante Boden -> Wand (2 s)',geom:'wall',boost:0,pos:[3650,-1500],yaw:0,vdir:45,speed:800,ticks:240,in:()=>({})});
add({name:'landung',txt:'Landung: schraeg (20 Grad Nase runter, 10 Grad Roll) aus 400 uu Hoehe, 800 uu/s vorwaerts',boost:0,air:true,pos:[0,-1500],y:400,speed:800,pitch:20,roll:10,ticks:180,in:()=>({})});
add({name:'landung_gerade',txt:'Landung: gerade aus 400 uu Hoehe, 800 uu/s vorwaerts',boost:0,air:true,pos:[0,-1500],y:400,speed:800,ticks:180,in:()=>({})});
add({name:'wavedash',txt:'Wavedash: Tippsprung aus 1000 uu/s, 0,1 s nach unten nicken, Vorwaerts-Flip kurz vor der Landung',boost:0,pos:[0,-3000],speed:1000,ticks:150,
  in:t=>({jump:hold(t,0,3)||hold(t,108,111),pitch:(hold(t,0,12)||hold(t,108,111))?1:0})});
add({name:'sprung_kurz',txt:'Sprung kurz (3 Ticks gehalten), steht',boost:0,pos:[0,0],ticks:150,in:t=>({jump:hold(t,0,3)})});
add({name:'sprung_lang',txt:'Sprung lang (0,2 s und laenger gehalten), steht',boost:0,pos:[0,0],ticks:150,in:t=>({jump:hold(t,0,40)})});
add({name:'flip_vor',txt:'Flip vorwaerts aus 1000 uu/s (Sprung, nach 0,17 s Flip)',boost:0,pos:[0,-3000],speed:1000,ticks:150,
  in:t=>({jump:hold(t,0,3)||hold(t,20,23),pitch:hold(t,20,23)?1:0})});
add({name:'flip_seite',txt:'Flip seitlich (rechts) aus 1000 uu/s',boost:0,pos:[0,-3000],speed:1000,ticks:150,
  in:t=>({jump:hold(t,0,3)||hold(t,20,23),steer:hold(t,20,23)?1:0})});
add({name:'flip_steht',txt:'Flip vorwaerts aus dem Stand',boost:0,pos:[0,0],ticks:150,
  in:t=>({jump:hold(t,0,3)||hold(t,20,23),pitch:hold(t,20,23)?1:0})});
/* Weitere Flips und Luftsteuerung (Drehrate im Flip, Punkt 3): nicht abgestimmte Szenarien */
const flipIn=(pi,st)=>t=>({jump:hold(t,0,3)||hold(t,20,23),pitch:hold(t,20,23)?pi:0,steer:hold(t,20,23)?st:0});
add({name:'flip_diag',txt:'Flip diagonal (vor + rechts) aus 1000 uu/s',boost:0,pos:[0,-3000],speed:1000,ticks:150,in:flipIn(1,1)});
add({name:'flip_rueck',txt:'Flip rueckwaerts aus 1000 uu/s',boost:0,pos:[0,-3000],speed:1000,ticks:150,in:flipIn(-1,0)});
add({name:'flip_1500',txt:'Flip vorwaerts aus 1500 uu/s',boost:0,pos:[0,-4000],speed:1500,ticks:150,in:flipIn(1,0)});
add({name:'flip_2300',txt:'Flip vorwaerts aus 2300 uu/s',boost:0,pos:[0,-4400],speed:2300,ticks:150,in:flipIn(1,0)});
add({name:'luft_roll',txt:'Air Roll voll (rechts) 1 s in der Luft aus 1500 uu Hoehe',boost:0,air:true,pos:[0,-1500],y:1500,speed:500,ticks:120,in:()=>({roll:1})});
add({name:'luft_nicken',txt:'Nicken voll (Nase runter) 1 s in der Luft aus 1500 uu Hoehe',boost:0,air:true,pos:[0,-1500],y:1500,speed:500,ticks:120,in:()=>({pitch:1})});

/* Zwei Autos (Phase 2, Auto-Auto-Kontakt): car2 = Startzustand des zweiten Autos (Team Orange, ohne Eingaben, gleiche Felder wie oben: pos, yaw, speed, y, pitch, roll, air), Ausgabe als zusaetzliche Zeile
   "<name>_b". Bump und Demo laufen auf beiden Seiten mit (Auto 1 nie supersonic -> keine Demo). */
add({name:'rempler_frontal',txt:'Rempler frontal: Auto 1 mit 1000 uu/s ins stehende Auto 2 (blickt entgegen, 30 uu seitlich versetzt), Rollen ohne Gas (2 s)',boost:0,pos:[0,-600],speed:1000,
  car2:{pos:[30,0],yaw:180},ticks:240,in:()=>({})});
add({name:'rempler_mittig',txt:'Rempler frontal mittig: Auto 1 mit 1000 uu/s ins stehende Auto 2 (blickt entgegen), Rollen ohne Gas (2 s)',boost:0,pos:[0,-600],speed:1000,
  car2:{pos:[0,0],yaw:180},ticks:240,in:()=>({})});
add({name:'rempler_seitlich',txt:'Rempler seitlich: Auto 1 mit 1000 uu/s in die Flanke des stehenden Autos 2 (quer), Rollen ohne Gas (2 s)',boost:0,pos:[0,-600],speed:1000,
  car2:{pos:[0,0],yaw:90},ticks:240,in:()=>({})});
add({name:'rempler_gleiten',txt:'Rempler schraeg (Reibung): Auto 1 faehrt mit 1000 uu/s unter 40 Grad schraeg in die Flanke des stehenden Autos 2 (quer), ohne Gas (2 s)',boost:0,pos:[-250,-300],yaw:40,speed:1000,
  car2:{pos:[0,0],yaw:90},ticks:240,in:()=>({})});
add({name:'rempler_fahrend',txt:'Rempler Heck: Auto 1 mit 1400 uu/s in das mit 600 uu/s vorausfahrende Auto 2, beide rollen aus (2 s)',boost:0,pos:[0,-700],speed:1400,
  car2:{pos:[0,0],yaw:0,speed:600},ticks:240,in:()=>({})});
add({name:'auf_auto',txt:'Auto 1 faellt aus 250 uu Hoehe (Ursprung) auf das Dach des stehenden Autos 2, gerade, ohne Eingaben (2 s)',boost:0,air:true,pos:[0,0],y:250,
  car2:{pos:[0,0],yaw:0},ticks:240,in:()=>({})});
add({name:'auf_auto_versetzt',txt:'Auto 1 faellt aus 250 uu Hoehe schraeg (Nase 15 Grad runter) mit 100 uu/s vorwaerts auf das Dach des stehenden Autos 2 (2 s)',boost:0,air:true,pos:[0,-60],y:250,speed:100,pitch:15,
  car2:{pos:[0,0],yaw:0},ticks:240,in:()=>({})});

/* Aufsetzen mit der Karosserie (Dach/Seite/Nase), Fall ohne Eingaben; y = Hoehe des Ursprungs, roll 180 = auf dem Dach, 90 = auf der rechten Seite, pitch 80 = Nase fast senkrecht nach unten */
for(const h of [150,300,600])add({name:'dach'+h,txt:'Dachlandung: flach (Roll 180 Grad) aus '+h+' uu Hoehe, Fall ohne Eingaben (2 s)',boost:0,air:true,pos:[0,-1500],y:h,roll:180,ticks:240,in:()=>({})});
add({name:'dach300_schraeg',txt:'Dachlandung: schraeg (Roll 165, Nase 10 Grad runter) aus 300 uu Hoehe (2 s)',boost:0,air:true,pos:[0,-1500],y:300,roll:165,pitch:10,ticks:240,in:()=>({})});
add({name:'dach300_vor',txt:'Dachlandung: flach aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s)',boost:0,air:true,pos:[0,-1500],y:300,speed:800,roll:180,ticks:240,in:()=>({})});
add({name:'seite300',txt:'Seitenlandung: Roll 90 Grad aus 300 uu Hoehe (2 s)',boost:0,air:true,pos:[0,-1500],y:300,roll:90,ticks:240,in:()=>({})});
add({name:'seite300_vor',txt:'Seitenlandung: Roll 90 Grad aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s)',boost:0,air:true,pos:[0,-1500],y:300,speed:800,roll:90,ticks:240,in:()=>({})});
add({name:'nase300',txt:'Nasenlandung: Nase 80 Grad nach unten aus 300 uu Hoehe (2 s)',boost:0,air:true,pos:[0,-1500],y:300,pitch:80,ticks:240,in:()=>({})});
add({name:'nase300_vor',txt:'Nasenlandung: Nase 60 Grad nach unten aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s)',boost:0,air:true,pos:[0,-1500],y:300,speed:800,pitch:60,ticks:240,in:()=>({})});
add({name:'wand_fall',txt:'Wandkontakt: Seite 90 Grad zur Wand, 600 uu/s gegen die Wand in 500 uu Hoehe, Fall (2 s)',geom:'wall',boost:0,air:true,pos:[3900,-1500],y:500,yaw:90,roll:-90,speed:600,ticks:240,in:()=>({})});

/* ---------- Startzustand (uu, unsere Achsen) ---------- */
function startState(s){
  const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),s.yaw*RAD);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),s.pitch*RAD));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.roll*RAD)); // roll > 0 = nach rechts: Drehung um lokal +z mit negativem Winkel (links = +x)
  const f=new THREE.Vector3(0,0,1).applyQuaternion(q),u=new THREE.Vector3(0,1,0).applyQuaternion(q);
  const vd=(s.vdir===undefined?s.yaw:s.vdir)*RAD,yawF=new THREE.Vector3(Math.sin(vd),0,Math.cos(vd));
  const v=yawF.clone().multiplyScalar(s.speed);
  return {q,f,u,v,pos:[s.pos[0],s.y,s.pos[1]]};
}
const inp0={throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jump:false};
const inputOf=(s,t)=>({...inp0,...s.in(t)});

/* Startspezifikation des zweiten Autos (gleiche Vorgaben wie add(), ohne Eingaben) */
const spec2=s=>s.car2?{yaw:0,speed:0,y:17,pos:[0,0],air:false,pitch:0,roll:0,...s.car2}:null;
/* ---------- RocketSim ---------- */
function runRS(s,st){
  const lines=['geom '+s.geom,'boost '+s.boost,
    `state ${st.pos.join(' ')} ${st.v.toArray().join(' ')} 0 0 0 ${st.f.toArray().join(' ')} ${st.u.toArray().join(' ')} 0`];
  const c2=spec2(s),st2=c2&&startState(c2);
  if(c2)lines.push(`car2 ${st2.pos.join(' ')} ${st2.v.toArray().join(' ')} 0 0 0 ${st2.f.toArray().join(' ')} ${st2.u.toArray().join(' ')} 0`);
  lines.push('ticks '+s.ticks);
  for(let t=0;t<s.ticks;t++){const i=inputOf(s,t);lines.push([i.throttle,i.steer,i.pitch,i.roll,+i.boost,+i.slide,+i.jump].join(' '));}
  const file=join(OUT,s.name+'.szenario.txt');writeFileSync(file,lines.join('\n')+'\n');
  const txt=execFileSync(EXE,[file],{encoding:'utf8',maxBuffer:64<<20,cwd:OUT});
  const parse=t=>t.trim().split('\n').map(l=>{const a=l.trim().split(/\s+/).map(Number);
    return {p:a.slice(1,4),v:a.slice(4,7),w:a.slice(7,10),f:a.slice(10,13),u:a.slice(13,16),boost:a[16],ground:a[17],wheels:a[18]};});
  const parts=txt.split(/^CAR2\r?$/m);
  return {a:parse(parts[0]),b:parts[1]?parse(parts[1]):null};
}
/* ---------- unsere Physik ---------- */
const bp=new THREE.Vector3(),bq=new THREE.Quaternion();
function snapOurs(c){
  P.bodyPose(c,bp,bq); // gefederte Pose (wie RS-Koerper mit Federung)
  const f=new THREE.Vector3(0,0,1).applyQuaternion(bq),u=new THREE.Vector3(0,1,0).applyQuaternion(bq);
  return {p:[bp.x/UU,bp.y/UU,bp.z/UU],v:[c.vel.x/UU,c.vel.y/UU,c.vel.z/UU],w:c.onSurf&&MODEL==='alt'?[0,0,0]:[c.ang.x,c.ang.y,c.ang.z],f:f.toArray(),u:u.toArray(),boost:c.boost,ground:c.onSurf?1:0,wheels:c.wheels|0};
}
function carOurs(s,st,team){
  const c=makeState(team,null,'rene');c.pid='cmp'+team;
  P.place(c,0,0,s.yaw*RAD);
  c.boost=s.boost;c.pos.set(st.pos[0]*UU,st.pos[1]*UU,st.pos[2]*UU);c.vel.copy(st.v).multiplyScalar(UU);
  c.q.copy(st.q);c.vq.copy(st.q);
  if(s.air){c.onSurf=false;c.canFlip=true;c.airT=0;c.jumping=false;c.hasFlipped=false;c.didJump=0;c.stickCd=0;c.ang.set(0,0,0);c.contact=0;c.wheels=0;}
  return c;
}
function runOurs(s,st){
  const c=carOurs(s,st,0),c2s=spec2(s),d=c2s?carOurs({boost:s.boost,...c2s},startState(c2s),1):null;
  const out=[snapOurs(c)],out2=d?[snapOurs(d)]:null;let prev=false;
  for(let t=0;t<s.ticks;t++){
    const i=inputOf(s,t),k=c.input;
    k.throttle=i.throttle;k.steer=i.steer;k.pitch=i.pitch;k.roll=i.roll;k.boost=i.boost;k.slide=i.slide;
    k.jumpHeld=i.jump;k.jumpPressed=i.jump&&!prev;prev=i.jump;
    P.updateCar(c,DT,null,d?[d]:[]);c.hitCd-=DT;k.jumpPressed=false; // wie physics.js step()
    if(d){P.updateCar(d,DT,null,[c]);d.hitCd-=DT;d.input.jumpPressed=false;P.carCar(c,d);}
    out.push(snapOurs(c));if(d)out2.push(snapOurs(d));
  }
  return {a:out,b:out2};
}
/* ---------- Vergleich ---------- */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],len=a=>Math.hypot(a[0],a[1],a[2]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/* Winkel zwischen zwei Lagen (Vorwaerts + Oben): Rotationswinkel der Relativdrehung ueber die Spur der Matrix [links, oben, vorwaerts] */
function rotDeg(a,b){
  const la=cross(a.u,a.f),lb=cross(b.u,b.f);
  const tr=dot(la,lb)+dot(a.u,b.u)+dot(a.f,b.f);
  return Math.acos(Math.max(-1,Math.min(1,(tr-1)/2)))/RAD;
}
const p95=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.floor(b.length*.95))];};
/* Gesamt-Gierwinkel (Grad, mit Vorzeichen, über Vorwärtsvektor in der Bodenebene aufsummiert) */
function yawSum(a){let t=0;for(let i=1;i<a.length;i++){const h0=Math.atan2(a[i-1].f[0],a[i-1].f[2]),h1=Math.atan2(a[i].f[0],a[i].f[2]);let d=h1-h0;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;t+=d;}return t/RAD;}
function compare(o,r){
  let path=0,pMax=0,vMax=0,hMax=0,yO=0,yR=0,rateO=0,rateR=0;const vv=[],rr=[];
  for(let i=0;i<o.length;i++){
    if(i){path+=len(sub(r[i].p,r[i-1].p));
      rateO=Math.max(rateO,rotDeg(o[i],o[i-1])*RAD*120);rateR=Math.max(rateR,rotDeg(r[i],r[i-1])*RAD*120);}
    pMax=Math.max(pMax,len(sub(o[i].p,r[i].p)));
    vMax=Math.max(vMax,Math.abs(len(o[i].v)-len(r[i].v)));
    vv.push(len(sub(o[i].v,r[i].v)));rr.push(rotDeg(o[i],r[i]));
    hMax=Math.max(hMax,Math.abs(o[i].p[1]-r[i].p[1]));yO=Math.max(yO,o[i].p[1]);yR=Math.max(yR,r[i].p[1]);
  }
  const n=o.length-1;
  return {path,pMax,pEnd:len(sub(o[n].p,r[n].p)),vMax,vEnd:Math.abs(len(o[n].v)-len(r[n].v)),vvMax:Math.max(...vv),vv95:p95(vv),vvEnd:vv[n],
    rMax:Math.max(...rr),rr95:p95(rr),rEnd:rr[n],hMax,yO,yR,rateO,rateR,vRS:len(r[n].v),vOurs:len(o[n].v),groundO:o[n].ground,groundR:r[n].ground,yawO:yawSum(o),yawR:yawSum(r),start0:{p:len(sub(o[0].p,r[0].p)),r:rr[0]}};
}
/* Einstufung (Schwellen nach Autogroesse: Octane ist 118 uu lang). Gemessen werden die groesste Positionsabweichung und die 95-%-Werte (kurze Spitzen von 1-2 Ticks beim Aufsetzen zaehlen so nicht):
   "kaum spuerbar" = Position <= 1,5 % des Wegs (mindestens 15 uu), Tempo-Vektor <= 40 uu/s, Drehung <= 4 Grad;
   "leicht spuerbar" = <= 4 % (mindestens 40 uu), 120 uu/s, 12 Grad; sonst "merklich". */
function rating(m){
  const lim=(pc,uuMin)=>Math.max(uuMin,m.path*pc/100);
  if(m.pMax<=lim(1.5,15)&&m.vv95<=40&&m.rr95<=4)return 'kaum spürbar';
  if(m.pMax<=lim(4,40)&&m.vv95<=120&&m.rr95<=12)return 'leicht spürbar';
  return 'merklich';
}
function csv(path,arr){
  const h='tick px py pz vx vy vz fx fy fz ux uy uz boost ground wheels\n';
  writeFileSync(path,h+arr.map((e,i)=>[i,...e.p,...e.v,...e.f,...e.u,e.boost,e.ground,e.wheels].map(x=>typeof x==='number'?+x.toFixed(4):x).join(' ')).join('\n')+'\n');
}
/* ---------- Geometrie-Pruefung: unser Abstandsfeld an der Seitenwand gegen das analytische Rampenprofil (das auch RocketSim bekommt) ---------- */
function geomCheck(){
  const R=RT,a=A;let maxE=0,n=0;
  for(let x=a-4*R;x<=a;x+=R/40)for(let y=0;y<=4*R;y+=R/40){
    const d=(x>a-R&&y<R)?R-Math.hypot(x-(a-R),y-R):Math.min(y,a-x);
    maxE=Math.max(maxE,Math.abs(sdf(x,y,0)-d));n++;
  }
  /* ebener Boden entlang der Fahrstrecke x=0, z in [-4700,4700] */
  let maxF=0;for(let z=-4700;z<=4700;z+=100)for(const y of [0,.5,2])maxF=Math.max(maxF,Math.abs(sdf(0,y,z*UU)-y));
  return {rampeUU:maxE/UU,bodenUU:maxF/UU,punkte:n,radiusUU:RT/UU,wandUU:A/UU};
}

/* ---------- Konstanten-Pruefung: gleiche Zahlen wie RocketSim? (RLConst.h wird eingelesen und ausgewertet; Namen links = js/config/rl.js, rechts = RLConst.h) ---------- */
import * as RL from '../../js/config/rl.js';
function konstanten(){
  const f=join(HERE,'RocketSim','src','RLConst.h');if(!existsSync(f))return null;
  const val={};
  for(const line of readFileSync(f,'utf8').split(/\r?\n/)){
    const m=line.replace(/\/\/.*$/,'').match(/^\s*(?:constexpr\s+)?(?:static\s+)?(?:const(?:expr)?\s+)?(?:float\s+|int\s+)?([A-Z][A-Z0-9_]+)\s*=\s*([^;,]+)[;,]?\s*$/);
    if(!m)continue;
    let e=m[2].replace(/(\d\.?)f\b/g,'$1').replace(/\b(M_PI)\b/g,'Math.PI').replace(/\(1\s*<<\s*16\)/g,'65536');
    e=e.replace(/\b[A-Z][A-Z0-9_]+\b/g,n=>n in val?'('+val[n]+')':n);
    if(/[A-Za-z_]/.test(e.replace(/Math\.PI/g,'')))continue;
    try{val[m[1]]=Function('return '+e)();}catch{}
  }
  const pairs=[['GRAVITY_Z','GRAVITY_Z'],['CAR_MAX_SPEED','CAR_MAX_SPEED'],['SUPERSONIC_START','SUPERSONIC_START_SPEED'],['SUPERSONIC_MAINTAIN_MIN','SUPERSONIC_MAINTAIN_MIN_SPEED'],
    ['BOOST_ACCEL_GROUND','BOOST_ACCEL_GROUND'],['BOOST_ACCEL_AIR','BOOST_ACCEL_AIR'],['BOOST_USED_PER_SECOND','BOOST_USED_PER_SECOND'],['BOOST_MIN_TIME','BOOST_MIN_TIME'],
    ['STOPPING_FORWARD_VEL','STOPPING_FORWARD_VEL'],['COASTING_BRAKE_FACTOR','COASTING_BRAKE_FACTOR'],['JUMP_ACCEL','JUMP_ACCEL'],['JUMP_IMMEDIATE','JUMP_IMMEDIATE_FORCE'],
    ['JUMP_MIN_TIME','JUMP_MIN_TIME'],['JUMP_MAX_TIME','JUMP_MAX_TIME'],['DOUBLEJUMP_MAX_DELAY','DOUBLEJUMP_MAX_DELAY'],['FLIP_INITIAL_VEL','FLIP_INITIAL_VEL_SCALE'],
    ['FLIP_TORQUE_X','FLIP_TORQUE_X'],['FLIP_TORQUE_Y','FLIP_TORQUE_Y'],['FLIP_TORQUE_TIME','FLIP_TORQUE_TIME'],['CAR_MAX_ANG_SPEED','CAR_MAX_ANG_SPEED'],
    ['AIR_TORQUE_SCALE','CAR_TORQUE_SCALE'],['CAR_AUTOFLIP_TORQUE','CAR_AUTOFLIP_TORQUE'],['CAR_AUTOROLL_FORCE','CAR_AUTOROLL_FORCE'],['CAR_AUTOROLL_TORQUE','CAR_AUTOROLL_TORQUE'],
    ['CARWORLD_FRICTION','CARWORLD_COLLISION_FRICTION'],['CARWORLD_RESTITUTION','CARWORLD_COLLISION_RESTITUTION'],['ARENA_FRICTION','ARENA_COLLISION_BASE_FRICTION'],['ARENA_RESTITUTION','ARENA_COLLISION_BASE_RESTITUTION']];
  const bad=[];let ok=0;
  for(const [a,b] of pairs){const x=RL[a],y=val[b];if(typeof x!=='number'||typeof y!=='number'){bad.push(`${a}/${b}: nicht auswertbar`);continue;}
    if(Math.abs(x-y)<=1e-6*Math.max(1,Math.abs(y)))ok++;else bad.push(`${a}=${x} aber RocketSim ${b}=${y}`);}
  return {ok,total:pairs.length,bad};
}

/* ---------- Lauf ---------- */
if(!existsSync(EXE)){console.error('rs_main.exe fehlt. Erst tools\\rsvergleich\\build.cmd ausfuehren (siehe README.md).');process.exit(2);}
const want=process.argv.slice(2).filter(a=>!a.startsWith('-'));
const list=want.length?S.filter(s=>want.includes(s.name)):S;
const g=geomCheck();
console.log(`Geometrie: Rampenprofil sdf gegen Viertelkreis (R=${g.radiusUU.toFixed(1)} uu, Wand bei x=${g.wandUU.toFixed(1)}): max ${g.rampeUU.toExponential(2)} uu Abweichung (${g.punkte} Punkte); Boden eben: ${g.bodenUU.toExponential(2)} uu`);
const kc=konstanten();
if(kc)console.log(`Konstanten gegen RocketSim RLConst.h: ${kc.ok} von ${kc.total} gleich${kc.bad.length?'; Abweichungen: '+kc.bad.join('; '):''}`);
const rows=[];
for(const s of list){
  const st=startState(s),oo=runOurs(s,st),rr=runRS(s,st);
  const pairs=[[s,oo.a,rr.a]];
  if(oo.b&&rr.b)pairs.push([{...s,name:s.name+'_b',txt:s.txt+' [Auto 2]'},oo.b,rr.b]);
  for(const [s,o,r] of pairs){
  csv(join(OUT,s.name+'.ours'+SUF+'.csv'),o);csv(join(OUT,s.name+'.rs.csv'),r);
  const m=compare(o,r);rows.push({s,m});
  if(m.start0.p>.01||m.start0.r>.05)console.warn(`  WARNUNG ${s.name}: Startzustand beider Seiten weicht ab (Position ${m.start0.p} uu, Lage ${m.start0.r} Grad): Achsen-Umrechnung pruefen`);
  console.log(`${s.name.padEnd(16)} Weg ${m.path.toFixed(0).padStart(5)} uu | Pos max ${m.pMax.toFixed(1).padStart(6)} Ende ${m.pEnd.toFixed(1).padStart(6)} (${(100*m.pEnd/Math.max(m.path,1)).toFixed(1)} %) | Tempo max ${m.vMax.toFixed(0).padStart(3)} Ende ${m.vEnd.toFixed(0).padStart(3)} Vektor p95 ${m.vv95.toFixed(0).padStart(3)} | Drehung max ${m.rMax.toFixed(1).padStart(5)} p95 ${m.rr95.toFixed(1).padStart(5)} Ende ${m.rEnd.toFixed(1).padStart(5)} | Gier ${m.yawO.toFixed(0)}/${m.yawR.toFixed(0)} Grad | Drehrate max ${m.rateO.toFixed(1)}/${m.rateR.toFixed(1)} rad/s | Hoehe max ${m.yO.toFixed(0)}/${m.yR.toFixed(0)} | ${rating(m)}`);
  }
}
const f1=x=>x.toFixed(1),f0=x=>x.toFixed(0);
const md=['| Szenario | Weg (uu) | Position max / Ende (uu) | Ende in % des Wegs | Tempo max / Ende (uu/s) | Drehung max / Ende (Grad) | Einstufung |','|---|---:|---:|---:|---:|---:|---|',
  ...rows.map(({s,m})=>`| ${s.txt} | ${f0(m.path)} | ${f1(m.pMax)} / ${f1(m.pEnd)} | ${(100*m.pEnd/Math.max(m.path,1)).toFixed(1)} | ${f0(m.vMax)} / ${f0(m.vEnd)} | ${f1(m.rMax)} / ${f1(m.rEnd)} | ${rating(m)} |`)];
writeFileSync(join(OUT,'tabelle'+SUF+'.md'),md.join(String.fromCharCode(10))+String.fromCharCode(10));
console.log(String.fromCharCode(10)+md.join(String.fromCharCode(10)));
