/* ---------- Host: Raum, Eingaben der Mitspieler, Snapshots, Ereignisse (ohne DOM, ohne PeerJS) ----------
   Der Host rechnet das Spiel wie offline (main.js: Bots, simulate, Uhr). Dieses Modul
   - verwaltet die Raumlogik (room.js) und die Verbindungen ("Links", siehe peer.js),
   - legt die Eingaben der Mitspieler in car.input ihres Autos,
   - verschickt ~30 Snapshots/s und die Spielereignisse (events.js) an alle.
   game = {startMatch(slots,pid,cfg), reskinCar(c,slot), dropCar(c), abortMatch(reason)}; ui = {toast(text), chat(name,text,col)} (alles optional). */
import {G as GG} from '../state.js';
import {cars as CARS} from '../car.js';
import {ball as BALL} from '../ball.js';
import {pads as PADS} from '../pads.js';
import {on} from '../events.js';
import {driverById} from '../config/drivers.js';
import {playEmote} from '../emotes.js';
import {NET} from '../config/net.js';
import {createRoom,MSG_VERSION} from './room.js';
import {validateFromClient,jumpPressedNow} from './protocol.js';
import {worldFromGame,encodeSnapshot} from './snapshot.js';
import {carKey,applySlot,neutralInput,cleanSkin,cleanDriver} from './slots.js';
import {GAME_VERSION,PROTOCOL} from '../config/version.js';

export const HOST_PID='host';

/* Spielereignisse der Physik/des Ablaufs: genau ein Host ist "aktiv" und leitet sie weiter */
let active=null;
for(const ev of ['goal','count','go','overtime','demo','hit','pad','jump','matchEnd'])on(ev,(...a)=>{if(active)active.onGameEvent(ev,a);});

const r1=v=>Math.round(v*10)/10;

export function createHost({profile={},code=null,link=null,now=()=>performance.now()/1000,game={},ui={},random=Math.random,state,onClosed,tickEvery=NET.tickEvery}={}){
  const S=state||{G:GG,cars:CARS,ball:BALL,pads:PADS};
  const room=createRoom({hostProfile:{pid:HOST_PID,name:profile.name,driver:cleanDriver(profile.driver),skin:cleanSkin(profile.skin)}});
  const peers=new Map();      // pid -> Eintrag (nach hello)
  const pending=new Set();    // Verbindungen ohne hello
  const listeners=new Set();
  let nextId=1,tick=0,snapAcc=0,matchActive=false,closed=false,lastSeed=0,hidden=false,timer=null;
  const t0=now();
  const hostTime=()=>now()-t0;

  const notify=()=>{for(const f of [...listeners])try{f();}catch(e){}};
  const send=(pid,msg)=>{const e=peers.get(pid);return e?e.link.send(msg):false;};
  const broadcast=(msg,except)=>{for(const [pid,e] of peers)if(pid!==except)e.link.send(msg);};
  const broadcastLobby=()=>{if(closed)return;broadcast({type:'lobby',state:room.lobbyState()});notify();};
  const carOfPid=pid=>S.cars.find(c=>c.pid===pid&&!c.isBot)||null;
  const remoteCars=()=>{const l=[];for(const [pid,e] of peers){const c=carOfPid(pid);if(c)l.push([c,e]);}return l;};

  function resetInputState(e){e.seq=-1;e.jumpSeq=null;e.inputAt=now();}

  /* ---- Verbindungen ---- */
  function addLink(l){
    if(closed){l.close();return;}
    const entry={link:l,pid:null,since:now(),lastSeen:now(),seq:-1,jumpSeq:null,inputAt:now(),chatAt:-99};
    pending.add(entry);
    l.onData(raw=>{entry.lastSeen=now();if(!entry.pid)onHello(entry,raw);else onMsg(entry,raw);});
    l.onClose(()=>{if(entry.pid)dropPlayer(entry.pid);else pending.delete(entry);});
  }
  function reject(entry,reason,msg){
    entry.link.send({type:'reject',reason,msg});
    pending.delete(entry);
    if(typeof setTimeout==='function')setTimeout(()=>entry.link.close(),600);else entry.link.close();
  }
  function onHello(entry,raw){
    if(!raw||typeof raw!=='object'||raw.type!=='hello')return;
    if(raw.version!==GAME_VERSION||raw.protocol!==PROTOCOL){reject(entry,'version',MSG_VERSION);return;}
    const v=validateFromClient(raw);
    if(!v.ok){reject(entry,'invalid','Ungültige Anmeldung');return;}
    const m=v.msg,pid='p'+(nextId++);
    const res=room.join(pid,{version:m.version,protocol:m.protocol,name:m.name,driver:cleanDriver(m.driver),skin:cleanSkin(m.skin)});
    if(!res.ok){reject(entry,res.reject.reason,res.reject.msg);return;}
    pending.delete(entry);entry.pid=pid;resetInputState(entry);peers.set(pid,entry);
    entry.link.send({type:'welcome',pid,room:room.lobbyState()});
    if(hidden)entry.link.send({type:'hoststate',hidden:true});
    if(room.phase==='game'){
      /* Beitritt im Spiel: gleich in die laufende Partie (übernimmt einen Bot oder schaut zu) */
      entry.link.send({type:'start',slots:room.roster(),cfg:room.cfg,seed:lastSeed});
    }
    processEvents(res.events,pid);
  }

  function dropPlayer(pid){
    const e=peers.get(pid);if(!e)return;
    peers.delete(pid);
    try{e.link.close();}catch(x){}
    const res=room.leave(pid);
    processEvents(res.events);
  }

  /* Ergebnisse der Raumlogik: Spielzustand anpassen, Clients informieren */
  function processEvents(events,exceptPid){
    let teamEmpty=null;
    for(const ev of events){
      if(ev.type==='botTakesOver'||ev.type==='slotEmpty'||ev.type==='humanReplacesBot'){
        applySlot(S,game,ev.slot);
        broadcast({type:'event',e:'slot',slot:ev.slot},ev.type==='humanReplacesBot'?exceptPid:undefined);
      }else if(ev.type==='teamEmpty')teamEmpty=ev;
    }
    if(teamEmpty){
      matchActive=false;
      broadcast({type:'end',reason:'teamEmpty'});
      if(game.abortMatch)game.abortMatch('teamEmpty');
    }
    broadcastLobby();
  }

  /* ---- Nachrichten von Clients ---- */
  function onMsg(entry,raw){
    const v=validateFromClient(raw);
    if(!v.ok)return;
    const m=v.msg,pid=entry.pid;
    switch(m.type){
      case 'input':{
        if(!matchActive)break;
        const c=carOfPid(pid);if(!c||m.seq<=entry.seq)break;
        entry.seq=m.seq;entry.inputAt=now();
        const i=c.input;
        i.throttle=m.throttle;i.steer=m.steer;i.pitch=m.pitch;i.roll=m.roll;i.boost=m.boost;i.slide=m.slide;i.jumpHeld=m.jumpHeld;
        if(entry.jumpSeq==null)entry.jumpSeq=m.jumpSeq;
        else if(jumpPressedNow(entry.jumpSeq,m.jumpSeq)){i.jumpPressed=true;entry.jumpSeq=m.jumpSeq;}
        break;}
      case 'ping':send(pid,{type:'pong',t:m.t,h:hostTime()});break;
      case 'profile':processEvents(room.setProfile(pid,{name:m.name,driver:cleanDriver(m.driver),skin:cleanSkin(m.skin)}).events);break;
      case 'team':processEvents(room.setTeam(pid,m.team).events);break;
      case 'ready':processEvents(room.setReady(pid,m.ready).events);break;
      case 'chat':doChat(pid,m.i);break;
      case 'rematch':{const p=room.getPlayer(pid);if(p&&ui.toast)ui.toast(p.name+' möchte nochmal spielen');break;}
    }
  }

  /* Quick Chat: Cooldown je Spieler, Text und Animation vom Fahrer des Autos */
  function doChat(pid,i){
    const c=S.cars.find(x=>x.pid===pid&&!x.isBot);
    if(!c||!['play','goal','countdown'].includes(S.G.state))return;
    const e=pid===HOST_PID?null:peers.get(pid),t=now();
    if(e){if(t-e.chatAt<NET.chatCooldown)return;e.chatAt=t;}
    const d=driverById(c.driver),q=d.quickChats[i];if(!q)return;
    const name=c.name||d.name;
    if(pid!==HOST_PID){playEmote(c,q.anim,1.8);if(ui.chat)ui.chat(name,q.text,d.farbe);}
    broadcast({type:'event',e:'chat',k:carKey(c),name,text:q.text,col:d.farbe,anim:q.anim});
  }

  /* ---- Spielereignisse -> Clients ---- */
  function onGameEvent(ev,a){
    if(closed)return;
    if(ev==='matchEnd'){onMatchEnd(a[0]);return;}
    if(!matchActive)return;
    switch(ev){
      case 'goal':broadcast({type:'event',e:'goal',team:a[0]?1:0,k:a[1]?carKey(a[1]):null,score:[S.G.score[0],S.G.score[1]]});break;
      case 'count':broadcast({type:'event',e:'count',n:a[0]});break;
      case 'go':broadcast({type:'event',e:'go'});break;
      case 'overtime':broadcast({type:'event',e:'overtime'});break;
      case 'demo':broadcast({type:'event',e:'demo',v:carKey(a[0]),k:carKey(a[1])});break;
      case 'hit':broadcast({type:'event',e:'hit',k:carKey(a[0]),rs:r1(a[2]),p:[r1(a[1].x),r1(a[1].y),r1(a[1].z)]});break;
      case 'pad':{const i=S.pads.indexOf(a[1]);if(i>=0)broadcast({type:'event',e:'pad',k:carKey(a[0]),i});break;}
      case 'jump':{if(a[0].pid&&a[0].pid!==HOST_PID)send(a[0].pid,{type:'event',e:'jump',k:carKey(a[0])});break;}
    }
  }
  function onMatchEnd(info){
    if(!matchActive)return;
    matchActive=false;
    const stats=S.cars.map(c=>({k:carKey(c),g:c.goals|0,t:c.touches|0,d:c.demos|0}));
    room.endGame({reason:'time',score:info.score,winner:info.winner});
    broadcast({type:'end',reason:'time',score:info.score,winner:info.winner,stats});
    broadcastLobby();
  }

  /* ---- Zeitüberwachung (Timer, unabhängig vom Render-Loop) ----
     Jede Nachricht eines Clients setzt lastSeen (inkl. ping alle 1 s). Stille länger als das Timeout (Lobby 30 s, Spiel 12 s) = Spieler weg.
     Läuft per setInterval und zusätzlich in jedem frame(); mehrfaches Aufrufen schadet nicht. */
  function tickWatch(){
    if(closed)return;
    const t=now(),limit=matchActive?NET.silenceTimeoutGame:NET.silenceTimeoutLobby;
    for(const [pid,e] of [...peers])if(t-e.lastSeen>limit)dropPlayer(pid);
    for(const e of [...pending])if(t-e.since>10){pending.delete(e);e.link.close();}
  }
  /* Tab des Hosts versteckt/sichtbar: Clients informieren (Spiel steht, solange rAF pausiert) */
  function setHidden(h){
    h=!!h;if(h===hidden||closed)return;
    hidden=h;broadcast({type:'hoststate',hidden:h});
  }
  if(tickEvery>0&&typeof setInterval==='function'){timer=setInterval(tickWatch,tickEvery*1000);if(timer&&timer.unref)timer.unref();}

  /* ---- Snapshots (jeder Frame) ---- */
  function frame(dt){
    if(closed)return;
    tickWatch();
    if(!matchActive)return;
    const t=now();
    for(const [c,e] of remoteCars())if(t-e.inputAt>NET.inputNeutralAfter)neutralInput(c.input);
    snapAcc+=dt;
    const step=1/NET.snapRate;
    if(snapAcc>=step-1e-6){snapAcc=Math.min(snapAcc-step,step);sendSnapshot();}
  }
  function sendSnapshot(){
    if(!peers.size)return;
    const keys=S.cars.map(carKey);
    const w=worldFromGame({G:S.G,cars:S.cars,ball:S.ball,pads:S.pads,keys,tick:tick++,time:hostTime()});
    broadcast({type:'snap',...encodeSnapshot(w)});
  }

  /* ---- Start / Nochmal / Lobby ---- */
  function begin(data){
    lastSeed=data.seed;matchActive=true;snapAcc=0;tick=0;
    for(const e of peers.values())resetInputState(e);
    broadcast({type:'start',slots:data.slots,cfg:data.cfg,seed:data.seed});
    if(game.startMatch)game.startMatch(data.slots,HOST_PID,data.cfg);
    broadcastLobby();
  }
  function startOrRematch(){
    if(room.phase==='game'||closed)return false;
    const data=room.rematch(Math.floor(random()*4294967296));
    if(!data){broadcastLobby();return false;}
    begin(data);return true;
  }
  function toLobby(){
    if(room.phase==='game'||closed)return false;
    room.rematch();broadcastLobby();return true;
  }

  function close(reason='hostLeft'){
    if(closed)return;closed=true;matchActive=false;
    if(timer){clearInterval(timer);timer=null;}
    if(active===api)active=null;
    for(const e of peers.values())e.link.send({type:'bye',reason});
    const links=[...peers.values()].map(e=>e.link).concat([...pending].map(e=>e.link));
    const doClose=()=>{for(const l of links)try{l.close();}catch(x){}if(onClosed)onClosed();};
    peers.clear();pending.clear();
    if(typeof setTimeout==='function')setTimeout(doClose,400);else doClose();
    notify();
  }

  /* ---- Lobby-Quelle (Vertrag mit js/lobby) ---- */
  const upd=res=>{processEvents(res.events);return res.ok;};
  const source={
    online:true,isHost:true,myPid:HOST_PID,code,link,status:'connected',
    state:()=>room.lobbyState(),
    ping:()=>null,
    onChange(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    setProfile(p){return upd(room.setProfile(HOST_PID,{name:p.name,driver:p.driver&&cleanDriver(p.driver),skin:p.skin&&cleanSkin(p.skin)}));},
    setTeam:t=>upd(room.setTeam(HOST_PID,t)),
    setReady:b=>upd(room.setReady(HOST_PID,b)),
    setConfig:c=>upd(room.setConfig(c)),
    setSlot:(team,idx,kind)=>upd(room.setSlot(team,idx,kind)),
    start:startOrRematch,
    rematch:startOrRematch,
    leave:()=>close('hostLeft')
  };

  const api={
    source,room,addLink,frame,tick:tickWatch,setHidden,close,onGameEvent,
    /* Anbindung an das Spiel (G.net) */
    net:{role:'host',frame,setHidden,inMatch:()=>false,rematch:startOrRematch,toLobby,leave:()=>close('hostLeft'),sendChat:null,localChat:i=>doChat(HOST_PID,i)},
    get matchActive(){return matchActive;},
    peerCount:()=>peers.size
  };
  active=api;
  return api;
}
