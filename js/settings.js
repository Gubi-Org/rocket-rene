/* Einstellungen des Spielers, in localStorage ('rocketRene.settings.v1', nur ASCII).
   Neue Einstellungen (Meilenstein 6: Deadzone, Empfindlichkeit, Kamera ...) kommen nur in SCHEMA dazu:
   def = Standardwert, ok = Prüfung, apply = Wirkung beim Laden und bei jeder Änderung. */
import {setCam} from './config/camera.js';
import {LEVELS,setQualityLevel} from './textures.js';

export const SETTINGS_KEY='rocketRene.settings.v1';
const isBool=v=>typeof v==='boolean';
export const SCHEMA={
  followWall:{def:false,ok:isBool,apply:v=>setCam({followWall:v})}, // Kamera dreht an der Wand mit
  vibration:{def:true,ok:isBool},                                   // Controller-Vibration
  /* Grafikqualität 'niedrig'|'mittel'|'hoch' (siehe textures.js QUALITY). Pixelratio, Schatten, Anisotropie wirken sofort,
     Texturgrößen/Bump-Maps/Lack-Spiegelung gelten nach Neuladen. fx.js kann QUALITY_FACTOR.particles benutzen. */
  quality:{def:'mittel',ok:v=>LEVELS.includes(v),apply:v=>{setQualityLevel(v);}},
};
export const SETTINGS={};
for(const k in SCHEMA)SETTINGS[k]=SCHEMA[k].def;

const store=()=>{try{return typeof localStorage!=='undefined'?localStorage:null;}catch(e){return null;}};
const apply=k=>{const s=SCHEMA[k];if(s&&s.apply)s.apply(SETTINGS[k]);};

export const getSetting=k=>SETTINGS[k];
/* Gespeicherte Werte laden (unbekannte oder ungültige Werte werden ignoriert) und anwenden */
export function loadSettings(storage=store()){
  let data={};
  try{const raw=storage&&storage.getItem(SETTINGS_KEY);const o=raw?JSON.parse(raw):null;if(o&&typeof o==='object')data=o;}catch(e){}
  for(const k in SCHEMA){SETTINGS[k]=SCHEMA[k].ok(data[k])?data[k]:SCHEMA[k].def;apply(k);}
  return SETTINGS;
}
export function saveSettings(storage=store()){try{if(storage)storage.setItem(SETTINGS_KEY,JSON.stringify(SETTINGS));}catch(e){}}
/* Einstellung ändern, anwenden und speichern; false bei unbekanntem Namen oder ungültigem Wert */
export function setSetting(k,v,storage=store()){
  const s=SCHEMA[k];if(!s||!s.ok(v))return false;
  SETTINGS[k]=v;apply(k);saveSettings(storage);return true;
}

export {QUALITY_FACTOR} from './textures.js';
