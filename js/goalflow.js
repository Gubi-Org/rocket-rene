/* Tor- und Anstoß-Ablauf ohne DOM (testbar mit Node, tests/zeitlupe.test.mjs, tests/wiederholung.test.mjs).
   match.js re-exportiert alles; das Spielende (endMatch, braucht DOM) hängt über flowHooks.endMatch ein.
   Ablauf: scored -> Zustand 'goal' (Jubel, kurze Zeitlupe) -> afterGoal -> startKick (Countdown) -> 'play'. G.timeScale ist nach jedem Anstoß und jedem Spielstart 1. */
import {BALL_RA,R} from './config/constants.js';
import {G} from './state.js';
import {cars} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {kickoffPlace} from './physics.js';
import {emit} from './events.js';
import {tickPlay} from './playtime.js';
import {freeplayScored,freeplayTick} from './freeplay.js';

export const GOAL_T=3.6;     /* Dauer der Tor-Pause (Jubel) in Sekunden */
export const flowHooks={endMatch:()=>{G.state='end';}};

/* Anstoß: alle Autos auf ihre Plätze (kickoffPlace in physics.js), Ball in die Mitte */
export function resetKick(){G.timeScale=1;G.goalT=0;ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);if(ball.mesh)ball.mesh.visible=true;G.ballActive=true;kickoffPlace(cars);G.kickoff=true;G.lastBy=[null,null];for(const p of pads)p.t=0;}
export function startKick(){resetKick();G.timeScale=1;G.goalT=0;G.state='countdown';G.cdT=3;G.lastCd=4;G.camSnap=true;}
/* Tor: Stand, Schütze (letzter Ballkontakt des treffenden Teams seit dem Anstoß, auch bei Eigentor des Gegners), Zustand "goal" */
export function scored(team){
  if(G.freeplay){if(freeplayScored(team))emit('goal',team,G.lastBy[team]||null);return;}
  if(G.state!=='play')return;
  G.score[team]++;const who=G.lastBy[team]||null;if(who)who.goals++;
  G.state='goal';G.goalT=GOAL_T;G.timeScale=.3;G.ballActive=false;
  emit('goal',team,who);
}
export function afterGoal(){G.timeScale=1;if(G.overtime||G.timeLeft<=0){if(G.score[0]===G.score[1])startOT();else flowHooks.endMatch();return;}startKick();}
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
    else{G.timeLeft=Math.max(0,G.timeLeft-dt);if(G.timeLeft<=0&&ball.pos.y<=R+.25){if(G.score[0]===G.score[1])startOT();else flowHooks.endMatch();}}
  }
  if(G.state==='goal'){G.goalT-=dt;if(G.goalT<2.9)G.timeScale=1;if(G.goalT<=0)afterGoal();}
}
