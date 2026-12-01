/* Freeplay-Test ohne Browser: node tests/freeplay.test.mjs (aus dem Projektordner)
   Tor zählt, kein Spielende, keine Uhr, Ball danach ruhend in der Mitte, Auto bleibt, Fortschritt unverändert, Reset. */
import assert from 'node:assert/strict';
import {BALL_RA} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {KICK_BLUE} from '../js/config/kickoff.js';
import {prog} from '../js/progress.js';
import {freeplayRoster,freeplayBegin,freeplayReset,freeplayScored,freeplayTick,FP_GOAL_T} from '../js/freeplay.js';

const progVorher=JSON.stringify(prog);
const slots=freeplayRoster({name:'René',driver:'rene',skin:'standard'});
assert.equal(slots.filter(s=>s.kind==='bot').length,0,'keine Bots');
assert.equal(slots.filter(s=>s.kind==='human').length,1,'nur der lokale Spieler');
setupCars(slots,'local',null);
assert.equal(cars.length,1,'ein Auto');
const car=cars[0];assert.equal(car.team,0);

G.slots=slots;freeplayBegin();
const atSpot=c=>KICK_BLUE.some(k=>Math.abs(k.x-c.pos.x)<1e-6&&Math.abs(k.z-c.pos.z)<1e-6); // Anstoß-Platz wird wie im Match zufällig gewählt
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,`${m}: ${a} statt ${b}`);
assert.equal(G.freeplay,true);assert.equal(G.state,'play','kein Countdown');
assert.ok(atSpot(car),'Start auf einem blauen Anstoß-Platz');
near(ball.pos.x,0,'Ball x');near(ball.pos.y,BALL_RA,'Ball y');near(ball.pos.z,0,'Ball z');
assert.equal(ball.vel.length(),0,'Ball ruht');assert.equal(G.fpGoals,0);

// Tore: Zähler, nie Spielende, Uhr bleibt
for(let n=1;n<=7;n++){
  car.pos.set(37+n,car.pos.y,-120+n*3);      // Auto steht irgendwo
  const cx=car.pos.x,cz=car.pos.z;
  ball.pos.set(5,12,200);ball.vel.set(1,2,3);G.ballActive=true;
  assert.equal(freeplayScored(n%2),true,'Tor wird gezählt');
  assert.equal(G.fpGoals,n);assert.equal(G.state,'goal');assert.equal(G.ballActive,false);
  assert.equal(freeplayScored(0),false,'kein Doppeltor während der Pause');assert.equal(G.fpGoals,n);
  let t=0;while(G.state==='goal'&&t<10){freeplayTick(1/60);t+=1/60;}
  assert.ok(t<=FP_GOAL_T+.05,'Tor-Pause kurz: '+t);
  assert.equal(G.state,'play','zurück im Spiel, nie "end"');assert.equal(G.timeScale,1);assert.equal(G.ballActive,true);
  near(ball.pos.x,0,'Ball x');near(ball.pos.y,BALL_RA,'Ball y');near(ball.pos.z,0,'Ball z');
  assert.equal(ball.vel.length(),0,'Ball ruhend');assert.equal(ball.angVel.length(),0);
  near(car.pos.x,cx,'Auto bleibt x');near(car.pos.z,cz,'Auto bleibt z');
  assert.equal(G.timeLeft,0,'Uhr läuft nicht');assert.equal(G.overtime,false);
}
assert.equal(G.fpGoals,7);
// Uhr/Ende: tickClock-Ersatz läuft nicht; Zustand bleibt play
for(let i=0;i<100;i++)freeplayTick(1);
assert.equal(G.state,'play');

// Reset: Ball und Auto zurück, auch aus der Tor-Pause und der Pause
for(const st of ['play','goal','paused']){
  car.pos.set(500,car.pos.y,-900);ball.pos.set(-300,40,600);ball.vel.set(5,5,5);G.state=st;G.ballActive=st!=='goal';
  assert.equal(freeplayReset(),true);
  assert.equal(G.state,'play','Reset aus '+st+' geht ins Spiel');assert.equal(G.ballActive,true);
  near(ball.pos.x,0,'Reset Ball x');near(ball.pos.y,BALL_RA,'Reset Ball y');near(ball.pos.z,0,'Reset Ball z');assert.equal(ball.vel.length(),0);
  assert.ok(atSpot(car),'Reset: Auto auf einem blauen Anstoß-Platz');
}
assert.equal(G.fpGoals,7,'Reset ändert den Zähler nicht');
G.freeplay=false;assert.equal(freeplayReset(),false,'Reset nur im Freeplay');

assert.equal(JSON.stringify(prog),progVorher,'Fortschritt unverändert');
console.log('freeplay.test.mjs ok');
