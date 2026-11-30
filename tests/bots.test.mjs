/* Bot-gegen-Bot ohne Grafik: node tests/bots.test.mjs
   René-Seite spielt als Bot „normal“, Julius als „profi“, je ~3 Spielminuten (Anstoß-Reset nach jedem Tor), mehrere Startwerte.
   Gibt Tore, Ballkontakte, Sprünge und Zeiten „festgefahren“ aus. Vergleich mit altem Stand:
   ALT=<Ordner mit js/ und vendor/ des alten Stands> node tests/bots.test.mjs */
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const SEEDS=[1,2,3],MINUTEN=3,FPS=60;
async function load(root){
  const im=p=>import(pathToFileURL(path.join(root,'js',p)).href);
  const [C,S,Car,Ball,Pads,P,U,E,Bot]=await Promise.all([im('config/constants.js'),im('state.js'),im('car.js'),im('ball.js'),im('pads.js'),im('physics.js'),im('util.js'),im('events.js'),im('bot.js')]);
  const Kick=await im('config/kickoff.js').catch(()=>null); // alter Stand hat keine kickoff.js
  Pads.initPadData(()=>({position:U.V()}));
  const M={C,Kick,G:S.G,rene:Car.rene,julius:Car.julius,cars:Car.cars,ball:Ball.ball,pads:Pads.pads,P,bot:Bot.bot,roles:Bot.updateRoles||null,sprung:0,tore:[0,0]};
  E.on('jump',()=>M.sprung++);
  E.on('ballInGoal',t=>{M.tore[t]++;kickoff(M);}); // t = Team, das trifft (0 = René, Ball bei +z)
  return M;
}
const KICK=[[0,-64],[-24,-54],[24,-54],[-10,-68],[10,-68]]; // alter Stand (kleine Arena)
function kickoff(M){
  const {ball,G,P,C,rene,julius,pads}=M;
  ball.pos.set(0,C.R,0);ball.vel.set(0,0,0);G.ballActive=true;G.kickoff=true;
  if(M.Kick){const k=M.Kick.kickoffSpots(1);P.place(rene,k.blue[0].x,k.blue[0].z,k.blue[0].yaw);P.place(julius,k.orange[0].x,k.orange[0].z,k.orange[0].yaw);}
  else{const k=KICK[Math.floor(Math.random()*KICK.length)];P.place(rene,k[0],k[1]);P.place(julius,-k[0],-k[1]);}
  for(const p of pads)p.t=0;
}
function spiel(M,seed){
  let s=seed*7919+13;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  const {G,rene,julius,cars,P}=M;
  M.sprung=0;M.tore=[0,0];G.state='play';G.diff='profi';
  for(const c of cars){c.touches=0;c.demos=0;c.dead=0;c.input.jumpPressed=false;c.input.jumpHeld=false;c.ai.js=0;c.ai.t=0;c.ai.stuck=0;c.ai.rev=0;}
  kickoff(M);
  const dt=1/FPS,n=MINUTEN*60*FPS;let acc=0;
  const stuck=[0,0],rev=[0,0],lastRev=[0,0];
  for(let f=0;f<n;f++){
    if(M.roles)M.roles(cars,dt);
    M.bot(rene,dt,'normal');M.bot(julius,dt,'profi');
    if(P.simulate)P.simulate(dt);else{acc+=dt;while(acc>=M.C.DT){P.step(M.C.DT);acc-=M.C.DT;}}
    for(let k=0;k<2;k++){const c=cars[k];
      assert.ok(Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z),'NaN bei Auto '+k);
      if(c.dead<=0&&c.onSurf&&c.vel.length()<2&&!G.kickoff)stuck[k]+=dt;
      if(c.ai.rev>0&&lastRev[k]<=0)rev[k]++;lastRev[k]=c.ai.rev;}
  }
  return {toreRene:M.tore[0],toreJulius:M.tore[1],kontakte:[rene.touches,julius.touches],sprung:M.sprung,festSek:stuck.map(v=>Math.round(v*10)/10),rueckwaerts:rev,demos:[rene.demos,julius.demos]};
}
function lauf(M,name){
  const sum={tore:0,kontakte:0,sprung:0,fest:0,rueck:0};const zeilen=[];
  for(const seed of SEEDS){
    const r=spiel(M,seed);

    zeilen.push(`  Startwert ${seed}: Tore René(normal) ${r.toreRene} : Julius(profi) ${r.toreJulius}, Kontakte ${r.kontakte.join('/')}, Sprünge ${r.sprung}, festgefahren s ${r.festSek.join('/')}, Rückwärts-Befreiungen ${r.rueckwaerts.join('/')}, Demos ${r.demos.join('/')}`);
    sum.demos=(sum.demos||0)+r.demos[0]+r.demos[1];sum.tore+=r.toreRene+r.toreJulius;sum.kontakte+=r.kontakte[0]+r.kontakte[1];sum.sprung+=r.sprung;sum.fest+=r.festSek[0]+r.festSek[1];sum.rueck+=r.rueckwaerts[0]+r.rueckwaerts[1];
  }
  console.log(name+` (${SEEDS.length}×${MINUTEN} min)`);console.log(zeilen.join('\n'));console.log('  Summe:',JSON.stringify(sum));
  return sum;
}
const neu=lauf(await load(path.join(HERE,'..')),'NEU');
let alt=null;
if(process.env.ALT)alt=lauf(await load(process.env.ALT),'ALT');
/* Bots müssen weiter sinnvoll spielen */
assert.ok(neu.tore>=2,'zu wenige Tore: '+neu.tore);
assert.ok(neu.kontakte>=30,'zu wenige Ballkontakte: '+neu.kontakte);
assert.ok(neu.fest<SEEDS.length*MINUTEN*60*2*.15,'Bots stehen zu lange fest: '+neu.fest+' s');
if(alt){
  assert.ok(neu.kontakte>=alt.kontakte*.6,`Ballkontakte stark gesunken: ${neu.kontakte} vs ${alt.kontakte}`);
  assert.ok(neu.tore>=alt.tore*.5,`Tore stark gesunken: ${neu.tore} vs ${alt.tore}`);
}
console.log(`  Sprünge pro Minute (beide Bots): ${(neu.sprung/(SEEDS.length*MINUTEN)).toFixed(1)}, Demos pro Minute: ${((neu.demos||0)/(SEEDS.length*MINUTEN)).toFixed(2)}`);
assert.ok((neu.demos||0)/(SEEDS.length*MINUTEN)<1,'Bots demolieren zu oft');
console.log('OK');
