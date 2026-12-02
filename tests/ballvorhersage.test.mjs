/* Test der Ball-Vorhersage im Client ohne Browser: node tests/ballvorhersage.test.mjs
   Host (echte Physik) und Client (eigene Objekte, echte Vorhersage) laufen im selben Prozess, verbunden über Speicher-Links mit simulierter Latenz.
   Geprüft: (0) updateBall/carBall "still" ändern weder G noch Zähler und melden keine Ereignisse, Standardaufruf unverändert,
   (a) vorhergesagter Ball = Host-Ball desselben Ticks, solange nur das eigene Auto ihn berührt, (b) das gezeigte Auto fährt nie sichtbar in den gezeigten Ball,
   (c) der Host bleibt maßgeblich (Client-Ball landet beim Host-Ball), Treffer-Ton einmal und sofort. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {G} from '../js/state.js';
import {cars,setupCars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {kickoffPlace,place,updateBall,carBall,HIT} from '../js/physics.js';
import {CAR_HB,R,DT} from '../js/config/constants.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {BALL_RA} from '../js/config/constants.js';
import {NET} from '../js/config/net.js';
import {createHost} from '../js/net/host.js';
import {createClient} from '../js/net/client.js';
import {carKey} from '../js/net/slots.js';

initPadData(()=>({position:V()}));
/* Anstoß-Plätze würfeln mit Math.random: fester Zufall, damit der Test jedes Mal dasselbe rechnet (PRED_SEED=n für andere Läufe) */
{let sd=Number(process.env.PRED_SEED||7)>>>0;Math.random=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;};}
assert.equal(NET.prediction,true,'Vorhersage ist standardmäßig an');

/* ---- Zeit und Leitung mit Latenz/Jitter/Verlust (geordnet wie eine zuverlässige WebRTC-Verbindung, Verlust nur wenn eingeschaltet) ---- */
let T=500;const now=()=>T;
let seedR=12345;const rnd=()=>{seedR=(seedR*1664525+1013904223)>>>0;return seedR/4294967296;};
const net={lat:.04,jit:.01,loss:0};
const wire=[];let ctr=0;
function pump(){
  for(;;){
    let bi=-1;
    for(let i=0;i<wire.length;i++)if(wire[i].at<=T+1e-9&&(bi<0||wire[i].at<wire[bi].at||(wire[i].at===wire[bi].at&&wire[i].n<wire[bi].n)))bi=i;
    if(bi<0)return;
    const [w]=wire.splice(bi,1);w.fn();
  }
}
function linkPair(){
  const mk=()=>({closed:false,buf:[],dataFn:null,closeFn:null,other:null,last:0,tap:null,
    send(o){
      if(this.closed)return false;
      if(net.loss>0&&o.type!=='hello'&&rnd()<net.loss)return true;
      const m=JSON.parse(JSON.stringify(o));
      const at=Math.max(this.last,T+net.lat+rnd()*net.jit);this.last=at;
      wire.push({at,n:ctr++,fn:()=>this.other.recv(m)});return true;
    },
    recv(m){if(this.closed)return;if(this.tap)this.tap(m);if(this.dataFn)this.dataFn(m);else this.buf.push(m);},
    close(){if(this.closed)return;this.closed=true;wire.push({at:T,n:ctr++,fn:()=>this.other.remoteClosed()});},
    remoteClosed(){if(this.closed)return;this.closed=true;if(this.closeFn)this.closeFn('close');},
    onData(fn){this.dataFn=fn;while(this.buf.length)fn(this.buf.shift());},
    onClose(fn){this.closeFn=fn;},isOpen(){return!this.closed}});
  const a=mk(),b=mk();a.other=b;b.other=a;return[a,b];
}

/* ---- Szenario: 1v1, Host + 1 Client, Ball aus, Host-Auto weggeparkt ---- */
const hostGame={
  startMatch(slots,pid,cfg){
    G.matchLen=cfg.matchLen;G.diff=cfg.diff;G.slots=slots;setupCars(slots,pid,null);
    G.score=[0,0];G.timeLeft=cfg.matchLen;G.overtime=false;G.respawns=[0,0];G.lastBy=[null,null];
    ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=false;kickoffPlace(cars);G.kickoff=true;for(const p of pads)p.t=0;
    G.state='play';
  },
  abortMatch(){G.state='menu';},reskinCar(){},dropCar(){}
};
async function setup({lat=.04,jit=.01,loss=0}={}){
  wire.length=0;T+=1000;net.lat=lat;net.jit=jit;net.loss=0;
  const applied=[];
  const host=createHost({tickEvery:0,profile:{name:'Host',driver:'rene',skin:'standard'},code:'ABCDE',now,game:hostGame,ui:{},random:()=>.25,onApply:(pid,ack,a)=>applied.push([pid,ack,a.slice()])});
  const state={G:{state:'menu',score:[0,0],camSnap:false,timeLeft:0,overtime:false,cdT:0,goalT:0,timeScale:1,ballActive:false,kickoff:false},cars:[],
    ball:{pos:V(),vel:V(),angVel:V(),q:new THREE.Quaternion(),mesh:null},pads:pads.map(()=>({t:0}))};
  const log={events:[]};
  const [cl,hl]=linkPair();host.addLink(hl);
  const api=createClient({link:cl,profile:{name:'Anna',driver:'rene',skin:'standard'},now,state,tickEvery:0,predictTrace:true,
    emit:(n,...a)=>log.events.push([n,...a]),
    game:{startMatch(slots,pid){state.cars.length=0;for(const s of slots)if(s.kind!=='empty')state.cars.push(Object.assign(makeState(s.team,null,s.driver),{idx:s.idx,pid:s.kind==='human'?s.pid:null,isBot:s.kind==='bot',name:s.name,skin:s.skin}));state.G.state='countdown';},
      endMatch(){},abortMatch(){},reskinCar(){},dropCar(){}},ui:{},onClosed(){}});
  for(let i=0;i<20&&!api.pid;i++){T+=.02;pump();}
  await api.ready;
  host.source.setConfig({mode:'1v1',fill:[false,false],matchLen:120});
  for(let i=0;i<10;i++){T+=.02;pump();}
  assert.ok(host.source.start(),'Start');
  for(let i=0;i<20;i++){T+=.02;pump();}
  net.loss=loss;
  const hA=cars.find(c=>c.pid===api.pid),hH=cars.find(c=>c.pid==='host');
  place(hH,-90,100,0);                       // Host-Auto in die Ecke parken (keine Auto-Kollision)
  const me=state.cars.find(c=>c.pid===api.pid);
  const S={host,api,state,log,me,hA,hH,applied,cl,hl,maxErr:0,errs:[]};
  /* Vorhersage-Fehler: bei jedem Snapshot mit ack die damals (zum ersten Mal) vorhergesagte Position mit dem Host-Stand desselben Ticks vergleichen */
  cl.tap=m=>{
    if(m.type!=='snap'||!m.x||!api.pred.trace)return;
    const ack=m.x[0],tr=api.pred.trace.get(ack);if(!tr)return;
    const e=Math.hypot(tr.pos[0]-m.x[2],tr.pos[1]-m.x[3],tr.pos[2]-m.x[4]);
    S.errs.push({t:T,e,ack});
  };
  return S;
}
/* ein Bildschirm-Frame (60 FPS): Client (Eingabe, Ticks, Senden), Leitung, Host (Physik, Snapshot), Leitung */
function frame(S,before){
  T+=1/60;if(before)before();
  S.api.frame();pump();
  S.host.simulate(1/60);S.host.frame(1/60);pump();
}
function run(S,sec,before){const n=Math.round(sec*60);for(let i=0;i<n;i++)frame(S,before?()=>before(i):null);}
const maxAfter=(S,t0)=>S.errs.filter(x=>x.t>=t0).reduce((m,x)=>Math.max(m,x.e),0);
const jumpsBy=new Map();on('jump',c=>jumpsBy.set(c,(jumpsBy.get(c)||0)+1));
const jc=c=>jumpsBy.get(c)||0;
const ok=(m)=>console.log('  '+m);


/* ===== 0. Physik: "still" und frei wählbarer Ball ===== */
{
  console.log('0. Physik still/Ball-Parameter');
  const mkBall=()=>({pos:V(0,30,0),vel:V(3,5,-90),angVel:V(1,2,3),q:new THREE.Quaternion()});
  const a=mkBall(),b=mkBall();
  ball.pos.copy(a.pos);ball.vel.copy(a.vel);ball.angVel.copy(a.angVel);ball.q.copy(a.q);
  for(let i=0;i<400;i++){updateBall(DT);updateBall(DT,b,true);}
  assert.deepEqual(ball.pos.toArray(),b.pos.toArray(),'updateBall mit eigenem Ball = globaler Ball (bitgleich)');
  assert.deepEqual(ball.q.toArray(),b.q.toArray());
  let goals=0;on('ballInGoal',()=>goals++);
  const g=mkBall();g.pos.set(0,10,200);updateBall(DT,g,true);assert.equal(goals,0,'still: kein ballInGoal');
  g.pos.set(0,10,200);updateBall(DT,g,false);assert.equal(goals,1,'normal: ballInGoal');
  const car=makeState(0,null,'rene');place(car,0,0,0);car.hitCd=0;car.xCd=0;car.touches=0;
  const bb=mkBall();bb.pos.set(0,car.pos.y+.2,CAR_HB.offF+CAR_HB.L/2+R-.05);bb.vel.set(0,0,-30);
  G.kickoff=true;G.lastBy=[null,null];let hits=0;on('hit',()=>hits++);
  const r=carBall(car,bb,true);
  assert.equal(r,true,'still: Treffer wird gemeldet (Rückgabe)');
  assert.equal(hits,0,'still: kein hit-Ereignis');assert.equal(car.touches,0,'still: touches unverändert');assert.equal(G.kickoff,true,'still: G.kickoff unverändert');
  assert.deepEqual(G.lastBy,[null,null],'still: lastBy unverändert');assert.ok(HIT.rs>0&&HIT.p.length()>0,'HIT gefüllt');assert.ok(car.hitCd>0,'hitCd läuft wie auf dem Host');
  assert.ok(bb.vel.z>-30,'Ball wurde gestoßen');
  ok('still: keine Ereignisse, kein G, kein touches; Standardaufruf bitgleich');
}

/* Abstand Ballmittelpunkt zur Auto-Hitbox (Octane-Box) */
const boxDist=(carP,carQ,bp)=>{
  const l=bp.clone().sub(carP).applyQuaternion(carQ.clone().invert());l.y-=CAR_HB.offU;l.z-=CAR_HB.offF;
  const c=new THREE.Vector3(Math.max(-CAR_HB.W/2,Math.min(CAR_HB.W/2,l.x)),Math.max(-CAR_HB.H/2,Math.min(CAR_HB.H/2,l.y)),Math.max(-CAR_HB.L/2,Math.min(CAR_HB.L/2,l.z)));
  return l.distanceTo(c);
};
/* Frame für Frame fahren und den kleinsten gezeigten Abstand Auto/Ball messen */
function fahre(S,sec,drive){
  let min=1e9;
  for(let i=0;i<Math.round(sec*60);i++){frame(S,()=>drive(i));
    if(S.state.G.ballActive){const d=boxDist(S.me.pos,S.me.q,S.state.ball.pos);if(d<min)min=d;}}
  return min;
}
const aufbau=async cfg=>{
  const S=await setup(cfg);
  place(S.hA,0,-45,0);ball.pos.set(0,BALL_RA,-8);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;G.kickoff=true;
  run(S,.6);
  return S;
};

for(const [name,cfg] of [['80 ms Ping',{lat:.04,jit:.01}],['200 ms Ping',{lat:.1,jit:.02}]]){
  console.log('Szenario '+name+': Auto fährt in den ruhenden Ball');
  const res={};
  for(const bp of [false,true]){
    NET.predict.ball=bp;
    const S=await aufbau(cfg);
    const berr=[];S.cl.tap=m=>{
      if(m.type!=='snap'||!m.x||!m.b)return;
      const tr=S.api.pred.trace.get(m.x[0]);if(!tr||!tr.b)return;
      berr.push(Math.hypot(tr.b[0]-m.b[0],tr.b[1]-m.b[1],tr.b[2]-m.b[2]));
    };
    const ev0=S.log.events.filter(e=>e[0]==='hit').length,t0=S.hA.touches;
    const min=fahre(S,2.4,()=>{S.me.input.throttle=1;S.me.input.boost=true;});
    const hitEv=S.log.events.filter(e=>e[0]==='hit').length-ev0;
    run(S,4,()=>{S.me.input.throttle=0;S.me.input.boost=false;});
    if(process.env.DBG)console.log('DBG',bp,ball.vel.length(),ball.pos.toArray().map(x=>x.toFixed(2)),S.state.ball.pos.toArray().map(x=>x.toFixed(2)),S.state.ball.vel.length(),S.api.pred.ballPredicting(),S.api.pred.offB.length());
    res[bp]={lagTol:ball.vel.length()*(2*cfg.lat+cfg.jit+.03)+.05,min,berr,hitEv,hostTouches:S.hA.touches-t0,endErr:S.state.ball.pos.distanceTo(ball.pos),moved:Math.abs(ball.pos.z+8)};
    S.host.close();pump();
  }
  const o=res[false],n=res[true];
  const big=n.berr.slice().sort((a,b)=>a-b);
  ok('Abstand Auto-Hitbox/Ball (Soll >= R='+R.toFixed(2)+'): ohne Ballvorhersage min '+o.min.toFixed(2)+', mit '+n.min.toFixed(2));
  ok('Ball-Abweichung Vorhersage vs. Host (gleicher Tick, '+big.length+' Messpunkte): Median '+big[big.length>>1].toFixed(4)+', max '+big[big.length-1].toFixed(4));
  ok('hit-Ereignisse beim Client: ohne '+o.hitEv+', mit '+n.hitEv+' (Host-Treffer '+n.hostTouches+'); Ball-Endabweichung zum Host '+n.endErr.toFixed(4)+' (Toleranz aus Laufzeit '+n.lagTol.toFixed(3)+'); Ball bewegt '+n.moved.toFixed(1));
  assert.ok(n.moved>10,'Host-Ball wurde wirklich getroffen');
  assert.ok(o.min<R-1,'ohne Ballvorhersage fährt das Auto sichtbar in den Ball: '+o.min.toFixed(2));
  assert.ok(n.min>R-.5,'(b) kein Hineinfahren: min Abstand '+n.min.toFixed(3));
  assert.ok(big.length>20,'genug Messpunkte');
  assert.ok(big[big.length-1]<.5,'(a) vorhergesagter Ball = Host-Ball des gleichen Ticks: max '+big[big.length-1]);
  assert.ok(big[big.length>>1]<.02,'(a) Median');
  assert.equal(n.hitEv,1,'Treffer-Ereignis genau einmal (sofort aus der Vorhersage, Host-Ereignis unterdrückt)');
  assert.ok(n.endErr<=n.lagTol,'(c) Client-Ball liegt beim Host-Ball (Rest = Laufzeit x Ballgeschwindigkeit, '+n.endErr.toFixed(3)+' <= '+n.lagTol.toFixed(3)+')');
}

/* ===== Treffer-Ton kommt vor dem Host-Treffer ===== */
{
  console.log('Treffer-Ton');
  NET.predict.ball=true;
  const S=await aufbau({lat:.06,jit:.01});
  let hostF=-1,clientF=-1;const ev0=S.log.events.filter(e=>e[0]==='hit').length,t0=S.hA.touches;
  for(let f=0;f<240;f++){frame(S,()=>{S.me.input.throttle=1;S.me.input.boost=true;});
    if(clientF<0&&S.log.events.filter(e=>e[0]==='hit').length>ev0)clientF=f;
    if(hostF<0&&S.hA.touches>t0)hostF=f;}
  ok('Treffer-Ton im Client in Frame '+clientF+', Host-Treffer in Frame '+hostF+' (Differenz '+((hostF-clientF)*1000/60).toFixed(0)+' ms)');
  assert.ok(clientF>=0&&hostF>clientF+3,'Ton kommt vor dem Host-Treffer');
  S.host.close();pump();
}

/* ===== Reset und Spielende des Balls ===== */
{
  console.log('Reset');
  NET.predict.ball=true;
  const S=await setup({lat:.04,jit:.01});
  ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;
  run(S,.6);
  assert.equal(S.api.pred.ballPredicting(),true,'Ball wird vorhergesagt');
  ball.pos.set(40,BALL_RA,-60);ball.vel.set(0,0,0);
  let fr=0,d=99;for(;fr<30;fr++){frame(S);d=S.state.ball.pos.distanceTo(ball.pos);if(d<.3)break;}
  ok('Ball-Reset: nach '+fr+' Frames ('+(fr*1000/60).toFixed(0)+' ms) nur noch '+d.toFixed(3)+' Abstand');
  assert.ok(d<.3&&fr<=15,'Reset sofort übernommen');
  G.ballActive=false;run(S,.4);
  assert.equal(S.api.pred.ballPredicting(),false,'Ball inaktiv: keine Ballvorhersage (interpoliert)');
  S.host.close();pump();
}
NET.predict.ball=true;
console.log('ballvorhersage.test.mjs: alles ok');
