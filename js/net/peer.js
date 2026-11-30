/* ---------- Transport über PeerJS (nur Browser) ----------
   Nur Verbindungen: PeerJS laden, Peer öffnen, Verbindungen als "Link" verpacken.
   Link = {send(obj), close(), onData(fn), onClose(fn), isOpen()}; die Spiellogik (host.js/client.js) kennt nur Links, kein PeerJS. */
import {NET} from '../config/net.js';

let loading=null;
export function loadPeerJS(){
  if(typeof window!=='undefined'&&window.peerjs&&window.peerjs.Peer)return Promise.resolve(window.peerjs.Peer);
  if(loading)return loading;
  loading=new Promise((res,rej)=>{
    const s=document.createElement('script');
    s.src=NET.peerScript;s.async=true;
    s.onload=()=>window.peerjs&&window.peerjs.Peer?res(window.peerjs.Peer):rej(netError('script'));
    s.onerror=()=>{loading=null;rej(netError('script'));};
    document.head.appendChild(s);
  });
  return loading;
}

/* Fehler mit Typ (PeerJS-Typen: 'peer-unavailable', 'unavailable-id', 'network', 'server-error', 'socket-error', ...; eigene: 'script', 'timeout') */
export function netError(type,orig){const e=new Error('net:'+type);e.netType=type;e.orig=orig||null;return e;}

function peerOptions(){
  const o={debug:0,config:{iceServers:NET.iceServers,sdpSemantics:'unified-plan'}};
  if(NET.server)Object.assign(o,NET.server);
  return o;
}

/* Peer öffnen (id = feste ID oder null). Löst mit {peer, id} auf, sobald der Server die ID bestätigt hat. */
export async function openPeer(id,timeout=NET.hostOpenTimeout){
  const Peer=await loadPeerJS();
  return new Promise((res,rej)=>{
    let done=false;
    const peer=id?new Peer(id,peerOptions()):new Peer(peerOptions());
    const fail=err=>{if(done)return;done=true;clearTimeout(t);try{peer.destroy();}catch(e){}rej(err);};
    const t=setTimeout(()=>fail(netError('timeout')),timeout*1000);
    peer.on('open',pid=>{if(done)return;done=true;clearTimeout(t);res({peer,id:pid});});
    peer.on('error',e=>fail(netError(e&&e.type?e.type:'server-error',e)));
  });
}

/* DataConnection -> Link. Nachrichten vor dem Anmelden von onData werden gepuffert. */
export function linkFromConn(conn){
  let dataFn=null,closeFn=null,closed=false;const buf=[];
  const fireClose=why=>{if(closed)return;closed=true;if(closeFn)closeFn(why);};
  conn.on('data',d=>{if(dataFn)dataFn(d);else buf.push(d);});
  conn.on('close',()=>fireClose('close'));
  conn.on('error',()=>fireClose('error'));
  const link={
    peerId:conn.peer,
    isOpen:()=>!closed&&conn.open,
    send(o){if(closed||!conn.open)return false;try{conn.send(o);return true;}catch(e){return false;}},
    close(){const was=closed;closed=true;try{conn.close();}catch(e){}if(!was&&closeFn)closeFn('local');},
    onData(fn){dataFn=fn;while(buf.length)fn(buf.shift());},
    onClose(fn){closeFn=fn;if(closed)fn('close');}
  };
  return link;
}

/* Host: wartet auf Verbindungen. onLink(link) wird beim Öffnen jeder Verbindung gerufen. */
export function listen(peer,onLink){
  peer.on('connection',conn=>{
    const link=linkFromConn(conn);
    if(conn.open)onLink(link);else conn.on('open',()=>onLink(link));
  });
}

/* Client: Verbindung zu einem Host-Peer aufbauen. Löst mit {peer, link} auf; wirft netError('peer-unavailable'|'timeout'|...). */
export async function connectTo(hostPeerId,timeout=NET.connectTimeout){
  const t0=Date.now();
  let peer;
  try{({peer}=await openPeer(null,timeout));}
  catch(e){throw e.netType==='timeout'?netError('network',e):e;} /* Vermittlungsserver nicht erreichbar */
  const rest=Math.max(2,timeout-(Date.now()-t0)/1000);
  return new Promise((res,rej)=>{
    let done=false;
    const fail=err=>{if(done)return;done=true;clearTimeout(t);try{peer.destroy();}catch(e){}rej(err);};
    const t=setTimeout(()=>fail(netError('timeout')),rest*1000);
    peer.on('error',e=>fail(netError(e&&e.type?e.type:'server-error',e)));
    const conn=peer.connect(hostPeerId,{reliable:true,serialization:'json'});
    conn.on('error',e=>fail(netError('connect',e)));
    conn.on('close',()=>fail(netError('closed')));
    conn.on('open',()=>{if(done)return;done=true;clearTimeout(t);res({peer,link:linkFromConn(conn)});});
  });
}
