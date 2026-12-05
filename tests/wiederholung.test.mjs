/* Tor-Wiederholung ohne Browser: node tests/wiederholung.test.mjs
   1. Ringpuffer schreibt/liest (Überlauf, Interpolation, Teleport/Tot ohne Überblenden, Flags)
   2. Ablauf offline: Tor -> Jubel -> Wiederholung -> Countdown -> Anstoß; Überspringen; mehrere Tore; Sonderfälle (Match-Ende, Verlängerung, Freeplay, aus)
   3. Online (Host-Logik mit Speicher-Links): Wiederholung endet erst, wenn alle Menschen überspringen; Ereignisse 'replay'/'replayEnd' gehen an die Clients */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {G} from '../js/state.js';
import {cars,setupCars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {kickoffPlace} from '../js/physics.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {BALL_RA} from '../js/config/constants.js';
import {createBuffer,makeOut,rec,RP,stopPlayback,F_BOOST,F_DEAD,F_SUPER,REPLAY_LEN,HOLD,shot,shotMode,progress} from '../js/replay.js';
import {scored,tickClock,tickCountdown,voteSkip,flowHooks,GOAL_T,humanPids} from '../js/goalflow.js';
import {togglePauseState} from '../js/lobby/logic.js';
import {validateFromClient,C2H} from '../js/net/protocol.js';
import {createHost} from '../js/net/host.js';
import {createClient} from '../js/net/client.js';

initPadData(()=>({position:V()}));
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} statt ${b}`);
const fake=(x,y=1,z=0,o={})=>({pos:{x,y,z},q:{x:0,y:0,z:0,w:1},boosting:false,dead:0,sup:false,...o});
const fball=(x,y=2,z=0)=>({pos:{x,y,z},q:{x:0,y:0,z:0,w:1}});

/* ===== 1. Ringpuffer ===== */
{
  const b=createBuffer(10,1);                       // 10 Hz, 1 s -> 12 Plätze
  assert.equal(b.cap,12);assert.equal(b.count(),0);
  const out=makeOut();
  for(let i=0;i<30;i++){b.tick(.1,[fake(i),fake(-i)],fball(i*2));}
  assert.equal(b.count(),12,'Puffer läuft nicht über, älteste fallen raus');
  near(b.tmax(),3,1e-6,'neueste Probe');near(b.tmin(),1.9,1e-6,'älteste Probe (12 Plätze)');
  /* exakte Probe */
  b.sample(3,out);assert.equal(out.n,2);near(out.cars[0].px,29,1e-4,'Auto 0 bei t=3');near(out.cars[1].px,-29,1e-4,'Auto 1');near(out.ball.px,58,1e-4,'Ball');
  /* Interpolation: halbe Strecke zwischen zwei Proben */
  b.sample(2.95,out);near(out.cars[0].px,28.5,1e-3,'Mitte zwischen 28 und 29');near(out.ball.px,57,1e-3,'Ball Mitte');
  b.sample(2.5,out);near(out.cars[0].px,24,1e-3,'Viertel');
  /* außerhalb: gehalten */
  b.sample(99,out);near(out.cars[0].px,29,1e-4,'nach dem Ende bleibt die letzte Probe');
  b.sample(-5,out);near(out.cars[0].px,18,1e-4,'vor dem Anfang bleibt die erste Probe (Index 18 bei t=1,9)');
  /* Drehung: nlerp, normalisiert, kürzester Weg */
  const b2=createBuffer(10,1),c0=fake(0),c1=fake(0);
  const qa=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),0),qb=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI/2);
  c0.q={x:qa.x,y:qa.y,z:qa.z,w:qa.w};b2.tick(.1,[c0],fball(0));c1.q={x:-qb.x,y:-qb.y,z:-qb.z,w:-qb.w};b2.tick(.1,[c1],fball(0)); // zweite Probe mit negiertem Vorzeichen: gleicher Raum, andere Seite
  b2.sample(.15,out);{const l=Math.hypot(out.cars[0].qx,out.cars[0].qy,out.cars[0].qz,out.cars[0].qw);near(l,1,1e-6,'Quaternion normalisiert');
    const ang=2*Math.atan2(Math.abs(out.cars[0].qy),Math.abs(out.cars[0].qw));near(ang,Math.PI/4,.02,'halber Drehwinkel (45°)');}
  /* Tot / Teleport: nicht überblenden */
  const b3=createBuffer(10,1);
  b3.tick(.1,[fake(0),fake(0)],fball(0));b3.tick(.1,[fake(1),fake(300,1,0,{dead:1})],fball(0));b3.tick(.1,[fake(2),fake(600)],fball(0));
  b3.sample(.15,out);near(out.cars[0].px,.5,1e-4,'normales Auto wird überblendet');
  b3.sample(.22,out);assert.ok(out.cars[1].flags&F_DEAD,'totes Auto: Flag');assert.equal(out.cars[1].px,300,'tot: nähere Probe, keine Überblendung');
  b3.sample(.25,out);assert.ok(out.cars[1].px===300||out.cars[1].px===600,'Respawn-Sprung: keine Zwischenposition');
  /* Flags */
  const b4=createBuffer(10,1);b4.tick(.1,[fake(0,1,0,{boosting:true,sup:true}),fake(1)],fball(0));b4.sample(.1,out);
  assert.equal(out.cars[0].flags,F_BOOST|F_SUPER);assert.equal(out.cars[1].flags,0);
  /* Rate: nur 10 Proben/s, auch bei sehr kleinem dt */
  const b5=createBuffer(10,1);for(let i=0;i<100;i++)b5.tick(.01,[fake(0)],fball(0));assert.ok(b5.count()>=9&&b5.count()<=11,'ca. 10 Proben in 1 s bei 100 Frames: '+b5.count());
  b5.clear();assert.equal(b5.count(),0);
  /* Modellpose hat Vorrang vor dem Zustand (Darstellung wird aufgenommen) */
  const b6=createBuffer(10,1),cm=fake(5);cm.model={root:{position:{x:7,y:8,z:9},quaternion:{x:0,y:0,z:0,w:1}}};b6.tick(.1,[cm],fball(0));b6.sample(.1,out);near(out.cars[0].px,7,1e-6,'Modell-Pose');
}

/* ===== 2. Ablauf offline ===== */
const slots=[{team:0,idx:0,kind:'human',pid:'local',name:'Ben',driver:'rene',skin:'standard'},{team:1,idx:0,kind:'bot',pid:null,name:'Sigma-Bot',driver:'julius',skin:'standard'}];
const evs=[];on('replayStart',(w,t)=>evs.push('start'));on('replayEnd',()=>evs.push('end'));on('count',n=>evs.push('count'+n));on('go',()=>evs.push('go'));on('goal',()=>evs.push('goal'));on('ballInGoal',()=>{});
function neuesSpiel(sl=slots,pid='local'){
  setupCars(sl,pid,null);G.freeplay=false;G.score=[0,0];G.timeLeft=180;G.overtime=false;G.lastBy=[null,null];G.timeScale=1;G.goalT=0;G.state='play';G.ballActive=true;G.slots=sl;
  ball.pos.set(0,BALL_RA,0);kickoffPlace(cars);stopPlayback();rec.clear();evs.length=0;flowHooks.enabled=()=>true;
}
/* so viel Spielzeit aufnehmen (30 Proben/s, Autos und Ball bewegen sich) */
function aufnehmen(sek){for(let i=0;i<Math.round(sek*30);i++){cars[0].pos.x=i*.3;cars[0].boosting=i%2===0;ball.pos.set(i*.5,BALL_RA+Math.sin(i/9),i*.8);rec.tick(1/30,cars,ball);}}
function tor(team=0,who=0){G.lastBy[team]=cars[who];scored(team);}
/* eine Zeitspanne wie main.js: tickClock + tickCountdown (Physik steht in der Wiederholung) */
function lauf(sek,dt=1/60){for(let i=0;i<Math.round(sek/dt);i++){if(!RP.on)tickCountdown(dt);tickClock(dt);}}

{
  neuesSpiel();aufnehmen(6);
  tor(0);
  assert.equal(G.state,'goal');assert.equal(G.timeScale,.3);assert.equal(RP.on,false,'zuerst Torjubel');
  lauf(GOAL_T-.2);assert.equal(RP.on,false);assert.equal(G.timeScale,1,'Zeitlupe nur am Anfang');
  lauf(.4);
  assert.equal(RP.on,true,'danach Wiederholung');assert.equal(G.state,'goal','Zustand bleibt goal (Netzformat unverändert)');
  assert.equal(RP.name,'Ben');assert.equal(RP.who,0);assert.deepEqual(evs.filter(e=>e==='start'),['start']);
  near(RP.t1-RP.t0,REPLAY_LEN,.2,'Länge ca. 5 s');assert.ok(RP.t0>=rec.tmin()-1e-9);
  /* Wiedergabe-Inhalt: Auto läuft in Aufnahmerichtung, Ball bewegt sich */
  const x0=RP.cars[0].px;lauf(1);assert.ok(RP.cars[0].px>x0,'Auto bewegt sich in der Wiedergabe');
  assert.equal(RP.n,2);
  /* läuft bis zum Ende + Halten, dann Countdown */
  lauf(REPLAY_LEN+HOLD-1+.2);
  assert.equal(RP.on,false,'Wiederholung zu Ende');assert.equal(G.state,'countdown');assert.equal(G.timeScale,1);
  assert.ok(evs.indexOf('start')<evs.indexOf('end')&&evs.indexOf('end')<evs.indexOf('count3'),'Reihenfolge Tor, Wiederholung, Countdown: '+evs.join(','));
  lauf(3.2);assert.equal(G.state,'play');assert.ok(evs.includes('go'));
  assert.equal(RP.on,false);near(ball.pos.x,0,1e-9,'Ball in der Mitte');near(ball.pos.z,0,1e-9,'Ball in der Mitte');
  assert.equal(G.timeScale,1);assert.equal(rec.count(),0,'Aufnahme beim Anstoß geleert');
}
/* Überspringen offline verkürzt */
{
  neuesSpiel();aufnehmen(6);tor(1,1);lauf(GOAL_T+.1);assert.equal(RP.on,true);
  assert.deepEqual(humanPids(),['local']);
  lauf(.5);assert.equal(RP.on,true);
  assert.equal(voteSkip('local'),true);lauf(1/60+1e-6);
  assert.equal(RP.on,false,'Überspringen beendet die Wiederholung sofort');assert.equal(G.state,'countdown');assert.equal(G.timeScale,1);
  assert.equal(voteSkip('local'),false,'ohne Wiederholung tut Überspringen nichts');
  /* Stimme einer fremden pid zählt nicht für den lokalen Menschen */
  neuesSpiel();aufnehmen(6);tor(0);lauf(GOAL_T+.1);voteSkip('fremd');lauf(.1);assert.equal(RP.on,true,'nur Menschen im Spiel zählen');
}
/* Pause/Menü während der Wiederholung: pausierbar, danach läuft sie weiter */
{
  neuesSpiel();aufnehmen(6);tor(0);lauf(GOAL_T+.1);const t=RP.t;
  let r=togglePauseState({state:G.state,prevState:G.prevState,net:false,open:false});assert.equal(r.state,'paused');
  G.state=r.state;G.prevState=r.prevState;                                      // main.js rechnet in 'paused' nichts
  r=togglePauseState({...r,open:true});G.state=r.state;assert.equal(G.state,'goal');
  assert.equal(RP.on,true);assert.equal(RP.t,t,'Pause hat die Wiederholung angehalten');lauf(.5);assert.ok(RP.t>t);
  /* Neustart mitten in der Wiederholung: sauber */
  const {startKick}=await import('../js/goalflow.js');startKick();
  assert.equal(RP.on,false);assert.equal(G.timeScale,1);assert.equal(G.state,'countdown');assert.equal(rec.count(),0);
}
/* Mehrere Tore hintereinander */
{
  neuesSpiel();
  for(let n=1;n<=4;n++){
    G.state==='play'||assert.fail('Anstoß '+n);
    aufnehmen(3+n);tor(n%2,n%2?1:0);lauf(GOAL_T+.1);assert.equal(RP.on,true,'Wiederholung bei Tor '+n);
    if(n%2)voteSkip('local');
    lauf(n%2?.1:REPLAY_LEN+HOLD+.1);
    assert.equal(RP.on,false);assert.equal(G.state,'countdown');assert.equal(G.timeScale,1);
    lauf(3.2);assert.equal(G.state,'play');
  }
  assert.equal(G.score[0]+G.score[1],4);assert.equal(evs.filter(e=>e==='start').length,4);assert.equal(evs.filter(e=>e==='end').length,4);
}
/* kurz nach dem Anstoß: kleine Aufnahme, trotzdem sauber; zu wenig = keine Wiederholung */
{
  neuesSpiel();aufnehmen(.1);tor(0);lauf(GOAL_T+.1);
  assert.equal(RP.on,false,'zu wenig Aufnahme: keine Wiederholung');assert.equal(G.state,'countdown');
  assert.ok(!evs.includes('start'),'kein Start-Ereignis ohne Aufnahme');
  neuesSpiel();aufnehmen(1.5);tor(0);lauf(GOAL_T+.1);assert.equal(RP.on,true);near(RP.t1-RP.t0,1.5-1/30,.1,'kurze Wiederholung: nur was da ist');
}
/* Match-Ende und Verlängerung nach der Wiederholung */
{
  neuesSpiel();G.timeLeft=0;G.score=[0,0];aufnehmen(6);tor(0);lauf(GOAL_T+.1);assert.equal(RP.on,true,'auch in den letzten Sekunden');
  voteSkip('local');lauf(.1);assert.equal(G.state,'end','nach der Wiederholung Match-Ende');assert.equal(RP.on,false);assert.equal(G.timeScale,1);
  neuesSpiel();G.timeLeft=0;G.score=[0,1];aufnehmen(6);tor(0);lauf(GOAL_T+.1);voteSkip('local');lauf(.1);
  assert.equal(G.overtime,true,'Gleichstand nach der Wiederholung: Verlängerung');assert.equal(G.state,'countdown');
  neuesSpiel();G.overtime=true;aufnehmen(6);tor(1,1);lauf(GOAL_T+.1);voteSkip('local');lauf(.1);assert.equal(G.state,'end','Tor in der Verlängerung: Ende nach der Wiederholung');
}
/* Einstellung aus, Freeplay: keine Wiederholung */
{
  neuesSpiel();flowHooks.enabled=()=>false;aufnehmen(6);tor(0);lauf(GOAL_T+.1);assert.equal(RP.on,false);assert.equal(G.state,'countdown','aus: wie früher direkt zum Anstoß');
  flowHooks.enabled=()=>true;
  neuesSpiel();G.freeplay=true;G.state='play';aufnehmen(6);tor(0);for(let i=0;i<600;i++){tickClock(1/60);assert.equal(RP.on,false,'Freeplay nie');}
  assert.equal(G.state,'play','Freeplay geht schnell weiter');G.freeplay=false;
}

/* ===== Kamera: ruhig, drei Einstellungen, Schnitte nur an festen Stellen ===== */
{
  neuesSpiel();aufnehmen(6);tor(0);lauf(GOAL_T+.1);
  const modes=[],s={};let prev=null,cuts=0;
  for(let i=0;i<Math.round((REPLAY_LEN+HOLD)*60)&&RP.on;i++){
    tickClock(1/60);if(!RP.on)break;
    const sh=shot(s);modes.push(sh.mode);assert.ok(Number.isFinite(sh.px+sh.py+sh.pz+sh.lx+sh.ly+sh.lz),'Kamera endlich');
    assert.ok(sh.py>0,'Kamera über dem Boden');assert.equal(shotMode(),sh.mode);
    if(prev!==null&&sh.mode!==prev)cuts++;prev=sh.mode;
  }
  assert.deepEqual([...new Set(modes)],[0,1,2],'Schützen-, Seiten- und Torkamera');assert.equal(cuts,2,'nur zwei Schnitte');
  assert.ok(modes.every((m,i)=>i===0||m>=modes[i-1]),'Reihenfolge fest');
  assert.ok(progress()>=0.99);
}

/* ===== 3. Online (Host-Logik) ===== */
const wire=[];const flush=()=>{let n=0;while(wire.length){wire.shift()();if(++n>100000)throw new Error('Endlosschleife');}};
function linkPair(){
  const mk=()=>({closed:false,buf:[],dataFn:null,closeFn:null,other:null,
    send(o){if(this.closed)return false;const m=JSON.parse(JSON.stringify(o));wire.push(()=>this.other.recv(m));return true;},
    recv(m){if(this.closed)return;if(this.dataFn)this.dataFn(m);else this.buf.push(m);},
    close(){if(this.closed)return;this.closed=true;wire.push(()=>this.other.remoteClosed());if(this.closeFn)this.closeFn('local');},
    remoteClosed(){if(this.closed)return;this.closed=true;if(this.closeFn)this.closeFn('close');},
    onData(fn){this.dataFn=fn;while(this.buf.length)fn(this.buf.shift());},onClose(fn){this.closeFn=fn;},isOpen(){return!this.closed;}});
  const a=mk(),b=mk();a.other=b;b.other=a;return[a,b];
}
let T=5000;const now=()=>T;
{
  assert.equal(validateFromClient({type:C2H.SKIP}).ok,true,'Nachricht skip gültig');
  assert.equal(validateFromClient({type:'skip',x:'a'.repeat(300)}).ok,false,'zu groß');
  wire.length=0;
  const hostGame={startMatch(sl,pid,cfg){G.matchLen=cfg.matchLen;G.diff=cfg.diff;G.slots=sl;setupCars(sl,pid,null);G.score=[0,0];G.timeLeft=cfg.matchLen;G.overtime=false;G.lastBy=[null,null];ball.pos.set(0,BALL_RA,0);kickoffPlace(cars);G.state='play';G.ballActive=true;G.timeScale=1;rec.clear();},abortMatch(){G.state='menu';},reskinCar(){},dropCar(){}};
  const host=createHost({tickEvery:0,profile:{name:'Host',driver:'rene',skin:'standard'},code:'ABCDE',now,game:hostGame,random:()=>.25});
  const cl=[];
  for(const n of ['Anna','Ben']){
    const [c,h]=linkPair();host.addLink(h);const log={events:[],sent:[]};
    const state={G:{state:'menu',score:[0,0],camSnap:false,timeLeft:0,overtime:false,cdT:0,goalT:0,timeScale:1,ballActive:false,kickoff:false},cars:[],ball:{pos:V(),vel:V(),angVel:V(),q:new THREE.Quaternion(),mesh:null},pads:pads.map(()=>({t:0}))};
    const api=createClient({link:c,profile:{name:n,driver:'rene',skin:'standard'},now,state,tickEvery:0,emit:(e,...a)=>log.events.push([e,...a]),
      game:{startMatch(sl,pid){state.cars.length=0;for(const s of sl)if(s.kind!=='empty')state.cars.push(Object.assign(makeState(s.team,null,s.driver),{idx:s.idx,pid:s.kind==='human'?s.pid:null,isBot:s.kind==='bot',name:s.name,skin:s.skin}));state.G.state='countdown';},endMatch(){},abortMatch(){},reskinCar(){},dropCar(){}},ui:{}});
    flush();cl.push({api,log,link:c});
  }
  host.source.setConfig({mode:'2v2',fill:[true,true],matchLen:120});flush();
  assert.ok(host.source.start());flush();
  const pids=cars.filter(c=>!c.isBot&&c.pid!=null).map(c=>c.pid).sort();
  assert.equal(pids.length,3,'Host + 2 Clients sind Menschen: '+pids);
  const A=cl[0],B=cl[1],pidA=A.api.pid,pidB=B.api.pid;
  /* Match läuft; aufnehmen, Tor */
  rec.clear();flowHooks.enabled=()=>true;G.state='play';
  for(let i=0;i<180;i++){cars[0].pos.x=i*.2;ball.pos.set(i*.3,BALL_RA,i*.5);rec.tick(1/30,cars,ball);}
  G.lastBy[0]=cars[0];scored(0);
  const step=(sek,dt=1/60)=>{for(let i=0;i<Math.round(sek/dt);i++){T+=dt;for(const c of cl)c.api.frame();if(!RP.on)tickCountdown(dt);tickClock(dt);host.frame(dt);flush();}};
  step(GOAL_T+.1);
  assert.equal(RP.on,true,'Host zeigt die Wiederholung');
  for(const c of cl){const ev=c.log.events.filter(e=>e[0]==='replayStart');assert.equal(ev.length,1,'Client bekommt replayStart');assert.equal(ev[0][2],0,'Team');}
  /* Host überspringt allein: Wiederholung läuft weiter (zwei Menschen fehlen) */
  assert.equal(voteSkip('host'),true);step(.2);assert.equal(RP.on,true,'nicht alle wollen');
  /* ein Client überspringt */
  A.api.net.sendSkip();flush();step(.2);assert.equal(RP.on,true,'ein Mensch fehlt noch');
  /* doppelte Stimmen zählen nicht doppelt, ungültige/fremde Nachrichten ändern nichts */
  A.api.net.sendSkip();A.link.send({type:'skip'});flush();step(.2);assert.equal(RP.on,true);
  /* der letzte */
  B.api.net.sendSkip();flush();step(.1);
  assert.equal(RP.on,false,'alle Menschen wollen: Wiederholung endet');assert.equal(G.state,'countdown');assert.equal(G.timeScale,1);
  for(const c of cl){assert.equal(c.log.events.filter(e=>e[0]==='replayEnd').length,1,'Client bekommt replayEnd');}
  /* ohne Überspringen: endet nach Ablauf für alle gemeinsam */
  step(3.2);assert.equal(G.state,'play');
  rec.clear();for(let i=0;i<180;i++){cars[0].pos.x=i*.2;ball.pos.set(i*.3,BALL_RA,i*.5);rec.tick(1/30,cars,ball);}
  G.lastBy[1]=cars[1];scored(1);step(GOAL_T+.1);assert.equal(RP.on,true);
  for(const c of cl)assert.equal(c.log.events.filter(e=>e[0]==='replayStart').length,2);
  step(REPLAY_LEN+HOLD+.3);assert.equal(RP.on,false);assert.equal(G.state,'countdown');
  for(const c of cl)assert.equal(c.log.events.filter(e=>e[0]==='replayEnd').length,2);
  /* Client verlässt während der Wiederholung: die übrigen Menschen reichen */
  step(3.2);rec.clear();for(let i=0;i<180;i++){ball.pos.set(i*.3,BALL_RA,i*.5);rec.tick(1/30,cars,ball);}
  scored(0);step(GOAL_T+.1);assert.equal(RP.on,true);
  voteSkip('host');A.api.net.sendSkip();flush();step(.2);assert.equal(RP.on,true);
  B.api.leave();flush();step(.2);
  assert.equal(RP.on,false,'Mitspieler weg (Bot übernimmt): die übrigen Menschen entscheiden');
  host.close();flush();
}
console.log('wiederholung: alle Tests bestanden');
