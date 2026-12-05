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
/* Menschen im Spiel/in der Lobby (ohne Zuschauer) */
export const humansOf=state=>(state.players||[]).filter(p=>!p.spectator);
/* Sinnvoll, den Knopf "Alle gegen 1 Bot" anzubieten? 2 oder 3 Menschen, und es ist nicht schon so aufgestellt */
export function canVsBot(state){
  if(!state||state.phase==='game')return false;
  const h=humansOf(state);
  if(h.length<2||h.length>3)return false;
  const o=(state.slots||[]).filter(s=>s.team===1);
  const done=h.every(p=>p.team===0)&&o.filter(s=>s.kind==='bot').length===1&&o.every(s=>s.kind!=='human');
  return !done;
}
/* Beschriftung des Wechsel-Knopfs in der Spielerzeile: zeigt auf das andere Team */
export const moveLabel=team=>team===0?'Orange ›':'‹ Blau';
export const moveTip=(team,ok)=>ok?('In Team '+(team===0?'Blau':'Orange')+' wechseln'):('Team '+(team===0?'Blau':'Orange')+' ist voll – der Host kann den Modus ändern (z. B. 2v2)');
/* Kurzer Hinweis unter den Teams; leer, wenn nichts zu sagen ist */
export function teamHint(state,{isHost=false}={}){
  if(!state||state.phase==='game')return '';
  if(isHost&&canVsBot(state))return 'Mehrere Spieler gegen einen Bot: "Alle gegen 1 Bot". Sonst Spieler mit dem Pfeil verschieben und freie Plätze auf Bot oder Leer stellen.';
  if(!isHost&&humansOf(state).length>1)return 'Team wechseln: Pfeil an deinem Namen.';
  return '';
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

/* ---------- Seiten-Navigation (Startseite -> Unterseiten -> zurück), ohne DOM ----------
   Seiten: home, play (Lobby offline), online (Lobby/Raum), garage, settings. Die Garage (und die Einstellungen) merken sich, woher
   man kam: zurück landet immer auf der vorherigen Seite, auf der Startseite tut "zurück" nichts. */
export const PAGES=['home','play','online','garage','settings'];
export function createNav(start='home'){
  let stack=[PAGES.includes(start)?start:'home'];
  const cur=()=>stack[stack.length-1];
  return{
    current:cur,
    stack:()=>stack.slice(),
    canBack:()=>stack.length>1,
    /* Seite öffnen; ist sie schon im Stapel, wird bis dorthin zurückgegangen (kein Kreis). true bei Wechsel */
    go(p){
      if(!PAGES.includes(p)||p===cur())return false;
      const i=stack.indexOf(p);
      if(i>=0)stack.length=i+1;else stack.push(p);
      return true;
    },
    /* Eine Seite zurück; null, wenn es keine gibt (Startseite) */
    back(){if(stack.length<2)return null;stack.pop();return cur();},
    /* Direkt auf eine Seite springen, Startseite darunter (z. B. Beitritt per Link) */
    jump(p){if(!PAGES.includes(p))return false;stack=p==='home'?['home']:['home',p];return true;}
  };
}
/* Welche Bühnen-Ansicht gehört zur Seite: Lobby alle Spieler, Garage die Auswahl groß, sonst ich allein */
export function stageViewFor(page){return page==='play'||page==='online'?'team':page==='garage'?'garage':'solo';}
/* Bühnen-Figuren je Seite: Lobby alle, sonst nur ich (Garage mit der angesehenen Auswahl) */
export function stageEntriesFor(page,entries,myPid,preview){
  if(page==='play'||page==='online')return entries;
  const me=entries.find(e=>e.id===myPid)||entries.find(e=>e.me)||null;
  if(!me)return [];
  return [page==='garage'&&preview?Object.assign({},me,preview):me];
}

/* ---------- Einstellungsseite: Steuerelemente aus dem Schema (settings.js) ---------- */
export const DEFAULT_TABS=[{id:'grafik',label:'Grafik'},{id:'steuerung',label:'Steuerung'},{id:'ton',label:'Ton'},{id:'tasten',label:'Tastenbelegung'}];
export function normalizeTabs(tabs){
  const list=(Array.isArray(tabs)?tabs:[]).map(t=>typeof t==='string'?{id:t,label:t[0].toUpperCase()+t.slice(1)}:{id:String(t&&(t.id||t.key)||''),label:String(t&&(t.label||t.title||t.id)||'')}).filter(t=>t.id);
  return list.length?list:DEFAULT_TABS.slice();
}
/* Eintrag tolerant lesen: fehlende Felder werden aus dem Wert abgeleitet */
export function normalizeItem(it){
  const key=String(it&&(it.key||it.id||it.name)||'');
  const value=it?it.value:undefined;
  const opts=Array.isArray(it&&it.options)?it.options.map(o=>o&&typeof o==='object'?(()=>{const v=o.value!==undefined?o.value:o.v;return{value:v,label:String(o.label!=null?o.label:v)};})():{value:o,label:String(o)}):null;
  let type=it&&it.type;
  if(type!=='segment'&&type!=='toggle'&&type!=='range')type=typeof value==='boolean'?'toggle':opts&&opts.length?'segment':typeof value==='number'?'range':'toggle';
  if(type==='segment'&&!(opts&&opts.length))type=typeof value==='boolean'?'toggle':'toggle';
  const min=Number.isFinite(it&&it.min)?it.min:0,max=Number.isFinite(it&&it.max)?it.max:1;
  const step=Number.isFinite(it&&it.step)&&it.step>0?it.step:(max-min)/20||.05;
  return{key,tab:String(it&&it.tab||''),label:String(it&&it.label||key),type,options:type==='segment'?opts:null,min,max,step,unit:String(it&&it.unit||''),hint:String(it&&it.hint||''),order:Number.isFinite(it&&it.order)?it.order:0,value};
}
const decimals=step=>{const s=String(step);const i=s.indexOf('.');return i<0?0:s.length-i-1;};
export const roundTo=(v,step)=>+Number(v).toFixed(Math.min(6,decimals(step)));
export function formatRange(spec){
  const v=spec.value;
  if(spec.unit==='%'&&spec.max<=1)return Math.round(v*100)+' %';
  return roundTo(v,spec.step)+(spec.unit?' '+spec.unit:'');
}
/* Beschreibung des Steuerelements: kind 'seg' (Segmente), 'switch' (Schalter) oder 'range' (Schieberegler) */
export function controlSpec(item){
  const n=normalizeItem(item);
  if(n.type==='segment')return Object.assign({},n,{kind:'seg'});
  if(n.type==='range'){
    const v=Math.min(n.max,Math.max(n.min,Number.isFinite(n.value)?n.value:n.min));
    const s=Object.assign({},n,{kind:'range',value:v});s.text=formatRange(s);return s;
  }
  return Object.assign({},n,{kind:'switch',value:!!n.value});
}
/* Nächster Wert bei links (-1) / rechts (+1): Segmente rücken weiter (am Rand Stopp), Schalter links = aus / rechts = an, Regler um einen Schritt */
export function stepValue(spec,dir){
  if(spec.kind==='seg'){
    const i=spec.options.findIndex(o=>o.value===spec.value),j=Math.max(0,Math.min(spec.options.length-1,(i<0?0:i)+dir));
    return spec.options[j].value;
  }
  if(spec.kind==='switch')return dir>0;
  return roundTo(Math.min(spec.max,Math.max(spec.min,spec.value+dir*spec.step)),spec.step);
}
/* Rückfall, falls settings.js (noch) keine Reiter-Felder kennt: Einträge aus SCHEMA mit den bisherigen Namen */
const KNOWN={
  quality:{tab:'grafik',label:'Grafikqualität',type:'segment',options:[{value:'niedrig',label:'Niedrig'},{value:'mittel',label:'Mittel'},{value:'hoch',label:'Hoch'}],order:10},
  followWall:{tab:'steuerung',label:'Kamera folgt der Wand',type:'toggle',order:10},
  vibration:{tab:'steuerung',label:'Controller-Vibration',type:'toggle',order:20}
};
export function fallbackItems(schema,values,tab){
  const out=[];
  for(const k of Object.keys(schema||{})){
    const base=KNOWN[k]||{tab:'steuerung',label:k,order:100};
    if(base.tab!==tab)continue;
    out.push(normalizeItem(Object.assign({key:k},base,{value:values?values[k]:schema[k].def})));
  }
  return out.sort((a,b)=>a.order-b.order);
}

/* ---------- Bestätigen (Enter, Leertaste, Controller A): eine einzige Wahrheit ----------
   Löst genau ein Element aus: der echte Fokus, wenn er in der Liste der bedienbaren Elemente liegt; sonst die sichtbare Auswahl (sel, z. B. die
   Startkachel oder die mit der Maus berührte), sonst das Hauptelement der Seite; sonst nichts. Reine Funktion (DOM-frei, siehe tests/menu.test.mjs). */
export const CONFIRM_CODES=['Enter','NumpadEnter','Space'];
export const isConfirmCode=c=>CONFIRM_CODES.includes(c);
export function confirmTarget({active,list,sel,main}){
  const ok=e=>!!e&&Array.isArray(list)&&list.includes(e)&&!e.disabled;
  if(ok(active))return active;
  if(ok(sel))return sel;
  if(ok(main))return main;
  return null;
}
/* Soll die Taste e als "Bestätigen" gelten? Nicht bei gehaltener Taste (Wiederholung), nicht mit Strg/Alt/Meta, nicht in Textfeldern/Reglern */
export function confirmKeyAccepted({code,repeat,alt,ctrl,meta,typing}){
  if(!isConfirmCode(code)||alt||ctrl||meta||typing)return false;
  return !repeat;
}

/* ---------- Verbindungstest: Auswertung der Teilergebnisse (Ampel + Text) ----------
   r = {server:Boolean (Verbindungsserver erreicht), channel:Boolean (lokaler DataChannel offen), srflx:Boolean (STUN-Kandidat), relay:Boolean (TURN-Kandidat)}
   Rückgabe: {level:'ok'|'warn'|'bad', title, text} */
export function evaluateConnTest(r){
  r=r||{};
  if(!r.server)return{level:'bad',title:'Wahrscheinlich blockiert',text:'Dieses WLAN lässt die Verbindung nicht zu (Verbindungsserver nicht erreichbar). Tipp: Handy-Hotspot probieren.'};
  if(!r.channel)return{level:'bad',title:'Wahrscheinlich blockiert',text:'Dieses WLAN lässt die Verbindung nicht zu (WebRTC baut keine Verbindung auf). Tipp: Handy-Hotspot probieren.'};
  if(r.srflx)return{level:'ok',title:'Bereit',text:'Bereit – Online-Spielen sollte funktionieren.'};
  if(r.relay)return{level:'ok',title:'Bereit',text:'Bereit – Online-Spielen sollte funktionieren (über Relay, etwas mehr Verzögerung).'};
  return{level:'warn',title:'Eingeschränkt',text:'Server erreichbar, aber kein STUN/TURN-Kandidat. Könnte in diesem Netz Probleme geben. Tipp: Handy-Hotspot probieren.'};
}
/* Kandidatentyp aus der Kandidaten-Zeile ("candidate:… typ srflx …") */
export function candidateType(line){const m=/ typ (host|srflx|prflx|relay)\b/.exec(String(line||''));return m?m[1]:null;}

/* ---------- Pausenmenü im Spiel (reine Logik, Test: tests/pausenmenue.test.mjs) ----------
   Offline hält das Spiel an (state 'paused'). Online läuft es weiter (der Host würde sonst für alle anhalten): nur das Menü erscheint,
   das eigene Auto bekommt solange neutrale Eingaben (kein Gas, keine Lenkung, kein Boost, kein Sprung). */
export const PAUSABLE=['play','countdown','goal'];
/* Menü auf- oder zumachen. s = {state, prevState, net:bool, open:bool}; Rückgabe: neuer Zustand (s bleibt unverändert) + changed */
export function togglePauseState(s){
  const o=Object.assign({},s,{changed:false});
  if(!s.open){
    if(!PAUSABLE.includes(s.state))return o;
    o.open=true;o.changed=true;
    if(!s.net){o.prevState=s.state;o.state='paused';}
  }else{
    o.open=false;o.changed=true;
    if(!s.net&&s.state==='paused')o.state=s.prevState;
  }
  return o;
}
/* Neutrale Eingabe (Ruhestellung); jumpPressed=false verwirft auch eine gemerkte Sprung-Flanke */
export const NEUTRAL_INPUT=Object.freeze({throttle:0,steer:0,pitch:0,boost:false,slide:false,roll:0,jumpHeld:false,jumpPressed:false});
/* Eingabe weitergeben oder, solange ein Menü offen ist, durch die neutrale ersetzen. Schließen = wieder die echte Eingabe */
export const gateInput=(raw,menuOpen)=>menuOpen?Object.assign({},NEUTRAL_INPUT):raw;
/* Spiel verlassen: immer erst Rückfrage. Online heißt es Raum verlassen. showDialog({title,text,buttons}), doLeave() erst nach "Verlassen" */
export function leaveDialog(online){
  return online
    ?{title:'Raum verlassen?',text:'Du verlässt den Raum und das laufende Spiel. Die anderen spielen weiter, solange der Host da ist.',stay:'Weiterspielen',leave:'Raum verlassen'}
    :{title:'Spiel verlassen?',text:'Das laufende Spiel wird beendet und du kommst zurück ins Menü.',stay:'Weiterspielen',leave:'Zum Menü'};
}
/* Offline-Match neu starten: kurze Rückfrage (Pausenmenü "Neustart") */
export const restartDialog=()=>({title:'Match neu starten?',text:'Das laufende Match wird verworfen und beginnt von vorn.',stay:'Weiterspielen',go:'Neu starten'});
export function askRestart(showDialog,doRestart){
  const d=restartDialog();
  showDialog({title:d.title,text:d.text,buttons:[{label:d.stay},{label:d.go,action:doRestart}]});
}
export function askLeave(online,showDialog,doLeave){
  const d=leaveDialog(online);
  showDialog({title:d.title,text:d.text,buttons:[{label:d.stay},{label:d.leave,action:doLeave}]});
}
