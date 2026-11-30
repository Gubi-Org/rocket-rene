/* ---------- Client-Vorhersage für das eigene Auto (ohne DOM, ohne PeerJS) ----------
   Ablauf:
   - tick(inp,jump): pro Physik-Tick (1/120 s) bekommt die Eingabe eine fortlaufende Nummer (seq), wird im Ringpuffer gemerkt und das Vorhersage-Auto
     `pc` rechnet sie sofort mit updateCar (gleiche Physik wie der Host) weiter. Die Eingabe wird dabei auf dieselben Hundertstel gerundet, die der Host sieht.
   - reconcile(own): Snapshot mit vollem Zustand des eigenen Autos + ack (zuletzt vom Host verarbeitete seq). pc übernimmt den Host-Zustand,
     alle Eingaben mit seq > ack werden erneut angewendet (Replay). Der Host bleibt maßgeblich.
   - visual(dt,out): Darstellung = pc + Fehler-Versatz. Beim Replay entsteht oft ein kleiner Unterschied zur vorher gezeigten Position; er wird nicht
     gesprungen, sondern als Versatz (Position + Drehung) übernommen und mit der Zeit abgebaut (js/config/net.js predict: smoothDist, snapDist, smoothTime ...).
   Nicht vorhergesagt: Kollisionen (Ball, andere Autos), Boost-Pads. Das gleicht die Host-Korrektur aus. */
import * as THREE from '../../vendor/three/three.module.js';
import {updateCar} from '../physics.js';
import {makeState} from '../car.js';
import {DT} from '../config/constants.js';
import {on} from '../events.js';
import {NET} from '../config/net.js';
import {packInput,unpackInput} from './protocol.js';
import {applyOwn} from './snapshot.js';

/* updateCar meldet Sprünge über den Event-Bus; nur beim ersten Rechnen eines Ticks (nicht beim Replay) soll der Aufrufer sie weitergeben */
let hook=null;
on('jump',c=>{if(hook&&c===hook.car)hook.fn();});

const RING=256; // Ringpuffer: so viele Ticks (ca. 2 s) merkt sich der Client
const _q=new THREE.Quaternion();
const IDENT=new THREE.Quaternion();
const DEG=180/Math.PI;
const angleOf=q=>2*Math.acos(Math.min(1,Math.abs(q.w)))*DEG;

/* opt: onJump() = vorhergesagter Sprung (Ton), cfg = Überschreibung für NET.predict, trace = jeden ersten Tick mit Position merken (Test) */
export function createPredictor(opt={}){
  const cfg={...NET.predict,...(opt.cfg||{})};
  const pc=makeState(0,null,'rene');
  const off=new THREE.Vector3(),offQ=new THREE.Quaternion();
  const ring=[];                  // [{s,a}] noch nicht bestätigte Eingaben, aufsteigend
  const trace=opt.trace?new Map():null;
  let seq=0,ack=-1,valid=false,alive=true,synced=false,shown=false;

  function reset(){
    seq=0;ack=-1;ring.length=0;valid=false;alive=true;synced=false;shown=false;off.set(0,0,0);offQ.identity();if(trace)trace.clear();
  }
  /* ein Tick des Vorhersage-Autos mit Eintrag e */
  function run(e,first){
    unpackInput(e.a,pc.input);
    if(first&&opt.onJump)hook={car:pc,fn:opt.onJump};
    updateCar(pc,DT);
    hook=null;
    pc.input.jumpPressed=false;
    if(first&&trace)trace.set(e.s,{a:e.a.slice(),pos:[pc.pos.x,pc.pos.y,pc.pos.z],q:[pc.q.x,pc.q.y,pc.q.z,pc.q.w]});
  }
  /* Eine Eingabe pro Tick erzeugen. step=false: nur nummerieren/merken (kein Rechnen, z. B. Countdown oder Vorhersage aus). Rückgabe: der Eintrag */
  function tick(inp,jump,step){
    const e={s:seq++,a:packInput(inp,jump)};
    ring.push(e);if(ring.length>RING)ring.shift();
    if(step&&valid&&alive&&synced)run(e,true);else synced=false;
    return e;
  }
  /* Host-Zustand übernehmen und unbestätigte Eingaben wiederholen. own = decodeOwn(...) aus snapshot.js */
  function reconcile(own){
    if(!own)return;
    if(own.ack>ack)ack=own.ack;
    while(ring.length&&ring[0].s<=ack)ring.shift();
    if(own.dead){alive=false;synced=false;shown=false;return;}
    /* Position/Drehung, die der Spieler gerade sieht (vor der Korrektur) */
    let bp=null,bq=null;
    if(valid&&alive&&synced&&shown){bp=pc.pos.clone().add(off);bq=offQ.clone().multiply(pc.q);}
    const wasAlive=alive;
    if(!applyOwn(pc,own)){valid=false;synced=false;return;} // passt nicht zu dieser physics.js
    pc.dead=0;
    if(ring.length<=cfg.maxPending)for(const e of ring)run(e,false);
    valid=true;alive=true;synced=ring.length<=cfg.maxPending;
    /* Versatz so setzen, dass die Darstellung nicht springt; zu groß = sofort an den Host-Stand */
    if(bp&&wasAlive){
      off.copy(bp).sub(pc.pos);offQ.copy(bq).multiply(_q.copy(pc.q).invert());
      if(offQ.w<0){offQ.x=-offQ.x;offQ.y=-offQ.y;offQ.z=-offQ.z;offQ.w=-offQ.w;}
      if(off.length()>cfg.snapDist||angleOf(offQ)>cfg.snapAngle){off.set(0,0,0);offQ.identity();}
    }else{off.set(0,0,0);offQ.identity();}
  }
  /* Darstellung: Versatz abbauen und pc + Versatz in out schreiben ({pos:Vector3, q:Quaternion}) */
  function visual(dt,out){
    const err=off.length(),ang=angleOf(offQ);
    if(err>1e-5||ang>1e-3){
      const tau=err>cfg.smoothDist||ang>cfg.smoothAngle?cfg.fastTime:cfg.smoothTime;
      const k=1-Math.exp(-Math.max(0,dt)/tau);
      off.multiplyScalar(1-k);offQ.slerp(IDENT,k);
    }else{off.set(0,0,0);offQ.identity();}
    shown=true;
    out.pos.copy(pc.pos).add(off);
    out.q.copy(offQ).multiply(pc.q).normalize();
    return out;
  }
  /* Vorhersage wird gezeigt? (sonst zeigt das Auto den interpolierten Host-Stand) */
  const predicting=()=>valid&&alive&&synced&&ring.length<=cfg.maxPending;
  /* Eingaben, die der Host noch nicht bestätigt hat (die letzten n), aufsteigend */
  const unacked=n=>ring.length>n?ring.slice(ring.length-n):ring.slice();
  return{
    reset,tick,reconcile,visual,predicting,unacked,
    hide(){shown=false;},
    pc,off,offQ,trace,
    get seq(){return seq;},get ack(){return ack;},get pending(){return ring.length;},
    get valid(){return valid;},get alive(){return alive;}
  };
}
