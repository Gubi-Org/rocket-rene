import {BALL_RA,R} from './config/constants.js';
import {SKINS} from './config/skins.js';
import {driverById,isDriverId,spruchVon} from './config/drivers.js';
import {$} from './util.js';
import {G} from './state.js';
import {prog,saveProg,unlocked} from './progress.js';
import {cars,rene,julius,localCar,getLocalPid,setupCars,menuCars} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {kickoffPlace} from './physics.js';
import {scene} from './render.js';
import {emit} from './events.js';
import {countEvent,EVT} from './stats.js';
import {tickPlay} from './playtime.js';
import {sfx,initAudio} from './audio.js';
import {setLook,buildModel} from './carmodel.js';
import {playEmote} from './emotes.js';
import {canStart,botBaseName,BOT_DRIVER} from './teams.js';
import {refreshTags,freeTag} from './visuals.js';
import {freeplayRoster,freeplayBegin,freeplayReset,freeplayScored,freeplayTick,freeplayAction,FP_ACTIONS} from './freeplay.js';
import {togglePauseState} from './lobby/logic.js';
import {hud,chat,hideScreens,closePset,exportOpen,showSkin,applyNames,updMenuLabel,offlineRoster,updStartHint,boardHTML,setBoard,toast,applyFreeplayUI,setFpBoostUI,maybeShowSaveHint} from './ui.js';

/* ---------- Spielablauf ----------
   Die Abläufe hier (Start, Anstoß, Tor, Zeit, Ende) ändern nur Spielzustand (G, Autos) und melden Ereignisse über events.js:
   'goal'(team, schütze), 'count'(n), 'go', 'overtime', 'matchEnd'({score,winner}). Ton, Banner und Chat hängen in wiring.js daran (ein Host kann die Ereignisse stattdessen ans Netz geben). */
const NEUTRAL={jubel:{anim:'arme-hoch'},frust:{anim:'schulterzucken'},quickChats:[],farbe:'#ffffff'};
/* Fahrer eines Autos; kennt die Config den Fahrer nicht, bleibt ein neutraler Jubel ohne Sprüche */
export const driverOf=c=>isDriverId(c.driver)?driverById(c.driver):NEUTRAL;
/* Jubel oder Frust eines Autos: Animation aus der Config, optional Spruch im Chat (andere als das lokale Auto mit Verzögerung) */
export function reagiere(c,art,dauer,mitSpruch){
  const d=driverOf(c),r=d[art];if(!r)return;
  playEmote(c,r.anim,dauer);
  if(mitSpruch&&r.spruch){const say=()=>chat(c.name||d.name,spruchVon(r.spruch),d.farbe);if(c===localCar())say();else setTimeout(say,900);}
}
function disposeModel(m){scene.remove(m.root);m.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
function freeMatchCars(){
  for(const c of cars){freeTag(c);if(c!==rene&&c!==julius&&c.model){disposeModel(c.model);c.model=null;}}
  if(rene.model&&rene.model._orange){disposeModel(rene.model);rene.model=null;}
}
/* Modell für ein Auto aus einem Slot: das lokale Auto bleibt das feste Objekt rene (Garage, carmodel.js) */
function modelFor(c,s){
  const orange=s.team===1,skin=s.skin||'standard',drv=s.driver||'rene';
  if(c===rene){
    const m=rene.model;
    if(m&&(!!m._orange!==orange||m.skin!==skin||m.driver!==drv)){disposeModel(m);rene.model=null;}
    if(!rene.model){rene.model=buildModel(skin,drv,orange);rene.model._orange=orange;}
    return rene.model;
  }
  return buildModel(skin,drv,orange);
}
/* Online, laufendes Spiel: ein Platz bekommt einen anderen Spieler/Bot (neues Modell und Namensschild) bzw. ein Auto verschwindet (Platz leer) */
export function reskinCar(c,s){
  freeTag(c);
  if(c!==rene&&c.model){disposeModel(c.model);c.model=null;}
  c.model=modelFor(c,s);
  refreshTags(cars);applyNames();
}
export function dropCar(c){
  freeTag(c);
  if(c!==rene&&c!==julius&&c.model){disposeModel(c.model);c.model=null;}
  const i=cars.indexOf(c);if(i>=0)cars.splice(i,1);
  applyNames();
}
/* Menü-Hintergrund: Spieler-Bot (rene) gegen julius (Sigma-Bot) */
export function toMenuCars(){
  freeMatchCars();
  setLook(prog.skin,prog.driver);
  menuCars(driverById(prog.driver).name,prog.driver,botBaseName(),isDriverId(BOT_DRIVER)?BOT_DRIVER:'julius');
  if(julius.model)julius.model.root.visible=true;
  refreshTags(cars);applyNames();G.inMenuCars=true;
}
/* Anstoß: alle Autos auf ihre Plätze (kickoffPlace in physics.js), Ball in die Mitte */
export function resetKick(){ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);if(ball.mesh)ball.mesh.visible=true;G.ballActive=true;kickoffPlace(cars);G.kickoff=true;G.lastBy=[null,null];for(const p of pads)p.t=0;}
export function startKick(){resetKick();G.state='countdown';G.cdT=3;G.lastCd=4;G.camSnap=true;}
/* Spiel starten: slots = Aufstellung (teams.js buildRoster), localPid = Spieler-id des Menschen an diesem Rechner */
export function startMatch(slots=G.slots,localPid=G.localPid,free=false){
  initAudio();
  G.freeplay=!!free;G.fpInfBoost=false;applyFreeplayUI(G.freeplay);setFpBoostUI(false);G.fpGoals=0;
  G.slots=slots;G.localPid=localPid;
  freeMatchCars();
  if(julius.model)julius.model.root.visible=false;
  setupCars(slots,localPid,modelFor);
  refreshTags(cars);G.inMenuCars=false;applyNames();
  G.score=[0,0];G.timeLeft=G.matchLen;G.overtime=false;G.respawns=[0,0];G.lastBy=[null,null];G.roleT=0;
  G.unlockedBefore=SKINS.filter(unlocked).map(s=>s.id);
  $('#s0').textContent='0';$('#s1').textContent='0';$('#feed').textContent='';
  hideScreens();hud.classList.remove('hidden');
  G.hintT=16;$('#hint').style.opacity=1;$('#cam').textContent=G.ballCam?'Ball-Cam':'Auto-Cam';
  if(free){$('#fpN').textContent='0';freeplayBegin();}else startKick();}
/* Offline: Aufstellung aus den Menüzeilen; ohne Spieler in einem Team gibt es nur einen Hinweis */
export function playOffline(){
  const slots=offlineRoster();
  if(!canStart(slots)){updStartHint();toast('Ein Team hat keinen Spieler');return;}
  startMatch(slots,'local');
  countEvent(EVT.OFFLINE);
}
/* Freeplay (nur offline, ohne Fortschritt): Auto mit dem gewählten Fahrer/Skin, kein Gegner, kein Countdown, kein Ende */
export function startFreeplay(){
  if(G.net)return;
  const d=driverById(prog.driver);
  startMatch(freeplayRoster({name:d.name,driver:prog.driver,skin:prog.skin}),'local',true);
  countEvent(EVT.OFFLINE);
}
/* Ball zurücksetzen (Taste R, Controller R3, Pause-Menü); schließt das Pause-Menü */
export function resetFreeplay(){if(!freeplayReset())return false;$('#pause').classList.add('hidden');return true;}
/* Freeplay-Übung statt Quick Chat (Taste 1-4, Steuerkreuz, Touch-Menü): 0 Reset, 1 Ball zu mir, 2 Ball aufs Dach, 3 Unendlich Boost */
export function freeplayDo(i){
  if(!G.freeplay||!['play','goal'].includes(G.state))return false;
  if(!freeplayAction(i))return false;
  $('#pause').classList.add('hidden');
  setFpBoostUI(!!G.fpInfBoost);
  toast(i===3?(G.fpInfBoost?'Unendlich Boost an':'Unendlich Boost aus'):FP_ACTIONS[i].label);
  return true;
}
export const rematch=()=>G.freeplay?resetFreeplay():G.slots?startMatch(G.slots,G.localPid):playOffline();
/* Tor: Stand, Schütze (letzter Ballkontakt des treffenden Teams seit dem Anstoß, auch bei Eigentor des Gegners), Zustand "goal" */
export function scored(team){
  if(G.freeplay){if(freeplayScored(team))emit('goal',team,G.lastBy[team]||null);return;}
  if(G.state!=='play')return;
  G.score[team]++;const who=G.lastBy[team]||null;if(who)who.goals++;
  G.state='goal';G.goalT=3.6;G.timeScale=.3;G.ballActive=false;
  emit('goal',team,who);
}
export function afterGoal(){G.timeScale=1;if(G.overtime||G.timeLeft<=0){if(G.score[0]===G.score[1])startOT();else endMatch();return;}startKick();}
export function startOT(){G.overtime=true;G.timeLeft=0;emit('overtime');startKick();}
/* Countdown vor dem Anstoß (läuft vor der Physik des Frames) */
export function tickCountdown(dt){
  if(G.state!=='countdown')return;
  G.cdT-=dt;const n=Math.ceil(G.cdT);
  if(n!==G.lastCd&&n>0){G.lastCd=n;emit('count',n);}
  if(G.cdT<=0){G.state='play';emit('go');}
}
/* Spielzeit und Tor-Pause (läuft nach der Physik des Frames) */
export function tickClock(dt){
  if(G.state==='play'||G.state==='goal'||G.state==='countdown')tickPlay(dt); /* Spielzeit für die Statistik */
  if(G.freeplay){freeplayTick(dt);return;}
  if(G.state==='play'){
    if(G.overtime)G.timeLeft+=dt;
    else{G.timeLeft=Math.max(0,G.timeLeft-dt);if(G.timeLeft<=0&&ball.pos.y<=R+.25){if(G.score[0]===G.score[1])startOT();else endMatch();}}
  }
  if(G.state==='goal'){G.goalT-=dt;if(G.goalT<2.9)G.timeScale=1;if(G.goalT<=0)afterGoal();}
}
export function endMatch(){
  G.state='end';closePset();$('#pause').classList.add('hidden');{const ag=$('#again');if(ag)ag.textContent=G.net&&G.net.role==='client'?'Nochmal wünschen':'Nochmal';}
  const w=G.score[0]>G.score[1]?0:1,me=localCar(),mine=cars.includes(me)&&me.pid===getLocalPid();
  /* Fortschritt nur für den lokalen Spieler; "Gewinne auf Profi" zählt bei Sieg mit mindestens einem Bot im Gegnerteam */
  if(mine){prog.matches++;if(G.net)prog.onlineMatches++;prog.goals+=me.goals;prog.touches+=me.touches;prog.demos+=me.demos;
    if(me.team===w){prog.wins++;if(G.diff==='profi'&&cars.some(c=>c.team!==me.team&&c.isBot))prog.proWins++;}saveProg();}
  const fresh=SKINS.filter(s=>unlocked(s)&&!G.unlockedBefore.includes(s.id));
  const einzel=cars.filter(c=>c.team===0).length===1&&cars.filter(c=>c.team===1).length===1;
  const winner=cars.find(c=>c.team===w);
  $('#endTitle').textContent=einzel&&winner?winner.name+' gewinnt':'Team '+(w?'Orange':'Blau')+' gewinnt';
  $('#e0').textContent=G.score[0];$('#e1').textContent=G.score[1];
  for(const c of cars)reagiere(c,c.team===w?'jubel':'frust',3,false);
  $('#stats').innerHTML=boardHTML(cars,G.score,me,false);
  $('#unlocks').innerHTML=fresh.map(s=>`<div class="unl">Neues Auto freigeschaltet: ${s.name}<small>${s.desc}</small></div>`).join('');
  emit('matchEnd',{score:G.score.slice(),winner:w});
  if(!(G.net&&G.net.role==='client'))countEvent(EVT.MATCH_END); // Online zählt nur der Host, nicht jeder Mitspieler
  setTimeout(()=>{if(G.state==='end'){$('#end').classList.remove('hidden');if(fresh.length&&mine)sfx.unlock();maybeShowSaveHint();}},1200);
}
export function toMenu(){G.freeplay=false;G.fpInfBoost=false;applyFreeplayUI(false);setFpBoostUI(false);G.state='menu';hideScreens();hud.classList.add('hidden');setBoard(false);$('#menu').classList.remove('hidden');toMenuCars();updMenuLabel();resetKick();G.timeScale=1;}
/* Pausenmenü (Esc, P, Start, Touch-Knopf). Offline hält das Spiel an; online läuft es weiter und nur das Menü erscheint (Logik: lobby/logic.js).
   Online sorgt input.js dafür, dass das eigene Auto solange neutrale Eingaben schickt. Schließen beendet auch die Einstellungen darüber. */
export function togglePause(){
  if(exportOpen())return;
  const p=$('#pause'),r=togglePauseState({state:G.state,prevState:G.prevState,net:!!G.net,open:!p.classList.contains('hidden')});
  if(!r.changed)return;
  G.state=r.state;G.prevState=r.prevState;
  if(r.open){p.classList.toggle('online',!!G.net);$('#pTitle').textContent=G.net?'Menü':'Pause';p.classList.remove('hidden');}
  else{closePset();p.classList.add('hidden');}
}
/* Garage öffnen (die Garage-Anzeige selbst liegt in ui.js); nach einem Spiel zuerst wieder die Menü-Autos */
export function openGarage(){initAudio();if(!G.inMenuCars)toMenuCars();G.state='garage';hideScreens();hud.classList.add('hidden');$('#garage').classList.remove('hidden');G.gIdx=Math.max(0,SKINS.findIndex(s=>s.id===prog.skin));showSkin();}
