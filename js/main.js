/* Rocket René: verdrahtet alle Module und startet die Game-Loop */
import {IS_TOUCH,loadFonts} from './platform.js';
import {G} from './state.js';
import {prog,saveProg} from './progress.js';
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
import {updHud,bindUI,checkSaveLink} from './ui.js';
import {parseSaveHash} from './spielstand.js';
import {RP,advance,stopPlayback,REPLAY_LEN,HOLD} from './replay.js';
import {resetKick,playOffline,rematch,tickCountdown,tickClock,toMenu,togglePause,openGarage,skipReplay} from './match.js';
import {wireEvents} from './wiring.js';
import {loadSettings,onSettingChange} from './settings.js';
import {DEVICE_SETTINGS} from './progressmerge.js';
import {toast} from './ui.js';
import {initStats} from './stats.js';
import {tickPlay} from './playtime.js';
import {initAccount} from './account/index.js';
import {bindAccountUI} from './account/ui.js';
import {initTouchGuard} from './touchguard.js';
import {parseHash} from './net/protocol.js';
import {joinRoom,localProfile,showNotice,showOfflineLobby,showLobbyNow,leaveOnline} from './net/session.js';

/* ---------- Loop ---------- */
let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.1,(now-last)/1000);last=now;
  pollInput();
  if(IS_TOUCH){const show=['play','countdown','goal'].includes(G.state)&&!RP.on;touchEl.classList.toggle('hidden',!show);if(!show&&(touch.jump||touch.boost||touch.slide||touch.cam))releaseTouchButtons();}
  const net=G.net,clientMatch=!!net&&net.role==='client'&&net.inMatch();
  if(clientMatch){
    /* Online-Client: keine eigene Physik, Bots, Tore oder Uhr. Der Host liefert den Spielstand (Snapshots, Ereignisse); hier nur anzeigen und Eingaben senden */
    net.frame(dt);
    /* Wiederholung (aus dem eigenen Puffer, gestartet/beendet vom Host-Ereignis); Sicherung: endet von selbst, falls das Ende-Ereignis nie kommt */
    if(RP.on){if(G.state!=='goal'||RP.age>REPLAY_LEN+HOLD+10)stopPlayback();else advance(dt);}
    if(G.state==='play'||G.state==='goal'||G.state==='countdown')tickPlay(dt);
    visuals(dt*(G.state==='goal'&&!RP.on?G.timeScale:1));
    updCam(dt);
    if(G.state!=='menu'&&G.state!=='garage')updHud(dt);
  }else if(G.state!=='paused'){
    /* Bots (Menü-Hintergrund: beide Autos, im Spiel: alle Autos mit isBot) bekommen ihre Rollen und setzen c.input; Menschen schreibt pollInput */
    const rp=RP.on; /* Wiederholung: Physik, Bots und Countdown stehen, nur Uhr/Ablauf (tickClock) und Darstellung laufen */
    if(!rp&&(G.state==='menu'||G.state==='play'||G.state==='goal')){const lvl=G.state==='menu'?'normal':G.diff;updateRoles(cars,dt);for(const c of cars)if(c.isBot)bot(c,dt,lvl);}
    if(!rp)tickCountdown(dt);
    if(!rp&&(G.state==='play'||G.state==='goal'||G.state==='menu')){
      /* feste 1/120-s-Schritte; eine Sprung-Flanke bleibt stehen, bis ein Schritt sie verbraucht hat (wichtig bei >120 Hz und Zeitlupe).
         Online-Host im Spiel: net.simulate rechnet dieselben Schritte, gibt aber jedem Mitspieler-Auto vor jedem Schritt seine nächste nummerierte Eingabe */
      if(!(net&&net.simulate&&net.simulate(dt*G.timeScale)))simulate(dt*G.timeScale);
    }
    tickClock(dt);
    if(net)net.frame(dt); // Online-Host (und Client in der Lobby): Snapshots, Zeitüberwachung, Ping
    visuals(dt*(G.state==='goal'&&!rp?G.timeScale:1));
    updCam(dt);
    if(G.state!=='menu'&&G.state!=='garage')updHud(dt);
  }
  /* Ohne Physik (Countdown, Pause, Ende) wird eine aufgelaufene Sprung-Flanke verworfen; sonst wartet sie auf den nächsten Schritt */
  if(G.state!=='play'&&G.state!=='goal'&&G.state!=='menu')for(const c of cars)c.input.jumpPressed=false;
  renderer.render(scene,camera);
}

/* ---------- Online: Knöpfe im Spiel- und Endbildschirm ---------- */
const rematchOnline=()=>{
  if(!G.net){rematch();return;}
  if(G.net.role==='host'){if(!G.net.rematch())toast('Aufstellung nicht startbar');}
  else{G.net.rematch();toast('Warte auf Host…');}
};
/* Menü-Knopf: nach einem Spiel zurück in die Lobby (Raum bleibt), mitten im Spiel den Raum verlassen */
const toMenuOnline=()=>{
  if(!G.net){toMenu();showOfflineLobby();return;}
  if(G.state==='end'){toMenu();G.net.toLobby();showLobbyNow();return;}
  leaveOnline();toMenu();showOfflineLobby();
};

/* Einladungslink (#raum-ABCDE): Raum beitreten, sonst Offline-Lobby */
let ready=false; /* init() fertig (Arena, Ball, Modelle): erst dann darf joinRoom/toMenu laufen */
async function startFromHash(){
  if(!ready)return;
  const code=parseHash(location.hash);
  if(!code){showOfflineLobby();return;}
  try{await joinRoom(code,localProfile());showLobbyNow();}
  catch(e){
    try{history.replaceState(null,'',location.pathname+location.search);}catch(x){}
    await showNotice('Beitritt nicht möglich',(e&&e.userMessage)||'Der Raum konnte nicht betreten werden.');
    showOfflineLobby();
  }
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
  bindUI({playOffline,rematch:rematchOnline,toMenu:toMenuOnline,togglePause,openGarage,skipReplay});
  bindAccountUI(); // Konto-Dialog verdrahten (lädt Supabase nicht)
  resetKick();
  last=performance.now();
  requestAnimationFrame(frame);
  ready=true;
  initTouchGuard(); // kein Zoom per Doppeltipp/Pinch (iPad Safari)
  initStats(); // Besucherzähler nur auf der echten Domain
  initAccount(); // optionales Konto: gespeicherte Sitzung abgleichen (ohne gespeicherte Anmeldung: kein Netz, keine Bibliothek)
  onSettingChange(k=>{if(!DEVICE_SETTINGS.includes(k)){prog.setT=Date.now();saveProg();}}); // Zeitstempel für das Zusammenführen
  addEventListener('hashchange',()=>{if(!G.net&&parseHash(location.hash))startFromHash();});
  addEventListener('pagehide',e=>{if(!e.persisted&&G.net)G.net.leave();});
  /* Spielstand-Link (#spielstand=<Code>): kein Raumcode (parseHash kennt nur #raum-), startFromHash zeigt die Lobby, danach kommt die Rückfrage */
  addEventListener('hashchange',()=>{if(!G.net&&(G.state==='menu'||G.state==='garage'))checkSaveLink();});
  startFromHash();
  if(parseSaveHash(location.hash)!==null)checkSaveLink();
}
init();
