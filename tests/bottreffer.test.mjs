/* Freier Ball, ein Bot allein (Gegner parkt in der Ecke), rs4: node tests/bottreffer.test.mjs
   40 feste Startlagen (Ball liegt oder rollt langsam, Auto steht irgendwo, 10 s Zeit). Gemessen je Stufe: berührt der Bot den Ball, wie schnell, wie oft fällt ein Tor.
   Geprüft: alle Stufen berühren den Ball fast immer, kein Eigentor, und die Stufen sind geordnet (Leicht < Mittel < Schwer bei den Toren). */
import assert from 'node:assert/strict';
import {seedRand,cars,ball,G} from './botlib.mjs';
import {setupCars} from '../js/car.js';
import {buildRoster} from '../js/teams.js';
import {place,step} from '../js/physics.js';
import {bot,updateRoles} from '../js/bot.js';
import {DT,R,A,B} from '../js/config/constants.js';
import {on} from '../js/events.js';

on('ballInGoal',t=>{G.score[t]++;});
const N=40;
function lauf(level){
  let kontakt=0,zeit=0,tore=0,eigen=0;
  for(let k=0;k<N;k++){
    const slots=buildRoster({mode:'1v1',matchLen:60,diff:'normal',fill:[true,true]},[]);
    setupCars(slots,'none',null);for(const c of cars){c.model=null;c.dead=0;c.ai.js=0;c.ai.t=0;}
    const rnd=seedRand(100+k);Math.random=rnd;
    G.state='play';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;G.kickoff=false;G.lastBy=[null,null];
    const me=cars[0],opp=cars[1];
    place(opp,A-10,B-10,0);
    place(me,(rnd()*2-1)*A*.7,(rnd()*2-1)*B*.5-20,rnd()*6.28);
    ball.pos.set((rnd()*2-1)*A*.6,R+(rnd()<.3?rnd()*8:0),(rnd()*2-1)*B*.55);ball.vel.set((rnd()-.5)*20,0,(rnd()-.5)*20);ball.angVel.set(0,0,0);
    let acc=0,t0=me.touches,erst=-1;
    for(let f=0;f<600;f++){
      updateRoles([me],1/60);bot(me,1/60,level);opp.input.throttle=0;
      acc+=1/60;while(acc>=DT){step(DT);acc-=DT;}
      if(erst<0&&me.touches>t0)erst=f/60;
      if(G.score[0]||G.score[1])break;
    }
    if(erst>=0){kontakt++;zeit+=erst;}
    if(G.score[0])tore++;if(G.score[1])eigen++;
  }
  console.log(`  ${level}: Kontakt ${kontakt}/${N}, mittlere Zeit bis Kontakt ${(zeit/Math.max(1,kontakt)).toFixed(2)} s, Tore ${tore}, Eigentore ${eigen}`);
  return {kontakt,tore,eigen};
}
const L=lauf('leicht'),M=lauf('normal'),S=lauf('profi');
for(const [n,r] of [['leicht',L],['normal',M],['profi',S]]){
  assert.ok(r.kontakt>=N-3,`${n}: berührt den Ball zu selten (${r.kontakt}/${N})`);
  assert.equal(r.eigen,0,`${n}: Eigentor bei freiem Ball`);
}
assert.ok(L.tore>=6,`Leicht trifft zu selten (${L.tore})`);
assert.ok(M.tore>L.tore&&S.tore>M.tore-3&&S.tore>L.tore+8,`Stufen nicht geordnet (Tore ${L.tore}/${M.tore}/${S.tore})`);
assert.ok(S.tore>=N*.45,`Schwer schießt zu selten Tore (${S.tore}/${N})`);
console.log('OK');
