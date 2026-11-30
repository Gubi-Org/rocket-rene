import {R} from './config/constants.js';
import {SKINS} from './config/skins.js';
import {$,pick} from './util.js';
import {G} from './state.js';
import {prog,saveProg,unlocked,skinById} from './progress.js';
import {cars,rene,julius} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {place} from './physics.js';
import {boom} from './fx.js';
import {sfx,initAudio} from './audio.js';
import {setSkin} from './carmodel.js';
import {hud,feed,hintEl,chat,banner,hideScreens,showSkin} from './ui.js';

/* ---------- Spielablauf ---------- */
const KICK=[[0,-64],[-24,-54],[24,-54],[-10,-68],[10,-68]];
export function resetKick(){ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.mesh.visible=true;G.ballActive=true;const k=pick(KICK);place(rene,k[0],k[1]);place(julius,-k[0],-k[1]);G.kickoff=true;for(const p of pads)p.t=0;}
export function startKick(){resetKick();G.state='countdown';G.cdT=3;G.lastCd=4;G.camSnap=true;}
export function startMatch(){initAudio();if(rene.model.skin!==prog.skin)setSkin(prog.skin);G.score=[0,0];G.timeLeft=G.matchLen;G.overtime=false;for(const c of cars){c.touches=0;c.goals=0;c.demos=0;}
  G.unlockedBefore=SKINS.filter(unlocked).map(s=>s.id);
  $('#s0').textContent='0';$('#s1').textContent='0';feed.textContent='';
  hideScreens();hud.classList.remove('hidden');
  G.hintT=16;hintEl.style.opacity=1;$('#cam').textContent=G.ballCam?'Ball-Cam':'Auto-Cam';startKick();}
export function scored(team){
  if(G.state!=='play')return;G.score[team]++;cars[team].goals++;$('#s'+team).textContent=G.score[team];
  G.state='goal';G.goalT=3.6;G.timeScale=.3;boom(ball.pos,team?0xff8a1a:0x1f86ff,200);G.ballActive=false;ball.mesh.visible=false;G.shakeA=1;sfx.goal();
  if(team===0){banner('TOR!','René trifft','#5fb0ff',2.8);setTimeout(()=>chat('Julius',pick(['Schöner Schuss!','Glück gehabt.','Nochmal!','Okay, okay.']),'#ffb36b'),900);}
  else{banner('TOR!','Julius trifft','#ffa040',2.8);rene.shrug=2.4;chat('René','Keine Ahnung.','#9fd0ff');setTimeout(()=>chat('Julius',pick(['Berechnet.','Was für ein Schuss!','Zu einfach.']),'#ffb36b'),900);}
}
export function afterGoal(){G.timeScale=1;if(G.overtime||G.timeLeft<=0){if(G.score[0]===G.score[1])startOT();else endMatch();return;}startKick();}
export function startOT(){G.overtime=true;G.timeLeft=0;banner('VERLÄNGERUNG','Das nächste Tor entscheidet','#ffffff',2.6);startKick();}
export function endMatch(){
  G.state='end';const w=G.score[0]>G.score[1];
  prog.matches++;prog.goals+=rene.goals;prog.touches+=rene.touches;prog.demos+=rene.demos;if(w){prog.wins++;if(G.diff==='profi')prog.proWins++;}saveProg();
  const fresh=SKINS.filter(s=>unlocked(s)&&!G.unlockedBefore.includes(s.id));
  $('#endTitle').textContent=w?'René gewinnt':'Julius gewinnt';$('#e0').textContent=G.score[0];$('#e1').textContent=G.score[1];
  if(!w)rene.shrug=3;
  const rows=[['','René','Julius'],['Tore',rene.goals,julius.goals],['Ballkontakte',rene.touches,julius.touches],['Demos',rene.demos,julius.demos]];
  $('#stats').innerHTML=rows.map((r,i)=>`<span${i?'':' style="opacity:.6"'}>${r[0]}</span><span class="r" style="color:#5fb0ff">${r[1]}</span><span class="r" style="color:#ffa040">${r[2]}</span>`).join('');
  $('#unlocks').innerHTML=fresh.map(s=>`<div class="unl">Neuer Skin freigeschaltet: ${s.name}<small>${s.desc}</small></div>`).join('');
  setTimeout(()=>{if(G.state==='end'){$('#end').classList.remove('hidden');if(fresh.length)sfx.unlock();}},1200);
}
export function toMenu(){G.state='menu';hideScreens();hud.classList.add('hidden');$('#menu').classList.remove('hidden');if(rene.model.skin!==prog.skin)setSkin(prog.skin);$('#curSkin').textContent=skinById(prog.skin).name;resetKick();G.timeScale=1;}
export function togglePause(){if(['play','countdown','goal'].includes(G.state)){G.prevState=G.state;G.state='paused';$('#pause').classList.remove('hidden');}else if(G.state==='paused'){G.state=G.prevState;$('#pause').classList.add('hidden');}}
/* Garage öffnen (die Garage-Anzeige selbst liegt in ui.js) */
export function openGarage(){initAudio();G.state='garage';hideScreens();hud.classList.add('hidden');$('#garage').classList.remove('hidden');G.gIdx=Math.max(0,SKINS.findIndex(s=>s.id===prog.skin));showSkin();}
