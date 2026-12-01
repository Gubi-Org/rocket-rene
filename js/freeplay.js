/* ---------- Freeplay: nur der Ball, unendlich Tore, kein Timer (offline) ----------
   Reine Spiellogik ohne DOM (testbar mit Node, tests/freeplay.test.mjs). match.js ruft diese Funktionen, ui.js/wiring.js zeigen den Zähler.
   Ablauf: Start = Auto auf der blauen Anstoß-Position, Ball ruht in der Mitte, sofort Zustand 'play' (kein Countdown).
   Tor = Zustand 'goal' (kurze Zeitlupe), danach liegt der Ball wieder in der Mitte; das Auto bleibt, wo es ist.
   Freeplay zählt nie für den Fortschritt: endMatch() wird nicht erreicht, progress.js wird hier nicht benutzt. */
import {BALL_RA} from './config/constants.js';
import {G} from './state.js';
import {ball} from './ball.js';
import {cars} from './car.js';
import {kickoffPlace} from './physics.js';
import {buildRoster,defaultConfig} from './teams.js';

/* Dauer der Tor-Pause (Sekunden, Echtzeit) und Zeitpunkt, an dem die Zeitlupe endet; im Match sind es 3,6 s bzw. 2,9 s */
export const FP_GOAL_T=2.2;
export const FP_SLOW_END=1.6;

/* Aufstellung: nur der lokale Spieler im blauen Team, Orange leer, keine Bots */
export function freeplayRoster(profile){
  return buildRoster({...defaultConfig(),mode:'1v1',fill:[false,false]},[{pid:'local',name:profile.name,driver:profile.driver,skin:profile.skin,team:0}]);
}
/* Ball ruhend in die Mitte (Autos und Boost-Pads bleiben unberührt) */
export function ballToCenter(){
  ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);
  if(ball.mesh)ball.mesh.visible=true;
  G.ballActive=true;G.kickoff=true;G.lastBy=[null,null];
}
/* Start: sofort spielbar */
export function freeplayBegin(){
  G.freeplay=true;G.fpGoals=0;G.score=[0,0];G.timeLeft=0;G.overtime=false;G.timeScale=1;G.goalT=0;
  ballToCenter();kickoffPlace(cars);
  G.state='play';G.camSnap=true;
}
/* Ball zurücksetzen: Ball in die Mitte, Auto auf die Anstoß-Position, aus Tor-Pause/Pause wieder ins Spiel */
export function freeplayReset(){
  if(!G.freeplay)return false;
  ballToCenter();kickoffPlace(cars);
  G.timeScale=1;G.goalT=0;G.camSnap=true;
  if(G.state==='goal'||G.state==='paused')G.state='play';
  return true;
}
/* Tor gefallen (nur im Zustand 'play'); true = gezählt */
export function freeplayScored(team){
  if(G.state!=='play')return false;
  G.score[team]++;G.fpGoals++;
  G.state='goal';G.goalT=FP_GOAL_T;G.timeScale=.3;G.ballActive=false;
  return true;
}
/* Tor-Pause herunterzählen; danach Ball in die Mitte, Auto bleibt */
export function freeplayTick(dt){
  if(G.state!=='goal')return;
  G.goalT-=dt;
  if(G.goalT<FP_SLOW_END)G.timeScale=1;
  if(G.goalT<=0){G.timeScale=1;ballToCenter();G.state='play';}
}
