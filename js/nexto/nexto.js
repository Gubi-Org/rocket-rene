/* Nexto als Bot-Stufe "Schwer": Einstieg. Übertragung von Nexto (Necto/Nexto, Rolv-Arild u. a., CC BY-NC-SA 4.0; siehe LICENSE und README.md in diesem Ordner).
   Schnittstelle:
     nextoLoad()        -> Promise<boolean>  lädt nexto-weights.bin (im Browser per fetch; in Node und bei Fehlern false, nichts Schädliches)
     nextoLoadFrom(buf) -> boolean           Gewichte aus einem ArrayBuffer (Tests)
     nextoReady()       -> boolean
     nextoBot(c,dt)     setzt c.input für Auto c; liest cars, ball, pads und G selbst. Zustand je Auto: c.nexto.
   Takt: Nexto entscheidet alle 8 Physik-Ticks (120 Hz, also 15 mal pro Sekunde, Tick-Skip 8 wie im Original); dazwischen wird die Aktion gehalten.
   Auswahl: normal immer die beste Aktion (argmax, beta = 1 wie das Original); beim Anstoß (bis zur ersten Berührung) wird aus der Verteilung gezogen (beta = 0,5, Zufall).
   Anstoß: der Anstoß-Nehmer auf der Diagonale fährt die feste Speedflip-Folge des Originals (für die rechte Diagonale gespiegelt); alle anderen entscheiden per Netz. */
import {cars} from '../car.js';
import {ball} from '../ball.js';
import {pads} from '../pads.js';
import {G} from '../state.js';
import {UU} from '../config/constants.js';
import {parseWeights,makeNet} from './net.js';
import {buildObs,makeObsBuffer} from './obs.js';
import {LOOKUP,pickAction,applyAction} from './actions.js';

export const TICK_SKIP=8,TICK=1/120;
/* Einstellungen: hardKickoff = feste Anstoß-Folge für den Nehmer auf der Diagonale; beta = Auswahl im Spiel (1 = beste Aktion), kickBeta = beim Anstoß (0,5 = Stichprobe) */
export const OPT={hardKickoff:true,beta:1,kickBeta:0.5};
let net=null;
const buf=makeObsBuffer(48);
let loading=null;

export function nextoLoadFrom(arrayBuffer){
  net=makeNet(parseWeights(arrayBuffer));
  return true;
}
export function nextoReady(){return net!==null;}
export function nextoLoad(){
  if(net)return Promise.resolve(true);
  if(loading)return loading;
  const url=new URL('./nexto-weights.bin',import.meta.url);
  /* Node (file:) hat kein fetch für Dateien: nichts tun; Tests laden mit nextoLoadFrom */
  if(typeof fetch!=='function'||url.protocol==='file:')return Promise.resolve(false);
  loading=fetch(url).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer();})
    .then(b=>{nextoLoadFrom(b);return true;})
    .catch(e=>{console.warn('Nexto konnte nicht geladen werden:',e);loading=null;return false;});
  return loading;
}

/* ---------- Anstoß: feste Folge des Originals (bot.py KICKOFF_CONTROLS), je Eintrag ein Physik-Tick ---------- */
const KICKOFF=[];
{
  const add=(n,a)=>{for(let i=0;i<n*4;i++)KICKOFF.push(a);};
  /* [throttle, steer, pitch, yaw, roll, jump, boost, handbrake] */
  add(11,[1,0,0,0,0,0,1,0]);
  add(4,[1,-1,0,0,0,0,1,0]);
  add(2,[1,0,0,0,0,1,1,0]);
  add(1,[1,0,0,0,0,0,1,0]);
  add(1,[1,0,-0.7,0.8,0,1,1,0]);
  add(13,[1,0,1,0,0,0,1,0]);
  add(10,[1,0,0.5,0,1,0,0,0]);
}
const MIRROR=[1,-1,1,-1,-1,1,1,1]; // Spiegelung links/rechts: steer, yaw, roll wechseln das Vorzeichen
const rowTmp=new Array(8);

/* Anstoß-Nehmer bestimmen (nur Autos auf der Diagonale, |y| ≈ 2560 uu und |x| ≈ 2048 uu): kleinster Abstand zum Ball; bei Gleichstand (innerhalb 10 uu) im Team
   der mit dem größeren x (Blau) bzw. kleineren x (Orange), wie "Left goes" im Original. Rückgabe Spiegelung (+1 normal, -1 gespiegelt) oder 0 = kein Nehmer. */
function kickoffTaker(c){
  const rl=(a,b)=>Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)/UU;
  const dMe=rl(c,ball);
  let dMin=Infinity;for(const o of cars)dMin=Math.min(dMin,rl(o,ball));
  if(dMe-dMin>10)return 0;
  const px=c.team===0?c.pos.x:-c.pos.x,pz=(c.team===0?c.pos.z:-c.pos.z)/UU;
  if(!(pz<-2300&&pz>-2800&&Math.abs(px)/UU>1800))return 0; // nur Diagonalplätze: die feste Folge passt nur dort
  for(const o of cars){
    if(o===c||o.team!==c.team||Math.abs(rl(o,ball)-dMe)>10)continue;
    const leftOf=c.team===0?o.pos.x<c.pos.x:o.pos.x>c.pos.x;
    if(!leftOf)return 0;
  }
  return px>0?1:-1;
}

function initState(c){
  /* Entscheidungs-Takt je Auto um 0/2/4/6 Ticks versetzt, damit nicht alle Bots im selben Frame rechnen */
  const ph=Math.max(0,cars.indexOf(c))%4*2*TICK;
  c.nexto={acc:TICK*TICK_SKIP-ph,act:[0,0,0,0,0,0,0,0],prevJump:false,kick:-1,kickT:0,kickMir:1,lastKick:false,idx:0,calls:0};
}

/* Pro Bildschirm-Frame einmal je Nexto-Auto aufrufen */
export function nextoBot(c,dt){
  if(!net)return;
  if(c.dead>0){if(c.nexto)c.nexto.acc=TICK*TICK_SKIP;return;}
  const s=c.nexto||(initState(c),c.nexto);
  const ctl=s.act;
  const kickoff=!!G.kickoff&&Math.hypot(ball.pos.x,ball.pos.z)<3&&ball.vel.lengthSq()<1;
  /* Anstoß-Folge */
  if(kickoff&&OPT.hardKickoff){
    if(!s.lastKick){s.kick=kickoffTaker(c)?1:0;s.kickMir=s.kick?kickoffTaker(c):1;s.kickT=0;}
    if(s.kick===1){
      const i=Math.floor(s.kickT*120+1e-6);
      s.kickT+=dt;
      if(i<KICKOFF.length){
        const e=KICKOFF[i],m=s.kickMir;
        for(let k=0;k<8;k++)rowTmp[k]=e[k]*(m<0?MIRROR[k]:1);
        const edge=rowTmp[5]>0&&!s.prevJump;
        for(let k=0;k<8;k++)ctl[k]=rowTmp[k]||0;
        s.prevJump=rowTmp[5]>0;
        applyAction(c,ctl,edge);
        s.lastKick=true;s.acc=TICK*TICK_SKIP; // danach sofort per Netz entscheiden
        return;
      }
    }
  }
  s.lastKick=kickoff;
  s.acc+=dt;
  let edge=false;
  if(s.acc>=TICK*TICK_SKIP-1e-9){
    s.acc-=TICK*TICK_SKIP;if(s.acc>TICK*TICK_SKIP)s.acc=0;
    const o=buildObs(buf,c,cars,ball,pads,s.act);
    const logits=net.forward(o.q,o.kv,o.n);
    s.idx=pickAction(logits,kickoff?OPT.kickBeta:OPT.beta);
    const row=LOOKUP[s.idx];
    for(let k=0;k<8;k++)ctl[k]=row[k];
    const j=row[5]>0;edge=j&&!s.prevJump;s.prevJump=j;
    s.calls++;
  }
  applyAction(c,ctl,edge);
}
