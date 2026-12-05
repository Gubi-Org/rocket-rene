/* ---------- Client-Vorhersage für das eigene Auto UND den Ball (ohne DOM, ohne PeerJS) ----------
   Ablauf:
   - tick(inp,jump): pro Physik-Tick (1/120 s) bekommt die Eingabe eine fortlaufende Nummer (seq), wird im Ringpuffer gemerkt und das Vorhersage-Auto
     `pc` rechnet sie sofort mit updateCar (gleiche Physik wie der Host) weiter. Die Eingabe wird dabei auf dieselben Hundertstel gerundet, die der Host sieht.
     Läuft das Spiel (Ball aktiv), rechnet der Vorhersage-Ball `pb` in der Reihenfolge des Host-step() mit: updateCar(pc) -> updateBall(pb) -> carBall(pc,pb),
     jeweils "still" (keine Ereignisse, kein G, kein touches-Zähler). Ein Treffer des eigenen Autos wird sofort über opt.onHit gemeldet (Ton, Funken).
   - reconcile(own,ball,ballOn): Snapshot mit vollem Zustand des eigenen Autos + ack (zuletzt vom Host verarbeitete seq) und dem Ball DESSELBEN Host-Ticks.
     pc und pb übernehmen den Host-Zustand, alle Eingaben mit seq > ack werden erneut angewendet (Replay). Der Host bleibt maßgeblich.
   - visual(dt,out) / visualBall(dt,out): Darstellung = pc/pb + Fehler-Versatz. Beim Replay entsteht oft ein kleiner Unterschied zur vorher gezeigten Position;
     er wird nicht gesprungen, sondern als Versatz (Position + Drehung beim Auto) übernommen und mit der Zeit abgebaut (js/config/net.js predict: smoothDist, snapDist,
     smoothTime ... bzw. ballSmoothDist, ballSnapDist ...).
   - Fremde Autos (nur die in der Nähe des eigenen Autos oder des Balls, NET.predict.otherRange): bei jedem Snapshot bekommt jedes einen Zustand aus dem Snapshot
     (Position, Drehung, Tempo, Boost; Drehgeschwindigkeit aus den letzten zwei Snapshots, Gas aus der Tempoänderung) und rechnet im selben Tick-Ablauf wie der Host mit:
     alle updateCar(.,DT,pb), dann carCar je Paar in Snapshot-Reihenfolge, dann Ball und carBall. So ist ein Rempler des eigenen Autos sofort da.
     Federn/Radzustand der fremden Autos bleiben von der letzten Rechnung stehen (nur der Starrkörper kommt aus dem Snapshot). Darstellung: visualOthers(dt) -> Map key -> {pos,q,w}, w = Gewicht 0..1 (1 nah am eigenen Auto).
   Nicht vorhergesagt: Boost-Pads, Demos. Das gleicht die Host-Korrektur aus. */
import * as THREE from '../../vendor/three/three.module.js';
import {updateCar,updateBall,carBall,carCar,HIT} from '../physics.js';
import {makeState} from '../car.js';
import {V} from '../util.js';
import {BALL_RA} from '../config/constants.js';
import {H} from '../config/handling.js';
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

/* opt: onJump() = vorhergesagter Sprung (Ton), onHit(punkt,tempo) = vorhergesagter Ballkontakt des eigenen Autos (Ton, Funken), cfg = Überschreibung für NET.predict, trace = jeden ersten Tick mit Position merken (Test) */
export function createPredictor(opt={}){
  const cfg={...NET.predict,...(opt.cfg||{})};
  const pc=makeState(0,null,'rene');
  const pb={pos:V(0,BALL_RA,0),vel:V(),angVel:V(),q:new THREE.Quaternion()}; // Vorhersage-Ball (nur Zustand, kein Mesh)
  const off=new THREE.Vector3(),offQ=new THREE.Quaternion(),offB=new THREE.Vector3();
  const ring=[];                  // [{s,a}] noch nicht bestätigte Eingaben, aufsteigend
  const trace=opt.trace?new Map():null;
  const others=new Map();         // key -> {c,ord,sim,off,offQ,pos,q,w,fs,tick,thr,shown} fremde Autos (c = Vorhersage-Zustand wie pc)
  let order=[null],ownOrd=0;          // Reihenfolge der Snapshot-Autos: Eintrag = null (eigenes Auto) oder Eintrag aus others
  let seq=0,ack=-1,valid=false,alive=true,synced=false,shown=false,ballOn=false,ballValid=false,ballShown=false;

  function reset(){
    seq=0;ack=-1;ring.length=0;valid=false;alive=true;synced=false;shown=false;ballOn=false;ballValid=false;ballShown=false;off.set(0,0,0);offQ.identity();offB.set(0,0,0);others.clear();order=[null];ownOrd=0;if(trace)trace.clear();
  }
  /* Tick der fremden Autos und der Paar-Stöße in Host-Reihenfolge (physics.step): updateCar aller Autos, carCar je Paar i<j, dann Ball + carBall */
  const COAST=()=>H.BRAKE*H.COAST_FACTOR;
  /* Die anderen Autos für die Radstrahlen von car (rs4, wie Host: alle lebenden, hier alle gerechneten) in Snapshot-Reihenfolge; Puffer wird wiederverwendet */
  const oth=[];
  function othersFor(car){
    oth.length=0;
    for(const f of order){const o=f===null?pc:f.sim?f.c:null;if(o&&o!==car)oth.push(o);}
    return oth;
  }
  /* Alle Autos in der Reihenfolge des Host-step(): updateCar je Auto (das eigene Auto mit der Eingabe e, schon in pc.input), dann carCar je Paar, dann Ball */
  function stepAll(first){
    for(const f of order){
      if(f===null){ // eigenes Auto
        if(first&&opt.onJump)hook={car:pc,fn:opt.onJump};
        updateCar(pc,DT,ballOn?pb:null,othersFor(pc));
        hook=null;
        pc.input.jumpPressed=false;pc.hitCd-=DT; // wie physics.step()
      }else if(f.sim){updateCar(f.c,DT,ballOn?pb:null,othersFor(f.c));f.c.input.jumpPressed=false;f.c.hitCd-=DT;}
    }
    for(let i=0;i<order.length;i++){
      const a=order[i]?order[i].sim?order[i].c:null:pc;if(!a)continue;
      for(let j=i+1;j<order.length;j++){
        const b=order[j]?order[j].sim?order[j].c:null:pc;if(!b)continue;
        carCar(a,b,true);
      }
    }
    if(ballOn){
      updateBall(DT,pb,true);
      for(let i=0;i<order.length;i++){
        const f=order[i];
        if(f){if(f.sim)carBall(f.c,pb,true);}
        else if(carBall(pc,pb,true)&&first&&opt.onHit)opt.onHit(HIT.p.clone(),HIT.rs);
      }
    }
  }
  /* ein Tick des Vorhersage-Autos mit Eintrag e */
  function run(e,first){
    unpackInput(e.a,pc.input);
    stepAll(first);
    if(first&&trace)trace.set(e.s,{a:e.a.slice(),pos:[pc.pos.x,pc.pos.y,pc.pos.z],q:[pc.q.x,pc.q.y,pc.q.z,pc.q.w],b:ballOn?[pb.pos.x,pb.pos.y,pb.pos.z]:null});
  }
  /* Eine Eingabe pro Tick erzeugen. step=false: nur nummerieren/merken (kein Rechnen, z. B. Countdown oder Vorhersage aus). Rückgabe: der Eintrag */
  function tick(inp,jump,step){
    const e={s:seq++,a:packInput(inp,jump)};
    ring.push(e);if(ring.length>RING)ring.shift();
    if(step&&valid&&alive&&synced)run(e,true);else synced=false;
    return e;
  }
  /* Host-Zustand übernehmen und unbestätigte Eingaben wiederholen. own = decodeOwn(...) aus snapshot.js;
     ball = Ball {pos,vel,q,ang} (Arrays) aus DEMSELBEN Snapshot, play = Spiel läuft und Ball aktiv (Host rechnet den Ball) */
  const _a=new THREE.Quaternion(),_ax=new THREE.Vector3(),_fw=new THREE.Vector3();
  /* fremde Autos aus dem Snapshot übernehmen (cars = w.cars, ownKey = Schlüssel des eigenen Autos, htime = Host-Zeit des Snapshots in s). Rückgabe: nichts, füllt others/order */
  function syncOthers(cars,ownKey,htime,ball){
    const nord=[],seen=new Set();let oo=0;
    const R2=cfg.otherRange*cfg.otherRange;
    cars.forEach((wc,i)=>{
      if(wc.key===ownKey){oo=i;nord.push(null);return;}
      seen.add(wc.key);
      let f=others.get(wc.key);
      if(!f){f={c:makeState(+String(wc.key).split(':')[0]===1?1:0,null,'rene'),off:new THREE.Vector3(),offQ:new THREE.Quaternion(),pos:new THREE.Vector3(),q:new THREE.Quaternion(),w:0,fs:0,t:-1,thr:0,sim:false,shown:false,prevQ:new THREE.Quaternion(),hasPrev:false};others.set(wc.key,f);}
      nord.push(f);
      const c=f.c,P=wc.pos,Q=wc.q;
      /* nah genug? (eigenes Auto oder Ball); nur die werden gerechnet und gezeigt */
      let near=!wc.dead&&((P[0]-pc.pos.x)**2+(P[1]-pc.pos.y)**2+(P[2]-pc.pos.z)**2<R2);
      if(!near&&ballOn&&!wc.dead)near=(P[0]-ball.pos[0])**2+(P[1]-ball.pos[1])**2+(P[2]-ball.pos[2])**2<R2;
      const bp=f.sim&&f.shown?c.pos.clone().add(f.off):null,bq=f.sim&&f.shown?f.offQ.clone().multiply(c.q):null;
      const dtk=htime-f.t;
      c.q.set(Q[0],Q[1],Q[2],Q[3]);
      _fw.set(2*(Q[0]*Q[2]+Q[3]*Q[1]),2*(Q[1]*Q[2]-Q[3]*Q[0]),1-2*(Q[0]*Q[0]+Q[1]*Q[1]));
      const fs=wc.vel[0]*_fw.x+wc.vel[1]*_fw.y+wc.vel[2]*_fw.z;
      /* Drehgeschwindigkeit aus der Änderung seit dem letzten Snapshot (Welt-Achse), Gas aus der Tempoänderung (hält oder beschleunigt = Gas gehalten, rollt aus/bremst = 0) */
      let thr=0;
      if(f.hasPrev&&dtk>0&&dtk<=cfg.otherMaxGap&&!wc.dead){
        const dt=dtk;
        _a.copy(c.q).multiply(_q.copy(f.prevQ).invert());if(_a.w<0){_a.x=-_a.x;_a.y=-_a.y;_a.z=-_a.z;_a.w=-_a.w;}
        const ang=2*Math.acos(Math.min(1,_a.w)),sn=Math.sqrt(Math.max(0,1-_a.w*_a.w));
        if(sn>1e-6)c.ang.copy(_ax.set(_a.x,_a.y,_a.z).multiplyScalar(ang/sn/dt));else c.ang.set(0,0,0);
        const acc=(fs-f.fs)/dt,s=Math.sign(fs)||Math.sign(acc);
        thr=wc.boosting?1:(s*acc>-.5*COAST()?s:0);
      }else{c.ang.set(0,0,0);thr=wc.boosting?1:0;}
      f.prevQ.copy(c.q);f.hasPrev=true;f.fs=fs;c.fs=fs;f.t=htime;
      c.pos.set(P[0],P[1],P[2]);c.vel.set(wc.vel[0],wc.vel[1],wc.vel[2]);
      c.n.set(0,1,0).applyQuaternion(c.q);
      c.onSurf=wc.onSurf;c.boosting=wc.boosting;c.sup=wc.sup;c.boost=wc.boost;c.dead=wc.dead?1:0;
      c.input.steer=wc.steer;c.input.throttle=thr;c.input.boost=!!wc.boosting;c.input.pitch=0;c.input.roll=0;c.input.slide=false;c.input.jumpPressed=false;
      /* Versatz: Darstellung springt nicht */
      f.sim=near;
      if(near&&bp){
        f.off.copy(bp).sub(c.pos);f.offQ.copy(bq).multiply(_q.copy(c.q).invert());
        if(f.offQ.w<0){f.offQ.x=-f.offQ.x;f.offQ.y=-f.offQ.y;f.offQ.z=-f.offQ.z;f.offQ.w=-f.offQ.w;}
        if(!(f.off.length()<=cfg.otherSnapDist)||!(angleOf(f.offQ)<=cfg.snapAngle)){f.off.set(0,0,0);f.offQ.identity();}
      }else{f.off.set(0,0,0);f.offQ.identity();f.shown=false;}
    });
    for(const k of [...others.keys()])if(!seen.has(k))others.delete(k);
    order=nord;ownOrd=oo;
    if(!order.includes(null)){order.push(null);ownOrd=order.length-1;}
  }
  function reconcile(own,ball,play,cars,ownKey,htime){
    if(!own)return;
    if(own.ack>ack)ack=own.ack;
    while(ring.length&&ring[0].s<=ack)ring.shift();
    if(own.dead){alive=false;synced=false;shown=false;return;}
    /* Position/Drehung, die der Spieler gerade sieht (vor der Korrektur) */
    let bp=null,bq=null;
    if(valid&&alive&&synced&&shown){bp=pc.pos.clone().add(off);bq=offQ.clone().multiply(pc.q);}
    let bb=null;
    if(ballValid&&ballOn&&ballShown)bb=pb.pos.clone().add(offB);
    const wasAlive=alive;
    ballOn=!!(cfg.ball&&play&&ball);
    if(ballOn){pb.pos.set(ball.pos[0],ball.pos[1],ball.pos[2]);pb.vel.set(ball.vel[0],ball.vel[1],ball.vel[2]);pb.angVel.set(ball.ang[0],ball.ang[1],ball.ang[2]);pb.q.set(ball.q[0],ball.q[1],ball.q[2],ball.q[3]);}
    if(!applyOwn(pc,own)){valid=false;synced=false;ballValid=false;return;} // passt nicht zu dieser physics.js
    pc.dead=0;
    if(cfg.others&&cars&&ownKey!=null)syncOthers(cars,ownKey,+htime||0,ball||{pos:[0,0,0]});else{others.clear();order=[null];ownOrd=0;}
    if(ring.length<=cfg.maxPending)for(const e of ring)run(e,false);
    valid=true;alive=true;synced=ring.length<=cfg.maxPending;
    /* Versatz so setzen, dass die Darstellung nicht springt; zu groß = sofort an den Host-Stand */
    if(bp&&wasAlive){
      off.copy(bp).sub(pc.pos);offQ.copy(bq).multiply(_q.copy(pc.q).invert());
      if(offQ.w<0){offQ.x=-offQ.x;offQ.y=-offQ.y;offQ.z=-offQ.z;offQ.w=-offQ.w;}
      if(!(off.length()<=cfg.snapDist)||!(angleOf(offQ)<=cfg.snapAngle)){off.set(0,0,0);offQ.identity();}
    }else{off.set(0,0,0);offQ.identity();}
    /* Ball: gleicher Versatz-Trick; Sprünge (Tor, Anstoß, Treffer anderer Autos) größer als ballSnapDist werden sofort gesetzt */
    ballValid=ballOn&&valid;
    if(bb&&ballValid){offB.copy(bb).sub(pb.pos);if(!(offB.length()<=cfg.ballSnapDist))offB.set(0,0,0);}else{offB.set(0,0,0);ballShown=false;}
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
  /* Darstellung der fremden Autos: Versätze abbauen; je Auto {pos,q,w}. w = Gewicht der Vorhersage (1 nah am eigenen Auto, 0 weiter weg als otherRange; 0 auch ohne Vorhersage) */
  function visualOthers(dt){
    const on_=predicting();
    for(const [k,f] of others){
      f.w=0;if(!on_||!f.sim||f.c.dead>0)continue;
      const err=f.off.length(),ang=angleOf(f.offQ);
      if(err>1e-5||ang>1e-3){
        const tau=err>cfg.otherSmoothDist||ang>cfg.smoothAngle?cfg.otherFastTime:cfg.otherSmoothTime;
        const kk=1-Math.exp(-Math.max(0,dt)/tau);
        f.off.multiplyScalar(1-kk);f.offQ.slerp(IDENT,kk);
      }else{f.off.set(0,0,0);f.offQ.identity();}
      f.pos.copy(f.c.pos).add(f.off);f.q.copy(f.offQ).multiply(f.c.q).normalize();
      const d=f.pos.distanceTo(pc.pos),r1=cfg.otherRange*.6;
      f.w=d<=r1?1:Math.max(0,1-(d-r1)/(cfg.otherRange-r1));
      f.shown=true;
    }
    return others;
  }
  /* Darstellung des Balls: Versatz abbauen, pb + Versatz in out.pos schreiben; Geschwindigkeit/Drehung kommen unverändert aus pb (out.vel, out.angVel, out.q) */
  function visualBall(dt,out){
    const err=offB.length();
    if(err>1e-5){
      const tau=err>cfg.ballSmoothDist?cfg.ballFastTime:cfg.ballSmoothTime;
      offB.multiplyScalar(Math.exp(-Math.max(0,dt)/tau));
    }else offB.set(0,0,0);
    ballShown=true;
    out.pos.copy(pb.pos).add(offB);out.vel.copy(pb.vel);out.angVel.copy(pb.angVel);out.q.copy(pb.q);
    return out;
  }
  /* Vorhersage wird gezeigt? (sonst zeigt das Auto den interpolierten Host-Stand) */
  const predicting=()=>valid&&alive&&synced&&ring.length<=cfg.maxPending;
  /* Eingaben, die der Host noch nicht bestätigt hat (die letzten n), aufsteigend */
  /* Ball wird vorhergesagt gezeigt? (nur zusammen mit dem Auto und solange der Host den Ball rechnet) */
  const ballPredicting=()=>ballOn&&ballValid&&predicting();
  const unacked=n=>ring.length>n?ring.slice(ring.length-n):ring.slice();
  return{
    reset,tick,reconcile,visual,visualBall,visualOthers,predicting,ballPredicting,unacked,
    hide(){shown=false;for(const f of others.values())f.shown=false;},
    pc,pb,off,offQ,offB,trace,others,
    get seq(){return seq;},get ack(){return ack;},get pending(){return ring.length;},
    get valid(){return valid;},get alive(){return alive;}
  };
}
