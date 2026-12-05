/* Tor- und Anstoß-Ablauf ohne DOM (testbar mit Node, tests/zeitlupe.test.mjs, tests/wiederholung.test.mjs).
   match.js re-exportiert alles; das Spielende (endMatch, braucht DOM) hängt über flowHooks.endMatch ein.
   Ablauf: scored -> Zustand 'goal' (Jubel, kurze Zeitlupe) -> Wiederholung (G.state bleibt 'goal', RP.on; Physik steht) -> afterGoal -> startKick (Countdown) -> 'play'.
   G.timeScale ist nach jedem Anstoß und jedem Spielstart 1. Die Wiederholung läuft über Ereignisse 'replayStart'(schütze,team) / 'replayEnd', damit der Host sie an die Clients geben kann;
   die Handler hier hängen einmal beim Laden des Moduls (nie pro Match). */
import {BALL_RA,R} from './config/constants.js';
import {G} from './state.js';
import {cars} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {kickoffPlace} from './physics.js';
import {emit,on} from './events.js';
import {rec,RP,replayPossible,startPlayback,stopPlayback,advance} from './replay.js';
import {tickPlay} from './playtime.js';
import {freeplayScored,freeplayTick} from './freeplay.js';

export const GOAL_T=3.6;     /* Dauer der Tor-Pause (Jubel) in Sekunden */
/* enabled(): Wiederholung gewünscht (Einstellung, wird in match.js gesetzt) */
export const flowHooks={endMatch:()=>{G.state='end';},enabled:()=>true};
let lastGoal={who:null,team:0};
const votes=new Set();   /* pids der Menschen, die überspringen wollen (Host/offline) */

/* Anstoß: alle Autos auf ihre Plätze (kickoffPlace in physics.js), Ball in die Mitte */
export function resetKick(){G.timeScale=1;G.goalT=0;ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);if(ball.mesh)ball.mesh.visible=true;G.ballActive=true;kickoffPlace(cars);G.kickoff=true;G.lastBy=[null,null];for(const p of pads)p.t=0;}
export function startKick(){stopPlayback();rec.clear();resetKick();G.timeScale=1;G.goalT=0;G.state='countdown';G.cdT=3;G.lastCd=4;G.camSnap=true;}
/* Tor: Stand, Schütze (letzter Ballkontakt des treffenden Teams seit dem Anstoß, auch bei Eigentor des Gegners), Zustand "goal" */
export function scored(team){
  if(G.freeplay){if(freeplayScored(team))emit('goal',team,G.lastBy[team]||null);return;}
  if(G.state!=='play')return;
  G.score[team]++;const who=G.lastBy[team]||null;if(who)who.goals++;
  G.state='goal';G.goalT=GOAL_T;G.timeScale=.3;G.ballActive=false;lastGoal={who,team};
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
  if(G.state==='goal')tickGoal(dt);
}
/* ---------- Wiederholung ---------- */
/* Menschen (Autos mit pid, kein Bot), auf deren Zustimmung die Wiederholung wartet */
export const humanPids=()=>cars.filter(c=>!c.isBot&&c.pid!=null).map(c=>c.pid);
export function allSkipped(){const h=humanPids();return h.length>0&&h.every(p=>votes.has(p));}
/* Ein Mensch (pid) will überspringen; die Wiederholung endet, sobald alle Menschen wollen (im nächsten tickGoal) */
export function voteSkip(pid){if(!RP.on||typeof pid!=='string'&&typeof pid!=='number')return false;votes.add(pid);return true;}
export function beginReplay(who,team){
  if(!flowHooks.enabled())return false;
  const i=who?cars.indexOf(who):-1;
  return startPlayback({who:i,name:who?(who.name||'Spieler'):'Team '+(team?'Orange':'Blau'),team,side:Math.random()<.5?-1:1});
}
on('replayStart',beginReplay);
on('replayEnd',stopPlayback);
on('replaySkip',voteSkip);   /* Host: 'skip' eines Mitspielers (net/host.js) */
function endReplay(){emit('replayEnd');votes.clear();afterGoal();}
/* Tor-Pause: Jubel/Zeitlupe, danach Wiederholung (nicht im Freeplay), danach Anstoß bzw. Match-Ende/Verlängerung */
export function tickGoal(dt){
  if(RP.on){advance(dt);if(RP.done||allSkipped())endReplay();return;}
  G.goalT-=dt;if(G.goalT<2.9)G.timeScale=1;
  if(G.goalT>0)return;
  G.timeScale=1;
  if(!G.freeplay&&flowHooks.enabled()&&replayPossible()){
    votes.clear();emit('replayStart',lastGoal.who,lastGoal.team);
    if(RP.on)return;
    emit('replayEnd');   /* Handler hat nicht gestartet: Clients nicht warten lassen */
  }
  afterGoal();
}
