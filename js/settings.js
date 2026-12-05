/* Einstellungen des Spielers, in localStorage ('rocketRene.settings.v1', nur ASCII).
   SCHEMA beschreibt jede Einstellung vollständig, auch für die Einstellungsseite (sie baut sich aus SCHEMA/SETTINGS_TABS/settingsFor auf):
     def = Standardwert, ok = Prüfung, apply = Wirkung beim Laden und bei jeder Änderung (optional),
     tab = Reiter ('grafik'|'steuerung'|'ton'), label = Beschriftung, type = 'segment'|'toggle'|'range', order = Reihenfolge im Reiter,
     options:[{v,label}] (segment), min/max/step/unit (range), hint = kurzer Hinweis (optional).
   Neue Einstellungen kommen nur in SCHEMA dazu. Alte gespeicherte Werte bleiben gültig (fehlende Schlüssel = Standard). */
import {setCam,CAM_DEFAULT} from './config/camera.js';
import {LEVELS,setQualityLevel} from './textures.js';
import {setVolumes} from './audio.js';
import {setFpsVisible,setAutoQuality,onDowngrade,startPerf} from './perf.js';
import {G} from './state.js';

export const SETTINGS_KEY='rocketRene.settings.v1';
const isBool=v=>typeof v==='boolean';
const rng=(min,max)=>v=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const D=CAM_DEFAULT;

/* Reiter der Einstellungsseite; 'tasten' ist noch leer (Meilenstein 6) */
export const SETTINGS_TABS=[{id:'grafik',label:'Grafik'},{id:'steuerung',label:'Steuerung'},{id:'ton',label:'Ton'},{id:'tasten',label:'Tastenbelegung'}];

export const SCHEMA={
  /* ---- Grafik ---- */
  /* Grafikqualität 'niedrig'|'mittel'|'hoch' (siehe textures.js QUALITY). Wirkt sofort: Pixelratio, Schatten, Anisotropie, Texturen, Bump-Maps,
     Lack-Spiegelung (ohne Neuladen; ein kurzer Ruckler beim Umschalten ist normal). */
  quality:{def:'mittel',ok:v=>LEVELS.includes(v),apply:v=>{setQualityLevel(v);},
    tab:'grafik',label:'Grafikqualität',type:'segment',order:10,options:[{v:'niedrig',label:'Niedrig'},{v:'mittel',label:'Mittel'},{v:'hoch',label:'Hoch'}],
    hint:'Wirkt sofort. Niedrig: ohne Schatten, kleinere Texturen, weniger Partikel.'},
  fps:{def:false,ok:isBool,apply:v=>{setFpsVisible(v);},tab:'grafik',label:'FPS-Anzeige',type:'toggle',order:20,hint:'Kleine Bildrate oben links.'},
  /* Auf Touch-Geräten (iPad) stellt perf.js die Qualität eine Stufe herunter, wenn die Bildrate 5 s lang unter ca. 50 FPS liegt */
  autoQuality:{def:true,ok:isBool,apply:v=>{setAutoQuality(v);},tab:'grafik',label:'Automatisch niedriger bei Ruckeln',type:'toggle',order:30,
    hint:'Nur auf Touch-Geräten: Qualität sinkt von selbst, wenn das Spiel dauerhaft ruckelt.'},

  /* ---- Steuerung ---- */
  /* Totzone des Analogsticks in Prozent (radial, dahinter wird neu skaliert). RL-Standard 0,10 */
  deadzone:{def:10,ok:rng(0,50),tab:'steuerung',label:'Stick-Totzone',type:'range',min:0,max:50,step:1,unit:'%',order:10,hint:'Bis hierhin zählt der Stick als losgelassen.'},
  /* Lenk-Empfindlichkeit in Prozent: Stick (Controller und Touch) mal Faktor, bei 100 % unverändert; darunter wird der volle Ausschlag nicht erreicht */
  sensitivity:{def:100,ok:rng(50,200),tab:'steuerung',label:'Lenk-Empfindlichkeit',type:'range',min:50,max:200,step:5,unit:'%',order:20,hint:'Höher = voller Lenkeinschlag schon bei kleinem Stickausschlag.'},
  ballCam:{def:D.ballCam,ok:isBool,apply:v=>{setCam({ballCam:v});if(G.state==='menu'||G.state==='garage')G.ballCam=v;},
    tab:'steuerung',label:'Ball-Cam beim Start',type:'toggle',order:30},
  /* Kamera wie in Rocket League (Standard = Pro-Werte aus config/camera.js); Bereiche wie im Original */
  camFov:{def:D.fov,ok:rng(60,110),apply:v=>{setCam({fov:v});},tab:'steuerung',label:'Sichtfeld',type:'range',min:60,max:110,step:1,unit:'°',order:40},
  camDistance:{def:D.distance,ok:rng(100,400),apply:v=>{setCam({distance:v});},tab:'steuerung',label:'Kameraabstand',type:'range',min:100,max:400,step:10,unit:'',order:50},
  camHeight:{def:D.height,ok:rng(40,200),apply:v=>{setCam({height:v});},tab:'steuerung',label:'Kamerahöhe',type:'range',min:40,max:200,step:10,unit:'',order:60},
  camStiffness:{def:D.stiffness,ok:rng(0,1),apply:v=>{setCam({stiffness:v});},tab:'steuerung',label:'Kamera-Steifheit',type:'range',min:0,max:1,step:.05,unit:'',order:70,hint:'1 = starr am Auto, 0 = locker.'},
  camTransition:{def:D.transition,ok:rng(1,2),apply:v=>{setCam({transition:v});},tab:'steuerung',label:'Übergangstempo',type:'range',min:1,max:2,step:.1,unit:'',order:75,hint:'Wie schnell die Kamera beim Ball-Cam-Wechsel und beim Vorbeifahren am Ball um das Auto schwenkt. Höher = schneller.'},
  followWall:{def:false,ok:isBool,apply:v=>setCam({followWall:v}),tab:'steuerung',label:'Kamera folgt der Wand',type:'toggle',order:80}, // Kamera dreht an der Wand mit
  vibration:{def:true,ok:isBool,tab:'steuerung',label:'Controller-Vibration',type:'toggle',order:90},
  /* Nach einem Tor: Wiederholung der letzten Sekunden mit eigener Kamera (Überspringen: Belegung "Wiederholung überspringen"). Freeplay hat nie eine. Online entscheidet der Host, ob es eine gibt; wer sie abschaltet, überspringt automatisch. */
  goalReplay:{def:true,ok:isBool,tab:'steuerung',label:'Tor-Wiederholung',type:'toggle',order:96,hint:'Nach einem Tor die letzten Sekunden noch einmal zeigen. Mit Überspringen-Taste (Standard Enter bzw. A) abkürzen. Im Freeplay gibt es keine.'},
  /* Nach einem Spiel mit neuem Fortschritt einmal pro Sitzung "Code sichern?" anbieten (spielstand.js, ui.js) */
  exportHint:{def:true,ok:isBool,tab:'steuerung',label:'Hinweis „Code sichern“ nach dem Spiel',type:'toggle',order:95,hint:'Nach einem Spiel mit neuem Fortschritt kommt höchstens einmal pro Sitzung ein Hinweis, den Spielstand-Code zu sichern.'},

  /* ---- Ton (0..100 %; Gesamt-Faktor = Master * Bereich) ---- */
  volMaster:{def:100,ok:rng(0,100),apply:v=>{setVolumes({master:v/100});},tab:'ton',label:'Gesamtlautstärke',type:'range',min:0,max:100,step:5,unit:'%',order:10,hint:'Stummschalten mit M.'},
  volMusic:{def:80,ok:rng(0,100),apply:v=>{setVolumes({music:v/100});},tab:'ton',label:'Musik',type:'range',min:0,max:100,step:5,unit:'%',order:20,hint:'Musik folgt.'},
  volSfx:{def:100,ok:rng(0,100),apply:v=>{setVolumes({sfx:v/100});},tab:'ton',label:'Effekte',type:'range',min:0,max:100,step:5,unit:'%',order:30},
};
export const SETTINGS={};
for(const k in SCHEMA)SETTINGS[k]=SCHEMA[k].def;

const store=()=>{try{return typeof localStorage!=='undefined'?localStorage:null;}catch(e){return null;}};
const apply=k=>{const s=SCHEMA[k];if(s&&s.apply)s.apply(SETTINGS[k]);};
const subs=[];

export const getSetting=k=>SETTINGS[k];
/* Abo auf Änderungen: fn(key,value) nach setSetting und resetSettings (nicht beim Laden). Liefert die Abmeldefunktion. */
export function onSettingChange(fn){subs.push(fn);return()=>{const i=subs.indexOf(fn);if(i>=0)subs.splice(i,1);};}
const emit=(k,v)=>{for(const fn of subs.slice()){try{fn(k,v);}catch(e){}}};
/* Einstellungen eines Reiters (sortiert nach order) mit aktuellem Wert; ohne Reiter alle. Der Reiter 'tasten' ist leer. */
export function settingsFor(tab){
  const out=[];
  for(const key in SCHEMA){
    const s=SCHEMA[key];if(tab&&s.tab!==tab)continue;
    const{ok,apply:ap,...meta}=s;out.push({key,...meta,value:SETTINGS[key]});
  }
  return out.sort((a,b)=>(a.order||0)-(b.order||0));
}
/* Gespeicherte Werte laden (unbekannte oder ungültige Werte werden ignoriert) und anwenden */
export function loadSettings(storage=store()){
  let data={};
  try{const raw=storage&&storage.getItem(SETTINGS_KEY);const o=raw?JSON.parse(raw):null;if(o&&typeof o==='object')data=o;}catch(e){}
  for(const k in SCHEMA){SETTINGS[k]=SCHEMA[k].ok(data[k])?data[k]:SCHEMA[k].def;apply(k);}
  startPerf();
  return SETTINGS;
}
export function saveSettings(storage=store()){try{if(storage)storage.setItem(SETTINGS_KEY,JSON.stringify(SETTINGS));}catch(e){}}
/* Einstellung ändern, anwenden und speichern; false bei unbekanntem Namen oder ungültigem Wert */
export function setSetting(k,v,storage=store()){
  const s=SCHEMA[k];if(!s||!s.ok(v))return false;
  const changed=SETTINGS[k]!==v;
  SETTINGS[k]=v;apply(k);saveSettings(storage);
  if(changed)emit(k,v);
  return true;
}
/* Alle Einstellungen (oder nur die eines Reiters) auf den Standard zurücksetzen */
export function resetSettings(tab,storage=store()){
  for(const k in SCHEMA){
    const s=SCHEMA[k];if(tab&&s.tab!==tab)continue;
    const changed=SETTINGS[k]!==s.def;SETTINGS[k]=s.def;apply(k);if(changed)emit(k,s.def);
  }
  saveSettings(storage);return SETTINGS;
}
/* Automatische Qualität (perf.js) stellt über den normalen Weg herunter: wirkt sofort, wird gespeichert, die Einstellungsseite zieht nach */
onDowngrade(l=>setSetting('quality',l));

export {QUALITY_FACTOR} from './textures.js';
