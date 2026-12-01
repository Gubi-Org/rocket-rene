/* Verbindet die Physik-Ereignisse (events.js) mit Ton, Partikeln, Kamera, Chat und Spielablauf.
   Die Handler laufen synchron an der Stelle, an der die Physik das Ereignis meldet. */
import {BOOSTSPD} from './config/constants.js';
import {V,rnd} from './util.js';
import {G} from './state.js';
import {localCar} from './car.js';
import {on} from './events.js';
import {sfx} from './audio.js';
import {emitPart,boom} from './fx.js';
import {cars} from './car.js';
import {$} from './util.js';
import {ball} from './ball.js';
import {chat,banner,countEl} from './ui.js';
import {resetKick,scored,reagiere,driverOf} from './match.js';
import {driverById} from './config/drivers.js';
import {rumbleNow} from './input.js';

export function wireEvents(){
  const TEAM_COL=['#5fb0ff','#ffa040'];
  on('jump',c=>{if(c===localCar())sfx.jump();});
  on('hit',(c,pt,rs)=>{
    if(c===localCar())rumbleNow(.2+.8*Math.min(1,rs/BOOSTSPD),50+90*Math.min(1,rs/BOOSTSPD)); // eigener Ballkontakt, stärkeabhängig
    sfx.hit(rs/BOOSTSPD);if(rs>18)G.shakeA=Math.max(G.shakeA,.35*rs/BOOSTSPD);
    for(let i=0;i<10;i++)emitPart(pt,V(rnd(-6,6),rnd(0,8),rnd(-6,6)),.35,.6,.1,0xffffff,.9,true,-10,2);
  });
  on('pad',(c,p)=>{
    if(c===localCar())sfx.pad();
    for(let i=0;i<8;i++)emitPart(p.orb.position,V(rnd(-4,4),rnd(2,7),rnd(-4,4)),.5,.7,.1,0xffb347,1,true,-6,1);
  });
  on('demo',(victim,killer)=>{
    const me=localCar();if(killer===me||victim===me)rumbleNow(1,350);
    boom(victim.pos,0xff5522,100);sfx.demo();G.shakeA=.8;
    chat(killer.name,victim.name+' wurde zerlegt!',TEAM_COL[killer.team]);
    reagiere(victim,'frust',2,false);
  });
  /* Tor: Stand-Anzeige, Effekte, Banner mit Namen, Chat, Jubel und Frust aller Autos */
  on('goal',(team,who)=>{
    if(G.freeplay){
      /* Freeplay: Torzähler, kurzer Jubel, kein Chat-Spielstand */
      $('#fpN').textContent=G.fpGoals;
      boom(ball.pos,team?0xff8a1a:0x1f86ff,200);G.shakeA=1;sfx.goal();
      banner('TOR!','Tor Nr. '+G.fpGoals,'#ffffff',1.8);
      for(const c of cars)reagiere(c,'jubel',1.8,false);
      return;
    }
    $('#s'+team).textContent=G.score[team];
    boom(ball.pos,team?0xff8a1a:0x1f86ff,200);G.shakeA=1;sfx.goal();
    const name=who?who.name:'Team '+(team?'Orange':'Blau');
    banner('TOR!',name+' trifft',team?'#ffa040':'#5fb0ff',2.8);
    chat(name,'Tor! '+G.score[0]+' : '+G.score[1],TEAM_COL[team]);
    let spruch=true;
    for(const c of cars){if(c.team===team){reagiere(c,'jubel',2.4,c===who);}else{reagiere(c,'frust',2.4,spruch);spruch=false;}}
  });
  on('overtime',()=>banner('VERLÄNGERUNG','Das nächste Tor entscheidet','#ffffff',2.6));
  on('count',n=>{countEl.textContent=n;G.countT=1;sfx.beep(440);});
  on('go',()=>{countEl.textContent='LOS!';G.countT=.7;sfx.beep(880);});
  on('ballInGoal',team=>{if(G.state==='menu')resetKick();else{if(G.state==='play')rumbleNow(.8,500);scored(team);}});
}
