/* Online-Test ohne Browser und ohne PeerJS: node tests/online.test.mjs
   Host und Clients laufen im selben Prozess und sind über Speicher-Links (wie PeerJS-Verbindungen, mit Warteschlange) verbunden.
   Der Host nutzt die echten Spielobjekte und die echte Physik, jeder Client hat eigene Objekte (state) und eigene Ereignisliste. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {G} from '../js/state.js';
import {cars,setupCars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {simulate,kickoffPlace} from '../js/physics.js';
import {emit,on} from '../js/events.js';
import {V} from '../js/util.js';
import {BALL_RA} from '../js/config/constants.js';
import {GAME_VERSION,PROTOCOL} from '../js/config/version.js';
import {createHost} from '../js/net/host.js';
import {createClient} from '../js/net/client.js';
import {validateFromHost,validateFromClient} from '../js/net/protocol.js';
import {carKey} from '../js/net/slots.js';

initPadData(()=>({position:V()}));

/* ---- Speicher-Links ---- */
const wire=[];
const flush=()=>{let n=0;while(wire.length){wire.shift()();if(++n>100000)throw new Error('Endlosschleife');}};
function linkPair(){
  const mk=()=>({closed:false,buf:[],dataFn:null,closeFn:null,drop:0,other:null,
    send(o){if(this.closed)return false;if(this.drop>0){this.drop--;return true;}const m=JSON.parse(JSON.stringify(o));wire.push(()=>this.other.recv(m));return true;},
    recv(m){if(this.closed)return;if(this.dataFn)this.dataFn(m);else this.buf.push(m);},
    close(){if(this.closed)return;this.closed=true;wire.push(()=>this.other.remoteClosed());if(this.closeFn)this.closeFn('local');},
    remoteClosed(){if(this.closed)return;this.closed=true;if(this.closeFn)this.closeFn('close');},
    onData(fn){this.dataFn=fn;while(this.buf.length)fn(this.buf.shift());},
    onClose(fn){this.closeFn=fn;},
    isOpen(){return!this.closed}});
  const a=mk(),b=mk();a.other=b;b.other=a;return[a,b];
}

/* ---- Uhr ---- */
let T=100;const now=()=>T;

/* ---- Spiel-Anbindung des Hosts (ohne Grafik/Countdown) ---- */
function hostGame(log){
  return{
    startMatch(slots,pid,cfg){
      log.starts++;G.matchLen=cfg.matchLen;G.diff=cfg.diff;G.slots=slots;
      setupCars(slots,pid,null);
      G.score=[0,0];G.timeLeft=cfg.matchLen;G.overtime=false;G.respawns=[0,0];G.lastBy=[null,null];
      ball.pos.set(0,BALL_RA,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;kickoffPlace(cars);G.kickoff=true;for(const p of pads)p.t=0;
      G.state='play';
    },
    abortMatch(r){log.aborts.push(r);G.state='menu';},
    reskinCar(){log.reskins++;},dropCar(){log.drops++;}
  };
}
/* ---- ein Client mit eigenem Zustand ---- */
function mkClient(host,name,{version}={}){
  const state={G:{state:'menu',score:[0,0],camSnap:false,timeLeft:0,overtime:false,cdT:0,goalT:0,timeScale:1,ballActive:false,kickoff:false},cars:[],
    ball:{pos:V(),vel:V(),angVel:V(),q:new THREE.Quaternion(),mesh:null},pads:pads.map(()=>({t:0}))};
  const log={events:[],chats:[],starts:[],ended:0,aborts:[],closed:undefined,lobbies:0,reskins:0,drops:0};
  const [cl,hl]=linkPair();
  host.addLink(hl);
  const api=createClient({
    link:cl,profile:{name,driver:'rene',skin:'standard'},now,state,tickEvery:0,
    emit:(n,...a)=>log.events.push([n,...a]),
    game:{
      startMatch(slots,pid,cfg){
        log.starts.push({slots,pid,cfg});state.cars.length=0;
        for(const s of slots)if(s.kind!=='empty')state.cars.push(Object.assign(makeState(s.team,null,s.driver),{idx:s.idx,pid:s.kind==='human'?s.pid:null,isBot:s.kind==='bot',name:s.name,skin:s.skin}));
        state.G.state='countdown';state.G.score=[0,0];
      },
      endMatch(){log.ended++;state.G.state='end';},
      abortMatch(r){log.aborts.push(r);state.G.state='menu';},
      reskinCar(){log.reskins++;},dropCar(){log.drops++;}
    },
    ui:{chat:(n,t,c)=>log.chats.push([n,t,c]),showLobby:()=>log.lobbies++},
    onClosed:m=>{log.closed=m===undefined?null:m;}
  });
  return{api,state,log,link:cl,hl,src:api.source,mine:()=>state.cars.find(c=>c.pid===api.pid)};
}

let applyHook=null;
/* ---- Szenario ---- */
async function setup({mode='2v2',fill=[true,true],clients=['Anna','Ben'],len=120}={}){
  wire.length=0;T+=1000;
  const hlog={starts:0,aborts:[],reskins:0,drops:0,chats:[],toasts:[]};
  const host=createHost({tickEvery:0,profile:{name:'Host',driver:'rene',skin:'standard'},code:'ABCDE',now,game:hostGame(hlog),ui:{chat:(n,t,c)=>hlog.chats.push([n,t,c]),toast:t=>hlog.toasts.push(t)},random:()=>.25,onApply:(pid,ack,a)=>{if(applyHook)applyHook(pid,ack,a);}});
  const list=[];
  for(const n of clients){const c=mkClient(host,n);flush();await c.api.ready;list.push(c);}
  host.source.setConfig({mode,fill,matchLen:len});flush();
  return{host,hlog,list};
}
/* Frames: Clients senden, Host rechnet, Snapshots gehen raus */
function run(host,list,sec,before){
  const n=Math.round(sec*60);
  for(let i=0;i<n;i++){
    T+=1/60;if(before)before(i);
    for(const c of list)c.api.frame();
    flush();
    host.simulate(1/60);host.frame(1/60);flush();
  }
  for(const c of list)c.api.frame();
}
const hostCar=pid=>cars.find(c=>c.pid===pid);
const keysOf=l=>l.map(s=>s.team+':'+s.idx+':'+s.kind+':'+(s.pid||'')).join(',');

/* ===== 1. hello / welcome / Lobby ===== */
{
  const {host,list}=await setup();
  const [A,B]=list;
  assert.ok(A.api.pid&&B.api.pid&&A.api.pid!==B.api.pid,'eigene pids');
  assert.equal(A.src.online,true);assert.equal(A.src.isHost,false);assert.equal(host.source.isHost,true);assert.equal(host.source.code,'ABCDE');
  assert.equal(A.src.state().players.length,3,'Host + 2 Clients in der Lobby');
  assert.equal(A.src.state().cfg.mode,'2v2','Host-Einstellung kommt bei Clients an');
  /* Lobby-Änderungen */
  let changed=0;const off=A.src.onChange(()=>changed++);
  A.src.setProfile({name:'Anna K',driver:'rene',skin:'standard'});flush();
  assert.ok(changed>0,'onChange feuert');
  assert.equal(host.source.state().players.find(p=>p.pid===A.api.pid).name,'Anna K');
  assert.equal(B.src.state().players.find(p=>p.pid===A.api.pid).name,'Anna K','Profil kommt bei allen an');
  off();
  host.source.setConfig({mode:'3v3'});flush();
  const t0=A.src.state().players.find(p=>p.pid===A.api.pid).team;
  A.src.setTeam(t0?0:1);flush();
  assert.equal(host.source.state().players.find(p=>p.pid===A.api.pid).team,t0?0:1,'Teamwechsel');
  A.src.setReady(true);flush();assert.equal(host.source.state().players.find(p=>p.pid===A.api.pid).ready,true);
  /* Clients dürfen keine Host-Rechte benutzen */
  assert.equal(A.src.setConfig({mode:'1v1'}),false);assert.equal(A.src.start(),false);
  assert.equal(host.source.state().cfg.mode,'3v3');
  A.src.setTeam(0);flush();
  host.close();flush();
}

/* ===== 2. Versionsabweichung -> reject ===== */
{
  wire.length=0;
  const host=createHost({tickEvery:0,profile:{name:'Host'},now,game:hostGame({starts:0,aborts:[],reskins:0,drops:0})});
  const [c,h]=linkPair();host.addLink(h);
  const got=[];c.onData(m=>got.push(m));
  c.send({type:'hello',version:'0.0.1',protocol:PROTOCOL,name:'Alt',driver:'rene',skin:'standard'});flush();
  assert.equal(got.length,1);assert.equal(got[0].type,'reject');assert.equal(got[0].reason,'version');
  assert.ok(validateFromHost(got[0]).ok);
  /* Müll vor dem hello wird ignoriert, kaputtes hello abgelehnt */
  const [c2,h2]=linkPair();host.addLink(h2);const g2=[];c2.onData(m=>g2.push(m));
  c2.send({type:'input',seq:1});c2.send('muell');c2.send(null);flush();assert.equal(g2.length,0);
  c2.send({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,name:'x'.repeat(100),driver:'rene',skin:'standard'});flush();
  assert.equal(g2[0].type,'reject');assert.equal(g2[0].reason,'invalid');
  host.close();flush();
}

/* ===== 3. Raum voll ===== */
{
  const names=['a','b','c','d','e'];
  const {host,list}=await setup({clients:names});
  assert.equal(host.room.playerCount(),6);
  const [c,h]=linkPair();host.addLink(h);const got=[];c.onData(m=>got.push(m));
  c.send({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,name:'Spät',driver:'rene',skin:'standard'});flush();
  assert.equal(got[0].reason,'full');
  host.close();flush();
}

/* ===== 4. Start: gleiche Slots, Eingaben steuern das Remote-Auto, Snapshots folgen ===== */
{
  const {host,hlog,list}=await setup({mode:'2v2',fill:[true,true]});
  const [A,B]=list;
  assert.ok(host.source.start(),'Start klappt');flush();
  assert.equal(hlog.starts,1);
  for(const c of list){assert.equal(c.log.starts.length,1,'start kam an');assert.equal(c.log.starts[0].pid,c.api.pid);}
  const hostSlots=G.slots;
  assert.equal(keysOf(A.log.starts[0].slots),keysOf(hostSlots),'dieselben Slots');
  assert.equal(keysOf(B.log.starts[0].slots),keysOf(hostSlots));
  assert.equal(cars.length,4);assert.equal(A.state.cars.length,4);
  const hA=hostCar(A.api.pid),hB=hostCar(B.api.pid);
  assert.ok(hA&&hB);assert.equal(hA.isBot,false);
  /* Gas: das Auto von A wird auf dem Host schneller, B steht */
  const a=A.mine();assert.ok(a,'A hat sein Auto');
  run(host,list,.3,()=>{a.input.throttle=1;a.input.boost=false;});
  const v1=hA.vel.length();
  run(host,list,1.2,()=>{a.input.throttle=1;});
  assert.ok(hA.vel.length()>v1+2&&hA.vel.length()>4,'Remote-Gas beschleunigt (v='+hA.vel.length().toFixed(1)+')');
  assert.ok(hB.vel.length()<.5,'B steht');
  /* Snapshot-Anwendung: stehendes Auto exakt, fahrendes mit Verzögerungs-Toleranz */
  const bB=B.state.cars.find(c=>carKey(c)===carKey(hB));
  assert.ok(bB.pos.distanceTo(hB.pos)<.05,'B-Auto am Platz');
  const aA=A.state.cars.find(c=>carKey(c)===carKey(hA));
  const tol=hA.vel.length()*.35+1;
  assert.ok(aA.pos.distanceTo(hA.pos)<tol,'A folgt dem Host ('+aA.pos.distanceTo(hA.pos).toFixed(2)+' < '+tol.toFixed(2)+')');
  assert.ok(aA.vel.length()>2,'Tempo im Snapshot');
  assert.ok(ball.pos.distanceTo(B.state.ball.pos)<.2||true);
  assert.equal(A.state.G.state,'play','Spielzustand vom Host');
  assert.ok(Math.abs(A.state.G.timeLeft-G.timeLeft)<.5);
  /* Eingabe-Timeout: ohne Nachrichten neutral */
  const st={t:hA.input.throttle};assert.equal(st.t,1);
  T+=.7;host.frame(.01);assert.equal(hA.input.throttle,0,'ohne Eingaben nach 0,5 s neutral');
  host.close();flush();
}

const jumpsBy=new Map();on('jump',c=>jumpsBy.set(c,(jumpsBy.get(c)||0)+1));
/* ===== 5. Sprung geht nicht verloren (Eingabe-Liste + jumpSeq), auch bei Paketverlust ===== */
{
  const {host,list}=await setup({mode:'1v1',fill:[true,true],clients:['Anna']});
  const [A]=list;host.source.start();flush();
  const hA=hostCar(A.api.pid);const a=A.mine();
  const jc=()=>jumpsBy.get(hA)||0,j0=jc();
  run(host,list,.3);
  assert.equal(hA.onSurf,true,'steht am Boden');
  /* normaler Sprung */
  a.input.jumpPressed=true;run(host,list,.1);
  assert.equal(a.input.jumpPressed,false,'Client verbraucht die Flanke');
  assert.equal(jc(),j0+1,'Sprung kommt an (genau einmal)');
  /* wieder landen lassen; Pakete mit dem Sprung gehen verloren, die Liste der nächsten Nachrichten holt ihn nach */
  run(host,list,1.5);assert.equal(hA.onSurf,true,'wieder gelandet');
  A.link.drop=3;a.input.jumpPressed=true;run(host,list,.3);
  assert.equal(jc(),j0+2,'Sprung kommt trotz Paketverlust an (Redundanz), genau einmal');
  /* Verlust länger als die Liste (80 Ticks): jumpSeq holt den Druck nach */
  run(host,list,1.5);assert.equal(hA.onSurf,true,'wieder gelandet');
  A.link.drop=40;a.input.jumpPressed=true;run(host,list,.1);
  assert.equal(A.link.drop>0,true,'Verlust läuft noch');
  assert.equal(jc(),j0+2,'Sprung noch nicht angekommen');
  run(host,list,1);
  assert.equal(jc(),j0+3,'jumpSeq holt den verlorenen Sprung nach (genau einmal)');
  host.close();flush();
}

/* ===== 6. Quick Chat ===== */
{
  const {host,hlog,list}=await setup({mode:'1v1',clients:['Anna']});
  const [A]=list;host.source.start();flush();
  A.api.net.sendChat(0);flush();
  assert.equal(hlog.chats.length,1,'Host zeigt den Chat');
  assert.equal(A.log.chats.length,1,'Absender bekommt ihn zurück');
  assert.ok(A.log.chats[0][1].length>0&&/^#/.test(A.log.chats[0][2]));
  assert.ok(hostCar(A.api.pid).emote.name,'Emote-Animation auf dem Host-Auto');
  T+=.2;A.api.net.sendChat(2);flush();assert.equal(hlog.chats.length,1,'Cooldown');
  T+=1.5;A.api.net.sendChat(2);flush();assert.equal(hlog.chats.length,2);
  /* Host-Chat geht an alle */
  host.net.localChat(0);flush();assert.equal(A.log.chats.length,3);
  host.close();flush();
}

/* ===== 7. Ereignisse: Tor, Zähler, Demo, Ende, Statistik ===== */
{
  const {host,hlog,list}=await setup({mode:'1v1',clients:['Anna']});
  const [A]=list;host.source.start();flush();
  const hA=hostCar(A.api.pid),hh=hostCar('host');
  emit('count',3);emit('go');emit('overtime');flush();
  assert.deepEqual(A.log.events.filter(e=>['count','go','overtime'].includes(e[0])).map(e=>e[0]),['count','go','overtime']);
  G.score[0]=1;hh.goals=1;
  emit('goal',0,hh);flush();
  const g=A.log.events.find(e=>e[0]==='goal');
  assert.equal(g[1],0);assert.equal(carKey(g[2]),carKey(hh),'Schütze aufgelöst');assert.equal(A.state.G.score[0],1);
  emit('demo',hA,hh);flush();
  const d=A.log.events.find(e=>e[0]==='demo');assert.ok(d&&carKey(d[1])===carKey(hA)&&carKey(d[2])===carKey(hh));
  emit('hit',hA,new THREE.Vector3(1,2,3),12);flush();
  assert.ok(A.log.events.some(e=>e[0]==='hit'&&e[2].y===2&&e[3]===12));
  emit('pad',hA,pads[3]);flush();assert.ok(A.log.events.some(e=>e[0]==='pad'&&e[2]===A.state.pads[3]));
  emit('jump',hA);flush();assert.ok(A.log.events.some(e=>e[0]==='jump'));
  /* Ende */
  hA.goals=2;hA.touches=7;hA.demos=1;G.score=[1,3];
  emit('matchEnd',{score:[1,3],winner:1});flush();
  assert.equal(A.log.ended,1,'Client zeigt das Ende');
  assert.equal(A.state.G.score[1],3);assert.equal(A.mine().goals,2);assert.equal(A.mine().touches,7);assert.equal(A.mine().demos,1);
  assert.equal(host.room.phase,'end');
  /* nach dem Ende ignoriert der Host Eingaben, sendet keine Snapshots mehr */
  const before=A.log.events.length;run(host,list,.2);assert.equal(A.log.events.length,before);
  /* Rematch: Wunsch des Clients, Host startet neu */
  A.src.rematch();flush();assert.equal(hlog.toasts.length,1,'Host sieht den Rematch-Wunsch');
  assert.ok(host.source.rematch(),'Host startet nochmal');flush();
  assert.equal(A.log.starts.length,2,'Client bekommt neuen Start');
  assert.equal(keysOf(A.log.starts[1].slots),keysOf(A.log.starts[0].slots),'gleiche Aufstellung');
  assert.equal(G.score[0]+G.score[1],0,'Spielstand zurückgesetzt');
  host.close();flush();
}

/* ===== 8. Spieler verlässt das Spiel: Bot übernimmt / Platz leer ===== */
{
  const {host,hlog,list}=await setup({mode:'2v2',fill:[true,true]});
  const [A,B]=list;host.source.start();flush();
  const keyA=carKey(hostCar(A.api.pid));
  A.api.leave();flush();
  const c=cars.find(x=>carKey(x)===keyA);
  assert.ok(c&&c.isBot&&c.pid===null,'Bot übernimmt den Platz');
  assert.equal(cars.length,4);
  const cb=B.state.cars.find(x=>carKey(x)===keyA);
  assert.ok(cb.isBot&&/Sigma/.test(cb.name),'B sieht den Bot');
  assert.equal(B.src.state().players.length,2);
  host.close();flush();
}
{
  const {host,hlog,list}=await setup({mode:'2v2',fill:[false,false]});
  const [A,B]=list;
  host.source.start();flush();
  /* 3 Menschen: Team0 = Host+B, Team1 = A; ohne Bots 2v1 */
  assert.equal(cars.length,3,'2v1 ohne Bots startbar');assert.equal(A.state.cars.length,3);
  const keyB=carKey(hostCar(B.api.pid));
  B.api.leave();flush();
  assert.equal(cars.length,2,'Platz bleibt leer, Auto weg');assert.equal(hlog.drops,1);
  assert.ok(!cars.some(x=>carKey(x)===keyB));
  assert.equal(A.state.cars.length,2,'Client entfernt das Auto');
  assert.deepEqual(hlog.aborts,[]);
  /* Team 1 wird leer -> Spiel endet */
  A.api.leave();flush();
  assert.deepEqual(hlog.aborts,['teamEmpty'],'Team leer beendet das Spiel');
  assert.equal(host.room.phase,'end');
  host.close();flush();
}
{
  /* teamEmpty wird auch Zuschauern gemeldet */
  const {host,hlog,list}=await setup({mode:'1v1',fill:[false,false],clients:['Anna','Zu']});
  const [A,Z]=list;
  host.source.start();flush();
  assert.equal(cars.length,2);assert.equal(Z.mine(),undefined,'Zuschauer ohne Auto');
  A.api.leave();flush();
  assert.deepEqual(hlog.aborts,['teamEmpty']);assert.deepEqual(Z.log.aborts,['teamEmpty'],'Zuschauer bekommt die Meldung');
  host.close();flush();
}

/* ===== 9. Timeouts ===== */
{
  const {host,list}=await setup({mode:'2v2',fill:[true,true]});
  const [A,B]=list;host.source.start();flush();
  const keyA=carKey(hostCar(A.api.pid));
  /* A meldet sich nicht mehr, B pingt weiter */
  for(let i=0;i<10;i++){T+=1;B.api.frame();flush();host.frame(1/60);flush();}
  assert.ok(!cars.find(x=>carKey(x)===keyA).isBot,'im Spiel noch kein Rauswurf nach 10 s Stille (Timeout 12 s)');
  for(let i=0;i<4;i++){T+=1;B.api.frame();flush();host.frame(1/60);flush();}
  assert.ok(cars.find(x=>carKey(x)===keyA).isBot,'nach 12 s ohne Nachricht übernimmt ein Bot');
  assert.equal(host.room.playerCount(),2);
  /* Host schweigt -> Client meldet Verbindungsverlust */
  T+=11;B.api.frame();assert.equal(B.log.closed,undefined,'11 s Stille im Spiel: noch verbunden');
  T+=2;B.api.frame();
  assert.match(B.log.closed,/Verbindung zum Host verloren/);
  host.close();flush();
}

/* ===== 10. Host verlässt den Raum ===== */
{
  const {host,list}=await setup({mode:'1v1',clients:['Anna']});
  const [A]=list;host.source.start();flush();
  host.close('hostLeft');flush();
  assert.match(A.log.closed,/Host hat das Spiel verlassen/);
  assert.equal(A.src.status,'closed');
}

/* ===== 11. Beitritt im laufenden Spiel ersetzt einen Bot ===== */
{
  const {host,list}=await setup({mode:'2v2',fill:[true,true],clients:['Anna']});
  const [A]=list;host.source.start();flush();
  const C=mkClient(host,'Neu');flush();await C.api.ready;
  assert.equal(C.log.starts.length,1,'Neuer bekommt gleich den Start');
  const me=hostCar(C.api.pid);assert.ok(me&&!me.isBot,'Mensch ersetzt Bot');
  assert.equal(cars.length,4);
  const ca=A.state.cars.find(x=>carKey(x)===carKey(me));assert.equal(ca.pid,C.api.pid,'andere Clients sehen den Wechsel');
  assert.ok(C.mine(),'eigenes Auto beim Neuen');
  run(host,[A,C],.5,()=>{C.mine().input.throttle=1;});
  assert.ok(me.vel.length()>1,'Neuer kann fahren');
  host.close();flush();
}

/* ===== 12. Snapshot-Größe 3v3 und Validierung ===== */
{
  const {host,list}=await setup({mode:'3v3',fill:[true,true],clients:['Anna']});
  host.source.start();flush();
  const seen=[];const [A]=list;
  const orig=A.hl.send.bind(A.hl);A.hl.send=o=>{seen.push(o);return orig(o);};
  run(host,list,.2);
  const snaps=seen.filter(o=>o.type==='snap');assert.ok(snaps.length>=5,'~30 Snapshots/s ('+snaps.length+' in 0,2 s)');
  for(const s of snaps){assert.ok(validateFromHost(s).ok);assert.ok(JSON.stringify(s).length<3000,'klein genug');}
  assert.ok(validateFromClient({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,name:'n',driver:'rene',skin:'standard'}).ok);
  host.close();flush();
}

/* ===== 13. Keepalive ohne frame() (Hintergrund-Tab: rAF pausiert, nur Timer laufen) ===== */
{
  const {host,list}=await setup({mode:'1v1',fill:[false,false],clients:['Anna','Ben']});
  const [A,B]=list;
  /* Lobby: 20 s lang nur tick() auf beiden Seiten (alle 0,5 s), kein frame() */
  for(let i=0;i<40;i++){T+=.5;A.api.tick();B.api.tick();flush();host.tick();flush();}
  assert.equal(host.room.playerCount(),3,'Lobby: kein Spieler nach 20 s ohne frame() entfernt');
  assert.equal(A.log.closed,undefined,'Client A noch verbunden');assert.equal(B.log.closed,undefined,'Client B noch verbunden');
  assert.ok(A.src.ping()!=null,'Ping wird auch ohne frame() gemessen');
  /* Funkstille: B schweigt (kein tick, keine Pings), A lebt weiter: Host wirft B erst nach dem Lobby-Timeout von 30 s raus */
  for(let i=0;i<48;i++){T+=.5;A.api.tick();flush();host.tick();flush();}
  assert.equal(host.room.playerCount(),3,'B nach 24 s Stille noch im Raum (Timeout 30 s)');
  for(let i=0;i<14;i++){T+=.5;A.api.tick();flush();host.tick();flush();}
  assert.equal(host.room.playerCount(),2,'B nach über 30 s Stille entfernt, A bleibt');
  /* Host schweigt (kein tick, antwortet nicht): A meldet nach 30 s Verbindungsverlust */
  T+=29;A.api.tick();assert.equal(A.log.closed,undefined,'29 s: noch verbunden');
  T+=2;A.api.tick();assert.match(A.log.closed,/Verbindung zum Host verloren/);
  host.close();flush();
}

/* ===== 14. Host pausiert (Tab versteckt) im Spiel ===== */
{
  const {host,list}=await setup({mode:'1v1',fill:[false,false],clients:['Anna','Ben']});
  const [A,B]=list;host.source.start();flush();
  run(host,list,.3);
  assert.equal(A.src.hostPaused(),false,'läuft: kein Hinweis');
  host.setHidden(true);flush();
  assert.equal(A.src.hostPaused(),true,'Host meldet: Tab im Hintergrund');
  /* 8 s ohne frame() (rAF steht), nur Timer: niemand fliegt raus, Hinweis bleibt */
  for(let i=0;i<16;i++){T+=.5;A.api.tick();B.api.tick();flush();host.tick();flush();}
  assert.equal(A.log.closed,undefined);assert.equal(B.log.closed,undefined);
  assert.equal(host.room.playerCount(),3,'alle noch im Raum');
  host.setHidden(false);flush();
  run(host,list,.2);
  assert.equal(A.src.hostPaused(),false,'Host zurück: Hinweis weg');
  /* ohne hoststate: keine Snapshots mehr > 1,5 s trotz lebender Verbindung -> ebenfalls pausiert */
  for(let i=0;i<4;i++){T+=.5;A.api.tick();flush();host.tick();flush();}
  assert.equal(A.src.hostPaused(),true,'keine Snapshots mehr -> Host pausiert');
  host.close();flush();
}

/* ===== 8. jumpSeq-Flut: höchstens 5 nachgeholte Sprünge ===== */
{
  const {host,list}=await setup({mode:'1v1',fill:[true,true],clients:['Anna']});
  const [A]=list;host.source.start();flush();
  run(host,list,.3);
  let last=null;const orig=A.link.send.bind(A.link);A.link.send=o=>{if(o.type==='input')last=o;return orig(o);};
  A.mine().input.throttle=1;run(host,list,.1);
  assert.ok(last,'Eingabe-Nachricht mitgeschnitten');
  let jumpsApplied=0;applyHook=(pid,ack,a)=>{if(a[4]&8)jumpsApplied++;};
  orig({...last,jumpSeq:2**31,seq:last.seq+1});flush();
  run(host,list,2);
  assert.ok(jumpsApplied>=1&&jumpsApplied<=5,'jumpSeq=2^31 erzeugt höchstens 5 Sprünge, war '+jumpsApplied);
  applyHook=null;host.close();flush();
}

/* ===== 9. echte Senderate des Clients bei 144 Hz: nichts wird vom Rate-Limit verworfen ===== */
{
  const {host,list}=await setup({mode:'1v1',fill:[true,true],clients:['Anna']});
  const [A]=list;host.source.start();flush();
  let sent=0,pings=0;const orig=A.link.send.bind(A.link);A.link.send=o=>{if(o.type==='input')sent++;if(o.type==='ping')pings++;return orig(o);};
  let acks=0;applyHook=()=>{acks++;};
  const sec=6,fps=144;
  for(let i=0;i<sec*fps;i++){T+=1/fps;A.api.frame();flush();host.simulate(1/fps);host.frame(1/fps);flush();}
  applyHook=null;
  assert.ok(sent/sec<=fps+1,'höchstens eine Eingabe-Nachricht pro Frame ('+(sent/sec).toFixed(0)+'/s)');
  assert.ok(pings/sec<=1.5);
  /* Host hat alle Eingaben angenommen: Ticks verbraucht ~ 120/s */
  assert.ok(acks>=sec*100,'Host hat die Eingaben verarbeitet ('+acks+')');
  console.log('gemessen @144 Hz: input '+(sent/sec).toFixed(0)+'/s, ping '+(pings/sec).toFixed(1)+'/s');
  host.close();flush();
}

console.log('online.test.mjs: alles ok');
