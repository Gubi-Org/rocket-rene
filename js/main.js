/* Rocket René: verdrahtet alle Module und startet die Game-Loop */
import {R} from './config/constants.js';
import {IS_TOUCH,loadFonts} from './platform.js';
import {G} from './state.js';
import {prog} from './progress.js';
import {renderer,scene,camera} from './render.js';
import {buildArena,buildBanners} from './arena.js';
import {buildBall,buildPads} from './world.js';
import {cars,rene,julius} from './car.js';
import {ball} from './ball.js';
import {initCarAssets,buildModel,buildTags} from './carmodel.js';
import {buildParticles} from './fx.js';
import {simulate} from './physics.js';
import {bot} from './bot.js';
import {sfx} from './audio.js';
import {touchEl,touch,initInput,pollInput,releaseTouchButtons} from './input.js';
import {updCam} from './camera.js';
import {visuals} from './visuals.js';
import {countEl,updHud,bindUI} from './ui.js';
import {resetKick,startMatch,startOT,endMatch,afterGoal,toMenu,togglePause,openGarage} from './match.js';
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
    if(G.state==='menu'){bot(rene,dt,'normal');bot(julius,dt,'normal');}
    else if(G.state==='play'||G.state==='goal')bot(julius,dt,G.diff);
    if(G.state==='countdown'){G.cdT-=dt;const n=Math.ceil(G.cdT);if(n!==G.lastCd&&n>0){G.lastCd=n;countEl.textContent=n;G.countT=1;sfx.beep(440);}
      if(G.cdT<=0){G.state='play';countEl.textContent='LOS!';G.countT=.7;sfx.beep(880);}}
    if(G.state==='play'||G.state==='goal'||G.state==='menu')simulate(dt*G.timeScale); // feste 1/120-s-Schritte; eine Sprung-Flanke bleibt stehen, bis ein Schritt sie verbraucht hat (wichtig bei >120 Hz und Zeitlupe)
    if(G.state==='play'){
      if(G.overtime)G.timeLeft+=dt;
      else{G.timeLeft=Math.max(0,G.timeLeft-dt);if(G.timeLeft<=0&&ball.pos.y<=R+.25){if(G.score[0]===G.score[1])startOT();else endMatch();}}
    }
    if(G.state==='goal'){G.goalT-=dt;if(G.goalT<2.9)G.timeScale=1;if(G.goalT<=0)afterGoal();}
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
  rene.driver=prog.driver;julius.driver='julius';
  rene.model=buildModel(prog.skin,rene.driver);
  julius.model=buildModel('standard',julius.driver,true);
  buildParticles();
  buildPads();
  buildTags();
  buildBanners();
  loadSettings(); // vor bindUI, damit der Umschalter den gespeicherten Wert zeigt
  wireEvents();
  initInput();
  bindUI({startMatch,toMenu,togglePause,openGarage});
  resetKick();
  last=performance.now();
  requestAnimationFrame(frame);
}
init();
