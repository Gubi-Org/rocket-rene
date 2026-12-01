/* ---------- Online-Sitzung (Browser): verbindet PeerJS, Host/Client-Logik und das Spiel ----------
   Vertrag mit der Lobby (js/lobby): hostRoom(profile) / joinRoom(code,profile) liefern eine "Lobby-Quelle"
   (online, isHost, myPid, code, link, state(), ping(), onChange(fn), setProfile, setTeam, setReady, setConfig, setSlot, start, rematch, leave).
   Fehler beim Beitritt: Error mit err.userMessage (deutscher Text). */
import {G} from '../state.js';
import {prog} from '../progress.js';
import {driverById} from '../config/drivers.js';
import {startMatch,endMatch,reskinCar,dropCar,toMenu} from '../match.js';
import {chat,toast} from '../ui.js';
import {countEvent,EVT} from '../stats.js';
import {NET} from '../config/net.js';
import {makeRoomCode,peerIdFor,normalizeCode,isRoomCode,inviteLink,cleanName} from './protocol.js';
import {openPeer,listen,connectTo} from './peer.js';
import {createHost} from './host.js';
import {createClient} from './client.js';

/* ---- Texte ---- */
export const TXT={
  notFound:code=>'Raum '+code+' nicht gefunden. Code prüfen oder Host fragen, ob der Raum noch offen ist.',
  timeout:'Keine Verbindung möglich. Manche Schul- und Firmen-WLANs blockieren WebRTC. Tipp: Handy-Hotspot probieren.',
  server:'Der Vermittlungsserver (PeerJS) ist nicht erreichbar. Bitte Internetverbindung prüfen, notfalls einen Handy-Hotspot probieren, und die Seite neu laden.',
  badCode:'Ungültiger Raumcode. Er hat 5 Zeichen, zum Beispiel K7M2Q.',
  noCode:'Der Raumcode konnte nicht erstellt werden. Bitte nochmal versuchen.'
};
const userError=(msg,type)=>{const e=new Error(msg);e.userMessage=msg;e.netType=type||null;return e;};
function joinError(e,code){
  if(e&&e.userMessage)return e;
  const t=e&&e.netType;
  if(t==='peer-unavailable')return userError(TXT.notFound(code),t);
  if(t==='timeout'||t==='connect'||t==='closed')return userError(TXT.timeout,t);
  return userError(TXT.server,t);
}

/* ---- Lobby-Modul (von der Lobby-Oberfläche; fehlt es, gibt es Rückfälle) ---- */
let lobbyMod=null;
async function lobbyApi(){
  if(lobbyMod)return lobbyMod;
  try{lobbyMod=await import('../lobby/lobby.js');}catch(e){lobbyMod=null;}
  return lobbyMod;
}
export async function showNotice(title,text){
  const l=await lobbyApi();
  if(l&&l.showNotice){try{l.showNotice({title,text,buttons:[{label:'OK',text:'OK',primary:true}]});return;}catch(e){}}
  try{alert(title+'\n\n'+text);}catch(e){}
}
export const showLobbyNow=()=>showLobbySafe(current);
async function showLobbySafe(src){const l=await lobbyApi();if(l&&l.showLobby&&src)try{l.showLobby(src);}catch(e){}}
const hideLobby=()=>{if(lobbyMod&&lobbyMod.hideLobby)try{lobbyMod.hideLobby();}catch(e){}};

/* ---- aktuelle Quelle ---- */
let current=null;
export const currentSource=()=>current;
export const setCurrentSource=s=>{current=s;};

/* Profil des lokalen Spielers: Fahrer/Skin aus dem Fortschritt, Name aus dem Speicher (Standard: Fahrername) */
export function localProfile(){
  let name='';try{name=localStorage.getItem('rocketRene.name')||'';}catch(e){}
  return{name:cleanName(name||driverById(prog.driver).name),driver:prog.driver,skin:prog.skin};
}

/* Offline-Lobby zeigen (nach dem Verlassen eines Raums); die Offline-Quelle baut die Lobby-Oberfläche */
export async function showOfflineLobby(){
  try{
    const [s,l]=await Promise.all([import('../lobby/source.js'),lobbyApi()]);
    const src=current&&!current.online?current:s.createOfflineSource(localProfile());
    current=src;if(l&&l.showLobby)l.showLobby(src);
  }catch(e){current=null;}
}

/* ---- Ping-Anzeige (unten rechts) ---- */
let pingEl=null,hintEl=null,offPing=null,pingT=0,offVis=null;
function bindPing(src){
  unbindPing();
  pingEl=document.createElement('div');pingEl.id='netPing';
  pingEl.setAttribute('aria-live','off');
  Object.assign(pingEl.style,{position:'fixed',right:'10px',bottom:'8px',zIndex:'40',font:'600 12px/1.2 system-ui,sans-serif',padding:'3px 8px',borderRadius:'10px',background:'rgba(8,12,20,.6)',color:'#fff',pointerEvents:'none',letterSpacing:'.02em'});
  document.body.appendChild(pingEl);
  /* Hinweis oben mittig: Host-Tab im Hintergrund bzw. keine Snapshots (Spiel steht, Verbindung lebt) */
  hintEl=document.createElement('div');hintEl.id='netHint';hintEl.setAttribute('role','status');
  Object.assign(hintEl.style,{position:'fixed',left:'50%',top:'64px',transform:'translateX(-50%)',zIndex:'40',font:'700 15px/1.3 system-ui,sans-serif',padding:'8px 14px',borderRadius:'12px',background:'rgba(255,138,26,.92)',color:'#1a0d00',pointerEvents:'none',textAlign:'center',maxWidth:'90vw',display:'none'});
  hintEl.textContent='Host pausiert: Der Tab des Hosts ist im Hintergrund.';
  document.body.appendChild(hintEl);
  const render=()=>{
    if(!pingEl)return;
    if(hintEl)hintEl.style.display=!src.isHost&&src.hostPaused&&src.hostPaused()&&src.status!=='closed'?'':'none';
    pingEl.style.display=G.state==='menu'||G.state==='garage'?'none':''; /* in der Lobby zeigt die Lobby-Oberfläche den Status selbst */
    let text,col;
    if(src.status==='closed'){text='Getrennt';col='#ff6b6b';}
    else if(src.isHost){text='Host · '+(src.code||'');col='#9ad0ff';}
    else{const p=src.ping();if(p==null){text='Verbinde…';col='#cfd6e2';}else{text=p+' ms';col=p<60?'#6ee07a':p<120?'#ffd24a':'#ff6b6b';}}
    pingEl.textContent=text;pingEl.style.color=col;
  };
  render();offPing=src.onChange(render);pingT=setInterval(render,500);
  /* Host: Tab versteckt -> Clients informieren (die Verbindung bleibt, nur das Spiel steht) */
  if(src.isHost&&G.net&&G.net.setHidden){
    const net=G.net,vis=()=>net.setHidden(document.visibilityState==='hidden');
    document.addEventListener('visibilitychange',vis);offVis=()=>document.removeEventListener('visibilitychange',vis);
  }
}
function unbindPing(){if(offVis)offVis();offVis=null;if(offPing)offPing();offPing=null;clearInterval(pingT);pingT=0;if(pingEl)pingEl.remove();pingEl=null;if(hintEl)hintEl.remove();hintEl=null;}

/* ---- Spiel-Anbindung ---- */
const game={
  startMatch(slots,pid,cfg){G.matchLen=(cfg&&cfg.matchLen)||180;G.diff=(cfg&&cfg.diff)||'normal';hideLobby();startMatch(slots,pid);},
  endMatch,reskinCar,dropCar,
  async abortMatch(reason){
    const net=G.net;
    toMenu();hideLobby();
    if(net&&net.role==='host')net.toLobby();
    if(reason==='teamEmpty')showNotice('Spiel beendet','Das Spiel wurde beendet, weil ein Team keine Spieler mehr hat.');
    showLobbySafe(current);
  }
};
const ui={chat,toast,showLobby:()=>showLobbySafe(current)};

function clearHash(){try{if(/^#raum-/i.test(location.hash))history.replaceState(null,'',location.pathname+location.search);}catch(e){}}
function teardown(peer,src,netObj){
  if(G.net===netObj)G.net=null;
  if(current===src)current=null;
  unbindPing();clearHash();
  try{peer.destroy();}catch(e){}
}
export function leaveOnline(){if(G.net)G.net.leave();}

/* ---- Raum erstellen ---- */
export async function hostRoom(profile){
  if(G.net)leaveOnline();
  lobbyApi();
  let peer=null,code=null;
  for(let tries=0;;tries++){
    code=makeRoomCode();
    try{({peer}=await openPeer(peerIdFor(code)));break;}
    catch(e){
      if(e.netType==='unavailable-id'&&tries+1<NET.codeTries)continue;
      throw userError(e.netType==='unavailable-id'?TXT.noCode:TXT.server,e.netType);
    }
  }
  let src=null;
  const host=createHost({
    profile:profile||localProfile(),code,link:inviteLink(location.href,code),game,ui,
    onClosed:()=>teardown(peer,src,host.net)
  });
  src=host.source;
  listen(peer,l=>host.addLink(l));
  /* Verbindung zum Vermittlungsserver weg: neue Mitspieler könnten nicht mehr beitreten, bestehende Spiele laufen weiter -> wieder verbinden */
  const reconnect=()=>{if(peer.destroyed||!peer.disconnected)return;try{peer.reconnect();}catch(e){}setTimeout(reconnect,4000);};
  peer.on('disconnected',()=>setTimeout(reconnect,1500));
  peer.on('error',()=>{});
  G.net=host.net;current=src;bindPing(src);
  countEvent(EVT.ROOM_CREATED);
  return src;
}

/* ---- Raum beitreten ---- */
export async function joinRoom(codeIn,profile){
  const code=normalizeCode(codeIn);
  if(!isRoomCode(code))throw userError(TXT.badCode,'code');
  if(G.net)leaveOnline();
  lobbyApi();
  let conn;
  try{conn=await connectTo(peerIdFor(code));}
  catch(e){throw joinError(e,code);}
  let src=null;
  const client=createClient({
    link:conn.link,profile:profile||localProfile(),game,ui,
    onClosed:msg=>{
      const wasNet=G.net===client.net;
      teardown(conn.peer,src,client.net);
      if(msg&&wasNet){
        toMenu();hideLobby();
        showNotice('Verbindung beendet',msg);
        showOfflineLobby();
      }
    }
  });
  try{await client.ready;}
  catch(err){try{conn.peer.destroy();}catch(e){}throw joinError(err,code);}
  src=client.source;src.code=code;src.link=inviteLink(location.href,code);
  G.net=client.net;current=src;bindPing(src);
  countEvent(EVT.ROOM_JOINED);
  return src;
}
