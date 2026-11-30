/* ---------- Lobby-Oberfläche (ersetzt das frühere Hauptmenü) ----------
   showLobby(source) zeigt die Lobby für eine Quelle (offline oder online, Vertrag siehe source.js) und rendert alles aus source.state().
   Das Markup steht in index.html (#menu); hier wird nur befüllt und verdrahtet. Die Zeilen werden einmal gebaut und danach nur
   aktualisiert (nicht neu erzeugt), damit der Controller-Fokus beim Umschalten nicht springt.
   Exporte für net/session.js und main.js: showLobby, hideLobby, showNotice, createOfflineSource, currentProfile. */
import {$} from '../util.js';
import {G} from '../state.js';
import {prog,saveProg,unlocked,needProgress} from '../progress.js';
import {SKINS} from '../config/skins.js';
import {DRIVERS,driverById} from '../config/drivers.js';
import {SETTINGS,setSetting} from '../settings.js';
import {sfx} from '../audio.js';
import {toMenu} from '../match.js';
import {hooks,showNotice,toast,openExport,openHelp} from '../ui.js';
import {stageSet,stageHole,stageOnEnter} from './stage.js';
import {createOfflineSource} from './source.js';
import {cleanName,normalizeCode,codeValid,roomLink,stageEntries,slotKindOf,nextSlotKind,SLOT_LABEL,slotText,canSwitchTeam,canEdit,startHint,perTeam} from './logic.js';
export {createOfflineSource,showNotice};

const NAME_KEY='rocketRene.name';
const storedName=()=>{try{return cleanName(localStorage.getItem(NAME_KEY)||'');}catch(e){return '';}};
/* Profil des lokalen Spielers: Name (gespeichert, sonst der Fahrername), Fahrer und Auto aus dem Fortschritt */
export function currentProfile(){return{name:storedName()||driverById(prog.driver).name,driver:prog.driver,skin:prog.skin};}

let src=null,off=null,pingT=0,inited=false,skinIdx=0,builtN=0,busy=false;
const q=sel=>document.querySelector(sel);
const segs={};

/* ---------- Anzeigen und Verbinden ---------- */
export function showLobby(source){
  if(!source)return;
  if(src&&src!==source&&typeof src.leave==='function'&&src.online){try{src.leave();}catch(e){}}
  src=source;init();
  if(G.state!=='menu')toMenu(); /* zurück in den Menü-Zustand (Kamera = Lobby-Bühne) */
  const m=$('#menu');if(m)m.classList.remove('hidden');
  if(typeof src.backToLobby==='function')src.backToLobby();
  attach();
}
export function hideLobby(){detach();const m=$('#menu');if(m)m.classList.add('hidden');}
export const lobbySource=()=>src;

function attach(){
  if(!src)return;
  detach();
  off=src.onChange(()=>render());
  pingT=setInterval(renderConn,1000);
  skinIdx=Math.max(0,SKINS.findIndex(s=>s.id===prog.skin));
  syncProfile();
  render();
}
function detach(){if(off){try{off();}catch(e){}}off=null;clearInterval(pingT);pingT=0;}
/* Auswahl aus dem Fortschritt (z. B. nach der Garage) an die Quelle melden, falls sie abweicht */
function syncProfile(){
  const st=src&&src.state();if(!st)return;
  const me=st.players.find(p=>p.pid===src.myPid),p=currentProfile();
  if(!me||me.driver!==p.driver||me.skin!==p.skin||me.name!==p.name)src.setProfile(p);
}
const pushProfile=()=>{if(src)src.setProfile(currentProfile());};

/* ---------- Einmalig: Ereignisse verdrahten ---------- */
function init(){
  if(inited)return;inited=true;
  hooks.hide=detach;
  stageOnEnter(()=>{if(!$('#menu').classList.contains('hidden'))attach();});
  stageHole(q('#lbHole'));
  for(const s of document.querySelectorAll('#menu .seg[data-lb]')){segs[s.dataset.lb]=s;s.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled)onSeg(s.dataset.lb,b.dataset.v);});}
  /* lokale Einstellungen anzeigen */
  setSegOn('wallcam',SETTINGS.followWall?'1':'0');
  const hasQ=Object.prototype.hasOwnProperty.call(SETTINGS,'quality');
  $('#lbQRow').classList.toggle('hidden',!hasQ);if(hasQ)setSegOn('quality',SETTINGS.quality);
  /* Fahrer und Auto */
  const dr=n=>{const i=Math.max(0,DRIVERS.findIndex(d=>d.id===prog.driver));prog.driver=DRIVERS[(i+n+DRIVERS.length)%DRIVERS.length].id;saveProg();sfx.pad();pushProfile();renderPick();};
  $('#lbDPrev').onclick=()=>dr(-1);$('#lbDNext').onclick=()=>dr(1);
  const sk=n=>{skinIdx=(skinIdx+n+SKINS.length)%SKINS.length;const s=SKINS[skinIdx];if(unlocked(s)&&prog.skin!==s.id){prog.skin=s.id;saveProg();pushProfile();}sfx.pad();renderPick();};
  $('#lbSPrev').onclick=()=>sk(-1);$('#lbSNext').onclick=()=>sk(1);
  /* Name */
  const nm=$('#lbName');let nt=0;
  const applyName=()=>{clearTimeout(nt);const v=cleanName(nm.value);try{localStorage.setItem(NAME_KEY,v);}catch(e){}pushProfile();};
  nm.addEventListener('input',()=>{clearTimeout(nt);nt=setTimeout(applyName,350);});
  nm.addEventListener('change',applyName);
  nm.addEventListener('keydown',e=>{if(e.key==='Enter'){applyName();nm.blur();}});
  nm.value=storedName();
  /* Spielstart, Bereit, Team */
  $('#lbStart').onclick=()=>{if(src&&src.start()===false)toast('Start nicht möglich');};
  $('#lbReady').onclick=()=>{const st=src&&src.state();const me=st&&st.players.find(p=>p.pid===src.myPid);if(src)src.setReady(!(me&&me.ready));};
  /* Zusatz: Garage (bindUI in ui.js), Fortschritt, Steuerung */
  $('#lbProg').onclick=openExport;$('#lbHelp').onclick=openHelp;
  /* Online */
  $('#lbOnBtn').onclick=()=>{const p=$('#lbOnPanel'),on=p.classList.toggle('hidden');$('#lbOnBtn').setAttribute('aria-expanded',on?'false':'true');if(!on)$('#lbCreate').focus();};
  $('#lbCreate').onclick=doCreate;$('#lbJoin').onclick=doJoin;
  const code=$('#lbCode');
  code.addEventListener('input',()=>{const v=normalizeCode(code.value);if(code.value!==v)code.value=v;onMsg('');});
  code.addEventListener('keydown',e=>{if(e.key==='Enter')doJoin();});
  $('#lbCopy').onclick=copyLink;$('#lbLeave').onclick=leaveRoom;
  $('#lbLink').addEventListener('focus',e=>e.target.select());
}

/* ---------- Einstellungen (Segmente) ---------- */
function setSegOn(k,v,disabled){
  const s=segs[k];if(!s)return;
  for(const b of s.children){const on=b.dataset.v===String(v);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');if(disabled!==undefined)b.disabled=!!disabled;}
}
function onSeg(k,v){
  if(!src)return;
  const st=src.state();
  switch(k){
    case 'mode':src.setConfig({mode:v});break;
    case 'len':src.setConfig({matchLen:+v});break;
    case 'diff':src.setConfig({diff:v});break;
    case 'fill0':case 'fill1':{const f=[...st.cfg.fill];f[k==='fill1'?1:0]=v==='1';src.setConfig({fill:f});break;}
    case 'team':src.setTeam(+v);break;
    case 'wallcam':setSetting('followWall',v==='1');setSegOn('wallcam',v);break;
    case 'quality':if(setSetting('quality',v))setSegOn('quality',v);break;
  }
}

/* ---------- Auswahl: Fahrer und Auto ---------- */
function renderPick(){
  const d=driverById(prog.driver),s=SKINS[skinIdx]||SKINS[0],ok=unlocked(s),sel=prog.skin===s.id;
  $('#lbDName').textContent=d.name;$('#lbDName').style.color=d.farbe;
  $('#lbSName').textContent=s.name;
  const st=$('#lbSState');
  if(ok){st.textContent=sel?'Ausgewählt':'Freigeschaltet';st.className='ok';}
  else{const n=needProgress(s);st.textContent='Gesperrt: '+s.req+' ('+n.cur+' / '+n.max+')';st.className='lock';}
  $('#lbName').placeholder=d.name;
  const me=src&&src.state()&&src.state().players.find(p=>p.pid===src.myPid);
  $('#lbSNote').classList.toggle('hidden',!(me&&me.team===1));
}

/* ---------- Aufstellung: Zeilen einmal bauen, danach nur aktualisieren ---------- */
function buildSlots(n){
  for(const t of [0,1]){
    const ul=$('#lbSlots'+t);ul.textContent='';
    for(let i=0;i<n;i++){
      const li=document.createElement('li');li.className='slot';li.dataset.t=t;li.dataset.i=i;
      li.innerHTML='<span class="sTxt"><span class="sName"></span><span class="sSub"></span></span><button class="btn sKind" type="button"></button>';
      li.querySelector('.sKind').onclick=()=>{if(!src)return;const st=src.state(),s=st.slots.find(x=>x.team===t&&x.idx===i);if(s&&s.kind!=='human')src.setSlot(t,i,nextSlotKind(s));};
      ul.append(li);
    }
  }
  builtN=n;
}
const dName=id=>{const d=driverById(id);return d?d.name:'';};
function renderSlots(st,host){
  const n=perTeam(st);if(n!==builtN)buildSlots(n);
  const lobby=st.phase!=='game';
  for(const li of document.querySelectorAll('#menu .slot')){
    const t=+li.dataset.t,i=+li.dataset.i,s=st.slots.find(x=>x.team===t&&x.idx===i);if(!s)continue;
    const tx=slotText(s,dName),p=s.kind==='human'?st.players.find(x=>x.pid===s.pid):null;
    li.classList.toggle('me',s.kind==='human'&&s.pid===src.myPid);
    li.classList.toggle('empty',s.kind==='empty');
    li.querySelector('.sName').textContent=tx.name;
    let sub=tx.sub;
    if(p){if(p.isHost)sub+=' · Host';else if(p.ready)sub+=' · ✓ bereit';else sub+=' · nicht bereit';if(p.connected===false)sub+=' · getrennt';}
    li.querySelector('.sSub').textContent=sub;
    const b=li.querySelector('.sKind'),show=host&&lobby&&s.kind!=='human';
    b.classList.toggle('hidden',!show);
    if(show){const k=slotKindOf(s);b.textContent=SLOT_LABEL[k]+' ↻';b.setAttribute('aria-label','Platz '+(t?'Orange ':'Blau ')+(i+1)+': '+SLOT_LABEL[k]+'. Umschalten auf '+SLOT_LABEL[nextSlotKind(s)]);}
  }
  const sp=st.spectators||[],names=sp.map(pid=>{const p=st.players.find(x=>x.pid===pid);return p?p.name:null;}).filter(Boolean);
  const e=$('#lbSpec');e.textContent=names.length?'Zuschauer: '+names.join(', '):'';e.classList.toggle('hidden',!names.length);
}

/* ---------- Gesamtanzeige ---------- */
function render(){
  if(!src)return;
  const st=src.state();if(!st)return;
  const host=canEdit(src)&&st.phase!=='game',online=!!src.online;
  const me=st.players.find(p=>p.pid===src.myPid)||null;
  setSegOn('mode',st.cfg.mode,!host);setSegOn('len',String(st.cfg.matchLen),!host);setSegOn('diff',st.cfg.diff,!host);
  setSegOn('fill0',st.cfg.fill[0]?'1':'0',!host);setSegOn('fill1',st.cfg.fill[1]?'1':'0',!host);
  $('#lbRulesNote').classList.toggle('hidden',host||!online);
  if(me){
    const s=segs.team;
    for(const b of s.children){const t=+b.dataset.v,on=me.team===t;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');b.disabled=!canSwitchTeam(st,src.myPid,t);}
  }
  renderSlots(st,host);
  const hint=startHint(st,{isHost:canEdit(src)});$('#startHint').textContent=hint;
  /* Hauptknopf: Host startet, alle anderen sagen "bereit" */
  const start=$('#lbStart'),ready=$('#lbReady'),isHost=canEdit(src);
  start.classList.toggle('hidden',!isHost);ready.classList.toggle('hidden',isHost);
  start.disabled=!st.canStart||st.phase==='game';
  start.textContent=online?'Spiel starten':'Anstoß';
  if(!isHost&&me){ready.textContent=me.ready?'Bereit ✓':'Bereit';ready.setAttribute('aria-pressed',me.ready?'true':'false');ready.classList.toggle('go',!me.ready);}
  renderOnline(online);renderConn();renderPick();
  stageSet(stageEntries(st,src.myPid),src.myPid);
}
function renderConn(){
  if(!src)return;
  const c=$('#lbConn');
  if(!src.online){c.textContent='Offline · gegen Bots';c.className='chip';return;}
  const closed=src.status==='closed',p=typeof src.ping==='function'?src.ping():null;
  let t='Online · Raum '+src.code;
  if(closed)t='Verbindung getrennt';
  else if(!src.isHost)t+=p==null?' · verbinde…':' · Ping '+p+' ms';
  else t+=' · du bist Host';
  c.textContent=t;c.className='chip '+(closed?'bad':p==null&&!src.isHost?'wait':p!=null&&p>150?'warn':'ok');
}
function renderOnline(online){
  $('#lbOffBox').classList.toggle('hidden',online);$('#lbRoomBox').classList.toggle('hidden',!online);
  if(online){
    $('#lbRoomCode').textContent=src.code||'';
    const link=src.link||(src.code?roomLink(src.code,location.href.split('#')[0]):'');
    const l=$('#lbLink');if(l.value!==link)l.value=link;
  }
}

/* ---------- Online: Raum erstellen, beitreten, verlassen ---------- */
function onMsg(text,kind){const e=$('#lbOnMsg');e.textContent=text;e.className='xmsg '+(kind||'');}
function setBusy(b){busy=b;for(const id of ['#lbCreate','#lbJoin'])$(id).disabled=b;}
async function loadSession(){
  try{return await import('../net/session.js');}
  catch(e){showNotice({title:'Online nicht verfügbar',text:'Das Online-Spiel konnte nicht geladen werden. Du kannst trotzdem offline gegen Bots spielen.',buttons:[{label:'OK'}]});return null;}
}
async function doCreate(){
  if(busy)return;setBusy(true);onMsg('Raum wird erstellt …');
  try{
    const m=await loadSession();if(!m)return onMsg('');
    const s=await m.hostRoom(currentProfile());
    onMsg('');showLobby(s);
  }catch(e){onMsg('');showNotice({title:'Raum nicht erstellt',text:(e&&e.userMessage)||'Der Raum konnte nicht erstellt werden. Bitte versuche es nochmal.',buttons:[{label:'OK'}]});}
  finally{setBusy(false);}
}
async function doJoin(){
  if(busy)return;
  const code=normalizeCode($('#lbCode').value);
  if(!codeValid(code)){onMsg('Der Raumcode hat 5 Zeichen.','err');$('#lbCode').focus();return;}
  setBusy(true);onMsg('Verbinde mit '+code+' …');
  try{
    const m=await loadSession();if(!m)return onMsg('');
    const s=await m.joinRoom(code,currentProfile());
    onMsg('');showLobby(s);
  }catch(e){onMsg('');showNotice({title:'Beitritt nicht möglich',text:(e&&e.userMessage)||'Der Raum konnte nicht betreten werden.',buttons:[{label:'OK'}]});}
  finally{setBusy(false);}
}
async function leaveRoom(){
  const old=src;
  if(old&&old.online){try{old.leave();}catch(e){}}
  const m=await loadSession();
  if(m&&m.showOfflineLobby){await m.showOfflineLobby();return;} /* die Sitzung merkt sich die Offline-Quelle */
  showLobby(createOfflineSource(currentProfile()));
}
async function copyLink(){
  const l=$('#lbLink'),txt=l.value,msg=$('#lbCopyMsg');
  const say=(t,k)=>{msg.textContent=t;msg.className='xmsg '+(k||'');};
  try{await navigator.clipboard.writeText(txt);say('Link kopiert.','ok');return;}catch(e){}
  l.focus();l.select();try{l.setSelectionRange(0,txt.length);}catch(e){}
  let ok=false;try{ok=document.execCommand('copy');}catch(e){}
  say(ok?'Link kopiert.':'Markiert. Jetzt lange tippen bzw. Strg+C zum Kopieren.',ok?'ok':'');
}
