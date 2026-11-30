/* Rocket René: verdrahtet alle Module und startet die Game-Loop */
import {IS_TOUCH,loadFonts} from './platform.js';
import {G} from './state.js';
import {prog} from './progress.js';
import {renderer,scene,camera} from './render.js';
import {buildArena,buildBanners} from './arena.js';
import {buildBall,buildPads} from './world.js';
import {cars,rene,julius} from './car.js';
import {initCarAssets,buildModel} from './carmodel.js';
import {isDriverId} from './config/drivers.js';
import {refreshTags} from './visuals.js';
import {buildParticles} from './fx.js';
import {simulate} from './physics.js';
import {bot,updateRoles} from './bot.js';
import {sfx} from './audio.js';
import {touchEl,touch,initInput,pollInput,releaseTouchButtons} from './input.js';
import {updCam} from './camera.js';
import {visuals} from './visuals.js';
import {updHud,bindUI} from './ui.js';
import {resetKick,playOffline,rematch,tickCountdown,tickClock,toMenu,togglePause,openGarage} from './match.js';
import {wireEvents} from './wiring.js';
import {loadSettings} from './settings.js';

/* ---------- Loop ---------- */
let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)/1000);last=now;
  pollInput();
  if(IS_TOUCH){const show=['play','countdown','goal'].includes(G.state);touchEl.classList.toggle('hidden',!show);if(!show&&(touch.jump||touch.boost||touch.slide||touch.cam))releaseTouchButtons();}
  if(G.state!=='paused'){
    /* Bots (Menü-Hintergrund: beide Autos, im Spiel: alle Autos mit isBot) bekommen ihre Rollen und setzen c.input; Menschen schreibt pollInput */
    if(G.state==='menu'||G.state==='play'||G.state==='goal'){const lvl=G.state==='menu'?'normal':G.diff;updateRoles(cars,dt);for(const c of cars)if(c.isBot)bot(c,dt,lvl);}
    tickCountdown(dt);
    if(G.state==='play'||G.state==='goal'||G.state==='menu')simulate(dt*G.timeScale); // feste 1/120-s-Schritte; eine Sprung-Flanke bleibt stehen, bis ein Schritt sie verbraucht hat (wichtig bei >120 Hz und Zeitlupe)
    tickClock(dt);
    visuals(dt*(G.state==='goal'?G.timeScale:1));
    updCam(dt);
    if(G.state!=='menu'&&G.state!=='garage')updHud(dt);
  }
  /* Ohne Physik (Countdown, Pause, Ende) wird eine aufgelaufene Sprung-Flanke verworfen; sonst wartet sie auf den nächsten Schritt */
  if(G.state!=='play'&&G.state!=='goal'&&G.state!=='menu')for(const c of cars)c.input.jumpPressed=false;
  renderer.render(scene,camera);
}

/* ---------- Start ---------- */
async function init(){
  await loadFonts(); // einzige Abweichung im Ablauf: Canvas-Texte erst zeichnen, wenn die Schriften da sind
  buildArena();
  buildBall();
  initCarAssets();
  rene.driver=prog.driver;julius.driver=isDriverId('sigma')?'sigma':'julius';
  rene.model=buildModel(prog.skin,rene.driver);
  julius.model=buildModel('standard',julius.driver,true);
  buildParticles();
  buildPads();
  refreshTags(cars);
  buildBanners();
  loadSettings(); // vor bindUI, damit der Umschalter den gespeicherten Wert zeigt
  wireEvents();
  initInput();
  bindUI({playOffline,rematch,toMenu,togglePause,openGarage});
  resetKick();
  last=performance.now();
  requestAnimationFrame(frame);
}
init();
