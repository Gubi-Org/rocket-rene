/* Test ohne Browser: node tests/texturen.test.mjs (aus dem Projektordner)
   Prüft Qualitäts-Einstellung (settings.js), Texturgrößen je Stufe, Cache und die Textur-Helfer (mit Canvas-Attrappe). */
import assert from 'node:assert/strict';

/* Canvas-Attrappe: nur Größe wird gemerkt, alle Zeichenbefehle sind Leerlauf */
const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(k==='measureText'?()=>({width:0}):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}),set:(t,k,v)=>{t[k]=v;return true;}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};

const T=await import('../js/textures.js');
const S=await import('../js/settings.js');

/* ---- Einstellung ---- */
assert.deepEqual(T.LEVELS,['niedrig','mittel','hoch']);
assert.equal(S.SCHEMA.quality.def,'mittel');assert.equal(S.SETTINGS.quality,'mittel','Standard mittel');
for(const v of T.LEVELS)assert.ok(S.SCHEMA.quality.ok(v),v);
for(const v of['ultra','',null,undefined,3,true])assert.ok(!S.SCHEMA.quality.ok(v),'ungültig: '+String(v));
const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);}};};
{const st=mem();assert.equal(S.setSetting('quality','ultra',st),false);assert.equal(S.getSetting('quality'),'mittel');
  assert.equal(S.setSetting('quality','niedrig',st),true);assert.equal(T.getQuality(),'niedrig','apply wirkt sofort');
  assert.equal(JSON.parse(st.d[S.SETTINGS_KEY]).quality,'niedrig','gespeichert');
  const st2=mem();st2.setItem(S.SETTINGS_KEY,JSON.stringify({quality:'kaputt'}));S.loadSettings(st2);assert.equal(S.getSetting('quality'),'mittel');assert.equal(T.getQuality(),'mittel','ungültig -> Standard');
  st2.setItem(S.SETTINGS_KEY,JSON.stringify({quality:'hoch'}));S.loadSettings(st2);assert.equal(T.getQuality(),'hoch','geladen');}

/* ---- Stufen: Werte ---- */
const seen=[];T.onQualityChange(p=>seen.push(p.level));
T.setPlatform(false,16);
const P=l=>{T.setQualityLevel(l);return T.qualityParams();};
let p=P('niedrig');
assert.equal(p.f,.5);assert.equal(p.field,1024);assert.equal(p.aniso,1);assert.equal(p.bump,false);assert.equal(p.env,false);assert.equal(p.pixelMax,1);assert.equal(p.shadowSize,512);assert.ok(p.particles<1);
p=P('mittel');assert.equal(p.f,1);assert.equal(p.field,1536);assert.equal(p.aniso,4);assert.ok(p.bump&&p.env);assert.equal(p.pixelMax,1.75);assert.equal(p.shadowSize,2048);assert.equal(p.particles,1);
p=P('hoch');assert.equal(p.field,2048);assert.equal(p.aniso,16,'hoch = Maximum der Grafikkarte');assert.ok(p.pixelMax>1.75);assert.equal(p.shadowSize,4096);
T.setPlatform(true,16);p=P('mittel');assert.equal(p.pixelMax,1.4);assert.equal(p.shadowSize,1024,'Touch: kleinere Schatten');
p=P('hoch');assert.ok(p.pixelMax<=2.25&&p.shadowSize===2048);
T.setPlatform(false,8);assert.equal(P('hoch').aniso,8,'Maximum der Karte wird beachtet');
assert.ok(seen.length>=5,'Änderungen werden gemeldet');
assert.equal(T.setQualityLevel('x'),false);
assert.equal(T.QUALITY_FACTOR.level,T.getQuality());assert.equal(T.QUALITY_FACTOR.particles,T.QUALITY.hoch.particles);

/* ---- Texturgrößen je Stufe, Cache, Bump nur ab mittel ---- */
const draw=(g,w,h)=>{g.fillRect(0,0,w,h);};
T.setQualityLevel('niedrig');
let a=T.tex('t-test',1024,512,draw);assert.equal(a.image.width,512);assert.equal(a.image.height,256);
assert.equal(T.tex('t-test',1024,512,draw),a,'gecacht');
const nb=T.tex('t-b',64,64,draw,{bump:true});assert.ok(nb,'Bump-Textur gibt es immer (Material schaltet sie ab)');assert.equal(nb.image.width,16,'niedrig: nur flaches Platzhalterbild');assert.equal(T.wantsBump(),false);assert.equal(T.getEnv(),null);
T.setQualityLevel('mittel');
assert.equal(T.tex('t-test',1024,512,draw),a,'dasselbe Objekt auf jeder Stufe');assert.equal(a.image.width,1024,'Bild getauscht, ohne Neuladen');assert.equal(a.image.height,512);
assert.equal(T.tex('t-b',64,64,draw,{bump:true,linear:true}).image.width,64,'mittel: Bump-Map echt');
const r1=T.tex('t-rep',64,64,draw,{repeat:[3,2]}),r2=T.tex('t-rep',64,64,draw,{repeat:[5,1]});
assert.equal(r1.image,r2.image,'gleiches Bild, getrennte Wiederholung');assert.notEqual(r1,r2);assert.equal(r1.repeat.x,3);
T.setQualityLevel('hoch');
assert.equal(T.tex('t-test',1024,512,draw).image.width,1024,'hoch: Entwurfsgröße');
assert.equal(T.tex('t-px',100,50,draw,{px:2048}).image.width,2048,'feste Pixelbreite (Spielfeld)');
assert.ok(T.tex('t-test',1024,512,draw).anisotropy>=8);
T.setQualityLevel('niedrig');assert.equal(T.tex('t-test',1024,512,draw).anisotropy,1,'Anisotropie folgt der Stufe');assert.equal(a.anisotropy,1,'auch bei schon gebauten Texturen');

/* ---- Helfer liefern auf jeder Stufe Texturen (Auto, Fahrer) ---- */
for(const l of T.LEVELS){
  T.setQualityLevel(l);const f=l==='niedrig'?.5:1;
  for(const [name,fn,w,h] of [['lack',T.paintTex,256,256],['profil',T.treadTex,256,64],['flanke',T.sidewallTex,256,256],['felge',T.rimTex,256,256],['metall',T.brushedTex,256,256],['carbon',T.carbonTex,64,64],['haar',T.hairTex,128,256],['haut',T.skinTex,256,256],['tastatur',T.keyboardTex,512,256],['desktop',T.desktopTex,256,128],['armband',T.strapTex,128,128]]){
    const t=fn();assert.ok(t,name);assert.equal(t.image.width,Math.round(w*f),name+' Breite '+l);assert.equal(t.image.height,Math.round(h*f),name+' Höhe '+l);}
  for(const k of['knit','weave','mesh','canvas'])assert.ok(T.fabricTex(k,2,2));
  assert.ok(T.decalTex('07','TEST'));assert.ok(T.paperTex(true)&&T.paperTex(false));
  const e=T.envCanvas();assert.ok(e.width>0);
}
console.log('texturen.test: OK');
