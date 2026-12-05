/* Zeitlupen-Fehler: node tests/zeitlupe.test.mjs
   Nach Tor -> Pause -> Neustart (startKick/resetKick, wie startMatch) darf G.timeScale nicht bei 0,3 hängen bleiben. Dazu die Rückfrage "Match neu starten?". */
import assert from 'node:assert/strict';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {on} from '../js/events.js';
import {scored,startKick,resetKick,afterGoal,tickClock,tickCountdown,GOAL_T} from '../js/goalflow.js';
import {restartDialog,askRestart,togglePauseState} from '../js/lobby/logic.js';
on('ballInGoal',()=>{});

const slots=[{team:0,idx:0,kind:'human',pid:'local',name:'A',driver:'rene',skin:'standard'},{team:1,idx:0,kind:'bot',pid:null,name:'B',driver:'julius',skin:'standard'}];
function neu(){setupCars(slots,'local',null);G.freeplay=false;G.score=[0,0];G.timeLeft=180;G.overtime=false;G.lastBy=[null,null];G.timeScale=1;G.goalT=0;G.state='play';G.ballActive=true;}

/* Tor setzt Zeitlupe, Pause im Zustand goal, Neustart über startKick/resetKick stellt 1 her */
for(const fn of [startKick,resetKick]){
  neu();scored(0);
  assert.equal(G.state,'goal');assert.equal(G.timeScale,.3);assert.equal(G.goalT,GOAL_T);
  const r=togglePauseState({state:G.state,prevState:G.prevState,net:false,open:false});
  G.state=r.state;G.prevState=r.prevState;assert.equal(G.state,'paused');
  fn(); /* Neustart im Pausenmenü: startMatch ruft startKick */
  assert.equal(G.timeScale,1,fn.name+': timeScale 1');assert.equal(G.goalT,0);
}
/* Pause und Weiter im Zustand goal: Zeitlupe bleibt nur, bis die Tor-Pause sie beendet */
neu();scored(1);
{let r=togglePauseState({state:G.state,net:false,open:false});G.state=r.state;G.prevState=r.prevState;r=togglePauseState({...r,open:true});G.state=r.state;}
assert.equal(G.state,'goal');
tickClock(1);assert.equal(G.timeScale,1,'nach 1 s Tor-Pause wieder 1');
tickClock(GOAL_T);assert.equal(G.state,'countdown');assert.equal(G.timeScale,1);
tickCountdown(3.1);assert.equal(G.state,'play');
/* Verlängerung/Match-Ende nach dem Tor: timeScale ebenfalls 1 */
neu();G.timeLeft=0;G.score=[1,0];scored(0);G.state='goal';afterGoal();assert.equal(G.timeScale,1);
/* Rückfrage */
const d=restartDialog();assert.ok(d.title&&d.text&&d.stay&&d.go);
{let shown=null,did=0;askRestart(x=>{shown=x;},()=>did++);assert.equal(shown.buttons.length,2);assert.equal(did,0,'ohne Bestätigung kein Neustart');shown.buttons[1].action();assert.equal(did,1);assert.equal(shown.buttons[0].action,undefined,'Weiterspielen tut nichts');}
console.log('zeitlupe: alle Tests bestanden');
