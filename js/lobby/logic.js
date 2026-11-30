/* ---------- Lobby: reine Logik ohne DOM und ohne Three.js (läuft auch in Node, siehe tests/lobby.test.mjs) ----------
   Hier stehen nur Rechnungen: Bühnen-Platzierung, Plätze-Texte, Hinweise, Eingabe-Bereinigung. */

export const NAME_MAX=16;
export const CODE_LEN=5;
export const MAX_ON_STAGE=6;
export const SLOT_SPACING=5.8; // Abstand der Plätze in einer Reihe (Welteinheiten)
export const ROW_GAP=6.6;      // Abstand der hinteren Reihe nach hinten

/* Name: Steuerzeichen und spitze Klammern raus, Leerraum glätten, auf 16 Zeichen kürzen */
export function cleanName(s){
  return String(s==null?'':s).replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,NAME_MAX);
}
/* Raumcode: Großbuchstaben und Ziffern, höchstens 5 Zeichen */
export function normalizeCode(s){return String(s==null?'':s).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,CODE_LEN);}
export const codeValid=s=>normalizeCode(s).length===CODE_LEN;
/* Link zum Raum, falls die Quelle keinen eigenen liefert */
export function roomLink(code,base){return base+'#raum-'+code;}

/* ---------- Bühne ---------- */
/* Zustand der Lobby (room.lobbyState()) -> Liste der Figuren auf der Bühne: Menschen und Bots mit Platz, höchstens 6 */
export function stageEntries(state,myPid){
  const out=[];
  for(const s of (state&&state.slots)||[]){
    if(s.kind==='human'&&s.pid!=null){
      const p=((state.players)||[]).find(x=>x.pid===s.pid);
      out.push({id:s.pid,name:s.name||(p&&p.name)||'?',driver:s.driver||'rene',skin:s.skin||'standard',team:s.team,idx:s.idx,me:s.pid===myPid,bot:false,ready:!!(p&&p.ready)});
    }else if(s.kind==='bot'){
      out.push({id:'bot:'+s.team+':'+s.idx,name:s.name||'Sigma-Bot',driver:s.driver||'sigma',skin:s.skin||'standard',team:s.team,idx:s.idx,me:false,bot:true,ready:true});
    }
  }
  return out.slice(0,MAX_ON_STAGE);
}
/* Platzierung: ich stehe in der Vorderreihe in der Mitte (x = 0), die anderen links und rechts davon.
   Bis 3 Figuren eine Reihe, ab 4 eine zweite Reihe dahinter (4: 2+2, 5: 3+2, 6: 3+3).
   Rückgabe: [{id, x, z, yaw, row (0 vorn, 1 hinten), me}] – yaw dreht das Auto zur Mitte hin */
export function stageLayout(entries,myPid){
  const n=entries.length;if(!n)return[];
  const meE=entries.find(e=>e.id===myPid)||entries[0];
  const others=entries.filter(e=>e!==meE).sort((a,b)=>(a.team-b.team)||(a.idx-b.idx));
  const f=n<=3?n:(n===4?2:3);
  const frontO=others.slice(0,f-1),backO=others.slice(f-1);
  const out=[];
  const put=(e,x,z,row)=>out.push({id:e.id,x,z,row,me:e===meE,yaw:0});
  put(meE,0,.5,0);
  if(frontO[0])put(frontO[0],f===3?-SLOT_SPACING:SLOT_SPACING,-.2,0);
  if(frontO[1])put(frontO[1],SLOT_SPACING,-.2,0);
  const fx=out.filter(o=>o.row===0).map(o=>o.x),cx=(Math.min(...fx)+Math.max(...fx))/2;
  backO.forEach((e,j)=>put(e,cx+(j-(backO.length-1)/2)*SLOT_SPACING,-ROW_GAP,1));
  for(const o of out)o.yaw=o.x<-.1?.62:o.x>.1?-.62:.42;
  return out;
}
/* Ausdehnung der Platzierung für die Kamera */
export function layoutBounds(layout){
  if(!layout.length)return{minX:-SLOT_SPACING,maxX:SLOT_SPACING,rows:1,cx:0};
  let a=Infinity,b=-Infinity,rows=1;
  for(const o of layout){a=Math.min(a,o.x);b=Math.max(b,o.x);if(o.row>0)rows=2;}
  return{minX:a,maxX:b,rows,cx:(a+b)/2};
}

/* ---------- Plätze ---------- */
/* Umschalter des Hosts für Plätze ohne Menschen: Bot -> Leer -> Offen (für Mitspieler) -> Bot */
export const SLOT_ORDER=['bot','empty','human'];
export const slotKindOf=s=>s.kind==='bot'?'bot':(s.reserved?'human':'empty');
export const nextSlotKind=s=>SLOT_ORDER[(SLOT_ORDER.indexOf(slotKindOf(s))+1)%SLOT_ORDER.length];
export const SLOT_LABEL={bot:'Bot',empty:'Leer',human:'Offen'};
/* Texte einer Zeile: {name, sub, kind} */
export function slotText(s,driverName=()=>''){
  if(s.kind==='human')return{name:s.name||'?',sub:driverName(s.driver),kind:'human'};
  if(s.kind==='bot')return{name:s.name||'Sigma-Bot',sub:'Bot',kind:'bot'};
  return{name:s.reserved?'Offen für Mitspieler':'Leer',sub:'',kind:'empty'};
}
export const teamCount=(state,team)=>(state.players||[]).filter(p=>p.team===team&&!p.spectator).length;
export const perTeam=state=>({'1v1':1,'2v2':2,'3v3':3}[state.cfg&&state.cfg.mode]||1);
/* Darf der Spieler in das Team wechseln? (Lobby-Phase und Platz frei) */
export function canSwitchTeam(state,pid,team){
  const me=(state.players||[]).find(p=>p.pid===pid);
  if(!me||state.phase==='game')return false;
  if(me.team===team)return true;
  return teamCount(state,team)<perTeam(state);
}
/* Darf diese Quelle Einstellungen ändern? Nur der Host */
export const canEdit=src=>!!(src&&src.isHost);

/* ---------- Hinweise ---------- */
export const NO_START='Jedes Team braucht einen Spieler. Stelle "Mit Bots füllen" auf Ja oder setze einen Platz auf Bot.';
export function unreadyNames(state){
  return (state.players||[]).filter(p=>!p.isHost&&!p.ready&&!p.spectator).map(p=>p.name);
}
/* Text unter der Aufstellung; leer, wenn alles passt */
export function startHint(state,{isHost=true}={}){
  if(state.phase==='game')return 'Das Spiel läuft gerade.';
  if(!state.canStart)return isHost?NO_START:'Noch kann der Host nicht starten (ein Team hat keinen Spieler).';
  if(!isHost)return 'Warte auf den Host. Drücke "Bereit", wenn du soweit bist.';
  const w=unreadyNames(state);
  return w.length?'Noch nicht bereit: '+w.join(', ')+'.':'';
}
