/* Spielzeit mitzählen (prog.seconds, ganze Sekunden, Bruchteile werden gesammelt).
   Wird aus dem Spiel-Loop mit der Frame-Zeit gerufen, solange wirklich gespielt wird (Matches und Freeplay, nicht in Menü und Pause).
   Gespeichert wird nie pro Frame: saveProg() läuft höchstens alle SAVE_EVERY Sekunden Spielzeit. */
import {prog,saveProg} from './progress.js';

export const SAVE_EVERY=15;
let frac=0,sinceSave=0;
export function tickPlay(dt){
  if(!(dt>0)||dt>1)return;
  frac+=dt;
  if(frac<1)return;
  const whole=Math.floor(frac);frac-=whole;
  prog.seconds=Math.min(1e9,(prog.seconds||0)+whole);
  sinceSave+=whole;
  if(sinceSave>=SAVE_EVERY){sinceSave=0;saveProg();}
}
export function resetPlaytime(){frac=0;sinceSave=0;}
