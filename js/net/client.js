/* ---------- Client: Anmelden, Snapshots anwenden, Eingaben senden (ohne DOM, ohne PeerJS) ----------
   Im Spiel rechnet der Client NICHTS selbst: keine Physik, keine Bots, keine Tore, keine Uhr. Alles kommt als Snapshot/Ereignis vom Host.
   Keine Prediction: das eigene Auto zeigt den (interpolierten) Host-Stand, also mit Ping + ca. 100 ms Verzögerung.
   deps:
     link            Verbindung zum Host (peer.js)
     profile         {name,driver,skin}
     state           {G,cars,ball,pads} (Standard: die echten Spielobjekte; im Test eigene)
     emit(name,...)  Spielereignisse (Standard: events.js) – wiring.js hängt Ton/Banner/Partikel daran
     game            {startMatch(slots,pid,cfg), endMatch(), abortMatch(reason), reskinCar(c,slot), dropCar(c)}
     ui              {chat(name,text,col), showLobby()}
     onClosed(msg)   Verbindung beendet (msg = deutsche Meldung oder null bei eigenem Verlassen) */
import {G as GG} from '../state.js';
import {cars as CARS} from '../car.js';
import {ball as BALL} from '../ball.js';
import {pads as PADS} from '../pads.js';
import {emit as EMIT} from '../events.js';
import {playEmote} from '../emotes.js';
import {V} from '../util.js';
import {NET} from '../config/net.js';
import {GAME_VERSION,PROTOCOL} from '../config/version.js';
import {validateFromHost,makeInput} from './protocol.js';
import {decodeSnapshot,SnapBuffer} from './snapshot.js';
import {findCar,applySlot,cleanSlot,cleanSkin,cleanDriver} from './slots.js';

export const MSG={
  version:'Andere Spielversion. Bitte Seite neu laden (Strg+F5 bzw. im Safari neu laden).',
  full:'Der Raum ist voll.',
  closed:'Der Raum ist geschlossen.',
  invalid:'Beitritt abgelehnt.',
  hostLeft:'Der Host hat das Spiel verlassen.',
  kicked:'Du wurdest aus dem Raum entfernt.',
  teamEmpty:'Das Spiel wurde beendet, weil ein Team keine Spieler mehr hat.',
  lost:'Verbindung zum Host verloren.',
  noAnswer:'Der Host antwortet nicht. Bitte nochmal versuchen.'
};
const userError=(reason,msg)=>{const e=new Error(msg);e.userMessage=msg;e.reason=reason;return e;};
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const cleanText=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f<>]/g,'').slice(0,n):'';
const cleanCol=c=>typeof c==='string'&&/^#[0-9a-fA-F]{3,8}$/.test(c)?c:'#ffffff';

export function createClient({link,profile={},now=()=>performance.now()/1000,state,emit=EMIT,game={},ui={},onClosed,helloTimeout=8,tickEvery=NET.tickEvery}){
  const S=state||{G:GG,cars:CARS,ball:BALL,pads:PADS};
  const listeners=new Set();
  let pid=null,lobby=null,status='connecting',rtt=null,closed=false;
  let matchOn=false,over=false,buf=null,seq=0,jumpSeq=0,lastSend=-99,lastPing=-99,lastRecv=now(),lastSnap=-99,hostHidden=false,timer=null;
  let readyRes,readyRej,welcomed=false;
  const ready=new Promise((res,rej)=>{readyRes=res;readyRej=rej;});
  ready.catch(()=>{}); // Fehler gehen an den Aufrufer; kein "unhandled rejection", falls niemand wartet
  const notify=()=>{for(const f of [...listeners])try{f();}catch(e){}};
  const send=m=>link.send(m);
  const byKey=k=>findCar(S.cars,k);
  const mine=()=>S.cars.find(c=>c.pid===pid&&!c.isBot)||null;

  const helloTimer=typeof setTimeout==='function'?setTimeout(()=>{if(!welcomed&&!closed){fail(userError('timeout',MSG.noAnswer));}},helloTimeout*1000):null;
  function fail(err){
    if(helloTimer)clearTimeout(helloTimer);
    if(closed)return;closed=true;if(timer){clearInterval(timer);timer=null;}status='closed';matchOn=false;
    try{link.close();}catch(e){}
    readyRej(err);
    notify();
  }
  /* Verbindung beenden (msg = Meldung für den Spieler oder null) */
  function end(msg){
    if(helloTimer)clearTimeout(helloTimer);
    if(closed)return;closed=true;if(timer){clearInterval(timer);timer=null;}status='closed';matchOn=false;
    try{link.close();}catch(e){}
    notify();
    if(onClosed)onClosed(msg);
  }

  function handle(m){
    switch(m.type){
      case 'welcome':
        pid=m.pid;lobby=m.room;welcomed=true;status='connected';
        if(helloTimer)clearTimeout(helloTimer);
        readyRes(source);notify();break;
      case 'reject':
        fail(userError(m.reason,MSG[m.reason]||m.msg||MSG.invalid));break;
      case 'lobby':
        lobby=m.state;notify();
        if(over&&lobby&&lobby.phase==='lobby'){over=false;if(ui.showLobby)ui.showLobby();}
        break;
      case 'start':onStart(m);break;
      case 'snap':{
        if(!matchOn||!buf)break;
        const w=decodeSnapshot(m);if(w){buf.push(w,now());lastSnap=now();}
        break;}
      case 'event':onEvent(m);break;
      case 'pong':if(isNum(m.t)){rtt=Math.max(0,(now()-m.t)*1000);notify();}break;
      case 'hoststate':hostHidden=!!m.hidden;notify();break;
      case 'end':onEnd(m);break;
      case 'bye':end(MSG[m.reason]||MSG.hostLeft);break;
    }
  }

  function onStart(m){
    const slots=m.slots.map(cleanSlot).filter(Boolean);
    if(!slots.length)return;
    buf=new SnapBuffer({delay:.1});
    matchOn=true;over=false;seq=0;jumpSeq=0;lastSend=-99;lastSnap=now();
    if(game.startMatch)game.startMatch(slots,pid,m.cfg||{});
  }

  function onEnd(m){
    const was=matchOn;
    matchOn=false;
    if(m.reason==='teamEmpty'){over=false;if(game.abortMatch)game.abortMatch('teamEmpty');return;}
    if(!was)return;
    over=true;
    if(Array.isArray(m.stats))for(const s of m.stats){
      const c=s&&typeof s.k==='string'?byKey(s.k):null;
      if(c&&isNum(s.g)&&isNum(s.t)&&isNum(s.d)){c.goals=s.g;c.touches=s.t;c.demos=s.d;}
    }
    if(Array.isArray(m.score)&&m.score.length===2&&m.score.every(isNum))S.G.score=[m.score[0],m.score[1]];
    if(game.endMatch)game.endMatch();
  }

  function onEvent(m){
    const k=typeof m.k==='string'?byKey(m.k):null;
    switch(m.e){
      case 'goal':
        if(Array.isArray(m.score)&&m.score.every(isNum)){S.G.score[0]=Math.max(S.G.score[0],m.score[0]);S.G.score[1]=Math.max(S.G.score[1],m.score[1]);}
        if(m.team===0||m.team===1)emit('goal',m.team,k);
        break;
      case 'count':if(isNum(m.n))emit('count',m.n);break;
      case 'go':emit('go');break;
      case 'overtime':emit('overtime');break;
      case 'demo':{const v=byKey(m.v),a=byKey(m.k);if(v&&a)emit('demo',v,a);break;}
      case 'hit':if(k&&isNum(m.rs)&&Array.isArray(m.p)&&m.p.length===3&&m.p.every(isNum))emit('hit',k,V(m.p[0],m.p[1],m.p[2]),m.rs);break;
      case 'pad':if(k&&Number.isInteger(m.i)&&S.pads[m.i])emit('pad',k,S.pads[m.i]);break;
      case 'jump':if(k)emit('jump',k);break;
      case 'chat':{
        const name=cleanText(m.name,20),text=cleanText(m.text,60);if(!text)break;
        if(k&&typeof m.anim==='string')playEmote(k,m.anim,1.8);
        if(ui.chat)ui.chat(name,text,cleanCol(m.col));
        break;}
      case 'slot':{const s=cleanSlot(m.slot);if(s)applySlot(S,game,s);break;}
    }
  }

  /* ---- Snapshot auf Spielobjekte anwenden ---- */
  function applyWorld(w){
    const {G,cars,ball,pads}=S,g=w.game;
    if(g.state!==G.state&&(g.state==='countdown'||g.state==='play'||g.state==='goal')){if(g.state==='countdown')G.camSnap=true;G.state=g.state;}
    G.timeLeft=g.timeLeft;G.overtime=g.overtime;
    G.score[0]=Math.max(G.score[0],g.score[0]);G.score[1]=Math.max(G.score[1],g.score[1]);
    G.cdT=g.cdT;G.goalT=g.goalT;G.timeScale=g.timeScale;G.ballActive=g.ballActive;G.kickoff=g.kickoff;
    ball.pos.set(w.ball.pos[0],w.ball.pos[1],w.ball.pos[2]);
    ball.vel.set(w.ball.vel[0],w.ball.vel[1],w.ball.vel[2]);
    ball.angVel.set(w.ball.ang[0],w.ball.ang[1],w.ball.ang[2]);
    ball.q.set(w.ball.q[0],w.ball.q[1],w.ball.q[2],w.ball.q[3]);
    for(const wc of w.cars){
      const c=byKey(wc.key);if(!c)continue;
      c.pos.set(wc.pos[0],wc.pos[1],wc.pos[2]);
      c.vel.set(wc.vel[0],wc.vel[1],wc.vel[2]);
      c.q.set(wc.q[0],wc.q[1],wc.q[2],wc.q[3]);
      c.boost=wc.boost;c.onSurf=wc.onSurf;c.boosting=wc.boosting;c.sup=wc.sup;
      c.dead=wc.dead?1:0;if(wc.dead)c.deathPos.copy(c.pos);
      c.goals=wc.goals;c.touches=wc.touches;c.demos=wc.demos;
      c.n.set(0,1,0).applyQuaternion(c.q);
      c.fs=c.vel.x*(2*(c.q.x*c.q.z+c.q.w*c.q.y))+c.vel.y*(2*(c.q.y*c.q.z-c.q.w*c.q.x))+c.vel.z*(1-2*(c.q.x*c.q.x+c.q.y*c.q.y)); // Tempo vorwärts (Radrollen)
      if(c.pid!==pid||c.isBot)c.input.steer=wc.steer; // Räder der anderen lenken sichtbar
      if(wc.emote&&c.emote&&!c.emote.name)playEmote(c,wc.emote.name,wc.emote.t);
    }
    for(let i=0;i<pads.length&&i<w.pads.length;i++)pads[i].t=w.pads[i]?0:99;
  }

  /* ---- Eingaben senden ---- */
  function sendInput(t){
    const c=mine();if(!c)return;
    const inp=c.input;let force=false;
    if(inp.jumpPressed){jumpSeq++;inp.jumpPressed=false;force=true;}
    if(!force&&t-lastSend<1/NET.inputRate-1e-6)return;
    lastSend=t;
    send(makeInput(seq++,t,inp,jumpSeq));
  }

  /* ---- Keepalive, Ping, Timeout (Timer, unabhängig vom Render-Loop) ----
     Der Ping alle 1 s ist zugleich das Lebenszeichen für den Host; die pong-Antwort für uns. Jede Nachricht des Hosts setzt lastRecv.
     Stille länger als das Timeout (Lobby 30 s, Spiel 12 s) = Verbindung weg. Läuft per setInterval und zusätzlich in jedem frame(). */
  function tickWatch(){
    if(closed)return;
    const t=now();
    if(t-lastRecv>(matchOn?NET.silenceTimeoutGame:NET.silenceTimeoutLobby)){end(MSG.lost);return;}
    if(welcomed&&t-lastPing>=NET.pingEvery){lastPing=t;send({type:'ping',t});}
  }
  /* Host pausiert: sein Tab ist im Hintergrund (er meldet es) oder es kommen keine Snapshots mehr, obwohl die Verbindung lebt */
  const hostPaused=()=>!closed&&matchOn&&(hostHidden||now()-lastSnap>NET.snapStaleAfter);
  if(tickEvery>0&&typeof setInterval==='function'){timer=setInterval(()=>{const was=hostPaused();tickWatch();if(!closed&&hostPaused()!==was)notify();},tickEvery*1000);if(timer&&timer.unref)timer.unref();}

  /* ---- jeder Frame ---- */
  function frame(){
    if(closed)return;
    const t=now();
    tickWatch();if(closed)return;
    if(!matchOn||!buf)return;
    const w=buf.sample(t);
    if(w)applyWorld(w);
    sendInput(t);
  }

  function leave(){end(null);}
  function requestRematch(){send({type:'rematch'});return true;}
  function toLobby(){over=false;return true;}

  const source={
    online:true,isHost:false,get myPid(){return pid;},code:profile.code||null,link:profile.link||null,
    get status(){return status;},
    state:()=>lobby,
    ping:()=>rtt==null?null:Math.round(rtt),
    hostPaused,
    onChange(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    setProfile(p){return send({type:'profile',name:cleanText(p.name,20)||'Spieler',driver:cleanDriver(p.driver||profile.driver),skin:cleanSkin(p.skin||profile.skin)});},
    setTeam:t=>send({type:'team',team:t===1?1:0}),
    setReady:b=>send({type:'ready',ready:!!b}),
    setConfig:()=>false,setSlot:()=>false,start:()=>false,
    rematch:requestRematch,
    leave
  };
  link.onClose(()=>{
    if(closed)return;
    if(!welcomed){fail(userError('closed',MSG.noAnswer));return;}
    end(MSG.lost);
  });
  link.onData(raw=>{
    lastRecv=now();
    const v=validateFromHost(raw);
    if(!v.ok)return;
    handle(v.msg);
  });
  send({type:'hello',version:GAME_VERSION,protocol:PROTOCOL,name:profile.name||'Spieler',driver:cleanDriver(profile.driver),skin:cleanSkin(profile.skin)});

  const api={
    source,ready,frame,tick:tickWatch,leave,
    net:{role:'client',frame,inMatch:()=>matchOn,rematch:requestRematch,toLobby,leave,sendChat:i=>send({type:'chat',i}),localChat:null},
    get matchOn(){return matchOn;},get pid(){return pid;}
  };
  return api;
}
