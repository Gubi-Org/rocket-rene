/* Netz-Logik: node tests/netz.test.mjs (Raumcode, Protokoll, Snapshots, SnapBuffer, Raum) */
import assert from 'node:assert/strict';
import {makeRoomCode,isRoomCode,normalizeCode,peerIdFor,parseHash,inviteLink,CODE_ALPHABET,validate,makeInput,packInput,unpackInput,jumpPressedNow,cleanName} from '../js/net/protocol.js';
import {encodeSnapshot,decodeSnapshot,SnapBuffer,worldFromGame,slerp,offsetFromPong} from '../js/net/snapshot.js';
import {createRoom,MSG_VERSION} from '../js/net/room.js';
import {GAME_VERSION,PROTOCOL} from '../js/config/version.js';

/* ---- Raumcode ---- */
for(let i=0;i<500;i++){const c=makeRoomCode();assert.equal(c.length,5);assert.ok(isRoomCode(c));assert.ok(!/[01OIL]/.test(c));}
assert.ok(!/[01OIL]/.test(CODE_ALPHABET));
assert.equal(makeRoomCode(()=>0),'AAAAA');assert.equal(makeRoomCode(()=>0.9999999).length,5);
assert.ok(!isRoomCode('ABCD'));assert.ok(!isRoomCode('ABCD0'));assert.ok(!isRoomCode('abcde'));assert.ok(!isRoomCode(null));
assert.equal(normalizeCode(' ab c d e '),'ABCDE');
assert.equal(peerIdFor('ABCDE'),'rocketrene-abcde');assert.match(peerIdFor('ABCDE'),/^[a-z0-9-]+$/);
assert.equal(parseHash('#raum-ABCDE'),'ABCDE');assert.equal(parseHash('#raum-abcde'),'ABCDE');
assert.equal(parseHash('#raum-ABCD0'),null);assert.equal(parseHash('#foo'),null);assert.equal(parseHash(''),null);
assert.equal(inviteLink('https://x.de/spiel/#alt','ABCDE'),'https://x.de/spiel/#raum-ABCDE');
assert.equal(parseHash('#'+inviteLink('https://x.de/','FGHJK').split('#')[1]),'FGHJK');

/* ---- Validierer ---- */
const inp=makeInput(5,12.5,[packInput({throttle:1,steer:-.5,pitch:0,roll:0,boost:true,slide:false,jumpHeld:true},false),packInput({throttle:1,steer:-.5,pitch:0,roll:0,boost:true,slide:false,jumpHeld:true},true)],3,77);
assert.ok(validate(inp,'client').ok);
assert.ok(!validate({...inp,list:[[0,101,0,0,0]]},'client').ok);
assert.ok(!validate({...inp,list:[[NaN,0,0,0,0]]},'client').ok);
assert.ok(!validate({...inp,list:[[0,0,0,0,16]]},'client').ok);
assert.ok(!validate({...inp,list:[[0,0,0,0]]},'client').ok);
assert.ok(!validate({...inp,list:[]},'client').ok);
assert.ok(!validate({...inp,list:Array(41).fill([0,0,0,0,0])},'client').ok);
assert.ok(validate({...inp,list:Array(40).fill([100,-100,0,50,15])},'client').ok);
assert.ok(!validate({...inp,e:-1},'client').ok);
assert.deepEqual(unpackInput(packInput({throttle:1,steer:-.5,pitch:.123,roll:0,boost:true,slide:false,jumpHeld:true},true),{}),{throttle:1,steer:-.5,pitch:.12,roll:0,boost:true,slide:false,jumpHeld:true,jumpPressed:true},'Eingabe packen/entpacken');
const {jumpSeq,...ohne}=inp;assert.ok(!validate(ohne,'client').ok);
assert.ok(!validate({type:'unbekannt'},'client').ok);
assert.ok(!validate(null,'client').ok);assert.ok(!validate('x','host').ok);assert.ok(!validate([],'client').ok);
assert.ok(!validate({type:'profile',name:'x'.repeat(5000),driver:'rene',skin:'standard'},'client').ok);
assert.ok(!validate({type:'profile',name:'ok',driver:'a b',skin:'standard'},'client').ok);
assert.ok(validate({type:'hello',version:'0.5.0',protocol:1,name:'Ben',driver:'rene',skin:'standard'},'client').ok);
assert.ok(!validate({type:'hello',version:'0.5.0',protocol:1,name:'Ben',driver:'rene'},'client').ok);
assert.ok(validate({type:'team',team:1},'client').ok);assert.ok(!validate({type:'team',team:2},'client').ok);
assert.ok(validate({type:'chat',i:3},'client').ok);assert.ok(!validate({type:'chat',i:4},'client').ok);
assert.ok(validate({type:'ping',t:1},'client').ok);assert.ok(validate({type:'rematch'},'client').ok);
assert.ok(validate({type:'reject',reason:'version'},'host').ok);assert.ok(!validate({type:'reject',reason:'xyz'},'host').ok);
assert.ok(!validate({type:'input',seq:1},'host').ok); // Richtung falsch
assert.ok(!validate({type:'snap',blob:'x'.repeat(10000)},'host').ok);
assert.ok(validate({type:'bye',reason:'hostLeft'},'host').ok);
assert.equal(cleanName('  <b>Ben</b>\n '),'bBen/b');assert.equal(cleanName('   '),'Spieler');
assert.ok(jumpPressedNow(3,4));assert.ok(!jumpPressedNow(4,4));

/* ---- Snapshot ---- */
const V=(x,y,z)=>({x,y,z}),Q=(x,y,z,w)=>({x,y,z,w});
function game3v3(){
  const cars=[];
  for(let i=0;i<6;i++){
    const a=i*.7,l=Math.hypot(.1,Math.sin(a),.3,Math.cos(a));
    cars.push({team:i%2,pos:V(10.123456+i*7,0.7312,-20.98765+i),vel:V(30.4567,0.01,-12.3456),q:Q(.1/l,Math.sin(a)/l,.3/l,Math.cos(a)/l),boost:33.4+i*10,onSurf:i%2===0,boosting:i===2,dead:i===5?1.2:0,sup:i===1,
      input:{steer:i/10-.2},emote:i===3?{name:'facepalm',t:1.23}:{name:null,t:0},goals:i,touches:i*3,demos:i%2});
  }
  const pads=[];for(let i=0;i<34;i++)pads.push({t:i%5===0?3:0});
  return worldFromGame({G:{state:'play',timeLeft:123.456,overtime:false,score:[2,1],cdT:0,goalT:0,timeScale:1,ballActive:true,kickoff:false},
    cars,ball:{pos:V(1.23456,10.5555,-3.3333),vel:V(60.1234,5,-20),q:Q(0,0,0,1),angVel:V(1.234,-2.2,0)},pads,tick:1234,time:56.789012});
}
const w=game3v3();
const enc=encodeSnapshot(w);
const json=JSON.stringify(enc);
console.log('Snapshot 3v3:',json.length,'Byte JSON');
assert.ok(json.length<1500,'Snapshot zu gross: '+json.length);
const dec=decodeSnapshot(JSON.parse(json));
assert.ok(dec);
assert.equal(dec.tick,1234);assert.ok(Math.abs(dec.time-w.time)<.001);
assert.equal(dec.game.state,'play');assert.deepEqual(dec.game.score,[2,1]);assert.ok(Math.abs(dec.game.timeLeft-123.456)<.01);
for(let k=0;k<3;k++){assert.ok(Math.abs(dec.ball.pos[k]-w.ball.pos[k])<=.006);assert.ok(Math.abs(dec.ball.vel[k]-w.ball.vel[k])<=.006);}
assert.equal(dec.cars.length,6);
dec.cars.forEach((c,i)=>{
  const o=w.cars[i];assert.equal(c.key,o.key);
  for(let k=0;k<3;k++){assert.ok(Math.abs(c.pos[k]-o.pos[k])<=.006);assert.ok(Math.abs(c.vel[k]-o.vel[k])<=.06);}
  for(let k=0;k<4;k++)assert.ok(Math.abs(c.q[k]-o.q[k])<=.002);
  assert.ok(Math.abs(c.boost-o.boost)<=.5);assert.equal(c.onSurf,o.onSurf);assert.equal(c.boosting,o.boosting);assert.equal(c.dead,o.dead);assert.equal(c.sup,o.sup);
  assert.ok(Math.abs(c.steer-o.steer)<=.006);assert.equal(c.goals,o.goals);assert.equal(c.touches,o.touches);assert.equal(c.demos,o.demos);
  assert.deepEqual(c.emote&&c.emote.name,o.emote&&o.emote.name);
});
assert.deepEqual(dec.pads,w.pads);
assert.equal(w.cars[0].key,'0:0');assert.equal(w.cars[1].key,'1:0');assert.equal(w.cars[2].key,'0:1');
assert.equal(decodeSnapshot({}),null);assert.equal(decodeSnapshot(null),null);
assert.equal(decodeSnapshot({...enc,g:[1,2]}),null);
assert.equal(decodeSnapshot({...enc,p:[34,'zz']}),null);
assert.equal(decodeSnapshot({...enc,c:[['x',NaN]]}),null);

/* ---- SnapBuffer ---- */
function mk(time,x){
  const s=JSON.parse(JSON.stringify(dec));s.time=time;s.tick=Math.round(time*30);
  s.ball.pos=[x,5,0];s.ball.vel=[10,0,0];
  s.cars=[{key:'0:0',pos:[x,1,0],q:[0,0,0,1],vel:[10,0,0],boost:50,onSurf:true,boosting:false,dead:false,sup:false,steer:0,goals:0,touches:0,demos:0,emote:null}];
  return s;
}
{
  const buf=new SnapBuffer({delay:.1});
  assert.equal(buf.sample(0),null);
  buf.push(mk(10.00,0),100.00);buf.push(mk(10.05,1),100.05);buf.push(mk(10.10,2),100.10);
  // offset = 90; now=100.125 -> Host-Zeit 100.125-90-.1 = 10.025 -> Mitte zwischen den ersten beiden
  const mid=buf.sample(100.125);assert.ok(Math.abs(mid.meta.hostTime-10.025)<1e-9);
  assert.ok(Math.abs(mid.ball.pos[0]-.5)<1e-9);assert.ok(Math.abs(mid.cars[0].pos[0]-.5)<1e-9);assert.equal(mid.meta.extrapolated,false);
  // Extrapolation begrenzt (max 0.1 s)
  const ex=buf.sample(100.10+.1+.05);assert.equal(ex.meta.extrapolated,true);assert.ok(Math.abs(ex.ball.pos[0]-(2+10*.05))<1e-9);
  const far=buf.sample(105);assert.ok(Math.abs(far.ball.pos[0]-(2+10*.1))<1e-9);
  // alt/doppelt ignorieren
  buf.push(mk(10.05,99),100.2);assert.equal(buf.snaps.length,3);
  // alte Eintraege verwerfen
  for(let i=1;i<=60;i++)buf.push(mk(10.1+i*.05,i),100.1+i*.05);
  assert.ok(buf.snaps.length<=25,'Puffer waechst: '+buf.snaps.length);
  // Uhr: gleitendes Minimum
  const b2=new SnapBuffer();b2.push(mk(1,0),11.3);b2.push(mk(2,0),12.1);b2.push(mk(3,0),13.5);
  assert.ok(Math.abs(b2.clockOffset-10.1)<1e-9);
  assert.ok(Math.abs(offsetFromPong(10,10.1,5)-(10.1-5.05))<1e-9);
}
{ // Teleport (Anstoss/Respawn) wird nicht interpoliert
  const buf=new SnapBuffer({delay:.1});
  buf.push(mk(10,0),100);buf.push(mk(10.05,100),100.05);
  const s=buf.sample(100.125); // Host-Zeit 10.025
  assert.equal(s.ball.pos[0],0);assert.equal(s.cars[0].pos[0],0);
  const s2=buf.sample(100.2); // Host-Zeit 10.1 > letzter Snapshot
  assert.ok(s2.ball.pos[0]>=100);
}
{ // slerp
  const h=Math.SQRT1_2,r=slerp([0,0,0,1],[0,h,0,h],.5);
  assert.ok(Math.abs(Math.hypot(...r)-1)<1e-9);assert.ok(Math.abs(r[1]-Math.sin(Math.PI/8))<1e-9);
  const neg=slerp([0,0,0,1],[0,0,0,-1],.5);assert.ok(Math.abs(Math.abs(neg[3])-1)<1e-9);
}

/* ---- Raum ---- */
const hello=(o={})=>({version:GAME_VERSION,protocol:PROTOCOL,name:'Gast',driver:'rene',skin:'standard',...o});
const kinds=s=>s.map(x=>x.team+':'+x.idx+'='+x.kind).join(' ');
{
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'1v1'}});
  let x=r.join('a',hello({version:'0.0.1'}));
  assert.equal(x.ok,false);assert.equal(x.reject.reason,'version');assert.equal(x.reject.msg,MSG_VERSION);
  x=r.join('a',hello({protocol:99}));assert.equal(x.reject.reason,'version');
  assert.equal(r.playerCount(),1);
  x=r.join('a',hello());assert.ok(x.ok);assert.equal(r.playerCount(),2);
  assert.equal(r.getPlayer('a').team,1);
  assert.ok(x.events.some(e=>e.type==='lobby'));
  r.leave('a');assert.equal(r.playerCount(),1);
  // voll (max. 6 Menschen)
  for(let i=0;i<5;i++)assert.ok(r.join('p'+i,hello()).ok);
  assert.equal(r.join('zu',hello()).reject.reason,'full');
}
{ // 2v1 ohne Bots startbar
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'2v2',fill:[false,false]}});
  r.join('a',hello());r.join('b',hello());
  assert.ok(r.canStartGame());
  const st=r.startGame(42);
  assert.ok(st);assert.equal(st.seed,42);assert.equal(r.phase,'game');
  assert.equal(st.slots.filter(s=>s.kind==='human').length,3);assert.equal(st.slots.filter(s=>s.kind==='empty').length,1);
  // Team ohne Spieler -> nicht startbar
  const r2=createRoom({hostProfile:{name:'Host'},cfg:{mode:'1v1',fill:[false,false]}});
  assert.ok(!r2.canStartGame());assert.equal(r2.startGame(1),null);
  r2.join('a',hello());assert.ok(r2.canStartGame());
  assert.ok(!r2.canStartGame({requireReady:true}));r2.setReady('a',true);assert.ok(r2.canStartGame({requireReady:true}));
}
{ // 2v2 mit einem Bot
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'2v2',fill:[false,true]}});
  r.join('a',hello());r.join('b',hello());
  const st=r.startGame(1);
  assert.equal(kinds(st.slots),'0:0=human 0:1=human 1:0=human 1:1=bot');
}
{ // Verlassen im Spiel: fill=true -> Bot
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'2v2',fill:[true,true]}});
  r.join('a',hello());r.join('b',hello());
  r.startGame(1);
  const res=r.leave('b');
  const ev=res.events.find(e=>e.type==='botTakesOver');assert.ok(ev);assert.equal(ev.slot.kind,'bot');assert.equal(ev.slot.driver,'sigma');
  assert.equal(r.phase,'game');
  assert.equal(kinds(r.roster()),'0:0=human 0:1=bot 1:0=human 1:1=bot');
  // Mensch tritt bei -> ersetzt Bot seines Teams
  const j=r.join('c',hello());const t=r.getPlayer('c').team;
  const rep=j.events.find(e=>e.type==='humanReplacesBot');assert.ok(rep);assert.equal(rep.slot.team,t);assert.equal(rep.slot.pid,'c');
  assert.equal(r.roster().find(s=>s.pid==='c').kind,'human');
}
{ // fill=false -> Slot leer, Spiel laeuft; letzter Spieler eines Teams -> teamEmpty
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'2v2',fill:[false,false]}});
  r.join('a',hello());r.join('b',hello());
  assert.equal(r.getPlayer('a').team,1);assert.equal(r.getPlayer('b').team,0);
  r.startGame(1);
  let res=r.leave('b');
  assert.ok(res.events.some(e=>e.type==='slotEmpty'));assert.ok(!res.events.some(e=>e.type==='teamEmpty'));
  assert.equal(r.phase,'game');assert.equal(r.roster().filter(s=>s.kind==='empty').length,2);
  res=r.leave('a');
  const te=res.events.find(e=>e.type==='teamEmpty');assert.ok(te);assert.equal(te.team,1);
  assert.equal(r.phase,'end');assert.equal(r.result.reason,'teamEmpty');
}
{ // Zuschauer im Spiel, Team/Slot/Config, Rematch
  const r=createRoom({hostProfile:{name:'Host'},cfg:{mode:'1v1',fill:[false,false]}});
  r.join('a',hello());
  r.startGame(1);
  const j=r.join('s',hello());assert.ok(j.events.some(e=>e.type==='spectator'));
  assert.ok(r.lobbyState().players.find(p=>p.pid==='s').spectator);
  r.endGame({reason:'time'});assert.equal(r.phase,'end');
  const st=r.rematch(7);assert.equal(r.phase,'game');assert.equal(st.seed,7);
  r.endGame({});assert.equal(r.rematch(),null);assert.equal(r.phase,'lobby');
  assert.equal(r.setTeam('a',0).ok,false); // Team 0 ist in 1v1 mit dem Host voll
  r.setConfig({mode:'2v2',matchLen:300,diff:'profi',fill:[true,false]});
  assert.equal(r.cfg.mode,'2v2');assert.equal(r.cfg.matchLen,300);assert.equal(r.cfg.diff,'profi');assert.deepEqual(r.cfg.fill,[true,false]);
  r.setConfig({mode:'9v9',diff:'xx'});assert.equal(r.cfg.mode,'2v2');assert.equal(r.cfg.diff,'profi');
  assert.equal(r.setTeam('a',0).ok,false);assert.ok(r.setTeam('s',1).ok);assert.equal(r.getPlayer('s').team,1);
  r.setSlot(0,1,'empty');r.setSlot(1,0,'bot');
  const ls=r.lobbyState();assert.equal(ls.slots.length,4);assert.ok(ls.canStart);
  assert.equal(ls.slots.find(s=>s.team===0&&s.idx===1).kind,'empty');
  assert.ok(JSON.stringify(ls).length<8192);
}
console.log('netz.test.mjs: alles grün');
