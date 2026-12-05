/* ---------- Raumlogik des Hosts (rein, ereignisgetrieben, ohne DOM und ohne PeerJS) ----------
   createRoom({hostProfile, cfg}) -> Raum-Objekt. Die Methoden senden nichts, sondern ändern den Zustand und
   geben Ergebnisse zurück; die Integration verschickt sie. Ergebnisform: {ok:bool, events:[...], ...}.
   Rechte-Prüfung (nur der Host darf setConfig/setSlot/movePlayer/humansVsBot/startGame/endGame/rematch) macht der Aufrufer mit room.isHost(pid).
   Verlässt der Host den Raum, entscheidet die Integration: 'hostLeft' (bye) an alle, Raum schließen – im Raum selbst gibt es keine Host-Übergabe.

   Ereignisse (events[i].type):
     'lobby'            Lobby-Zustand hat sich geändert -> lobbyState() an alle senden
     'joined' {pid}     neuer Spieler (auch Zuschauer)
     'left' {pid}       Spieler entfernt
     'botTakesOver' {slot}     Spieler verließ das Spiel, Slot wird Bot (cfg.fill[team])
     'slotEmpty' {slot}        Spieler verließ das Spiel, Slot bleibt leer (Auto entfernen)
     'humanReplacesBot' {slot, pid}  Mensch trat während des Spiels bei und übernimmt den Bot-Slot
     'spectator' {pid}         Mensch tritt während des Spiels bei, ohne Bot-Platz -> Zuschauer bis zum nächsten Spiel
     'teamEmpty' {team}        ein Team hat keinen Spieler mehr -> Spiel endet (Phase 'end', result.reason='teamEmpty')
   slot = {team, idx, kind, pid, name, driver, skin} (wie in teams.js). */
import {PER_TEAM,defaultConfig,buildRoster,canStart,botBaseName,BOT_DRIVER,BOT_SKIN} from '../teams.js';
import {GAME_VERSION,PROTOCOL} from '../config/version.js';
import {H} from '../config/handling.js';
import {cleanName,uniqueName} from './protocol.js';

export const MAX_HUMANS=6;
export const MSG_VERSION='Andere Spielversion – bitte Seite neu laden';
export const MSG_FULL='Der Raum ist voll';
export const DIFFS=['leicht','normal','profi'];

const copy=o=>JSON.parse(JSON.stringify(o));
const plain=slots=>slots.map(s=>({...s}));

export function createRoom({hostProfile={},cfg}={}){
  const config={...defaultConfig(),...(cfg||{})};
  config.fill=[...(config.fill||[true,true])];
  let manual={};
  let phase='lobby';
  let slots=null;            // Aufstellung des laufenden Spiels (nur phase 'game')
  let spectatorsInGame=new Set();
  let lastResult=null;
  const hostPid=hostProfile.pid||'host';
  const players=[];          // Beitrittsreihenfolge; Host zuerst

  const find=pid=>players.find(p=>p.pid===pid);
  /* gleiche Namen im Raum werden eindeutig gemacht ("Ben", "Ben 2"; Groß-/Kleinschreibung egal, der Host zählt mit) */
  const freeName=(name,pid)=>uniqueName(name,players.filter(p=>p.pid!==pid).map(p=>p.name));
  const perTeam=()=>PER_TEAM[config.mode]||1;
  const humansForRoster=()=>players.map(p=>({pid:p.pid,name:p.name,driver:p.driver,skin:p.skin,team:p.team}));
  const slotKey=s=>s.team+':'+s.idx;
  const fewerHumansTeam=()=>{const a=players.filter(p=>p.team===0).length,b=players.filter(p=>p.team===1).length;return b<a?1:0;};

  /* neuer Bot-Name im laufenden Spiel: stabil, ohne bestehende Bots umzubenennen */
  function newBotName(){
    const base=botBaseName();let max=0,any=false;
    for(const s of slots)if(s.kind==='bot'){any=true;const m=new RegExp('^'+base.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?: (\\d+))?$').exec(s.name);max=Math.max(max,m&&m[1]?+m[1]:1);}
    return any?base+' '+(max+1):base;
  }

  players.push({pid:hostPid,name:cleanName(hostProfile.name,'Host'),driver:hostProfile.driver||'rene',skin:hostProfile.skin||'standard',team:0,ready:true,connected:true,isHost:true});

  const room={
    get phase(){return phase;},
    get cfg(){return config;},
    get hostPid(){return hostPid;},
    get result(){return lastResult;},
    isHost:pid=>pid===hostPid,
    getPlayer:pid=>{const p=find(pid);return p?{...p}:null;},
    playerCount:()=>players.length,
    pids:()=>players.map(p=>p.pid),
    /* Aufstellung für die Anzeige/den Start (im Spiel: die laufende) */
    roster(){return slots?plain(slots):plain(buildRoster(config,humansForRoster(),manual));},

    join(pid,hello){
      if(find(pid))return{ok:false,reject:{reason:'invalid',msg:'Schon im Raum'},events:[]};
      if(!hello||hello.version!==GAME_VERSION||hello.protocol!==PROTOCOL||(hello.model||'alt')!==H.MODEL)return{ok:false,reject:{reason:'version',msg:MSG_VERSION},events:[]};
      if(players.length>=MAX_HUMANS)return{ok:false,reject:{reason:'full',msg:MSG_FULL},events:[]};
      const p={pid,name:freeName(cleanName(hello.name),pid),driver:hello.driver||'rene',skin:hello.skin||'standard',team:fewerHumansTeam(),ready:false,connected:true,isHost:false};
      players.push(p);
      const events=[{type:'joined',pid}];
      if(phase==='game'){
        const bot=slots.find(s=>s.team===p.team&&s.kind==='bot');
        if(bot){
          Object.assign(bot,{kind:'human',pid,name:p.name,driver:p.driver,skin:p.skin});
          events.push({type:'humanReplacesBot',slot:{...bot},pid});
        }else{spectatorsInGame.add(pid);events.push({type:'spectator',pid});}
      }
      events.push({type:'lobby'});
      return{ok:true,pid,events};
    },

    leave(pid){
      const i=players.findIndex(p=>p.pid===pid);
      if(i<0)return{ok:false,events:[]};
      players.splice(i,1);
      const events=[{type:'left',pid}];
      if(phase==='game'){
        if(spectatorsInGame.delete(pid)){events.push({type:'lobby'});return{ok:true,events};}
        const s=slots.find(x=>x.kind==='human'&&x.pid===pid);
        if(s){
          if(config.fill[s.team]){
            Object.assign(s,{kind:'bot',pid:null,name:newBotName(),driver:BOT_DRIVER,skin:BOT_SKIN});
            events.push({type:'botTakesOver',slot:{...s}});
          }else{
            Object.assign(s,{kind:'empty',pid:null,name:'',driver:'',skin:''});
            events.push({type:'slotEmpty',slot:{...s}});
          }
          if(!canStart(slots)){
            const team=[0,1].find(t=>!slots.some(x=>x.team===t&&(x.kind==='human'||x.kind==='bot')));
            events.push({type:'teamEmpty',team});
            room.endGame({reason:'teamEmpty',team});
          }
        }
      }
      events.push({type:'lobby'});
      return{ok:true,events};
    },

    setProfile(pid,prof){
      const p=find(pid);if(!p||!prof)return{ok:false,events:[]};
      if(prof.name!=null)p.name=freeName(cleanName(prof.name,p.name),pid);
      if(prof.driver)p.driver=String(prof.driver);
      if(prof.skin)p.skin=String(prof.skin);
      return{ok:true,events:[{type:'lobby'}]};
    },
    /* Team wechseln (Lobby und nach dem Match, nie im laufenden Spiel). Nur Menschen im Zielteam blockieren den Platz, Bots machen Platz.
       Der Host verschiebt andere mit movePlayer (die Rechte prüft der Aufrufer) */
    setTeam(pid,team){
      const p=find(pid);
      if(!p||phase==='game'||(team!==0&&team!==1))return{ok:false,why:'phase',events:[]};
      if(p.team===team)return{ok:true,events:[]};
      if(players.filter(x=>x.team===team).length>=perTeam())return{ok:false,why:'full',events:[]};
      p.team=team;p.ready=p.isHost;
      return{ok:true,events:[{type:'lobby'}]};
    },
    movePlayer(pid,team){return room.setTeam(pid,team);},
    /* Alle Menschen (2 oder 3) gegen genau einen Bot: Modus nach Anzahl, alle ins Team Blau, Orange = 1 Bot, übrige Plätze leer */
    humansVsBot(){
      if(phase==='game'||players.length<1||players.length>3)return{ok:false,why:'phase',events:[]};
      config.mode=players.length>=3?'3v3':players.length===2?'2v2':'1v1';
      for(const p of players){if(p.team!==0)p.ready=p.isHost;p.team=0;}
      manual={};
      for(let i=0;i<perTeam();i++)manual['1:'+i]=i===0?'bot':'empty';
      return{ok:true,events:[{type:'lobby'}]};
    },
    setReady(pid,ready){
      const p=find(pid);if(!p||phase==='game')return{ok:false,events:[]};
      p.ready=p.isHost?true:!!ready;
      return{ok:true,events:[{type:'lobby'}]};
    },

    /* ---- nur Host ---- */
    setConfig(partial){
      if(phase==='game')return{ok:false,events:[]};
      const c=partial||{};
      if(c.mode!=null&&typeof c.mode==='string'&&Object.hasOwn(PER_TEAM,c.mode)&&PER_TEAM[c.mode])config.mode=c.mode;
      if(c.matchLen!=null&&Number.isFinite(+c.matchLen))config.matchLen=Math.max(30,Math.min(900,Math.round(+c.matchLen)));
      if(c.diff!=null&&DIFFS.includes(c.diff))config.diff=c.diff;
      if(Array.isArray(c.fill))config.fill=[!!c.fill[0],!!c.fill[1]];
      /* manuelle Slots außerhalb der neuen Teamgröße entfernen */
      for(const k of Object.keys(manual))if(+k.split(':')[1]>=perTeam())delete manual[k];
      /* Spieler bleiben in ihren Teams; nur wer nicht mehr hineinpasst, rückt ins andere Team (falls dort Platz ist) */
      for(const t of [0,1]){
        const mine=players.filter(p=>p.team===t);
        for(let i=mine.length-1;i>=perTeam();i--){
          if(players.filter(p=>p.team===1-t).length<perTeam()){mine[i].team=1-t;mine[i].ready=mine[i].isHost;}
        }
      }
      return{ok:true,events:[{type:'lobby'}]};
    },
    /* kind: 'human' | 'bot' | 'empty' | null/'auto' (Überschreibung entfernen) */
    setSlot(team,idx,kind){
      if(phase==='game'||(team!==0&&team!==1)||!Number.isInteger(idx)||idx<0||idx>=perTeam())return{ok:false,events:[]};
      const k=team+':'+idx;
      if(kind==null||kind==='auto')delete manual[k];
      else if(kind==='human'||kind==='bot'||kind==='empty')manual[k]=kind;
      else return{ok:false,events:[]};
      return{ok:true,events:[{type:'lobby'}]};
    },
    canStartGame({requireReady=false}={}){
      if(phase==='game')return false;
      if(!canStart(buildRoster(config,humansForRoster(),manual)))return false;
      if(requireReady&&players.some(p=>!p.isHost&&!p.ready))return false;
      return true;
    },
    /* -> {slots, cfg, seed, spectators:[pid]} oder null */
    startGame(seed){
      if(!room.canStartGame())return null;
      const r=buildRoster(config,humansForRoster(),manual);
      slots=plain(r);
      spectatorsInGame=new Set(r.spectators.map(h=>h.pid));
      phase='game';lastResult=null;
      for(const p of players)if(!p.isHost)p.ready=false;
      return{slots:plain(slots),cfg:copy(config),seed:seed>>>0,spectators:[...spectatorsInGame]};
    },
    endGame(result){
      if(phase!=='game')return{ok:false,events:[]};
      phase='end';lastResult=result||null;slots=null;spectatorsInGame=new Set();
      for(const p of players)if(!p.isHost)p.ready=false;
      return{ok:true,events:[{type:'lobby'}]};
    },
    /* Zurück in die Lobby; mit seed: direkt neu starten (gleiche Aufstellung, Zuschauer rücken nach) -> Start-Daten oder null */
    rematch(seed){
      if(phase==='game')return null;
      phase='lobby';lastResult=null;
      if(seed!=null)return room.startGame(seed);
      return null;
    },

    /* serialisierbarer Zustand für alle */
    lobbyState(){
      const roster=room.roster();
      return{
        phase,host:hostPid,max:MAX_HUMANS,
        players:players.map(p=>({pid:p.pid,name:p.name,driver:p.driver,skin:p.skin,team:p.team,ready:p.ready,connected:p.connected,isHost:p.isHost,spectator:spectatorsInGame.has(p.pid)})),
        cfg:copy(config),manual:{...manual},slots:roster,
        spectators:phase==='game'?[...spectatorsInGame]:(buildRoster(config,humansForRoster(),manual).spectators.map(h=>h.pid)),
        canStart:phase==='game'?false:room.canStartGame(),
        result:lastResult
      };
    },
    slotKey
  };
  return room;
}
