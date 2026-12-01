/* ---------- Freeplay: nur der Ball, unendlich Tore, kein Timer (offline) ----------
   Reine Spiellogik ohne DOM (testbar mit Node, tests/freeplay.test.mjs). match.js ruft diese Funktionen, ui.js/wiring.js zeigen den Zähler.
   Ablauf: Start = Auto auf der blauen Anstoß-Position, Ball ruht in der Mitte, sofort Zustand 'play' (kein Countdown).
   Tor = Zustand 'goal' (kurze Zeitlupe), danach liegt der Ball wieder in der Mitte; das Auto bleibt, wo es ist.
   Freeplay zählt nie für den Fortschritt: endMatch() wird nicht erreicht, progress.js wird hier nicht benutzt. */
import {BALL_RA,R,UU,BGRAV,CAR_HB} from './config/constants.js';
import {sdf} from './sdf.js';
import {fwd,upOf} from './scratch.js';
import {V} from './util.js';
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
  G.freeplay=true;G.fpInfBoost=false;G.fpGoals=0;G.score=[0,0];G.timeLeft=0;G.overtime=false;G.timeScale=1;G.goalT=0;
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
  if(G.fpInfBoost)for(const c of cars)c.boost=100; // Unendlich Boost: jede Runde wieder voll (Physik bleibt unverändert)
  if(G.state!=='goal')return;
  G.goalT-=dt;
  if(G.goalT<FP_SLOW_END)G.timeScale=1;
  if(G.goalT<=0){G.timeScale=1;ballToCenter();G.state='play';}
}

/* ---------- Übungsfunktionen (statt Quick Chat): Index 0..3 = Steuerkreuz hoch/rechts/runter/links bzw. Taste 1-4 ---------- */
export const FP_ACTIONS=[
  {id:'reset',label:'Ball zurücksetzen'},
  {id:'toMe',label:'Ball zu mir'},
  {id:'roof',label:'Ball aufs Dach'},
  {id:'boost',label:'∞ Boost an/aus'}
];
export const FP_TOME_DIST=1500*UU; /* Abstand des Balls vor dem Auto */
export const FP_TOME_T=1.2;        /* Flugzeit bis zum Auto (Sekunden) */
const _f=V(),_u=V();
/* aus Tor-Pause/Pause wieder ins Spiel (Ball scharf) */
function backToPlay(){if(G.state==='goal'||G.state==='paused')G.state='play';G.timeScale=1;G.goalT=0;G.ballActive=true;G.kickoff=false;G.lastBy=[null,null];if(ball.mesh)ball.mesh.visible=true;}
/* Ball zu mir: ca. 1500 uu vor dem Auto (Fahrtrichtung, sonst Mitte), flacher Bogen; er kommt relativ zum Auto nach FP_TOME_T an (Gravitation eingerechnet) */
export function freeplayBallToMe(c=cars[0]){
  if(!G.freeplay||!c)return false;
  fwd(c,_f);_f.y=0;if(_f.lengthSq()<1e-6)_f.set(0,0,1);_f.normalize();
  const roofY=c.pos.y+CAR_HB.offU+CAR_HB.H/2+R;
  const y0=roofY+u(250);
  let x=c.pos.x+_f.x*FP_TOME_DIST,z=c.pos.z+_f.z*FP_TOME_DIST,y=y0;
  if(sdf(x,y,z)<R*2){x=0;z=0;y=Math.max(y0,BALL_RA);if(sdf(x,y,z)<R*2)y=BALL_RA;} /* Ziel passt nicht in die Arena: Mitte */
  const T=FP_TOME_T;
  ball.pos.set(x,y,z);
  ball.vel.set(c.vel.x+(c.pos.x-x)/T,(roofY-y+.5*BGRAV*T*T)/T,c.vel.z+(c.pos.z-z)/T);
  ball.angVel.set(0,0,0);
  backToPlay();return true;
}
function u(uu){return uu*UU;}
/* Ball aufs Dach: ruhend mittig über dem Auto-Ursprung, mit der Geschwindigkeit des Autos */
export function freeplayBallToRoof(c=cars[0]){
  if(!G.freeplay||!c)return false;
  upOf(c,_u);
  ball.pos.copy(c.pos).addScaledVector(_u,CAR_HB.offU+CAR_HB.H/2+R);
  ball.vel.copy(c.vel);ball.angVel.set(0,0,0);
  backToPlay();return true;
}
/* Unendlich Boost umschalten; gibt den neuen Zustand zurück */
export function freeplayToggleBoost(){
  if(!G.freeplay)return false;
  G.fpInfBoost=!G.fpInfBoost;
  if(G.fpInfBoost)for(const c of cars)c.boost=100;
  return G.fpInfBoost;
}
/* Belegung ausführen (i = 0..3); true = ausgeführt */
export function freeplayAction(i){
  if(!G.freeplay)return false;
  switch(i){
    case 0:return freeplayReset();
    case 1:return freeplayBallToMe();
    case 2:return freeplayBallToRoof();
    case 3:freeplayToggleBoost();return true;
  }
  return false;
}
