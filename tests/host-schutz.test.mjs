/* Schutz gegen fremde Nachrichten: node tests/host-schutz.test.mjs (ohne Browser, ohne Netz)
   Rate-Limit, Namen, Snapshot-Grenzen, Lobby-Zustand. */
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {createHost} from '../js/net/host.js';
import {createClient} from '../js/net/client.js';
import {cleanName,uniqueName,cleanLobby} from '../js/net/protocol.js';
import {decodeSnapshot,decodeOwn,applyOwn,encodeSnapshot,encodeOwn,SNAP_MAX} from '../js/net/snapshot.js';
import {createRoom} from '../js/net/room.js';
import {NET} from '../js/config/net.js';
import {GAME_VERSION,PROTOCOL} from '../js/config/version.js';
import * as PHYS from '../js/physics.js';

/* ---------- Fake-Link ---------- */
function mkLink(){return{sent:[],dataFn:null,closeFn:null,closed:false,
  send(o){this.sent.push(JSON.parse(JSON.stringify(o)));return true;},onData(f){this.dataFn=f;},onClose(f){this.closeFn=f;},close(){this.closed=true;},isOpen(){return!this.closed;},
  recv(m){this.dataFn(m);}};}
let T=1000;const now=()=>T;
const hello=(name)=>({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,name,driver:'rene',skin:'standard'});
function joined(host,name){const l=mkLink();host.addLink(l);l.recv(hello(name));assert.ok(l.sent.some(m=>m.type==='welcome'),'welcome für '+name);return l;}

/* ===== 1. Rate-Limit ===== */
{
  const toasts=[];
  const host=createHost({tickEvery:0,now,profile:{name:'Host'},ui:{toast:t=>toasts.push(t)}});
  const l=joined(host,'Anna');
  const R=NET.rateLimit;
  /* Flut: nur der Vorrat (burst) kommt durch, nichts stürzt ab, niemand fliegt raus */
  for(let i=0;i<5000;i++)l.recv({type:'rematch'});
  assert.equal(toasts.length,R.input.burst,'Flut: nur burst Nachrichten');
  assert.ok(!l.closed,'kein Kick');
  for(let i=0;i<500;i++)l.recv({type:'ping',t:1});
  assert.equal(l.sent.filter(m=>m.type==='pong').length,R.ping.burst,'ping-Flut begrenzt');
  const lob0=l.sent.filter(m=>m.type==='lobby').length;
  for(let i=0;i<300;i++)l.recv({type:'profile',name:'N'+i,driver:'rene',skin:'standard'});
  const lob=l.sent.filter(m=>m.type==='lobby').length-lob0;
  assert.equal(lob,R.lobby.burst,'Lobby-Flut: nur burst Änderungen');
  /* Vorrat füllt sich wieder auf */
  toasts.length=0;T+=10;
  for(let i=0;i<5000;i++)l.recv({type:'rematch'});
  assert.equal(toasts.length,R.input.burst,'nach Pause wieder volles burst');
  host.close();
}
/* normale Spielrate verwirft NICHTS: 240 Nachrichten/s (der echte Client sendet höchstens 120/s), 1 ping/s, Lobby 2/s, 20 s,
   dazu ein Lag-Stau (2 s lang nichts, dann alles gebündelt) */
{
  const toasts=[];
  const host=createHost({tickEvery:0,now,profile:{name:'Host'},ui:{toast:t=>toasts.push(t)}});
  const l=joined(host,'Anna');
  let sentGame=0,pings=0,lobbyMsgs=0;
  const hz=240,sec=20;
  for(let i=0;i<sec*hz;i++){
    T+=1/hz;
    if(i>=5*hz&&i<7*hz)continue; /* Lag: keine Zustellung */
    const n=i===7*hz?2*hz+1:1;   /* danach kommt der Stau auf einmal */
    for(let k=0;k<n;k++){l.recv({type:'rematch'});sentGame++;}
    if(i%hz===0){l.recv({type:'ping',t:i});pings++;}
    if(i%(hz/2)===0){l.recv({type:'profile',name:'Anna',driver:'rene',skin:'standard'});lobbyMsgs++;}
  }
  assert.equal(toasts.length,sentGame,'normale Rate: nichts verworfen (Spiel)');
  assert.equal(l.sent.filter(m=>m.type==='pong').length,pings,'normale Rate: kein ping verworfen');
  assert.ok(lobbyMsgs>30);
  host.close();
}

/* ===== 2. Namen ===== */
assert.equal(cleanName('Be​n'),'Ben');
assert.equal(cleanName('‮NeB‬'),'NeB');
assert.equal(cleanName('a⁠⁦b﻿c­d'),'abcd');
assert.equal(cleanName('x\u0085y\u009fz\u0000\u007f'),'xyz');
assert.equal(cleanName('  Ben \t  Müller  '),'Ben Müller');
assert.equal(cleanName('​‏‮'),'Spieler');
assert.equal(cleanName('​','Host'),'Host');
assert.equal(cleanName('x'.repeat(50)).length,20);
assert.equal(cleanName(null),'Spieler');
assert.equal(cleanName('Ärger Ünder'),'Ärger Ünder');
assert.equal(uniqueName('Ben',['ben']),'Ben 2');
assert.equal(uniqueName('Ben',['BEN','ben 2']),'Ben 3');
assert.equal(uniqueName('Ben',['Anna']),'Ben');
{const n=uniqueName('x'.repeat(20),['x'.repeat(20)]);assert.ok(n.length<=20&&n.endsWith(' 2')&&n!=='x'.repeat(20));}
{
  const r=createRoom({hostProfile:{name:'Ben'}});
  const J=(pid,name)=>r.join(pid,{version:GAME_VERSION,protocol:PROTOCOL,name,driver:'rene',skin:'standard'});
  J('p1','ben');J('p2','BEN');J('p3','Ben​');
  assert.deepEqual(r.lobbyState().players.map(p=>p.name),['Ben','ben 2','BEN 3','Ben 4'],'Host zählt mit, Groß-/Kleinschreibung egal');
  r.setProfile('p2',{name:'BEN'});assert.equal(r.getPlayer('p2').name,'BEN 3','erneutes Setzen bleibt eindeutig');
  r.setProfile('p2',{name:'Anna'});assert.equal(r.getPlayer('p2').name,'Anna');
  r.setProfile('p3',{name:'anna'});assert.equal(r.getPlayer('p3').name,'anna 2');
  assert.ok(r.lobbyState().players.every(p=>p.name.length<=20));
  const r2=createRoom({hostProfile:{name:'y'.repeat(20)}});
  r2.join('p1',{version:GAME_VERSION,protocol:PROTOCOL,name:'y'.repeat(20),driver:'rene',skin:'standard'});
  assert.ok(r2.lobbyState().players.every(p=>p.name.length<=20));
  assert.notEqual(r2.getPlayer('p1').name,r2.getPlayer('host').name);
}

/* ===== 3. Snapshot-Grenzen ===== */
const world=()=>({tick:5,time:1.5,game:{state:'play',timeLeft:100,overtime:false,score:[1,2],cdT:0,goalT:0,timeScale:1,ballActive:true,kickoff:false},
  ball:{pos:[0,2,0],vel:[1,0,3],q:[0,0,0,1],ang:[0,1,0]},
  cars:[{key:'0:0',pos:[1,1,1],q:[0,0,0,1],vel:[0,0,5],boost:50,onSurf:true,boosting:false,dead:false,sup:false,steer:.5,emote:null,goals:0,touches:1,demos:0}],pads:[true,false,true,true]});
const enc=()=>JSON.parse(JSON.stringify(encodeSnapshot(world())));
{
  const ok=decodeSnapshot(enc());assert.ok(ok,'gültiger Snapshot geht durch');
  /* Langzeit: Host-Tick und Host-Zeit nach 5 h Hosten (Tick 2,16 Mio., Zeit 18 000 s) */
  {const d=enc();d.n=120*3600*5;d.T=18000;const w=decodeSnapshot(d);assert.ok(w&&w.tick===d.n,'Snapshot nach 5 h Hosten bleibt gültig');}
  {const d=enc();d.n=-1;assert.equal(decodeSnapshot(d),null,'negativer Tick verworfen');}
  {const d=enc();d.n=1.5;assert.equal(decodeSnapshot(d),null,'Tick muss ganzzahlig sein');}
  assert.equal(ok.cars.length,1);
  for(const v of [1e308,-1e308,SNAP_MAX*2,Infinity,NaN,null,'1']){
    for(const path of [['b',0],['b',4],['c',0,1],['c',0,8],['c',0,11],['g',1],['T'],['n'],['c',0,5]]){
      if(v===SNAP_MAX*2&&(path[0]==='T'||path[0]==='n'))continue; /* Tick/Zeit wachsen mit der Spieldauer: eigene Grenze, siehe unten */
      const d=enc();let o=d;for(let i=0;i<path.length-1;i++)o=o[path[i]];o[path[path.length-1]]=v;
      assert.equal(decodeSnapshot(d),null,'verworfen: '+JSON.stringify(path)+'='+v);
    }
  }
  {const d=enc();d.b=d.b.slice(0,5);assert.equal(decodeSnapshot(d),null);}
  {const d=enc();d.b=new Array(500).fill(1);assert.equal(decodeSnapshot(d),null);}
  {const d=enc();d.c[0]=d.c[0].slice(0,10);assert.equal(decodeSnapshot(d),null);}
  {const d=enc();d.c[0]=d.c[0].concat(new Array(100).fill(1));assert.equal(decodeSnapshot(d),null);}
  {const d=enc();d.g=[];assert.equal(decodeSnapshot(d),null);}
  /* Null-Quaternion wird zur Einheit, boost/steer gekappt */
  {const d=enc();d.c[0][4]=d.c[0][5]=d.c[0][6]=d.c[0][7]=0;d.c[0][11]=9999;d.c[0][13]=99999;const w=decodeSnapshot(d);
   assert.deepEqual(w.cars[0].q,[0,0,0,1]);assert.equal(w.cars[0].boost,100);assert.equal(w.cars[0].steer,1);}
  /* Emote: unbekannter Name wird verworfen, das Auto bleibt */
  for(const n of ['__proto__','constructor','toString','nope']){const d=enc();d.c[0].push(n,1.5);const w=decodeSnapshot(d);assert.ok(w&&w.cars.length===1);assert.equal(w.cars[0].emote,null,n);}
  {const d=enc();d.c[0].push('winken',1.5);assert.deepEqual(decodeSnapshot(d).cars[0].emote,{name:'winken',t:1.5});}
  {const d=enc();d.c[0].push('winken',1e9);assert.equal(decodeSnapshot(d).cars[0].emote,null,'Zeit außerhalb der Grenze: Emote verworfen');}
  {const d=enc();d.c[0].push('winken',99);assert.equal(decodeSnapshot(d).cars[0].emote.t,10,'Emote-Zeit gekappt');}
}
/* eigener Zustand (decodeOwn / applyOwn): kein halb beschriebenes Auto */
{
  const fields=PHYS.CAR_SIM_FIELDS;
  assert.ok(fields&&fields.length,'physics.js liefert CAR_SIM_FIELDS');
  const mkCar=()=>{const c={pos:new THREE.Vector3(1,2,3),vel:new THREE.Vector3(4,5,6),q:new THREE.Quaternion(),ang:new THREE.Vector3(),n:new THREE.Vector3(0,1,0),dead:0};
    for(const f of fields)if(!(f in c))c[f]=0;
    c.onSurf=true;c.boosting=false;c.sup=false;c.jumping=false;c.canFlip=true;c.hasFlipped=false;c.didJump=false;c.boost=33;return c;};
  const c=mkCar();
  const good=JSON.parse(JSON.stringify(encodeOwn(c,7)));
  const own=decodeOwn(good);assert.ok(own,'gültiger eigener Zustand');
  /* Langzeit: ack (Eingabe-Nummer) wächst mit 120/s, nach Stunden weit über SNAP_MAX, muss gültig bleiben */
  {const b=JSON.parse(JSON.stringify(encodeOwn(c,120*3600*5)));assert.ok(decodeOwn(b),'ack nach 5 h Spiel bleibt gültig');}
  {const b=good.slice();b[0]=2**31+1;assert.equal(decodeOwn(b),null,'ack über 2^31 verworfen');}
  const snap=()=>JSON.stringify(c);
  const before=snap();
  assert.equal(applyOwn(c,own),true);assert.equal(snap(),before,'gleicher Zustand zurück');
  /* Länge falsch (zu kurz/zu lang): applyOwn schreibt NICHTS */
  for(const bad of [good.slice(0,-3),good.slice(0,5),good.concat([1,2,3])]){
    const o=decodeOwn(bad);const d0=snap();
    if(o){assert.equal(applyOwn(c,o),false);assert.equal(snap(),d0,'nichts geschrieben');}
  }
  /* 1e308 und NaN: schon decodeOwn lehnt ab */
  {const b=good.slice();b[3]=1e308;assert.equal(decodeOwn(b),null);}
  {const b=good.slice();b[4]=null;assert.equal(decodeOwn(b),null);}
  /* Null-Quaternion: applyOwn lehnt ab, Auto unverändert */
  {let iq=2;for(const f of fields){if(f==='q')break;const v=c[f];iq+=v&&v.isQuaternion?4:v&&v.isVector3?3:1;}
   const b2=good.slice();for(let k=0;k<4;k++)b2[iq+k]=0;const o2=decodeOwn(b2);const d0=snap();
   assert.equal(applyOwn(c,o2),false);assert.equal(snap(),d0,'Null-Quaternion: Auto unverändert');}
  for(const k of ['pos','vel','q'])for(const a of ['x','y','z'])assert.ok(Number.isFinite(c[k][a]),k+a);
  assert.ok(!Object.values(c).some(v=>v===undefined||(typeof v==='number'&&Number.isNaN(v))),'kein NaN/undefined im Auto');
}

/* ===== 4. Lobby-Zustand ===== */
{
  const r=createRoom({hostProfile:{name:'Host'}});
  const good=JSON.parse(JSON.stringify(r.lobbyState()));
  const cl=cleanLobby(good);assert.ok(cl);
  assert.deepEqual(cl.players,good.players);
  assert.deepEqual(cl.slots,good.slots.map(s=>({...s})));
  assert.deepEqual(cl.cfg,good.cfg);assert.equal(cl.phase,'lobby');assert.equal(cl.canStart,good.canStart);
  for(const bad of [null,undefined,0,'x',[],{},{phase:'lobby'},{...good,phase:'__proto__'},{...good,players:{}},{...good,players:[null,5,'x',{}]},
    {...good,cfg:null},{...good,cfg:{...good.cfg,mode:'constructor'}},{...good,slots:'abc'},{...good,host:{}},{...good,cfg:{mode:'1v1',matchLen:'x',diff:'normal',fill:[1]}}])
    assert.equal(cleanLobby(bad),null,JSON.stringify(bad));
  /* Müll-Einträge fliegen raus, der Rest bleibt */
  const mixed=cleanLobby({...good,players:[...good.players,null,{pid:5},{pid:'__x y'},{pid:'p9',name:{}}],slots:[...good.slots,null,{team:9},'x'],spectators:'nope',manual:{'0:0':'bot','x':'y'}});
  assert.ok(mixed);assert.equal(mixed.players.length,good.players.length+1);assert.equal(mixed.players.at(-1).name,'[object Object]'.slice(0,20));
  assert.equal(mixed.slots.length,good.slots.length);assert.deepEqual(mixed.spectators,[]);assert.deepEqual(mixed.manual,{'0:0':'bot'});
  assert.equal(Object.getPrototypeOf(mixed.manual),Object.prototype);

  /* Client: kaputte lobby-/welcome-Nachrichten werfen nicht und lassen den Zustand heil */
  const l=mkLink();const errs=[];
  const state={G:{state:'menu',score:[0,0]},cars:[],ball:{pos:new THREE.Vector3(),vel:new THREE.Vector3(),angVel:new THREE.Vector3(),q:new THREE.Quaternion()},pads:[]};
  const api=createClient({link:l,profile:{name:'A'},now,state,tickEvery:0,emit:()=>{},game:{},ui:{},onClosed:()=>{}});
  const src=api.source;
  l.recv({type:'welcome',pid:'p1',room:{}});
  assert.equal(src.state(),null,'welcome mit leerem Zustand wird ignoriert');
  l.recv({type:'welcome',pid:'p1',room:good});
  assert.ok(src.state()&&Array.isArray(src.state().players));
  for(const st of [{},{players:5},{...good,players:[null,{pid:'p1'}],slots:{}},{...good,cfg:{}},[],null]){
    try{l.recv({type:'lobby',state:st});}catch(e){errs.push(e);}
    const s=src.state();assert.ok(s&&Array.isArray(s.players)&&Array.isArray(s.slots)&&s.cfg&&Array.isArray(s.cfg.fill),'Zustand bleibt gültig');
  }
  assert.equal(errs.length,0,'keine Ausnahme: '+errs.map(e=>e&&e.message));
  l.recv({type:'lobby',state:{...good,cfg:{...good.cfg,matchLen:300}}});assert.equal(src.state().cfg.matchLen,300,'gültige Änderung kommt an');
  if(api.leave)api.leave();
}

/* ---------- Fahrmodell im hello (0.9.5): Host und Client müssen dasselbe Modell rechnen, das Feld muss bis zu room.join durchkommen ---------- */
{
  const {H}=await import('../js/config/handling.js');const old=H.MODEL;H.MODEL='rs4';
  try{
    const host=createHost({tickEvery:0,now,profile:{name:'Host'},ui:{toast(){}}});
    const ok=mkLink();host.addLink(ok);ok.recv({...hello('Gleich'),model:'rs4'});
    assert.ok(ok.sent.some(m=>m.type==='welcome'),'gleiches Modell rs4: Beitritt klappt');
    const bad=mkLink();host.addLink(bad);bad.recv({...hello('Alt'),model:'alt'});
    assert.ok(bad.sent.some(m=>m.type==='reject'&&m.reason==='version'),'anderes Modell: abgelehnt');
    const none=mkLink();host.addLink(none);none.recv(hello('Ohne'));
    assert.ok(none.sent.some(m=>m.type==='reject'&&m.reason==='version'),'ohne Modell (alte Seite) = alt: abgelehnt');
    if(host.net&&host.net.leave)host.net.leave();
  }finally{H.MODEL=old;}
}

console.log('host-schutz.test.mjs: alles ok');
