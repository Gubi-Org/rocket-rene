import * as THREE from '../vendor/three/three.module.js';

/* ---------- Texturen und Qualitätsstufen ----------
   Alle Texturen entstehen einmalig beim Start per Canvas 2D (keine Bilddateien, keine Lizenzfragen) und werden gecacht:
   gleiche Textur = gleiches Objekt (pro Qualitätsstufe), egal wie viele Autos sie benutzen.
   Entwurfsgröße: jede Textur wird in "Entwurfs-Pixeln" gezeichnet (Stufe mittel = 1:1). Niedrig zeichnet auf der halben Kantenlänge
   (g.scale), hoch bleibt bei 1:1 (nur das Feld wächst, siehe QUALITY.field).
   Die Stufe wird beim Laden des Moduls aus dem gespeicherten Setting gelesen, damit die Texturen schon in der richtigen Größe entstehen.
   Qualitätswechsel wirkt sofort, ohne Neuladen: Texturobjekte bleiben dieselben (Materialien behalten ihre Verweise), nur das Bild wird
   gegen die Zeichnung der neuen Stufe getauscht (Cache pro Stufe, Bilder der alten Stufe werden freigegeben, die GPU-Textur dispose()t).
   Bump-Maps und Lack-Spiegelung schalten QStd-Materialien selbst um (siehe unten). Pixelratio/Schatten: render.js hört auf onQualityChange. */
export const LEVELS=['niedrig','mittel','hoch'];
/* f = Kantenfaktor der Texturen, field = Pixelbreite des Spielfeldes, aniso (0 = Maximum der Grafikkarte), bump = Bump-Maps,
   env = Lack-Spiegelung, shadows = Schatten an, pr = Pixelratio-Obergrenze [Touch, Desktop], shadow = Schattenkarte [Touch, Desktop], sh = halbe Breite des Schattenbereichs,
   particles = Faktor für die Partikelmenge (fx.js darf damit multiplizieren) */
export const QUALITY={
  niedrig:{f:.5,field:1024,aniso:1,bump:false,env:false,shadows:false,pr:[1,1],shadow:[512,512],sh:62,particles:.5},
  mittel:{f:1,field:1536,aniso:4,bump:true,env:true,shadows:true,pr:[1.4,1.75],shadow:[1024,2048],sh:88,particles:1},
  hoch:{f:1,field:2048,aniso:0,bump:true,env:true,shadows:true,pr:[1.75,2.25],shadow:[2048,4096],sh:88,particles:1}
};
/* Lebendiges Objekt: fx.js u. a. lesen QUALITY_FACTOR.particles (0,5 / 1 / 1) bei jedem Aufruf */
export const QUALITY_FACTOR={level:'mittel',particles:1};

function stored(){try{const o=JSON.parse(localStorage.getItem('rocketRene.settings.v1')||'null');return o&&LEVELS.includes(o.quality)?o.quality:null;}catch(e){return null;}}
let level=stored()||'mittel',touch=false,maxAniso=16,envTex=null;
QUALITY_FACTOR.level=level;QUALITY_FACTOR.particles=QUALITY[level].particles;
const listeners=[];
export const getQuality=()=>level;
/* Aufgelöste Werte der aktuellen Stufe für diese Plattform */
export function qualityParams(){
  const q=QUALITY[level],i=touch?0:1;
  return{level,f:q.f,field:q.field,aniso:q.aniso||maxAniso,bump:q.bump,env:q.env,shadows:q.shadows,pixelMax:q.pr[i],shadowSize:q.shadow[i],shadowHalf:q.sh,particles:q.particles};
}
export function setPlatform(isTouch,aniso){touch=!!isTouch;if(aniso)maxAniso=aniso;}
export function setQualityLevel(l){
  if(!LEVELS.includes(l))return false;
  if(l===level)return true;
  level=l;QUALITY_FACTOR.level=l;QUALITY_FACTOR.particles=QUALITY[l].particles;
  rebuildAll();applyMaterials();
  for(const fn of listeners)fn(qualityParams());
  return true;
}
export const onQualityChange=fn=>{listeners.push(fn);};
/* Anisotropie auf alle bisher gebauten Texturen anwenden (nach Wechsel der Stufe); die Textur lädt dabei einmal neu hoch */
export function refreshAniso(){const a=Math.min(qualityParams().aniso,maxAniso);for(const t of all){if(t.anisotropy!==a){t.anisotropy=a;t.needsUpdate=true;}}}
export const setEnv=t=>{envTex=t;applyMaterials();};
export const getEnv=()=>qualityParams().env?envTex:null;
export const wantsBump=()=>qualityParams().bump;

/* ---------- Grundbausteine ---------- */
export const lcg=seed=>()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const canvases=new Map(),texes=new Map(),specOf=new Map(),all=[];
function newCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
/* Flaches Grau (Bump ohne Wirkung): Platzhalter für Bump-Maps auf Stufe niedrig, winzig und für alle gleich */
let flat=null;
function flatCanvas(){if(!flat){flat=newCanvas(16,16);const g=flat.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,16,16);}return flat;}
/* Bild einer Textur für die aktuelle Stufe (gecacht pro Stufe und Schlüssel) */
function canvasFor(sp){
  const o=sp.o;
  if(o.bump&&!qualityParams().bump)return flatCanvas();
  const [bw,bh]=o.size?o.size():[sp.bw,sp.bh],ck=level+':'+sp.key+(o.size?':'+bw:'');
  let c=canvases.get(ck);
  if(!c){
    const px=typeof o.px==='function'?o.px():o.px,f=px?px/bw:qualityParams().f,w=Math.max(16,Math.round(bw*f)),h=Math.max(16,Math.round(bh*f));
    c=newCanvas(w,h);const g=c.getContext('2d');g.scale(w/bw,h/bh);sp.draw(g,bw,bh);canvases.set(ck,c);
  }
  return c;
}
/* Nach Stufenwechsel: alle Texturen bekommen das Bild der neuen Stufe (gleiches Objekt, GPU-Kopie wird verworfen und neu hochgeladen) */
function rebuildAll(){
  const a=Math.min(qualityParams().aniso,maxAniso);
  for(const t of all){
    const c=canvasFor(specOf.get(t));
    if(t.image!==c){t.image=c;t.dispose();t.needsUpdate=true;}
    t.anisotropy=a;
  }
  for(const [k,c] of canvases)if(!k.startsWith(level+':')){c.width=c.height=0;canvases.delete(k);} // alte Stufe freigeben
}
/* tex(key, Entwurfsbreite, Entwurfshöhe, draw(g,w,h), Optionen) -> THREE.CanvasTexture (gecacht, auf jeder Stufe dasselbe Objekt).
   Optionen: wrap (Wiederholung), repeat:[x,y], linear (Höhenkarte/keine Farbe), bump (Höhenkarte: ab mittel gezeichnet, auf niedrig ein flaches Platzhalterbild),
   px (feste Pixelbreite statt f, Zahl oder Funktion), size (Funktion -> [Breite,Höhe], wenn die Entwurfsgröße von der Stufe abhängt, z. B. das Spielfeld) */
export function tex(key,bw,bh,draw,o={}){
  const tk=key+(o.repeat?':'+o.repeat:'')+(o.linear?':l':'');
  if(texes.has(tk))return texes.get(tk);
  const sp={key,bw,bh,draw,o},t=new THREE.CanvasTexture(canvasFor(sp));
  if(!o.linear)t.encoding=THREE.sRGBEncoding;
  if(o.wrap||o.repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(o.repeat)t.repeat.set(o.repeat[0],o.repeat[1]);
  t.anisotropy=Math.min(qualityParams().aniso,maxAniso);
  texes.set(tk,t);specOf.set(t,sp);all.push(t);return t;
}
/* Materialien, die Bump-Map und Lack-Spiegelung je nach Stufe ein-/ausschalten: wie MeshStandardMaterial, nur dass bumpMap und envMap
   (angegeben als envMap:getEnv()) beim Stufenwechsel automatisch gesetzt bzw. entfernt werden. Gemerkt wird schwach, damit Modelle frei werden können. */
const live=new Set();
export class QStd extends THREE.MeshStandardMaterial{
  constructor(p={}){
    super(p);
    this.rr={bump:p.bumpMap||null,env:'envMap' in p};
    live.add(typeof WeakRef!=='undefined'?new WeakRef(this):{deref:()=>this});
    applyMat(this);
  }
}
function applyMat(m){
  const q=m.rr;if(!q)return;
  if(q.bump){const b=wantsBump()?q.bump:null;if(m.bumpMap!==b){m.bumpMap=b;m.needsUpdate=true;}}
  if(q.env){const e=getEnv();if(m.envMap!==e){m.envMap=e;m.needsUpdate=true;}}
}
export function applyMaterials(){for(const r of live){const m=r.deref();if(m)applyMat(m);else live.delete(r);}}
/* Rauschen: n kleine Rechtecke in zufälligen Farben aus cols (Alpha a0..a1) */
export function speckle(g,w,h,n,rand,cols,sMin,sMax,a0=.1,a1=.4){
  for(let i=0;i<n;i++){g.globalAlpha=a0+rand()*(a1-a0);g.fillStyle=cols[(rand()*cols.length)|0];g.fillRect(rand()*w,rand()*h,sMin+rand()*(sMax-sMin),sMin+rand()*(sMax-sMin));}
  g.globalAlpha=1;
}
/* Fasern: n kurze Striche in der Richtung ang (± Streuung) */
export function fibers(g,w,h,n,rand,cols,len,ang=Math.PI/2,spread=.5,a0=.1,a1=.35,lw=1){
  g.lineWidth=lw;g.lineCap='round';
  for(let i=0;i<n;i++){const x=rand()*w,y=rand()*h,a=ang+(rand()-.5)*spread,l=len*(.4+rand()*.6);
    g.globalAlpha=a0+rand()*(a1-a0);g.strokeStyle=cols[(rand()*cols.length)|0];g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}
  g.globalAlpha=1;
}
/* leuchtende Linie: breiter, schwacher Hof und scharfer Kern; draw() legt den Pfad an */
export function glow(g,draw,col,core,wCore,wHalo){
  g.lineCap='round';g.lineJoin='round';
  for(const [lw,a,c] of [[wHalo,.12,col],[wHalo*.55,.2,col],[wCore,.95,core]]){g.globalAlpha=a;g.strokeStyle=c;g.lineWidth=lw;g.beginPath();draw();g.stroke();}
  g.globalAlpha=1;
}
export function roundRect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}

/* ---------- Auto: Lack, Reifen, Felgen, Aufkleber ---------- */
/* Lack-Textur (weiß, wird vom Material eingefärbt): Spalt-/Fugenlinie im Abstand zum Rand der Fläche + feines Orangenhaut-Rauschen */
export const paintTex=()=>tex('lack',256,256,(g,w,h)=>{
  const r=lcg(11);g.fillStyle='#fff';g.fillRect(0,0,w,h);
  speckle(g,w,h,900,r,['#dfe6ee','#ffffff','#cfd8e2'],1,2,.15,.4);
  for(const [i,c,a] of [[9,'#000',.5],[10.5,'#fff',.35]]){g.globalAlpha=a;g.strokeStyle=c;g.lineWidth=1.8;g.strokeRect(i,i,w-2*i,h-2*i);}
  g.globalAlpha=1;
},{wrap:true});
export const paintBump=()=>tex('lack-b',256,256,(g,w,h)=>{g.fillStyle='#b0b0b0';g.fillRect(0,0,w,h);g.strokeStyle='#202020';g.lineWidth=4;g.strokeRect(9,9,w-18,h-18);},{wrap:true,linear:true,bump:true});

/* Aufkleber (transparent): Startnummer im Kreis, Streifen und ein erfundener Sponsor-Schriftzug (keine echten Marken) */
export function decalTex(num,txt,col='#ffffff',acc='#ff8a1a'){
  return tex('decal:'+num+txt+col+acc,512,256,(g,w,h)=>{
    g.clearRect(0,0,w,h);
    g.fillStyle=acc;g.fillRect(0,196,w,16);g.fillStyle=col;g.fillRect(0,216,w,6);
    g.fillStyle='rgba(10,14,24,.88)';g.beginPath();g.arc(112,112,92,0,7);g.fill();
    g.lineWidth=7;g.strokeStyle=col;g.beginPath();g.arc(112,112,92,0,7);g.stroke();
    g.fillStyle=col;g.textAlign='center';g.textBaseline='middle';g.font='italic 400 '+(String(num).length>1?100:124)+'px "Russo One", sans-serif';g.fillText(String(num),112,120);
    g.textAlign='left';g.font='italic 400 62px "Russo One", sans-serif';g.lineWidth=8;g.strokeStyle='rgba(0,0,0,.55)';g.strokeText(txt,226,100);g.fillStyle=col;g.fillText(txt,226,100);
    g.font='700 24px "Exo 2", sans-serif';g.fillStyle=acc;g.fillText('SPEED · BOOST · OIL',228,152);
  });
}
/* Lauffläche des Reifens (u = rund herum, v = quer): Pfeilprofil. Die Karte ist Farbe und Höhe zugleich (dunkel = Rille) */
export const treadTex=()=>tex('profil',256,64,(g,w,h)=>{
  g.fillStyle='#2a2d33';g.fillRect(0,0,w,h);
  g.fillStyle='#0b0c0f';g.fillRect(0,h/2-2,w,4); // Mittelrille
  g.strokeStyle='#0b0c0f';g.lineWidth=3;
  for(let x=0;x<w;x+=16){g.beginPath();g.moveTo(x,2);g.lineTo(x+8,h/2-3);g.moveTo(x+16,h-2);g.lineTo(x+8,h/2+3);g.stroke();}
  g.fillStyle='#0b0c0f';g.fillRect(0,0,w,3);g.fillRect(0,h-3,w,3);
},{wrap:true});
/* Reifen-Flanke (Scheibe, Mittelpunkt in der Mitte): Gummi mit hellerem Ring und feinen Rillen */
export const sidewallTex=()=>tex('flanke',256,256,(g,w,h)=>{
  const r=lcg(5);g.fillStyle='#1b1d22';g.fillRect(0,0,w,h);
  for(const [rad,lw,c] of [[120,3,'#0d0e11'],[104,2,'#2c3038'],[96,6,'#262a31'],[84,2,'#0d0e11'],[70,2,'#2c3038']]){g.strokeStyle=c;g.lineWidth=lw;g.beginPath();g.arc(128,128,rad,0,7);g.stroke();}
  speckle(g,w,h,500,r,['#3a3e47','#101114'],1,2,.1,.3);
});
/* Felge (Scheibe, Graustufen, die Farbe kommt vom Material): fünf Speichen, Nabe, Radmuttern, dunkle Lücken */
export const rimTex=()=>tex('felge',256,256,(g,w,h)=>{
  g.fillStyle='#16181d';g.fillRect(0,0,w,h);
  const gr=g.createRadialGradient(100,90,10,128,128,126);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#9aa0aa');
  g.fillStyle=gr;g.beginPath();g.arc(128,128,125,0,7);g.fill();
  g.fillStyle='#16181d';
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5+Math.PI/5;g.beginPath();g.moveTo(128+Math.cos(a-.5)*38,128+Math.sin(a-.5)*38);g.arc(128,128,112,a-.5,a+.5);g.lineTo(128+Math.cos(a+.5)*38,128+Math.sin(a+.5)*38);g.closePath();g.fill();}
  g.strokeStyle='#e8ecf2';g.lineWidth=5;g.beginPath();g.arc(128,128,121,0,7);g.stroke();
  g.fillStyle='#7d838d';g.beginPath();g.arc(128,128,30,0,7);g.fill();g.fillStyle='#d5dae2';g.beginPath();g.arc(128,128,22,0,7);g.fill();
  g.fillStyle='#4b5059';for(let i=0;i<5;i++){const a=i*Math.PI*2/5;g.beginPath();g.arc(128+Math.cos(a)*14,128+Math.sin(a)*14,3.4,0,7);g.fill();}
});
/* gebürstetes Metall (Graustufen) und Kohlefaser (Köper, schwarz-grau) */
export const brushedTex=()=>tex('metall',256,256,(g,w,h)=>{
  const r=lcg(3);g.fillStyle='#d4d8de';g.fillRect(0,0,w,h);
  fibers(g,w,h,1600,r,['#ffffff','#9aa0a8','#bfc4cc'],60,0,.04,.12,.35,1);
},{wrap:true});
export const carbonTex=()=>tex('carbon',64,64,(g,w,h)=>{
  g.fillStyle='#0c0d10';g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=16)for(let x=0;x<w;x+=16){const odd=((x+y)/16)%2;
    const gr=odd?g.createLinearGradient(x,y,x+16,y):g.createLinearGradient(x,y,x,y+16);gr.addColorStop(0,'#2b2e35');gr.addColorStop(.5,'#16181d');gr.addColorStop(1,'#2b2e35');
    g.fillStyle=gr;g.fillRect(x+1,y+1,14,14);}
},{wrap:true});
/* Stoff: weave = glattes Gewebe (Hemd), knit = Strick mit V-Rippen (Hoodie), mesh = Netzstoff (Stuhl), canvas = grobes Gewebe (Rucksack) */
export const fabricTex=(kind,rx=4,ry=4)=>tex('stoff:'+kind,128,128,(g,w,h)=>{
  const r=lcg(kind.length*7+1);g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);
  if(kind==='knit'){g.strokeStyle='rgba(0,0,0,.2)';g.lineWidth=1.6;
    for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){g.beginPath();g.moveTo(x,y);g.lineTo(x+4,y+7);g.lineTo(x+8,y);g.stroke();}
    speckle(g,w,h,500,r,['#ffffff','#d8d8d8'],1,2,.15,.4);}
  else if(kind==='mesh'){g.fillStyle='rgba(0,0,0,.45)';for(let y=2;y<h;y+=8)for(let x=2;x<w;x+=8){g.fillRect(x,y,3.5,3.5);}}
  else{const s=kind==='canvas'?8:4;g.fillStyle='rgba(0,0,0,.13)';for(let y=0;y<h;y+=s)g.fillRect(0,y,w,1.2);for(let x=0;x<w;x+=s)g.fillRect(x,0,1.2,h);
    g.fillStyle='rgba(255,255,255,.35)';for(let y=s/2;y<h;y+=s)g.fillRect(0,y,w,1);
    speckle(g,w,h,300,r,['#ffffff','#d0d0d0'],1,2,.1,.3);}
},{repeat:[rx,ry]});
/* Haare: senkrechte Strähnen (u rund um den Kopf, v von oben nach unten); helles Grundtuch, damit die Haarfarbe erhalten bleibt */
export const hairTex=()=>tex('haar',128,256,(g,w,h)=>{
  const r=lcg(9);g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);
  for(let x=0;x<w;x+=3){g.globalAlpha=.15+r()*.3;g.fillStyle=r()<.5?'#ffffff':'#8c8c8c';g.fillRect(x,0,1+r()*2,h);}
  fibers(g,w,h,260,r,['#ffffff','#777777','#bbbbbb'],70,Math.PI/2,.12,.15,.5,1);
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(.22,'rgba(255,255,255,0)');gr.addColorStop(.3,'rgba(255,255,255,.45)');gr.addColorStop(.4,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,h); // weicher Glanzstreifen
},{wrap:true});
/* Haut des Kopfes: weiß (Hautfarbe kommt vom Material) mit leichter Wangenröte; Position nach den UV der three-Kugel (Gesicht = +z bei u≈0,25) */
export const skinTex=()=>tex('haut',256,256,(g,w,h)=>{
  const r=lcg(13);g.fillStyle='#fff';g.fillRect(0,0,w,h);
  for(const u of[.161,.339]){const x=u*w,y=.57*h,gr=g.createRadialGradient(x,y,0,x,y,.06*w);gr.addColorStop(0,'rgba(255,128,128,.5)');gr.addColorStop(1,'rgba(255,128,128,0)');g.fillStyle=gr;g.fillRect(x-.08*w,y-.08*w,.16*w,.16*w);}
  speckle(g,w,h,260,r,['#f1d9d0','#ffffff'],1,2,.08,.25);
},{wrap:true});
/* Tastatur (Laptop) und Desktop-Bild (Bildschirm) */
export const keyboardTex=()=>tex('tastatur',512,256,(g,w,h)=>{
  g.fillStyle='#202329';g.fillRect(0,0,w,h);
  for(let row=0;row<5;row++){const n=row===4?1:14,kw=row===4?300:(w-24)/n-4;
    for(let i=0;i<n;i++){const x=12+(row===4?100:i*(w-24)/n),y=12+row*46;roundRect(g,x,y,kw,38,5);g.fillStyle='#434852';g.fill();g.fillStyle='#565c68';g.fillRect(x+3,y+3,kw-6,3);}}
});
export const desktopTex=()=>tex('desktop',256,128,(g,w,h)=>{
  const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'#1b66e0');gr.addColorStop(.6,'#35a5ff');gr.addColorStop(1,'#a9e1ff');g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.fillStyle='rgba(255,255,255,.9)';roundRect(g,18,14,112,66,5);g.fill();g.fillStyle='#2a3a5a';g.fillRect(18,14,112,10);
  g.fillStyle='rgba(235,245,255,.92)';roundRect(g,120,36,112,64,5);g.fill();g.fillStyle='#3a5a8a';g.fillRect(120,36,112,10);
  g.fillStyle='rgba(20,30,50,.92)';g.fillRect(0,h-14,w,14);g.fillStyle='#6cc0ff';for(let i=0;i<5;i++)g.fillRect(8+i*18,h-11,12,8);
});
/* Armband (Rollen: u = quer, v = längs): Gummi mit Löchern und Naht */
export const strapTex=()=>tex('armband',128,128,(g,w,h)=>{
  g.fillStyle='#2b2d33';g.fillRect(0,0,w,h);const r=lcg(2);speckle(g,w,h,300,r,['#3a3d44','#1a1b1f'],1,2,.1,.3);
  g.fillStyle='#0a0a0c';for(let y=14;y<h;y+=22){g.beginPath();g.arc(w/2,y,4,0,7);g.fill();}
  g.strokeStyle='rgba(220,220,220,.35)';g.setLineDash([5,4]);g.lineWidth=1.4;g.strokeRect(6,6,w-12,h-12);g.setLineDash([]);
});
/* Zigarettenpapier (u = rund, v = längs; vorn oben): Faser, Schriftzug entlang der Länge auf beiden Seiten, Ring am Filter */
export const paperTex=gold=>tex('papier:'+(gold?1:0),512,256,(g,w,h)=>{
  const r=lcg(4);g.fillStyle=gold?'#f6e2a0':'#f8f6f0';g.fillRect(0,0,w,h);
  fibers(g,w,h,500,r,gold?['#fff3c4','#b88a28']:['#ffffff','#cfc9bb'],40,0,.08,.1,.3,1);
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(120,110,100,.35)');gr.addColorStop(.12,'rgba(120,110,100,0)');g.fillStyle=gr;g.fillRect(0,0,w,h); // Asche-Saum vorn
  g.fillStyle=gold?'#b07a10':'#c69a3a';g.fillRect(0,h*.78,w,10);g.fillStyle=gold?'#7a5206':'#7d6a3a';g.fillRect(0,h*.78+14,w,3);
  g.font='italic 400 44px "Russo One", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=gold?'#7a5206':'#7c2b2b';
  for(const x of[.25,.75]){g.save();g.translate(x*w,h*.45);g.rotate(-Math.PI/2);g.fillText(gold?'AURUM':'QUALM·LIGHT',0,0);g.restore();}
},{wrap:true});
export const paperBump=()=>tex('papier-b',256,256,(g,w,h)=>{const r=lcg(8);g.fillStyle='#909090';g.fillRect(0,0,w,h);fibers(g,w,h,900,r,['#c0c0c0','#606060'],20,0,.1,.3,.7,1);},{wrap:true,linear:true,bump:true});

/* Umgebung für den Lack: kleine Himmels-/Stadion-Karte (Equirect). Wird in render.js einmal in eine PMREM-Karte gewandelt. */
export function envCanvas(){
  const w=256,h=128,c=newCanvas(w,h),g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#14224a');gr.addColorStop(.42,'#3b5f9e');gr.addColorStop(.5,'#b8cdee');gr.addColorStop(.56,'#26402c');gr.addColorStop(1,'#0b1410');
  g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.fillStyle='rgba(255,255,255,.9)';for(const [x,y,s] of [[30,18,10],[96,14,12],[160,20,10],[222,16,12],[64,30,6],[190,30,6]]){g.beginPath();g.arc(x,y,s,0,7);g.fill();} // Flutlichter
  g.fillStyle='rgba(255,255,255,.18)';g.fillRect(0,h*.46,w,3);
  return c;
}
