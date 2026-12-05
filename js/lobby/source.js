/* ---------- Lobby-Quelle: Offline ----------
   Eine "Quelle" ist das, was die Lobby-Oberfläche (lobby.js) anzeigt und bedient. Offline ist man selbst Host eines lokalen Raums
   (createRoom aus net/room.js, ohne Netz); die Online-Quellen (net/session.js) haben dieselbe Form:
     online, isHost, myPid, code, link      Eigenschaften
     state()                                lobbyState() des Raums (Form wie room.lobbyState())
     ping()                                 ms oder null
     onChange(fn) -> abmelden               fn wird bei jeder Änderung gerufen
     setProfile({name,driver,skin}), setTeam(team), setReady(bool)
     setConfig(partial), setSlot(team,idx,kind), movePlayer(pid,team), humansVsBot()   nur Host (Clients: false)
     start() -> bool [nur Host], rematch(), leave()
     backToLobby()  (optional) nach einem Spiel wieder in den Lobby-Zustand
   Dieses Modul lädt match.js erst bei Bedarf (match.js hängt am DOM); Tests geben stattdessen opts.startMatch mit. */
import {createRoom} from '../net/room.js';
import {G} from '../state.js';

let loadedStart=null;
import('../match.js').then(m=>{loadedStart=m.startMatch;}).catch(()=>{});

export function createOfflineSource(profile={},opts={}){
  const myPid='local';
  const room=createRoom({hostProfile:{pid:myPid,name:profile.name,driver:profile.driver,skin:profile.skin}});
  const subs=new Set();
  const emit=()=>{for(const f of [...subs]){try{f();}catch(e){console.error(e);}}};
  /* Ergebnis eines Raum-Aufrufs auswerten: bei Änderung die Oberfläche benachrichtigen */
  const run=res=>{if(res&&res.events&&res.events.length)emit();return !!(res&&res.ok);};
  let seed=1;
  function begin(){
    const fn=opts.startMatch||loadedStart;
    if(!fn)return false;
    if(room.phase==='game')room.endGame({reason:'again'});
    if(room.phase==='end')room.rematch();
    const d=room.startGame(seed++);
    if(!d)return false;
    G.matchLen=d.cfg.matchLen;G.diff=d.cfg.diff;
    fn(d.slots,myPid);
    return true;
  }
  const src={
    online:false,isHost:true,myPid,code:null,link:null,
    state:()=>room.lobbyState(),
    ping:()=>null,
    onChange(fn){subs.add(fn);return()=>subs.delete(fn);},
    setProfile:p=>run(room.setProfile(myPid,p)),
    setTeam:t=>run(room.setTeam(myPid,t)),
    setReady:()=>true,
    setConfig:c=>run(room.setConfig(c)),
    setSlot:(team,idx,kind)=>run(room.setSlot(team,idx,kind)),
    movePlayer:(pid,t)=>run(room.movePlayer(pid,t)),
    humansVsBot:()=>run(room.humansVsBot()),
    start:()=>begin(),
    rematch:()=>begin(),
    backToLobby(){if(room.phase==='game')room.endGame({reason:'menu'});if(room.phase==='end')room.rematch();emit();},
    leave(){}
  };
  return src;
}
