/* Hilfsmodul für die Bot-Tests und die Bot-Liga (kein Test selbst): Bot-gegen-Bot-Spiel ohne Grafik, immer mit dem Vier-Rad-Modell rs4.
   runMatch({mode,levels:[blau,orange],seconds,seed,onTick,alt}) -> {score,touches,stuck,turtle,demos,jumps,
     plans,hits,misses (geplante Ballkontakte und ihr Ausgang je Team), shots (Schüsse aufs Tor), og (Eigentore je Team), ...}
   levels je Team: 'leicht'|'normal'|'profi'; mit 'alt:profi' läuft eine ältere Bot-Fassung, die als Modul über opts.alt ({bot,updateRoles}) übergeben wird (Liga: --alt).
   Zufall (Math.random) wird je Spiel fest gesetzt. Anstoß nach jedem Tor sofort (kein Countdown). */
import {H} from '../js/config/handling.js';
H.MODEL='rs4'; // alle Bot-Tests laufen und messen mit dem Vier-Rad-Fahrmodell
import {DT,R} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,kickoffPlace} from '../js/physics.js';
import {bot as botNeu,updateRoles as rolesNeu} from '../js/bot.js';
import {S as SNeu} from '../js/bot/decide.js';
import {simulateBall} from '../js/bot/predict.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {buildRoster} from '../js/teams.js';

initPadData(()=>({position:V()}));
export const seedRand=seed=>{let s=seed*7919+13;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
const ev={jump:0,flip:0,demo:0,goal:[0,0],og:[0,0]};
let lastTouch=null;
on('jump',c=>{ev.jump++;});
on('demo',()=>ev.demo++);
on('ballInGoal',t=>{ev.goal[t]++;if(lastTouch&&lastTouch.team!==t)ev.og[lastTouch.team]++;lastTouch=null;G.score[t]++;anstoss();});
export function anstoss(){ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;G.kickoff=true;G.lastBy=[null,null];kickoffPlace(cars,Math.random);for(const p of pads)p.t=0;}

const mk=()=>{const f=()=>new Float64Array(241);return {px:f(),py:f(),pz:f(),vx:f(),vy:f(),vz:f(),last:240,goalI:-1,goalTeam:-1};};
const tmp=mk();
/* Führt der Ball nach dem Stoß ins Tor (Vorhersage ohne weitere Autokontakte)? Zählt für das Team des Schützen */
const aufsTor=team=>{simulateBall(tmp,ball.pos.x,ball.pos.y,ball.pos.z,ball.vel.x,ball.vel.y,ball.vel.z,ball.angVel.x,ball.angVel.y,ball.angVel.z);return tmp.goalI>=0&&tmp.goalTeam===team;};

const totalT=l=>{let a=0;for(const c of l)a+=c.touches;return a;};
/* Wahl der Bot-Fassung je Auto: 'alt:xyz' = übergebenes Altmodul */
function impl(lv,alt){
  if(typeof lv==='string'&&lv.startsWith('alt:')){if(!alt)throw new Error('alt-Modul fehlt');return {name:'alt',lvl:lv.slice(4),bot:alt.bot,roles:alt.updateRoles,clock:()=>alt.S.clock};}
  return {name:'neu',lvl:lv,bot:botNeu,roles:rolesNeu,clock:()=>SNeu.clock};
}
export function runMatch({mode='1v1',levels=['normal','normal'],seconds=120,seed=1,fps=60,onTick=null,alt=null}){
  const slots=buildRoster({mode,matchLen:seconds,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars)c.model=null;
  Math.random=seedRand(seed);
  G.state='play';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;G.lastBy=[null,null];
  ev.jump=0;ev.flip=0;ev.demo=0;ev.goal=[0,0];ev.og=[0,0];lastTouch=null;
  for(const c of cars){c.touches=0;c.demos=0;c.goals=0;c.dead=0;c.ai.js=0;c.ai.t=0;}
  anstoss();
  const im=[impl(levels[0],alt),impl(levels[1],alt)];
  /* je Fassung genau ein updateRoles-Aufruf pro Frame (es lässt die Bot-Uhr laufen) */
  const gruppen=[];for(const t of [0,1]){let g=gruppen.find(x=>x.im.roles===im[t].roles);if(!g){g={im:im[t],cars:[]};gruppen.push(g);}g.cars.push(...cars.filter(c=>c.team===t));}
  const dt=1/fps,n=Math.round(seconds*fps),N=cars.length;
  const stuck=cars.map(()=>0),turtle=cars.map(()=>0),modes={};let acc=0,botMs=0,botMsMax=0;
  const boostSum=[0,0],plans=[0,0],hits=[0,0],misses=[0,0],shots=[0,0],tch=cars.map(()=>0),pl=cars.map(()=>null);
    for(let f=0;f<n;f++){
    const t0=process.hrtime.bigint();
    for(const g of gruppen)g.im.roles(g.cars,dt);
    for(const c of cars)im[c.team].bot(c,dt,im[c.team].lvl);
    const ms=Number(process.hrtime.bigint()-t0)/1e6;botMs+=ms;if(ms>botMsMax)botMsMax=ms;
    acc+=dt;while(acc>=DT){step(DT);acc-=DT;}
    cars.forEach((c,k)=>{
      if(!Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z))throw new Error('NaN bei Auto '+k);
      const t=f*dt;
      if(c.touches>tch[k]){tch[k]=c.touches;lastTouch=c;if(aufsTor(c.team))shots[c.team]++;}
      if(c.dead>0){pl[k]=null;return;}
      boostSum[c.team]+=c.boost;
      const ai=c.ai,d=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z);
      if(c.onSurf&&c.vel.length()<2&&d>12&&ai.mode!=='defend'&&ai.mode!=='support'&&ai.mode!=='return')stuck[k]+=dt;
      if(!c.onSurf&&c.contact>0&&c.vel.length()<4)turtle[k]+=dt;
      modes[ai.mode]=(modes[ai.mode]||0)+1;
      /* Geplanter Ballkontakt: „fest“, sobald der Bot einen Treffer plant (hit) und der Kontakt in < 0,6 s fällig ist; Ausgang: Berührung (Treffer) oder 1,5 s ohne (Fehlversuch).
         Berührt vorher ein anderes Auto den Ball, zählt der Versuch nicht (nicht der Fehler dieses Bots). */
      const p=pl[k];
      if(!p){
        const rest=ai.hitT-im[c.team].clock();
        if(ai.hit&&rest<.6&&rest>-.2&&Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z)<40)pl[k]={t0:t,tc:c.touches,all:totalT(cars)};
      }else{
        if(c.touches>p.tc){hits[c.team]++;plans[c.team]++;pl[k]=null;}
        else if(totalT(cars)>p.all){pl[k]=null;}
        else if(t-p.t0>1.5){misses[c.team]++;plans[c.team]++;pl[k]=null;}
      }
    });
    if(!Number.isFinite(ball.pos.x+ball.pos.y+ball.pos.z))throw new Error('NaN beim Ball');
    if(onTick)onTick(f*dt,cars);
  }
  return {score:G.score.slice(),touches:[0,1].map(t=>cars.filter(c=>c.team===t).reduce((a,c)=>a+c.touches,0)),
    plans,hits,misses,shots,og:ev.og.slice(),boost:boostSum.map((b,t)=>b/(n*cars.filter(c=>c.team===t).length)),
    stuck:+Math.max(...stuck).toFixed(1),stuckSum:+stuck.reduce((a,b)=>a+b,0).toFixed(1),turtle:+Math.max(...turtle).toFixed(1),demos:ev.demo,jumps:ev.jump,modes,botMsPerFrame:botMs/n,botMsMax,cars:N};
}
export {cars,ball,G};
