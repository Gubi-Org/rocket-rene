/* Vorhersage fremder Autos (Auto-Auto-Stoß sofort da) und kleine Korrekturen mit dem Fahrmodell rs4: node tests/vorhersage-autos.test.mjs
   Aufbau wie prediction.test.mjs: Host (echte Physik) und Client (eigene Objekte, echte Vorhersage), Speicher-Links mit Latenz und Jitter.
   Gemessen wird der Sprung beim Snapshot: Abstand der zuvor gezeigten Position zum neu gerechneten Stand (= Korrektur, die der Spieler als Ruck sieht). */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {G} from '../js/state.js';
import {cars,setupCars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {kickoffPlace,place} from '../js/physics.js';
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
import {H} from '../js/config/handling.js';
H.MODEL='rs4';

/* Sprung des eigenen Autos bei jedem reconcile mitschreiben (nur gültige Vorhersage, nach dem Einschwingen) */
function messeSprung(S,sink){
  const orig=S.api.pred.reconcile,t0=T;
  S.api.pred.reconcile=function(...a){
    const pr=S.api.pred,vorher=pr.valid&&pr.alive,bp=pr.pc.pos.clone().add(pr.off);
    const r=orig.apply(this,a);
    if(vorher&&pr.valid&&T>t0+.5){const d=bp.distanceTo(pr.pc.pos);assert.ok(Number.isFinite(d),'Korrektur ist eine Zahl (kein NaN)');sink.push(d);}
    return r;
  };
}
const quant=(a,p)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(s.length*p))]:0;};
const fix=x=>+x.toFixed(3);

/* ===== 1. Rempler: Client fährt in ein stehendes fremdes Auto ===== */
async function rempler(others,lat){
  NET.predict.others=others;
  const S=await setup({lat,jit:.01});run(S,.4);
  place(S.hA,0,-45,0);place(S.hH,0,-10,0);run(S,.5);
  const fremd=S.state.cars.find(c=>c.pid==='host'),z0=S.hH.pos.z,zc0=fremd.pos.z,sp=[];
  messeSprung(S,sp);
  let fHost=-1,fClient=-1,bk=0,pz=S.me.pos.z;
  run(S,3,i=>{S.me.input.throttle=1;S.me.input.boost=true;
    if(fHost<0&&Math.abs(S.hH.pos.z-z0)>.3)fHost=i;
    if(fClient<0&&Math.abs(fremd.pos.z-zc0)>.3)fClient=i;
    if(S.me.pos.z<pz-.01&&S.me.vel.z>3)bk++;pz=S.me.pos.z;});
  S.host.close();pump();NET.predict.others=true;
  return {fHost,fClient,max:Math.max(0,...sp),bk};
}
console.log('1. Rempler gegen stehendes Auto (Frame, in dem das fremde Auto in der Darstellung losrutscht; Host-Frame zum Vergleich)');
for(const lat of [.04,.08]){
  const aus=await rempler(false,lat),an=await rempler(true,lat);
  ok('Ping '+lat*2000+' ms: ohne Vorhersage Client-Frame '+aus.fClient+' (Host '+aus.fHost+'), Ruck max '+fix(aus.max)+', Rückwärtsschritte '+aus.bk+'; mit: Client-Frame '+an.fClient+' (Host '+an.fHost+'), Ruck max '+fix(an.max)+', Rückwärtsschritte '+an.bk);
  assert.ok(aus.fClient>=aus.fHost,'ohne Vorhersage kommt der Stoß erst nach dem Host');
  assert.ok(an.fClient>=0&&an.fClient<=an.fHost-2,'mit Vorhersage ist der Zusammenstoß vor dem Host-Stoß da ('+an.fClient+' vs '+an.fHost+')');
  assert.ok(an.max<.2,'kein Ruck beim Rempler ('+an.max+')');
  assert.equal(an.bk,0,'kein Zurückspringen');
}

/* ===== 2. Frontal und seitlich gegen ein fahrendes Auto ===== */
async function begegnung(others,seit){
  NET.predict.others=others;
  const S=await setup({lat:.05,jit:.01});run(S,.4);
  place(S.hA,0,-60,0);if(seit)place(S.hH,-36,-24,Math.PI/2);else place(S.hH,0,10,Math.PI);
  run(S,.4);
  const sp=[];messeSprung(S,sp);let bk=0,pz=S.me.pos.z,minD=99;
  run(S,3,i=>{S.me.input.throttle=1;S.me.input.boost=true;S.hH.input.throttle=1;S.hH.input.boost=i<60;
    minD=Math.min(minD,S.hA.pos.distanceTo(S.hH.pos));
    if(S.me.pos.z<pz-.01&&S.me.vel.z>3)bk++;pz=S.me.pos.z;});
  S.host.close();pump();NET.predict.others=true;
  return {max:Math.max(0,...sp),bk,minD};
}
console.log('2. Begegnungen mit fahrendem Auto');
for(const seit of [false,true]){
  const aus=await begegnung(false,seit),an=await begegnung(true,seit);
  assert.ok(aus.minD<4.5&&an.minD<4.5,'es kommt zum Zusammenstoß');
  ok((seit?'seitlich':'frontal')+': Ruck max '+fix(aus.max)+' ohne, '+fix(an.max)+' mit Vorhersage; Rückwärtsschritte '+aus.bk+' / '+an.bk);
  assert.ok(an.max<aus.max*.5,'Vorhersage halbiert den Ruck mindestens');
  assert.ok(an.max<3.5,'Ruck bleibt klein');
  assert.equal(an.bk,0);
}

/* ===== 3. Korrekturen beim Fahren mit rs4 (kein fremdes Auto im Weg), auch mit Jitter und Verlust ===== */
const fahrten={
  gerade:S=>{S.me.input.throttle=1;S.me.input.boost=true;},
  kurve:(S,i)=>{S.me.input.throttle=1;S.me.input.steer=i<90?.7:-.4;S.me.input.slide=i>120&&i<150;S.me.input.boost=i>60;},
  zickzack:(S,i)=>{S.me.input.throttle=1;S.me.input.steer=Math.sin(i/12);S.me.input.boost=i%200<100;},
  sprung:(S,i)=>{S.me.input.throttle=1;S.me.input.jumpHeld=i%240<20;S.me.input.jumpPressed=S.me.input.jumpPressed||i%240===0||i%240===30;S.me.input.pitch=i%240>30?-1:0;S.me.input.steer=i%240>40?.5:0;}
};
console.log('3. Korrekturen beim Fahren (rs4)');
for(const [name,drive] of Object.entries(fahrten))for(const [lat,loss] of [[.04,0],[.08,.02]]){
  const S=await setup({lat,jit:.015,loss});run(S,.5);
  const sp=[];messeSprung(S,sp);let bk=0,pp=null,pv=null;
  run(S,4,i=>{drive(S,i);
    if(pp&&pv.length()>5&&S.me.pos.clone().sub(pp).dot(pv.clone().normalize())<-.02)bk++;pp=S.me.pos.clone();pv=S.me.vel.clone();});
  S.host.close();pump();
  const mx=Math.max(0,...sp);
  ok(name+', Ping '+lat*2000+' ms, Verlust '+loss*100+' %: Ruck max '+fix(mx)+', 95 % '+fix(quant(sp,.95))+', Rückwärtsschritte '+bk);
  assert.ok(sp.length>50,'genug Messpunkte');
  assert.ok(mx<(loss?3:.2),name+': Korrekturen klein ('+mx+')');
  assert.ok(quant(sp,.95)<(loss?.6:.05),name+': 95 % klein');
  if(name!=='sprung')assert.equal(bk,0,name+': Darstellung springt nie rückwärts'); // beim Springen/Flip dreht die Fahrtrichtung, der Schritt-Vergleich taugt dort nicht
}

/* ===== 4. Gefecht: beide Autos fahren wild, Ball aktiv, Jitter und Verlust ===== */
async function gefecht(others,seed){
  NET.predict.others=others;let sd=seed;const rr=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;};
  const S=await setup({lat:.06,jit:.02,loss:.02});run(S,.4);
  G.ballActive=true;ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);place(S.hA,0,-30,0);place(S.hH,0,30,Math.PI);
  const sp=[];run(S,.5);messeSprung(S,sp);
  let a1=0,a2=0,bk=0,pp=null,pv=null;
  run(S,20,i=>{
    if(i%40===0){a1=(rr()-.5)*1.6;a2=(rr()-.5)*1.6;}
    S.me.input.throttle=1;S.me.input.boost=true;S.me.input.steer=a1;S.hH.input.throttle=1;S.hH.input.boost=true;S.hH.input.steer=a2;
    if(pp&&pv.length()>5&&S.me.pos.clone().sub(pp).dot(pv.clone().normalize())<-.02)bk++;pp=S.me.pos.clone();pv=S.me.vel.clone();});
  for(const f of S.api.pred.others.values())assert.ok(Number.isFinite(f.c.pos.x+f.c.vel.x+f.c.q.w+f.c.ang.x+f.c.yawW),'fremdes Auto ohne NaN');
  assert.ok(Number.isFinite(S.me.pos.x+S.me.pos.z),'eigenes Auto ohne NaN');
  S.host.close();pump();NET.predict.others=true;G.ballActive=false;
  return {max:Math.max(0,...sp),p99:quant(sp,.99),bk,n:sp.length};
}
console.log('4. Gefecht');
for(const seed of [1,2,3]){
  const r=await gefecht(true,seed);
  ok('Zufall '+seed+': '+r.n+' Snapshots, Ruck max '+fix(r.max)+', 99 % '+fix(r.p99)+', Rückwärtsschritte '+r.bk);
  assert.ok(r.n>300);assert.ok(r.max<1.2,'Gefecht: Korrekturen klein ('+r.max+')');assert.ok(r.p99<.5);assert.equal(r.bk,0);
}

/* ===== 5. Schalter: others=false hält die fremden Autos aus der Vorhersage ===== */
{
  NET.predict.others=false;
  const S=await setup({lat:.04,jit:.01});run(S,.5);
  assert.equal(S.api.pred.others.size,0,'ohne Schalter keine fremden Autos in der Vorhersage');
  S.host.close();pump();NET.predict.others=true;
  const S2=await setup({lat:.04,jit:.01});run(S2,.5);
  assert.equal(S2.api.pred.others.size,1,'mit Schalter ein fremdes Auto');
  S2.host.close();pump();
}
console.log('vorhersage-autos.test.mjs: alles ok');
