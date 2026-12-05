/* Test ohne Browser: node tests/einstellungen.test.mjs (aus dem Projektordner)
   Einstellungs-Schema (Metadaten, Reiter, Sortierung), Speichern/Laden/Zurücksetzen, Totzone/Empfindlichkeit,
   automatische Qualität (perf.js), Qualitätswechsel ohne Neuladen (Texturen und Materialien, mit Canvas-Attrappe), Lautstärken, Kamera. */
import assert from 'node:assert/strict';

const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(k==='measureText'?()=>({width:0}):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}),set:(t,k,v)=>{t[k]=v;return true;}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};

const S=await import('../js/settings.js');
const T=await import('../js/textures.js');
const P=await import('../js/perf.js');
const A=await import('../js/audio.js');
const Pad=await import('../js/gamepad.js');
const {CAM}=await import('../js/config/camera.js');
const THREE=await import('../vendor/three/three.module.js');

const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);}};};

/* ---- Schema: Metadaten vollständig ---- */
const tabIds=S.SETTINGS_TABS.map(t=>t.id);
assert.deepEqual(tabIds,['grafik','steuerung','ton','tasten']);
assert.ok(S.SETTINGS_TABS.every(t=>t.label));
for(const k of['quality','fps','autoQuality','deadzone','sensitivity','ballCam','camFov','camDistance','camHeight','camStiffness','camTransition','followWall','vibration','volMaster','volMusic','volSfx'])assert.ok(S.SCHEMA[k],'Eintrag '+k);
for(const [k,s] of Object.entries(S.SCHEMA)){
  assert.ok(tabIds.includes(s.tab)&&s.tab!=='tasten','Reiter '+k);assert.ok(typeof s.label==='string'&&s.label.length>0,'Beschriftung '+k);
  assert.ok(['segment','toggle','range'].includes(s.type),'Typ '+k);assert.equal(typeof s.order,'number','order '+k);
  assert.equal(typeof s.ok,'function');assert.ok(s.ok(s.def),'Standard gültig: '+k);
  if(s.hint!==undefined)assert.equal(typeof s.hint,'string');
  if(s.type==='segment'){assert.ok(s.options.length>=2,k);for(const o of s.options){assert.ok(s.ok(o.v)&&o.label,k+' Option');}}
  if(s.type==='toggle'){assert.equal(typeof s.def,'boolean');assert.ok(!s.ok('ja')&&!s.ok(1),k);}
  if(s.type==='range'){
    assert.ok(Number.isFinite(s.min)&&Number.isFinite(s.max)&&s.min<s.max&&s.step>0,'Bereich '+k);assert.ok(s.def>=s.min&&s.def<=s.max,'Standard im Bereich '+k);
    assert.ok(s.ok(s.min)&&s.ok(s.max),k);assert.ok(!s.ok(s.min-s.step)&&!s.ok(s.max+s.step),'außerhalb ungültig '+k);assert.ok(!s.ok(NaN)&&!s.ok('5')&&!s.ok(null),k);
    assert.equal(typeof s.unit,'string','unit '+k);
  }
}
assert.equal(S.SCHEMA.volMusic.hint,'Musik folgt.');
/* settingsFor: sortiert, vollständig, ohne Funktionen, 'tasten' leer */
const all=new Set();
for(const t of tabIds){
  const l=S.settingsFor(t);for(let i=1;i<l.length;i++)assert.ok(l[i-1].order<=l[i].order,'sortiert '+t);
  for(const e of l){assert.equal(e.tab,t);assert.ok(!all.has(e.key));all.add(e.key);assert.equal(e.value,S.SETTINGS[e.key]);assert.equal(typeof e.ok,'undefined');assert.equal(typeof e.apply,'undefined');assert.equal(e.def,S.SCHEMA[e.key].def);}
}
assert.equal(S.settingsFor('tasten').length,0);assert.equal(all.size,Object.keys(S.SCHEMA).length,'jeder Eintrag in genau einem Reiter');
assert.equal(S.settingsFor().length,all.size);

/* ---- Speichern / Laden / ungültige Werte ---- */
{const st=mem();
  assert.equal(S.setSetting('camFov',200,st),false);assert.equal(S.setSetting('nix',1,st),false);assert.equal(S.setSetting('volSfx','laut',st),false);
  assert.equal(S.setSetting('camFov',90,st),true);assert.equal(CAM.fov,90,'Kamera-Config angewendet');assert.equal(JSON.parse(st.d[S.SETTINGS_KEY]).camFov,90);
  assert.equal(S.setSetting('volMaster',50,st),true);assert.equal(A.getVolumes().master,.5);
  assert.equal(S.setSetting('volMusic',20,st),true);assert.equal(A.getVolumes().music,.2);assert.equal(S.setSetting('volSfx',0,st),true);assert.equal(A.getVolumes().sfx,0);
  assert.equal(S.setSetting('deadzone',20,st),true);assert.equal(S.getSetting('deadzone'),20);
  const st2=mem();st2.setItem(S.SETTINGS_KEY,JSON.stringify({camFov:5,deadzone:'x',quality:'hoch',followWall:true,vibration:false,volMaster:30,fremd:1}));
  S.loadSettings(st2);
  assert.equal(S.getSetting('camFov'),S.SCHEMA.camFov.def,'ungültig -> Standard');assert.equal(CAM.fov,S.SCHEMA.camFov.def);assert.equal(S.getSetting('deadzone'),S.SCHEMA.deadzone.def);
  assert.equal(S.getSetting('quality'),'hoch','alter gültiger Wert bleibt');assert.equal(S.getSetting('followWall'),true);assert.equal(S.getSetting('vibration'),false);assert.equal(CAM.followWall,true);
  assert.equal(S.getSetting('volMaster'),30);assert.equal(A.getVolumes().master,.3);assert.equal(S.getSetting('fps'),false);assert.equal(S.getSetting('autoQuality'),true,'fehlende Schlüssel = Standard');
  S.loadSettings(mem());assert.equal(S.getSetting('quality'),'mittel');
  /* Lesen aus kaputtem JSON */
  const st3=mem();st3.setItem(S.SETTINGS_KEY,'{kaputt');S.loadSettings(st3);assert.equal(S.getSetting('camDistance'),S.SCHEMA.camDistance.def);
}
/* ---- Abo und Zurücksetzen ---- */
{const st=mem(),log=[];const off=S.onSettingChange((k,v)=>log.push([k,v]));
  S.loadSettings(mem());
  S.setSetting('deadzone',30,st);S.setSetting('deadzone',30,st);assert.deepEqual(log,[['deadzone',30]],'nur bei Änderung');
  S.setSetting('volSfx',40,st);S.setSetting('camHeight',150,st);
  log.length=0;S.resetSettings('ton',st);
  assert.equal(S.getSetting('volSfx'),S.SCHEMA.volSfx.def);assert.equal(S.getSetting('deadzone'),30,'anderer Reiter bleibt');assert.equal(S.getSetting('camHeight'),150);
  assert.deepEqual(log.map(x=>x[0]),['volSfx']);assert.equal(JSON.parse(st.d[S.SETTINGS_KEY]).volSfx,S.SCHEMA.volSfx.def,'gespeichert');
  S.resetSettings(undefined,st);for(const k in S.SCHEMA)assert.equal(S.getSetting(k),S.SCHEMA[k].def,k);assert.equal(CAM.height,S.SCHEMA.camHeight.def,'apply beim Zurücksetzen');
  off();log.length=0;S.setSetting('deadzone',11,st);assert.equal(log.length,0,'Abmeldung');
  S.resetSettings(undefined,st);
}

/* ---- Totzone radial, Empfindlichkeit ---- */
{const R=Pad.radialDeadzone;
  assert.deepEqual({...R(.05,0,.1)},{x:0,y:0},'0,05 -> 0');assert.deepEqual({...R(.06,.06,.1)},{x:0,y:0},'radial: Diagonale 0,085 ist noch innen');
  let r=R(1,0,.1);assert.ok(Math.abs(r.x-1)<1e-12&&r.y===0,'1 -> 1');
  r=R(0,-1,.1);assert.ok(Math.abs(r.y+1)<1e-12);
  r=R(.55,0,.1);assert.ok(Math.abs(r.x-.5)<1e-12,'Neuskalierung: (0,55-0,1)/0,9 = 0,5');
  r=R(.3,.4,.1);assert.ok(Math.abs(Math.hypot(r.x,r.y)-(.5-.1)/.9)<1e-12,'Länge skaliert');assert.ok(Math.abs(r.x/r.y-.75)<1e-12,'Richtung bleibt');
  r=R(1,1,.1);assert.ok(Math.abs(Math.hypot(r.x,r.y)-1)<1e-12,'Ecke auf Länge 1 begrenzt');
  assert.deepEqual({...R(.5,.5,0)},{x:.5,y:.5},'ohne Totzone unverändert');assert.deepEqual({...R(NaN,undefined,.1)},{x:0,y:0});
  const s=Pad.readPad({axes:[.08,.05,0,0],buttons:[]});assert.equal(s.steer,0);assert.equal(s.pitch,-0);
  assert.equal(Pad.applySensitivity(.5,1),.5);assert.equal(Pad.applySensitivity(.5,2),1);assert.equal(Pad.applySensitivity(-.8,2),-1);assert.ok(Math.abs(Pad.applySensitivity(1,.5)-.5)<1e-12);
}

/* ---- Automatische Qualität ---- */
{
  const mk=(o={})=>{const st={level:'hoch',touch:true,on:true,log:[]};Object.assign(st,o);
    st.aq=P.makeAutoQuality({isTouch:()=>st.touch,isEnabled:()=>st.on,getLevel:()=>st.level,downgrade:l=>{st.level=l;st.log.push(l);}});return st;};
  const run=(st,dt,ms,active=true)=>{let n=0;for(let t=0;t<ms;t+=dt)n+=st.aq.frame(dt,active)?1:0;return n;};
  /* dauerhaft langsam (30 FPS): nach Aufwärmen + 5 s genau ein Schritt, dann wieder Aufwärmen + 5 s der nächste, dann Schluss */
  let st=mk();run(st,33.3,P.AUTO.warmupMs+P.AUTO.windowMs-500);assert.deepEqual(st.log,[],'noch zu früh');
  run(st,33.3,1500);assert.deepEqual(st.log,['mittel'],'genau ein Herunterstufen (eine Stufe)');
  run(st,33.3,2500);assert.deepEqual(st.log,['mittel'],'Aufwärmphase nach der Umstellung');
  run(st,33.3,6000);assert.deepEqual(st.log,['mittel','niedrig']);
  run(st,33.3,60000);assert.deepEqual(st.log,['mittel','niedrig'],'unter Niedrig geht nichts');
  /* nie hoch: schnelle Bildrate stellt nichts um */
  st=mk({level:'niedrig'});run(st,16.7,40000);assert.deepEqual(st.log,[]);st=mk();run(st,16.7,40000);assert.deepEqual(st.log,[],'60 FPS: nichts');assert.equal(st.level,'hoch');
  /* nicht auf dem Desktop, nicht bei ausgeschalteter Einstellung */
  st=mk({touch:false});run(st,40,40000);assert.deepEqual(st.log,[],'Desktop');
  st=mk({on:false});run(st,40,40000);assert.deepEqual(st.log,[],'Einstellung aus');
  /* nur im Spiel/Lobby: inaktiv zählt nicht; Hintergrund-Sprung (> 250 ms) setzt zurück */
  st=mk();run(st,40,40000,false);assert.deepEqual(st.log,[],'Pause/Laden');
  st=mk();for(let i=0;i<10;i++){run(st,33.3,6000);st.aq.frame(2000,true);}assert.deepEqual(st.log,[],'Tab im Hintergrund unterbricht jedes Fenster');
  /* kurze Ruckler im Mittel gleich gut: 55 FPS gilt als flüssig */
  st=mk();run(st,1000/55,40000);assert.deepEqual(st.log,[]);
  /* einmal pro Stufe und Sitzung: wer wieder hochstellt, wird für dieselbe Stufe nicht noch einmal heruntergestuft */
  st=mk();run(st,33.3,9000);assert.deepEqual(st.log,['mittel']);st.level='hoch';run(st,33.3,30000);assert.deepEqual(st.log,['mittel'],'Hoch schon einmal herabgestuft');
  st.level='mittel';run(st,33.3,30000);assert.deepEqual(st.log,['mittel','niedrig'],'andere Stufe darf noch');
}
assert.equal(P.detectTouch({maxTouchPoints:5},undefined),true,'iPadOS als Mac mit Touch');assert.equal(P.detectTouch({maxTouchPoints:0},()=>({matches:false})),false);
assert.equal(P.detectTouch({maxTouchPoints:0},()=>({matches:true})),true);assert.equal(P.detectTouch(null,undefined),false);assert.equal(P.detectTouch({},()=>{throw new Error('x');}),false);
/* ... und verdrahtet: perf.js stellt über setSetting herunter, speichert und zeigt einen Hinweis */
{const msgs=[];P.setNotifier(t=>msgs.push(t));P.setTouchDevice(true);
  S.resetSettings();S.setSetting('quality','hoch',mem());P.autoQuality.reset();
  for(let t=0;t<12000;t+=33.3)P.autoQuality.frame(33.3,true);
  assert.equal(S.getSetting('quality'),'mittel');assert.equal(T.getQuality(),'mittel','wirkt sofort');assert.equal(msgs.length,1);assert.ok(/Mittel gestellt, damit es flüssig läuft/.test(msgs[0]),msgs[0]);
  P.setTouchDevice(false);S.resetSettings();
}

/* ---- Qualitätswechsel ohne Neuladen: Texturen und Materialien ---- */
{
  S.setSetting('quality','mittel',mem());
  const draw=(g,w,h)=>{g.fillRect(0,0,w,h);};
  const base=T.tex('e-base',512,256,draw),bmp=T.tex('e-bump',64,64,draw,{bump:true,linear:true}),rep=T.tex('e-rep',64,64,draw,{repeat:[2,1]});
  const env={isTexture:true,name:'env'};T.setEnv(env);
  const m=new T.QStd({map:base,bumpMap:bmp,envMap:T.getEnv(),envMapIntensity:.7}),plain=new T.QStd({color:0xff0000});
  assert.equal(m.bumpMap,bmp);assert.equal(m.envMap,env);assert.equal(base.image.width,512);
  const v0=base.version;
  S.setSetting('quality','niedrig',mem());
  assert.equal(base.image.width,256,'Textur auf kleinere Stufe getauscht');assert.equal(m.map,base,'Material behält dieselbe Textur');assert.ok(base.version>v0,'Neu-Upload angefordert');
  assert.equal(m.bumpMap,null,'niedrig: Bump-Map aus');assert.equal(m.envMap,null,'niedrig: Lack-Spiegelung aus');assert.equal(bmp.image.width,16);assert.equal(plain.envMap,null);assert.equal(plain.bumpMap,null);
  assert.equal(rep.image.width,32);assert.equal(rep.repeat.x,2);
  S.setSetting('quality','hoch',mem());
  assert.equal(base.image.width,512);assert.equal(m.bumpMap,bmp,'zurück: Bump-Map wieder da');assert.equal(bmp.image.width,64);assert.equal(m.envMap,env,'zurück: Spiegelung wieder da');
  /* Textur mit stufenabhängiger Größe (Spielfeld) */
  const fld=T.tex('e-feld',0,0,draw,{size:()=>{const w=T.qualityParams().field;return[w,Math.round(w/2)];},px:()=>T.qualityParams().field});
  assert.equal(fld.image.width,2048);S.setSetting('quality','niedrig',mem());assert.equal(fld.image.width,1024);S.setSetting('quality','mittel',mem());assert.equal(fld.image.width,1536);assert.equal(fld.image.height,768);
  /* Schatten: nur ab mittel */
  assert.equal(T.QUALITY.niedrig.shadows,false);assert.equal(T.QUALITY.mittel.shadows,true);
  S.resetSettings();
}
console.log('einstellungen.test: OK');
