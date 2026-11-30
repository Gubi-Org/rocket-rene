/* Test der Client-Vorhersage ohne Browser: node tests/prediction.test.mjs
   Host (echte Physik) und Client (eigene Objekte, echte Vorhersage) laufen im selben Prozess, verbunden über Speicher-Links mit simulierter Latenz,
   Jitter und Paketverlust. Gemessen wird: reagiert das Auto sofort, wie weit liegt die Vorhersage vom Host-Ergebnis (gleiche Tick-Nummer),
   folgt der Client nach einer erzwungenen Abweichung, gehen Sprünge verloren, werden Eingaben in Reihenfolge verarbeitet. */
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

/* ===== 1. Sofortige Reaktion (keine Verzögerung durch Ping/Interpolation) ===== */
{
  console.log('1. Reaktion');
  const S=await setup({lat:.06,jit:.01});   // ca. 120-140 ms Ping
  run(S,.6);                                // einschwingen: Snapshots, ack
  assert.equal(S.me.vel.length()<.05,true,'steht');
  assert.equal(S.api.pred.predicting(),true,'Vorhersage aktiv');
  /* Gas: schon im selben Frame bewegt sich das eigene Auto, der Host sieht es erst nach der Laufzeit */
  S.me.input.throttle=1;
  frame(S);
  const v1=S.me.vel.length();
  assert.ok(v1>.5,'eigenes Auto beschleunigt im selben Frame (v='+v1.toFixed(2)+')');
  assert.ok(S.hA.vel.length()<v1*.5,'Host-Auto ist noch nicht soweit (Latenz)');
  /* Lenken: Drehung im selben Frame */
  run(S,.5,()=>{S.me.input.throttle=1;});
  const q0=S.me.q.clone();S.me.input.steer=1;frame(S);
  assert.ok(S.me.q.angleTo(q0)>.001,'Lenken wirkt im selben Frame ('+(S.me.q.angleTo(q0)*180/Math.PI).toFixed(3)+'°)');
  S.me.input.steer=0;S.me.input.throttle=0;run(S,2.5);
  /* Sprung: Ton (jump-Ereignis) und Abheben im selben Frame, ohne dass der Host-Sprung doppelt gemeldet wird */
  const ev0=S.log.events.filter(e=>e[0]==='jump').length,h0=jc(S.hA);
  S.me.input.jumpPressed=true;frame(S);
  assert.equal(S.log.events.filter(e=>e[0]==='jump').length,ev0+1,'Sprung-Ereignis sofort');
  assert.equal(S.me.input.jumpPressed,false);
  assert.equal(jc(S.hA),h0,'Host hat den Sprung noch nicht gerechnet');
  frame(S);frame(S);
  assert.ok(S.me.pos.y>.3+S.hA.pos.y||!S.me.onSurf,'Client ist schon abgehoben');
  run(S,.5);
  assert.equal(jc(S.hA),h0+1,'Host rechnet den Sprung dann auch (einmal)');
  assert.equal(S.log.events.filter(e=>e[0]==='jump').length,ev0+1,'Host-Ereignis für den eigenen Sprung wird nicht doppelt gespielt');
  S.host.close();pump();
}

/* ===== 2. Genauigkeit: gleiche Tick-Nummer, Vorhersage gegen Host (geradeaus, Kurve, Sprung/Flip) ===== */
const results={},medians={},p95={};
async function genauigkeit(name,cfg,sec,drive){
  const S=await setup(cfg);
  run(S,.5);
  const t0=T;
  run(S,sec,i=>drive(S,i));
  const mx=maxAfter(S,t0+.3),n=S.errs.filter(x=>x.t>=t0+.3).length;
  const sorted=S.errs.filter(x=>x.t>=t0+.3).map(x=>x.e).sort((a,b)=>a-b);medians[name]=sorted[Math.floor(sorted.length/2)];p95[name]=sorted[Math.floor(sorted.length*.95)];
  results[name]=mx;if(process.env.DBG){const ap=S.applied.filter(x=>x[0]===S.api.pid);let rep=0,l=-1;for(const x of ap){if(x[1]===l)rep++;l=x[1];}console.log('   DBG',name,'ticks',ap.length,'repeats',rep,'errs',S.errs.filter(x=>x.t>=t0+.3).map(x=>x.e.toFixed(2)).join(' ').slice(0,300));}
  assert.ok(n>20,name+': genug Messpunkte ('+n+')');
  /* auch die angezeigte Position darf nie weit vom Host wegliegen: Host-Position vs. eigene Darstellung zum selben Tick wird über err gemessen */
  S.host.close();pump();
  return S;
}
{
  console.log('2. Genauigkeit (max. Abweichung der Vorhersage vom Host-Ergebnis desselben Ticks, in Spiel-Einheiten)');
  await genauigkeit('geradeaus',{lat:.04,jit:.01},2,(S)=>{S.me.input.throttle=1;S.me.input.boost=true;});
  ok('geradeaus mit Boost, 80 ms Ping: max '+results.geradeaus.toFixed(4)+', 95 %: '+p95.geradeaus.toFixed(4));
  assert.ok(p95.geradeaus<.05,'meist exakt');
  assert.ok(results.geradeaus<.5,'geradeaus: '+results.geradeaus);
  await genauigkeit('kurve',{lat:.04,jit:.01},3,(S,i)=>{S.me.input.throttle=1;S.me.input.steer=i<90?.7:-.4;S.me.input.slide=i>120&&i<150;S.me.input.boost=i>60;});
  ok('Kurve + Powerslide, 80 ms Ping: max '+results.kurve.toFixed(4)+', 95 %: '+p95.kurve.toFixed(4));assert.ok(p95.kurve<.02);
  assert.ok(results.kurve<.5,'Kurve: '+results.kurve);
  await genauigkeit('sprung',{lat:.04,jit:.01},4,(S,i)=>{
    S.me.input.throttle=1;S.me.input.jumpHeld=i%240<20;
    S.me.input.jumpPressed=S.me.input.jumpPressed||i%240===0||i%240===30; // Sprung, dann Doppelsprung/Flip
    S.me.input.pitch=i%240>30?-1:0;S.me.input.steer=i%240>40?.5:0;
  });
  ok('Sprung + Flip + Luftsteuerung, 80 ms Ping: max '+results.sprung.toFixed(4)+', 95 %: '+p95.sprung.toFixed(4));assert.ok(p95.sprung<.05);
  assert.ok(results.sprung<.5,'Sprung: '+results.sprung);
  await genauigkeit('schlecht',{lat:.08,jit:.04,loss:.03},3,(S,i)=>{S.me.input.throttle=1;S.me.input.steer=Math.sin(i/20);S.me.input.boost=true;S.me.input.jumpPressed=S.me.input.jumpPressed||i%100===0;});
  ok('160 ms Ping, 80 ms Jitter, 3 % Verlust, Zickzack + Sprünge: max '+results.schlecht.toFixed(4)+', 95 %: '+p95.schlecht.toFixed(4));
  assert.ok(results.schlecht<3,'schlechte Leitung: '+results.schlecht);
}

/* ===== 3. Erzwungene Abweichung: Host setzt das Auto um (Anstoß/Respawn) ===== */
{
  console.log('3. Abweichung');
  const S=await setup({lat:.04,jit:.01});
  run(S,.5);run(S,1,()=>{S.me.input.throttle=1;});
  /* große Abweichung: Host teleportiert das Auto (Kickoff): Client folgt innerhalb von 0,25 s (Snapshot-Laufzeit + 1 Frame) */
  S.me.input.throttle=0;
  place(S.hA,60,-80,1);
  let frames=0,d=99;
  for(;frames<60;frames++){frame(S);d=S.me.pos.distanceTo(S.hA.pos);if(d<.5)break;}
  ok('Teleport: nach '+frames+' Frames ('+(frames*1000/60).toFixed(0)+' ms) nur noch '+d.toFixed(3)+' Einheiten Abstand');
  assert.ok(d<.5&&frames<=15,'Client folgt dem Teleport schnell');
  assert.ok(S.me.q.angleTo(S.hA.q)<.1,'Drehung auch');
  /* mittlere Abweichung (3 Einheiten): Client gleicht schnell, aber ohne Sprung aus */
  run(S,.5);
  const before=S.me.pos.clone();S.hA.pos.x+=3;
  let first=null,last=99,mono=true,prev=99;frames=0;
  for(;frames<60;frames++){frame(S);const d2=S.me.pos.distanceTo(S.hA.pos);if(first==null&&d2<2.9)first=frames;if(d2>prev+.05)mono=false;prev=d2;last=d2;if(d2<.05)break;}
  ok('3 Einheiten Abweichung: nach '+frames+' Frames ausgeglichen, letzter Abstand '+last.toFixed(3));
  assert.ok(last<.1&&frames<=30,'mittlere Abweichung wird ausgeglichen');
  /* kleine Abweichung (0,5 Einheiten): weich über ca. 0,1-0,3 s, keine Sprünge in der Darstellung */
  run(S,.5);S.hA.pos.x+=.5;
  const track=[];for(let i=0;i<30;i++){frame(S);track.push(S.me.pos.distanceTo(S.hA.pos));}
  const maxStep=track.reduce((m,x,i)=>i?Math.max(m,Math.abs(x-track[i-1])):m,0);
  ok('0,5 Einheiten: Abstände '+track.slice(0,12).map(x=>x.toFixed(2)).join(' ')+' ..., größter Schritt pro Frame '+maxStep.toFixed(3));
  assert.ok(track[track.length-1]<.05,'kleine Abweichung ausgeglichen');
  assert.ok(maxStep<.35,'ohne Sprung (größter Schritt '+maxStep+')');
  /* Demo/Respawn: tot -> keine Vorhersage, Darstellung folgt dem Host */
  S.hA.dead=2;frame(S);run(S,.3);
  assert.equal(S.api.pred.predicting(),false,'tot: keine Vorhersage');
  S.hA.dead=0;place(S.hA,-30,-90,2);run(S,.4);
  assert.equal(S.api.pred.predicting(),true,'lebt wieder: Vorhersage wieder aktiv');
  assert.ok(S.me.pos.distanceTo(S.hA.pos)<.8,'nach Respawn am Host-Stand ('+S.me.pos.distanceTo(S.hA.pos).toFixed(2)+')');
  S.host.close();pump();
}

/* ===== 4. Eingaben in Reihenfolge, kein Sprung verloren, auch bei Verlust/Jitter ===== */
{
  console.log('4. Reihenfolge und Sprünge');
  const S=await setup({lat:.05,jit:.03,loss:.05});
  run(S,.5);
  const ownApplied=()=>S.applied.filter(x=>x[0]===S.api.pid);
  S.applied.length=0;
  let presses=0,jumpsAtStart=jc(S.hA);
  run(S,12,i=>{
    S.me.input.throttle=1;S.me.input.steer=((Math.floor(i/2))%100)/100; // jeder Frame ein eigener Lenkwert
    if(i%120===60&&S.me.onSurf){S.me.input.jumpPressed=true;presses++;}   // etwa jede 2. Sekunde ein Sprung am Boden
  });
  net.loss=0;run(S,1.5);
  /* Reihenfolge: jede verbrauchte Nummer (ack) steigt, und der Inhalt ist genau das, was der Client in diesem Tick erzeugt hat */
  const ap=ownApplied();let lastAck=-1,seen=0,jumpsApplied=0;
  for(const [,ack,a] of ap){
    assert.ok(ack>=lastAck,'ack steigt (nie rückwärts): '+lastAck+' -> '+ack);
    if(ack>lastAck){
      const tr=S.api.pred.trace.get(ack);
      if(tr){assert.deepEqual(a.slice(0,4),tr.a.slice(0,4),'Eingabe von Tick '+ack+' kommt unverändert an');seen++;}
      if(a[4]&8)jumpsApplied++;
    }
    lastAck=ack;
  }
  ok(ap.length+' Host-Ticks mit Eingaben des Clients, '+seen+' Inhalte gegen den Client verglichen, ack bis '+lastAck);
  assert.ok(seen>500,'viele Ticks verglichen');
  const hostJumps=jc(S.hA)-jumpsAtStart;
  ok('Sprünge: '+presses+' gedrückt, '+hostJumps+' auf dem Host (inkl. Doppelsprünge nein)');
  assert.ok(presses>=4);
  assert.equal(hostJumps,presses,'kein Sprung verloren und keiner doppelt');
  S.host.close();pump();
}

/* ===== 5. Host-Eingabepuffer: Stau wird aufgeholt, Lücke wird mit der letzten Eingabe gefüllt ===== */
{
  console.log('5. Jitter-Puffer');
  const S=await setup({lat:.03,jit:0});
  run(S,.5);
  /* Leitung hängt 0,4 s (alle Nachrichten Richtung Host warten), dann kommt alles auf einmal */
  const hold=[],orig=S.cl.send;S.cl.send=function(o){hold.push(o);return true;};
  run(S,.4,()=>{S.me.input.throttle=1;});
  const q0=S.api.pred.pending;
  S.cl.send=orig;
  assert.ok(q0>=32,'Client hat unbestätigte Eingaben angehäuft ('+q0+')');
  /* die zurückgehaltenen Nachrichten in einem Rutsch nachliefern */
  for(const o of hold)S.hl.recv(JSON.parse(JSON.stringify(o)));
  run(S,.5,()=>{S.me.input.throttle=1;});
  assert.ok(S.hA.vel.length()>5,'Host-Auto fährt');
  const pend=S.api.pred.pending;
  ok('nach dem Stau noch '+pend+' unbestätigte Eingaben');
  assert.ok(pend<25,'Rückstand wird aufgeholt (Host überspringt/ verbraucht die Warteschlange)');
  S.host.close();pump();
}

/* ===== 6. Schalter und Snapshot-Größe ===== */
{
  console.log('6. Schalter, Größe');
  const S=await setup({lat:.04,jit:.01});
  const sizes=[];S.cl.tap=m=>{if(m.type==='snap')sizes.push([JSON.stringify(m).length,m.x?JSON.stringify(m.x).length:0]);};
  run(S,1.5,i=>{S.me.input.throttle=1;S.me.input.boost=true;S.me.input.steer=.3;S.me.input.jumpPressed=S.me.input.jumpPressed||i===60;});
  const big=Math.max(...sizes.map(s=>s[0])),own=Math.max(...sizes.map(s=>s[1]));
  ok('Snapshot 1v1 mit Eigenzustand: '+big+' Byte, davon Eigenzustand (x): '+own+' Byte');
  assert.ok(own>100&&own<400&&big<2500);
  S.host.close();pump();
  const S2=await setup({lat:.04,jit:.01});run(S2,.5);NET.prediction=false;
  S.me=S2.me;S.hA=S2.hA;S.host=S2.host;S.api=S2.api;S.cl=S2.cl;S.hl=S2.hl;S.state=S2.state;S.errs=S2.errs;Object.assign(S,{log:S2.log,applied:S2.applied});
  S.me.input.throttle=1;frame(S);
  assert.ok(S.me.vel.length()<.5,'ohne Vorhersage keine sofortige Reaktion');
  run(S,.5,()=>{S.me.input.throttle=1;});
  assert.ok(S.hA.vel.length()>3,'Host bekommt die Eingaben trotzdem');
  NET.prediction=true;
  S.host.close();pump();
}

console.log('prediction.test.mjs: alles ok');
