/* Mehr-Autos-Test ohne Browser/DOM: node tests/teamspiel.test.mjs
   1v1, 2v2, 3v3 und 2v1 ohne Bots (zwei "Menschen" mit gescripteten Eingaben gegen einen) laufen je 2 Spielminuten (mehrere Startwerte).
   Prüft: keine NaN, nichts steckt fest, Anstoß-Plätze pro Teamgröße aus kickoffSpots, Kollisionen aller Paare, Respawn mit verschiedenen Plätzen,
   Rollen (pro Team ein Angreifer, Menschen zählen mit) und gibt Demos und Bot-Sprünge pro Minute aus.
   Die "Menschen" nutzen dieselbe KI wie die Bots als Skript (isBot=false), damit die Rollenverteilung sie mitzählt. */
import assert from 'node:assert/strict';
import {DT,B,R} from '../js/config/constants.js';
import {kickoffSpots} from '../js/config/kickoff.js';
import {G} from '../js/state.js';
import {cars,setupCars,localCar} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,sat,kickoffPlace,respawn,place} from '../js/physics.js';
import {bot,updateRoles} from '../js/bot.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {buildRoster,canStart} from '../js/teams.js';
import {H} from '../js/config/handling.js';
H.MODEL='rs4'; // die Bot-Tests laufen mit dem Vier-Rad-Modell (wie im Browser)

const SEEDS=[1,2],MINUTEN=2,FPS=60;
initPadData(()=>({position:V()}));
const seedRand=seed=>{let s=seed*7919+13;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
const ev={jumpBot:0,demo:0,tor:0,hit:0};
on('jump',c=>{if(c.isBot)ev.jumpBot++;});
on('demo',(v,k)=>{ev.demo++;assert.notEqual(v.team,k.team,'Demo nur zwischen Teams');});
on('ballInGoal',t=>{ev.tor++;G.score[t]++;anstoss();});
on('hit',()=>ev.hit++);
function anstoss(){ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;G.kickoff=true;G.lastBy=[null,null];kickoffPlace(cars);for(const p of pads)p.t=0;}

/* Aufstellung: mode '1v1'|'2v2'|'3v3', fill je Team, humans [{pid,team}] */
function aufstellen(mode,fill,humans){
  const slots=buildRoster({mode,matchLen:120,diff:'normal',fill},humans.map((h,i)=>({pid:h.pid,name:'Mensch '+(i+1),driver:'rene',skin:'standard',team:h.team})));
  assert.ok(canStart(slots),'Aufstellung startbar: '+mode);
  setupCars(slots,humans[0].pid,null);
  for(const c of cars){c.model=null;}
  return slots;
}
const teamCount=(t)=>cars.filter(c=>c.team===t).length;

/* ---- Kickoff-Plätze pro Teamgröße ---- */
for(const [mode,nb,no] of [['1v1',1,1],['2v2',2,2],['3v3',3,3]]){
  aufstellen(mode,[true,true],[{pid:'h0',team:0}]);
  assert.equal(teamCount(0),nb);assert.equal(teamCount(1),no);
  for(const seed of [3,4]){
    kickoffPlace(cars,seedRand(seed));const k=kickoffSpots(Math.max(nb,no),seedRand(seed));
    let ib=0,io=0;
    for(const c of cars){const s=c.team?k.orange[io++]:k.blue[ib++];assert.ok(Math.hypot(c.pos.x-s.x,c.pos.z-s.z)<1e-9,'Anstoß-Platz '+mode);}
  }
}
/* ungleiche Teams: 3 gegen 1 (Orange füllt nicht) und 1 gegen 2 */
{aufstellen('3v3',[true,false],[{pid:'h0',team:0},{pid:'h1',team:1}]);assert.equal(teamCount(0),3);assert.equal(teamCount(1),1);
  const k=kickoffPlace(cars,seedRand(5));const o=cars.find(c=>c.team===1);assert.ok(Math.hypot(o.pos.x-k.orange[0].x,o.pos.z-k.orange[0].z)<1e-9,'kleines Team nimmt die ersten RL-Plätze');
  assert.equal(new Set(cars.map(c=>c.pos.x.toFixed(3)+','+c.pos.z.toFixed(3))).size,4,'keine zwei Autos auf demselben Platz');}

/* ---- alle Paare kollidieren (6 Autos dicht beisammen) ---- */
{aufstellen('3v3',[true,true],[{pid:'h0',team:0}]);G.ballActive=false;
  cars.forEach((c,i)=>{c.dead=0;place(c,c,(i%3)*1.0,(i>>1)*1.0,0);c.input.throttle=0;});
  for(let i=0;i<240;i++)step(DT);
  let ue=0;for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)if(sat(cars[i],cars[j]))ue++;
  assert.equal(ue,0,'alle 15 Paare getrennt');}

/* ---- Respawn: nacheinander verschiedene Plätze je Team ---- */
{aufstellen('3v3',[true,true],[{pid:'h0',team:0}]);G.respawns=[0,0];
  const blau=cars.filter(c=>c.team===0),seen=new Set();
  for(const c of blau){respawn(c);seen.add(c.pos.x.toFixed(3)+','+c.pos.z.toFixed(3));}
  assert.equal(seen.size,3,'drei Blaue respawnen auf drei verschiedenen Plätzen');}

/* ---- Spiele ---- */
function spiel(name,mode,fill,humans,seed){
  aufstellen(mode,fill,humans);
  Math.random=seedRand(seed);
  G.state='play';G.diff='normal';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;
  ev.jumpBot=0;ev.demo=0;ev.tor=0;ev.hit=0;
  for(const c of cars){c.touches=0;c.demos=0;c.goals=0;c.dead=0;}
  anstoss();
  const dt=1/FPS,n=MINUTEN*60*FPS,stuck=cars.map(()=>0);let acc=0,rolesOk=0,rolesN=0,nahe=0,naheN=0;
  for(let f=0;f<n;f++){
    updateRoles(cars,dt);
    for(const c of cars)bot(c,dt,'normal'); // Menschen: gleiches Skript, aber isBot=false
    acc+=dt;while(acc>=DT){step(DT);acc-=DT;}
    cars.forEach((c,k)=>{
      assert.ok(Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z),`${name}: NaN bei Auto ${k}`);
      if(c.dead<=0&&c.onSurf&&c.vel.length()<2&&Math.hypot(c.ai.tgt.x-c.pos.x,c.ai.tgt.z-c.pos.z)>12&&!['defend','support','return'].includes(c.ai.mode))stuck[k]+=dt;}); // festgefahren = will fahren (Ziel weit weg, kein Warten auf der Position), steht aber
    for(const x of [ball.pos.x,ball.pos.y,ball.pos.z])assert.ok(Number.isFinite(x),name+': NaN beim Ball');
    if(f%30===0){for(let t=0;t<2;t++){const tm=cars.filter(c=>c.team===t&&c.dead<=0);if(!tm.length)continue;
      rolesN++;if(tm.filter(c=>c.ai.role==='attack').length===1)rolesOk++;
      naheN++;nahe+=tm.filter(c=>Math.hypot(c.pos.x-ball.pos.x,c.pos.z-ball.pos.z)<26).length;}}
  }
  const maxStuck=Math.max(...stuck),min=MINUTEN;
  assert.ok(maxStuck<MINUTEN*60*.15,`${name}: Auto steckt ${maxStuck.toFixed(1)} s fest`);
  assert.equal(rolesOk,rolesN,name+': pro Team genau ein Angreifer');
  const r={tore:ev.tor,kontakte:cars.map(c=>c.touches).join('/'),demosMin:+(ev.demo/min).toFixed(2),sprungBotMin:+(ev.jumpBot/min/Math.max(1,cars.filter(c=>c.isBot).length)).toFixed(1),nahBall:+(nahe/Math.max(1,naheN)).toFixed(2),festSek:+maxStuck.toFixed(1)};
  console.log(`  ${name} Startwert ${seed}:`,JSON.stringify(r));
  return r;
}
const alle=[];
const lauf=(name,mode,fill,humans)=>{for(const s of SEEDS)alle.push({name,...spiel(name,mode,fill,humans,s)});};
lauf('1v1','1v1',[true,true],[{pid:'h0',team:0}]);
lauf('2v2','2v2',[true,true],[{pid:'h0',team:0}]);
lauf('3v3','3v3',[true,true],[{pid:'h0',team:0}]);
lauf('2v1 ohne Bots','2v2',[false,false],[{pid:'h0',team:0},{pid:'h1',team:0},{pid:'h2',team:1}]);
assert.equal(cars.length,3);assert.ok(cars.every(c=>!c.isBot),'2v1: keine Bots');
for(const r of alle)assert.ok(r.kontakte.split('/').reduce((a,b)=>a+ +b,0)>=5,r.name+': kaum Ballkontakte');
/* in 3v3 stehen im Mittel höchstens ~1,6 Teamkameraden gleichzeitig am Ball (Rotation, kein Pulk) */
for(const r of alle.filter(x=>x.name==='3v3'))assert.ok(r.nahBall<1.7,'3v3: zu viele Autos am Ball '+r.nahBall);
const dm=alle.reduce((a,r)=>a+r.demosMin,0)/alle.length;
console.log('Demos pro Minute (alle Autos, Mittel):',dm.toFixed(2));
assert.ok(dm<1.5,'Bots demolieren zu oft: '+dm);
assert.ok(localCar());
console.log('OK');
