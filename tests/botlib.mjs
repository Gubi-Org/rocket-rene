/* Hilfsmodul für die Bot-Tests (kein Test selbst): Bot-gegen-Bot-Spiel ohne Grafik.
   runMatch({mode,levels:[blau,orange],seconds,seed,onTick}) -> {score,touches,stuck,turtle,demos,jumps,flips,goalsBy,...}
   Zufall (Math.random) wird je Spiel fest gesetzt. Anstoß nach jedem Tor sofort (kein Countdown). */
import {DT,R} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,kickoffPlace} from '../js/physics.js';
import {bot,updateRoles} from '../js/bot.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {buildRoster} from '../js/teams.js';

initPadData(()=>({position:V()}));
export const seedRand=seed=>{let s=seed*7919+13;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
const ev={jump:0,flip:0,demo:0,goal:[0,0]};
on('jump',c=>{ev.jump++;});
on('demo',()=>ev.demo++);
on('ballInGoal',t=>{ev.goal[t]++;G.score[t]++;anstoss();});
export function anstoss(){ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;G.kickoff=true;G.lastBy=[null,null];kickoffPlace(cars,Math.random);for(const p of pads)p.t=0;}

export function runMatch({mode='1v1',levels=['normal','normal'],seconds=120,seed=1,fps=60,onTick=null}){
  const slots=buildRoster({mode,matchLen:seconds,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars)c.model=null;
  Math.random=seedRand(seed);
  G.state='play';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;G.lastBy=[null,null];
  ev.jump=0;ev.flip=0;ev.demo=0;ev.goal=[0,0];
  for(const c of cars){c.touches=0;c.demos=0;c.goals=0;c.dead=0;c.ai.js=0;c.ai.t=0;}
  anstoss();
  const dt=1/fps,n=Math.round(seconds*fps),stuck=cars.map(()=>0),turtle=cars.map(()=>0),modes={};let acc=0;let botMs=0;
  for(let f=0;f<n;f++){
    const t0=process.hrtime.bigint();
    updateRoles(cars,dt);
    for(const c of cars)bot(c,dt,levels[c.team]);
    botMs+=Number(process.hrtime.bigint()-t0)/1e6;
    acc+=dt;while(acc>=DT){step(DT);acc-=DT;}
    cars.forEach((c,k)=>{
      if(!Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z))throw new Error('NaN bei Auto '+k);
      if(c.dead>0)return;
      const ai=c.ai,d=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z);
      if(c.onSurf&&c.vel.length()<2&&d>12&&ai.mode!=='defend'&&ai.mode!=='support'&&ai.mode!=='return')stuck[k]+=dt;
      if(!c.onSurf&&c.contact>0&&c.vel.length()<4)turtle[k]+=dt;
      modes[ai.mode]=(modes[ai.mode]||0)+1;
    });
    if(!Number.isFinite(ball.pos.x+ball.pos.y+ball.pos.z))throw new Error('NaN beim Ball');
    if(onTick)onTick(f*dt,cars);
  }
  return {score:G.score.slice(),touches:[0,1].map(t=>cars.filter(c=>c.team===t).reduce((a,c)=>a+c.touches,0)),
    stuck:+Math.max(...stuck).toFixed(1),stuckSum:+stuck.reduce((a,b)=>a+b,0).toFixed(1),turtle:+Math.max(...turtle).toFixed(1),demos:ev.demo,jumps:ev.jump,modes,botMsPerFrame:botMs/n};
}
export {cars,ball,G};
