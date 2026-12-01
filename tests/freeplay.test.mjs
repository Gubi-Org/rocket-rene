/* Freeplay-Test ohne Browser: node tests/freeplay.test.mjs (aus dem Projektordner)
   Tor zählt, kein Spielende, keine Uhr, Ball danach ruhend in der Mitte, Auto bleibt, Fortschritt unverändert, Reset. */
import assert from 'node:assert/strict';
import {BALL_RA} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {KICK_BLUE} from '../js/config/kickoff.js';
import {prog} from '../js/progress.js';
import {freeplayRoster,freeplayBegin,freeplayReset,freeplayScored,freeplayTick,freeplayAction,freeplayBallToMe,freeplayBallToRoof,freeplayToggleBoost,FP_ACTIONS,FP_GOAL_T} from '../js/freeplay.js';
import {CAR_HB,R,DT} from '../js/config/constants.js';
import {updateBall} from '../js/physics.js';
import {fwd,upOf} from '../js/scratch.js';
import {on} from '../js/events.js';
on('ballInGoal',()=>{});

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

// ---- Übungsfunktionen (statt Quick Chat) ----
assert.equal(FP_ACTIONS.length,4);
G.freeplay=true;
// 1: Reset
car.pos.set(500,car.pos.y,-900);ball.pos.set(-300,40,600);ball.vel.set(5,5,5);G.state='play';
assert.equal(freeplayAction(0),true);near(ball.pos.x,0,'Reset Ball x');assert.equal(ball.vel.length(),0);assert.ok(atSpot(car));
// 2: Ball zu mir – Auto mit Tempo, Ball fliegt in flachem Bogen heran
{
  car.pos.set(30,car.pos.y,-50);car.vel.set(0,0,0);car.q.set(0,Math.sin(.2),0,Math.cos(.2));G.state='play';
  const f=fwd(car,car.pos.clone()).setY(0).normalize(); // Fahrtrichtung
  assert.equal(freeplayAction(1),true);
  const d0=ball.pos.clone().sub(car.pos);d0.y=0;
  assert.ok(Math.abs(d0.length()-1500*(2.6/91.25))<1e-6,'Ball ca. 1500 uu vor dem Auto');assert.ok(d0.normalize().dot(f)>.99,'in Fahrtrichtung');
  assert.ok(ball.pos.y>BALL_RA,'Ball in der Luft');
  let dmin=1e9,t=0,ymax=ball.pos.y;
  for(;t<2;t+=DT){updateBall(DT);dmin=Math.min(dmin,Math.hypot(ball.pos.x-car.pos.x,ball.pos.z-car.pos.z));ymax=Math.max(ymax,ball.pos.y);}
  assert.ok(dmin<1.5,'Ball erreicht das Auto ungefähr: '+dmin);
  assert.ok(ymax<ball.pos.y+60,'flacher Bogen');
  // deterministisch
  freeplayBallToMe();const a=ball.vel.clone();freeplayBallToMe();assert.ok(a.equals(ball.vel),'deterministisch');
  // Auto in Bewegung: Ball bewegt sich relativ zum Auto auf es zu
  car.vel.copy(f).multiplyScalar(20);freeplayBallToMe();
  const rv=ball.vel.clone().sub(car.vel);rv.y=0;assert.ok(rv.dot(f)<0,'relativ auf das Auto zu');
}
// 3: Ball aufs Dach
{
  car.pos.set(-40,car.pos.y,60);car.vel.set(10,0,-7);G.state='goal';G.ballActive=false;
  assert.equal(freeplayAction(2),true);
  const up=upOf(car,car.pos.clone());const exp=car.pos.clone().addScaledVector(up,CAR_HB.offU+CAR_HB.H/2+R);
  assert.ok(ball.pos.distanceTo(exp)<1e-9,'Ball mittig auf dem Dach');
  assert.ok(ball.vel.distanceTo(car.vel)<1e-9,'gleiche Geschwindigkeit');
  assert.equal(G.state,'play');assert.equal(G.ballActive,true);
}
// 4: Unendlich Boost
{
  car.boost=20;assert.equal(freeplayAction(3),true);assert.equal(G.fpInfBoost,true);assert.equal(car.boost,100);
  car.boost=3;G.state='play';freeplayTick(1/60);assert.equal(car.boost,100,'Boost bleibt 100');
  G.state='goal';car.boost=0;freeplayTick(1/60);assert.equal(car.boost,100,'auch in der Tor-Pause');
  freeplayAction(3);assert.equal(G.fpInfBoost,false);car.boost=5;freeplayTick(1/60);assert.equal(car.boost,5,'aus: kein Auffüllen');
  freeplayToggleBoost();freeplayBegin();assert.equal(G.fpInfBoost,false,'neuer Freeplay-Start: aus');
}
G.freeplay=false;assert.equal(freeplayAction(1),false,'außerhalb Freeplay nichts');
G.freeplay=false;assert.equal(freeplayReset(),false,'Reset nur im Freeplay');

assert.equal(JSON.stringify(prog),progVorher,'Fortschritt unverändert');
console.log('freeplay.test.mjs ok');
