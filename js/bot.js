import {LEVELS,DIFF_LABELS} from './config/bots.js';
import {S,tick,decide,updateRoles as roles} from './bot/decide.js';
import {drive,maneuver} from './bot/maneuvers.js';
import {nextoLoad,nextoReady,nextoBot} from './nexto/nexto.js';
import {G} from './state.js';

/* ---------- Bot-KI (Einstieg) ----------
   Aufbau: js/bot/predict.js (Ballvorhersage, Ankunftszeit), js/bot/shots.js (Schussauswahl nach VirxERLU), js/bot/drive.js (Tempo-Regler, Verfolgungskurve, Wendekreis),
   js/bot/decide.js (Rollen, Schuss, Verteidigung, Boost, Anstoß), js/bot/maneuvers.js (Fahren, Sprung, Flip, Halbflip, Luftschuss, Aufrichten),
   js/config/bots.js (Stufen leicht/normal/profi = Leicht/Mittel/Schwer und Zahlen; Schwer ist im Spiel Nexto, „profi“ die geskriptete Ausweichlösung). Rechnet nur mit der echten Physik: der Bot setzt ausschließlich c.input wie ein Mensch.
   main.js ruft pro Bildschirm-Frame einmal updateRoles(cars,dt) (Uhr, Ballvorhersage-Cache, Rollen) und dann bot(c,dt,stufe) für jedes Bot-Auto. */
export const SK=LEVELS;
export {DIFF_LABELS};
export const updateRoles=roles;

/* Felder, die die KI zusätzlich an c.ai braucht (car.js kennt sie nicht) */
function init(ai){
  if(ai.inited)return;
  ai.inited=true;ai.noiseT=0;ai.noiseA=0;ai.noiseR=0;ai.flipOk=true;ai.boostOk=true;ai.hfOk=true;ai.aerOk=true;ai.sfOk=true;ai.padOk=true;
  ai.mode='return';ai.vd=0;ai.hit=false;ai.hitT=0;ai.hitBy=0;ai.hx=0;ai.hz=1;ai.aer=false;ai.aerY=10;ai.aerTf=1;ai.man='';ai.mt=0;ai.dj=false;ai.pressed=false;
  ai.rvs=false;ai.wantHF=0;ai.hfDir=1;ai.flipBang=0;ai.touch0=0;ai.unstick=false;ai.stuckN=0;ai.turt=0;ai.loneDef=false;ai.round=-1;
}
let nextoTried=false;
export function bot(c,dt,lvl){
  const ai=c.ai,L=LEVELS[lvl]||LEVELS.normal;
  init(ai);
  /* Ohne updateRoles (Tests, die nur bot() rufen): die Uhr läuft, sobald das erste Auto eines Durchgangs wieder dran ist */
  if(!S.viaRoles){if(ai.round===S.round){S.round++;tick(dt);}ai.round=S.round;}
  if(c.dead>0){ai.man='';return;}
  /* Stufe Schwer (profi) = Nexto (js/nexto, CC BY-NC-SA 4.0). Gewichte werden beim ersten Bedarf geladen; bis dahin (oder falls das Laden scheitert)
     spielt die geskriptete Profi-KI. Nexto rechnet in Spielzeit: in der Tor-Zeitlupe läuft die Physik langsamer */
  if(lvl==='profi'){
    if(nextoReady()){nextoBot(c,dt*(G.state==='goal'?(G.timeScale||1):1));return;}
    if(!nextoTried){nextoTried=true;nextoLoad().catch(()=>{});}
  }
  ai.t-=dt;
  if(ai.t<=0){ai.t=L.react;decide(c,L);}
  drive(c,dt,L);
  maneuver(c,dt,L);
}
