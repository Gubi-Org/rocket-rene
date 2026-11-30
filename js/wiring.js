/* Verbindet die Physik-Ereignisse (events.js) mit Ton, Partikeln, Kamera, Chat und Spielablauf.
   Die Handler laufen synchron an der Stelle, an der die Physik das Ereignis meldet. */
import {BOOSTSPD} from './config/constants.js';
import {V,rnd} from './util.js';
import {G} from './state.js';
import {rene} from './car.js';
import {on} from './events.js';
import {sfx} from './audio.js';
import {emitPart,boom} from './fx.js';
import {chat} from './ui.js';
import {resetKick,scored,reagiere} from './match.js';
import {driverById} from './config/drivers.js';
import {rumbleNow} from './input.js';

export function wireEvents(){
  on('jump',c=>{if(c===rene)sfx.jump();});
  on('hit',(c,pt,rs)=>{
    if(c===rene)rumbleNow(.2+.8*Math.min(1,rs/BOOSTSPD),50+90*Math.min(1,rs/BOOSTSPD)); // eigener Ballkontakt, stärkeabhängig
    sfx.hit(rs/BOOSTSPD);if(rs>18)G.shakeA=Math.max(G.shakeA,.35*rs/BOOSTSPD);
    for(let i=0;i<10;i++)emitPart(pt,V(rnd(-6,6),rnd(0,8),rnd(-6,6)),.35,.6,.1,0xffffff,.9,true,-10,2);
  });
  on('pad',(c,p)=>{
    if(c===rene)sfx.pad();
    for(let i=0;i<8;i++)emitPart(p.orb.position,V(rnd(-4,4),rnd(2,7),rnd(-4,4)),.5,.7,.1,0xffb347,1,true,-6,1);
  });
  on('demo',(victim,killer)=>{
    if(killer===rene||victim===rene)rumbleNow(1,350);
    boom(victim.pos,0xff5522,100);sfx.demo();G.shakeA=.8;
    const kd=driverById(killer.driver);
    chat(kd.name,driverById(victim.driver).name+' wurde zerlegt!',kd.farbe);
    reagiere(victim,'frust',2,false);
  });
  on('ballInGoal',team=>{if(G.state==='menu')resetKick();else{if(G.state==='play')rumbleNow(.8,500);scored(team);}});
}
