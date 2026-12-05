/* Teamwechsel und 2 gegen 1 Bot: node tests/teamwechsel.test.mjs (ohne Browser, ohne Netz; Host + Clients über Fake-Links) */
import assert from 'node:assert/strict';
import {createHost} from '../js/net/host.js';
import {createRoom} from '../js/net/room.js';
import {validateFromClient,cleanLobby} from '../js/net/protocol.js';
import {emit} from '../js/events.js';
import {canSwitchTeam,canVsBot,teamHint,moveLabel,moveTip} from '../js/lobby/logic.js';
import {GAME_VERSION,PROTOCOL} from '../js/config/version.js';
import {H} from '../js/config/handling.js';

function mkLink(){return{sent:[],dataFn:null,closeFn:null,closed:false,
  send(o){this.sent.push(JSON.parse(JSON.stringify(o)));return true;},onData(f){this.dataFn=f;},onClose(f){this.closeFn=f;},close(){this.closed=true;},isOpen(){return!this.closed;},
  recv(m){this.dataFn(m);}};}
let T=1000;const now=()=>T;
const hello=name=>({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,model:H.MODEL,name,driver:'rene',skin:'standard'});
const lastLobby=l=>{const m=[...l.sent].reverse().find(x=>x.type==='lobby');return m?cleanLobby(m.state):null;};
function setup(){
  const started=[];
  const host=createHost({tickEvery:0,now,profile:{name:'Host'},game:{startMatch:(slots)=>started.push(slots),abortMatch(){}}});
  const l=mkLink();host.addLink(l);l.recv(hello('Anna'));
  assert.ok(l.sent.some(m=>m.type==='welcome'));
  const pid=l.sent.find(m=>m.type==='welcome').pid;
  return{host,l,pid,started,room:host.room};
}
const kinds=(st,t)=>st.slots.filter(s=>s.team===t).map(s=>s.kind);
const humansIn=(st,t)=>st.slots.filter(s=>s.team===t&&s.kind==='human').length;

/* ===== 1. Ausgangslage und die alte Falle: 1v1, Client sitzt in Orange, Wechsel blockiert (Mensch im Zielteam) ===== */
{
  const {host,l,pid,room}=setup();
  assert.deepEqual(room.lobbyState().players.map(p=>p.team),[0,1]);
  assert.equal(canSwitchTeam(room.lobbyState(),pid,0),false,'1v1: Blau belegt');
  l.recv({type:'team',team:0});
  assert.equal(room.getPlayer(pid).team,1,'1v1: Client kann nicht nach Blau');
  host.close();
}

/* ===== 2. 2v1 in zwei Schritten über Host + Client: Modus 2v2, Client wechselt selbst, Orange = 1 Bot ===== */
{
  const {host,l,pid,started,room}=setup();
  host.source.setConfig({mode:'2v2'});
  assert.equal(canSwitchTeam(lastLobby(l),pid,0),true,'2v2: Client darf nach Blau');
  l.recv({type:'team',team:0});
  let st=lastLobby(l);
  assert.equal(humansIn(st,0),2,'Blau: Host + Client');
  assert.deepEqual(kinds(st,1),['bot','bot'],'Orange: zwei Bots (Bots machen Platz)');
  host.source.setSlot(1,1,'empty');
  st=lastLobby(l);
  assert.deepEqual(kinds(st,1),['bot','empty']);
  assert.equal(st.canStart,true);
  assert.equal(host.source.start(),true);
  const slots=started[0];
  assert.equal(slots.filter(s=>s.team===0&&s.kind==='human').length,2,'genau 2 Menschen in Blau');
  assert.equal(slots.filter(s=>s.team===1&&s.kind==='bot').length,1,'genau 1 Bot in Orange');
  assert.equal(slots.filter(s=>s.team===1&&s.kind==='human').length,0);
  host.close();
}

/* ===== 3. Ein Klick: "Alle gegen 1 Bot" (Host) ===== */
{
  const {host,l,pid,started,room}=setup();
  assert.equal(canVsBot(room.lobbyState()),true);
  assert.ok(teamHint(room.lobbyState(),{isHost:true}).includes('Alle gegen 1 Bot'));
  assert.equal(host.source.humansVsBot(),true);
  const st=lastLobby(l);
  assert.equal(st.cfg.mode,'2v2');assert.equal(humansIn(st,0),2);assert.deepEqual(kinds(st,1),['bot','empty']);
  assert.equal(canVsBot(room.lobbyState()),false,'schon so aufgestellt');
  assert.equal(room.getPlayer(pid).ready,false);
  assert.equal(host.source.start(),true);
  assert.equal(started[0].filter(s=>s.kind==='human'&&s.team===0).length,2);
  assert.equal(started[0].filter(s=>s.kind==='bot'&&s.team===1).length,1);
  host.close();
  /* 3 Menschen -> 3v3 mit 1 Bot; mehr als 3 oder allein: nicht angeboten */
  const r=createRoom({hostProfile:{pid:'h',name:'H'}});
  for(const p of ['a','b'])r.join(p,{version:GAME_VERSION,protocol:PROTOCOL,model:H.MODEL,name:p});
  assert.equal(r.humansVsBot().ok,true);
  const s=r.lobbyState();assert.equal(s.cfg.mode,'3v3');assert.deepEqual(kinds(s,1),['bot','empty','empty']);assert.equal(humansIn(s,0),3);
  r.join('c',{version:GAME_VERSION,protocol:PROTOCOL,model:H.MODEL,name:'c'});
  assert.equal(r.humansVsBot().ok,false,'4 Menschen: nicht gedacht');
  assert.equal(createRoom({hostProfile:{pid:'h'}}).lobbyState().players.length,1);
  assert.equal(canVsBot(createRoom({hostProfile:{pid:'h'}}).lobbyState()),false,'allein: kein Knopf');
}

/* ===== 4. Host verschiebt einen Spieler; ein Bot macht Platz ===== */
{
  const {host,l,pid,room}=setup();
  host.source.setConfig({mode:'2v2'});
  assert.equal(host.source.movePlayer(pid,0),true,'Host verschiebt Client nach Blau');
  assert.equal(room.getPlayer(pid).team,0);
  assert.deepEqual(kinds(lastLobby(l),1),['bot','bot']);
  /* Zielteam voll mit Bots (Orange hat nur Bots): Host geht selbst nach Orange, ein Bot macht Platz */
  assert.equal(host.source.movePlayer('host',1),true);
  let st=lastLobby(l);
  assert.deepEqual([humansIn(st,0),humansIn(st,1)],[1,1]);
  assert.deepEqual(kinds(st,0).sort(),['bot','human']);
  /* Zurück in ein Team mit Menschen bis voll: 1v1 -> Zielteam von Menschen belegt, blockiert */
  host.source.setConfig({mode:'1v1'});
  assert.equal(host.source.movePlayer(pid,1),false,'Mensch belegt den Platz');
  /* ready wird beim Wechsel zurückgesetzt */
  host.source.setConfig({mode:'2v2'});
  l.recv({type:'ready',ready:true});assert.equal(room.getPlayer(pid).ready,true);
  host.source.movePlayer(pid,1);assert.equal(room.getPlayer(pid).ready,false);
  host.close();
}

/* ===== 5. Ein Client darf andere nicht verschieben (Nachrichtenform) ===== */
{
  const {host,l,pid,room}=setup();
  host.source.setConfig({mode:'3v3'});
  const l2=mkLink();host.addLink(l2);l2.recv(hello('Ben'));const pid2=l2.sent.find(m=>m.type==='welcome').pid;
  const before=JSON.stringify(room.lobbyState().players.map(p=>[p.pid,p.team]));
  /* Fremdfelder/-typen: nichts davon ändert fremde Teams */
  for(const m of [{type:'team',team:0,pid:'host'},{type:'team',team:1,target:pid2},{type:'move',pid:pid2,team:0},{type:'movePlayer',pid:'host',team:1},{type:'humansVsBot'},{type:'slot',team:1,idx:0,kind:'empty'},{type:'config',mode:'1v1'}])l.recv(m);
  const after=room.lobbyState();
  assert.equal(room.getPlayer('host').team,0,'Host bleibt');
  assert.equal(room.getPlayer(pid2).team,JSON.parse(before).find(x=>x[0]===pid2)[1],'Ben bleibt');
  assert.equal(after.cfg.mode,'3v3');
  for(const t of ['move','movePlayer','humansVsBot','slot','config'])assert.equal(validateFromClient({type:t}).ok,false,t+' ist kein Clienttyp');
  /* team: nur das Feld team (0/1) zählt, wirkt nur auf den Absender */
  assert.equal(validateFromClient({type:'team',team:2}).ok,false);
  l.recv({type:'team',team:0});assert.equal(room.getPlayer(pid).team,0);assert.equal(room.getPlayer(pid2).team,room.getPlayer(pid2).team);
  host.close();
}

/* ===== 6. Nach Match-Ende geht der Wechsel (Phase 'end'), im Spiel ist er gesperrt ===== */
{
  const {host,l,pid,started,room}=setup();
  host.source.setConfig({mode:'2v2'});
  l.recv({type:'team',team:0});host.source.setSlot(1,1,'empty');
  assert.equal(host.source.start(),true);
  assert.equal(room.phase,'game');
  /* im Spiel: alles gesperrt */
  l.recv({type:'team',team:1});assert.equal(room.getPlayer(pid).team,0,'Client im Spiel gesperrt');
  assert.equal(host.source.setTeam(1),false,'Host im Spiel gesperrt');
  assert.equal(host.source.movePlayer(pid,1),false,'Verschieben im Spiel gesperrt');
  assert.equal(host.source.humansVsBot(),false,'Schnellaufstellung im Spiel gesperrt');
  assert.equal(host.source.setSlot(1,1,'bot'),false,'Platz im Spiel gesperrt');
  assert.equal(canSwitchTeam(room.lobbyState(),pid,1),false);
  /* Match-Ende */
  emit('matchEnd',{score:[3,1],winner:0});
  assert.equal(room.phase,'end');
  let st=lastLobby(l);assert.equal(st.phase,'end');
  assert.equal(canSwitchTeam(st,pid,1),true,'nach dem Match darf er wechseln');
  l.recv({type:'team',team:1});
  assert.equal(room.getPlayer(pid).team,1,'Client wechselt in Phase end');
  assert.equal(host.source.movePlayer(pid,0),true,'Host verschiebt in Phase end');
  host.source.setSlot(1,0,'bot');host.source.setSlot(1,1,'bot');
  /* Zurück in die Lobby und nochmal: gleiche Aufstellung bleibt, Start möglich */
  host.net.toLobby();assert.equal(room.phase,'lobby');
  assert.equal(host.source.movePlayer(pid,1),true,'auch in der Lobby');
  host.source.movePlayer(pid,0);
  assert.equal(host.net.rematch(),true);
  assert.equal(started.length,2);
  assert.equal(started[1].filter(s=>s.team===0&&s.kind==='human').length,2);
  host.close();
}

/* ===== 7. Modus-Wechsel: Spieler bleiben in ihren Teams, nur Überzählige rücken nach ===== */
{
  const {host,pid,room}=setup();
  host.source.setConfig({mode:'3v3'});
  host.source.movePlayer(pid,0);
  host.source.setConfig({mode:'1v1'});
  assert.deepEqual(room.lobbyState().players.map(p=>p.team),[0,1],'Überzähliger rückt nach Orange, passt zur Aufstellung');
  host.source.setConfig({mode:'2v2'});
  assert.deepEqual(room.lobbyState().players.map(p=>p.team),[0,1],'Teams bleiben beim Modus-Wechsel');
  assert.equal(moveLabel(0),'Orange ›');assert.equal(moveLabel(1),'‹ Blau');
  assert.equal(moveTip(1,true),'In Team Orange wechseln');assert.ok(moveTip(0,false).startsWith('Team Blau ist voll'),'moveTip nennt das Zielteam');
  host.close();
}
console.log('teamwechsel.test.mjs OK');
