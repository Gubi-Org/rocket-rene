/* ---------- Menü-Oberfläche: Startseite, Lobby (Spielen / Online), Garage, Einstellungen ----------
   Das Hauptmenü ist ein Seitenstapel (nav aus ui.js, Logik in logic.js createNav): Startseite -> Spielen | Online | Garage | Einstellungen,
   die Garage lässt sich auch aus der Lobby öffnen und kehrt per "Zurück" in dieselbe Lobby zurück.
   showLobby(source) zeigt die passende Seite für eine Quelle (offline oder online, Vertrag siehe source.js) und rendert alles aus source.state().
   Das Markup steht in index.html (#menu); hier wird nur befüllt und verdrahtet. Die Zeilen werden einmal gebaut und danach nur
   aktualisiert (nicht neu erzeugt), damit der Controller-Fokus beim Umschalten nicht springt.
   Exporte für net/session.js und main.js: showLobby, hideLobby, showNotice, createOfflineSource, currentProfile, showHome. */
import {$} from '../util.js';
import {G} from '../state.js';
import {driverById} from '../config/drivers.js';
import {prog} from '../progress.js';
import {sfx} from '../audio.js';
import {toMenu,startFreeplay} from '../match.js';
import {hooks,nav,showNotice,toast,openExport,openAccount,updMenuLabel} from '../ui.js';
import {stageSet,stageHole,stageOnEnter,stageMode} from './stage.js';
import {createOfflineSource} from './source.js';
import {initGarage,enterGarage,renderGarage,previewSkin,storedName} from './garage.js';
import {enterSettings} from '../settingsui.js';
import {focusMain} from '../menunav.js';
import {normalizeCode,codeValid,evaluateConnTest,roomLink,stageEntries,stageEntriesFor,stageViewFor,slotKindOf,SLOT_LABEL,slotText,canSwitchTeam,canEdit,startHint,perTeam,canVsBot,moveLabel,moveTip,teamHint} from './logic.js';
export {createOfflineSource,showNotice};

/* Profil des lokalen Spielers: Name (gespeichert, sonst der Fahrername), Fahrer und Auto aus dem Fortschritt */
export function currentProfile(){return{name:storedName()||driverById(prog.driver).name,driver:prog.driver,skin:prog.skin};}

let src=null,off=null,pingT=0,inited=false,builtN=0,busy=false;
const q=sel=>document.querySelector(sel);
const segs={};
const SECTION={home:'#pgHome',play:'#pgLobby',online:'#pgLobby',garage:'#pgGarage',settings:'#pgSettings'};
const isLobbyPage=p=>p==='play'||p==='online';

/* ---------- Seiten ---------- */
function applyPage(focus){
  const p=nav.current(),m=$('#menu');if(!m)return;
  m.dataset.page=p;
  const sec=$(SECTION[p]);
  for(const s of m.querySelectorAll('.page'))s.classList.toggle('hidden',s!==sec);
  stageHole(sec.querySelector('.hole'));
  stageMode(stageViewFor(p));
  if(p==='garage')enterGarage();
  else if(p==='settings')enterSettings();
  else if(isLobbyPage(p))$('#lbTitle').textContent=p==='online'?'Online':'Spielen';
  render();
  if(focus)focusMain();
}
function goPage(p){ensureSource();sfx.pad();if(nav.go(p))applyPage(true);}
/* Eine Seite zurück; auf der Startseite passiert nichts. Aus einem Online-Raum nur nach Rückfrage */
function goBack(){
  const p=nav.current();
  if(p==='home'||!nav.canBack())return false;
  if(p==='online'&&src&&src.online){
    showNotice({title:'Raum verlassen?',text:'Du verlässt den Raum. Die Mitspieler bleiben, solange der Host da ist.',
      buttons:[{label:'Raum verlassen',action:async()=>{await leaveRoom();nav.back();applyPage(true);}},{label:'Bleiben'}]});
    return true;
  }
  sfx.pad();nav.back();applyPage(true);return true;
}
/* Für main.js/session.js: Startseite zeigen (z. B. nach dem Verlassen eines Raums, falls gewünscht) */
export function showHome(){nav.jump('home');if(inited)applyPage(false);}
/* Falls jemand den Knopf drückt, bevor die Offline-Quelle da ist */
function ensureSource(){if(src)return;src=createOfflineSource(currentProfile());init();attach();}

/* ---------- Anzeigen und Verbinden ---------- */
export function showLobby(source){
  if(!source)return;
  if(src&&src!==source&&typeof src.leave==='function'&&src.online){try{src.leave();}catch(e){}}
  src=source;init();
  if(G.state!=='menu')toMenu(); /* zurück in den Menü-Zustand (Kamera = Lobby-Bühne) */
  const m=$('#menu');if(m)m.classList.remove('hidden');
  if(typeof src.backToLobby==='function')src.backToLobby();
  /* Online-Quelle (Raum erstellt, beigetreten, Rückkehr nach dem Spiel): immer die Online-Seite. Offline: Seite bleibt, wie sie ist */
  if(src.online&&nav.current()!=='online')nav.jump('online');
  attach();
}
export function hideLobby(){detach();const m=$('#menu');if(m)m.classList.add('hidden');}
export const lobbySource=()=>src;

function attach(){
  if(!src)return;
  detach();
  off=src.onChange(()=>render());
  pingT=setInterval(renderConn,1000);
  syncProfile();
  applyPage(false);
}
function detach(){if(off){try{off();}catch(e){}}off=null;clearInterval(pingT);pingT=0;}
/* Auswahl aus dem Fortschritt (z. B. nach der Garage) an die Quelle melden, falls sie abweicht */
function syncProfile(){
  const st=src&&src.state();if(!st)return;
  const me=st.players.find(p=>p.pid===src.myPid),p=currentProfile();
  if(!me||me.driver!==p.driver||me.skin!==p.skin||me.name!==p.name)src.setProfile(p);
}
const pushProfile=()=>{if(src)src.setProfile(currentProfile());render();};

/* ---------- Einmalig: Ereignisse verdrahten ---------- */
function init(){
  if(inited)return;inited=true;
  hooks.hide=detach;hooks.back=goBack;
  hooks.refresh=()=>{if(nav.current()==='garage')renderGarage();pushProfile();};
  stageOnEnter(()=>{if(!$('#menu').classList.contains('hidden'))attach();});
  const m=$('#menu');
  /* Kacheln (data-go, data-act) und Zurück-Knöpfe (data-back) */
  m.addEventListener('click',e=>{
    if(e.target.closest('[data-act="freeplay"]')){if(G.net){toast('Erst den Raum verlassen');return;}sfx.pad();startFreeplay();return;}
    if(e.target.closest('[data-act="konto"]')){sfx.pad();openAccount();return;}
    if(e.target.closest('[data-act="spielstand"]')){sfx.pad();openExport();return;}
    const g=e.target.closest('[data-go]');if(g){goPage(g.dataset.go);return;}
    if(e.target.closest('[data-back]'))goBack();
  });
  for(const s of m.querySelectorAll('.seg[data-lb]')){segs[s.dataset.lb]=s;s.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled)onSeg(s.dataset.lb,b.dataset.v);});}
  /* Balken-Liste: der gewählte Balken (Maus, Fokus) leuchtet, Startauswahl ist SPIELEN. Maus-Hover setzt auch den echten Fokus (eine Wahrheit für Enter) */
  const tiles=[...m.querySelectorAll('.tiles .tile')];
  const mark=t=>{for(const x of tiles)x.classList.toggle('sel',x===t);};
  for(const t of tiles){t.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){mark(t);try{t.focus({preventScroll:true});}catch(x){}}});t.addEventListener('focus',()=>mark(t));}
  initGarage({onProfile:pushProfile,onPreview:()=>render(),onExport:openExport});
  /* Lobby */
  $('#lbStart').onclick=()=>{if(src&&src.start()===false)toast('Start nicht möglich');};
  $('#lbVsBot').onclick=()=>{if(src&&src.humansVsBot&&src.humansVsBot()===false)toast('Das geht gerade nicht');};
  $('#lbReady').onclick=()=>{const st=src&&src.state();const me=st&&st.players.find(p=>p.pid===src.myPid);if(src)src.setReady(!(me&&me.ready));};
  $('#lbGarage').onclick=()=>goPage('garage');
  $('#lbMoreBtn').onclick=()=>{const b=$('#lbMoreBtn'),p=$('#lbMore'),hid=p.classList.toggle('hidden');b.setAttribute('aria-expanded',hid?'false':'true');b.textContent=hid?'Mehr':'Weniger';};
  /* Online */
  $('#lbCreate').onclick=doCreate;$('#lbJoin').onclick=doJoin;
  const code=$('#lbCode');
  code.addEventListener('input',()=>{const v=normalizeCode(code.value);if(code.value!==v)code.value=v;onMsg('');});
  code.addEventListener('keydown',e=>{if(e.key==='Enter')doJoin();});
  for(const b of m.querySelectorAll('[data-test]'))b.onclick=()=>doConnTest(b);
  $('#lbCopy').onclick=copyLink;$('#lbLeave').onclick=()=>{leaveRoom();};
  $('#lbLink').addEventListener('focus',e=>e.target.select());
}

/* ---------- Spielregeln (Segmente) ---------- */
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
  }
}

/* ---------- Aufstellung: Zeilen einmal bauen, danach nur aktualisieren ---------- */
function buildSlots(n){
  for(const t of [0,1]){
    const ul=$('#lbSlots'+t);ul.textContent='';
    for(let i=0;i<n;i++){
      const li=document.createElement('li');li.className='slot';li.dataset.t=t;li.dataset.i=i;
      li.innerHTML='<span class="sTxt"><span class="sName"></span><span class="sSub"></span></span><span class="sAct"><button class="btn sMove" type="button"></button><span class="seg sKind" role="group" aria-label="Platz belegen mit"><button type="button" data-k="bot">Bot</button><button type="button" data-k="empty">Leer</button></span></span>';
      /* Spielerzeile: Pfeil verschiebt in das andere Team (eigene Zeile: ich selbst; Host: jeden) */
      li.querySelector('.sMove').onclick=()=>{
        if(!src)return;const st=src.state(),s=st.slots.find(x=>x.team===t&&x.idx===i);
        if(s&&s.kind==='human'&&s.pid!=null){if(s.pid===src.myPid)src.setTeam(1-t);else if(src.movePlayer)src.movePlayer(s.pid,1-t);}
      };
      /* freier Platz: Umschalter Bot | Leer (nur Host) */
      li.querySelector('.sKind').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled&&src)src.setSlot(t,i,b.dataset.k);});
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
    const sk=li.querySelector('.sKind'),showK=host&&lobby&&s.kind!=='human';
    sk.classList.toggle('hidden',!showK);
    if(showK){const k=slotKindOf(s)==='bot'?'bot':'empty';for(const b of sk.children){const on=b.dataset.k===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');b.setAttribute('aria-label','Platz '+(t?'Orange ':'Blau ')+(i+1)+': '+SLOT_LABEL[b.dataset.k]);}}
    const mv=li.querySelector('.sMove'),showM=lobby&&s.kind==='human'&&s.pid!=null&&(host||s.pid===src.myPid);
    mv.classList.toggle('hidden',!showM);
    if(showM){const ok=canSwitchTeam(st,s.pid,1-t);mv.textContent=moveLabel(t);mv.disabled=!ok;mv.title=moveTip(1-t,ok);mv.setAttribute('aria-label',(s.pid===src.myPid?'Ich wechsle':'Spieler '+(s.name||'')+' verschieben')+': '+moveTip(1-t,ok));}
  }
  const sp=st.spectators||[],names=sp.map(pid=>{const p=st.players.find(x=>x.pid===pid);return p?p.name:null;}).filter(Boolean);
  const e=$('#lbSpec');e.textContent=names.length?'Zuschauer: '+names.join(', '):'';e.classList.toggle('hidden',!names.length);
}

/* ---------- Gesamtanzeige ---------- */
function render(){
  updMenuLabel();
  const ol=$('#mbOnline');
  if(!src)return;
  const st=src.state();if(!st)return;
  const p=nav.current();
  ol.textContent=src.online?'Raum '+(src.code||'')+' · '+st.players.length+(st.players.length===1?' Spieler':' Spieler'):'';
  if(isLobbyPage(p))renderLobby(st,p);
  /* Bühne: Lobby alle Spieler, sonst nur ich (Garage mit der angesehenen Auswahl) */
  const all=stageEntries(st,src.myPid);
  const prev=p==='garage'?{skin:previewSkin()}:null;
  stageSet(stageEntriesFor(p,all,src.myPid,prev),src.myPid);
}
function renderLobby(st,p){
  const online=!!src.online,entry=p==='online'&&!online;
  const host=canEdit(src)&&st.phase!=='game';
  const me=st.players.find(x=>x.pid===src.myPid)||null;
  /* Online ohne Raum: nur "Raum erstellen / beitreten" */
  $('#olEntry').classList.toggle('hidden',!entry);
  for(const id of ['#lbTeamsBox','#lbRulesBox','#lbFoot'])$(id).classList.toggle('hidden',entry);
  q('#pgLobby').dataset.state=entry?'entry':'room';
  if(entry){renderConn();return;}
  setSegOn('mode',st.cfg.mode,!host);setSegOn('len',String(st.cfg.matchLen),!host);setSegOn('diff',st.cfg.diff,!host);
  setSegOn('fill0',st.cfg.fill[0]?'1':'0',!host);setSegOn('fill1',st.cfg.fill[1]?'1':'0',!host);
  $('#lbRulesNote').classList.toggle('hidden',host||!online);
  if(me){
    const s=segs.team;
    for(const b of s.children){const t=+b.dataset.v,on=me.team===t;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');b.disabled=!canSwitchTeam(st,src.myPid,t);}
  }
  renderSlots(st,host);
  { const vb=$('#lbVsBot'),th=$('#lbTeamHint'),tt=teamHint(st,{isHost:canEdit(src)});
    vb.classList.toggle('hidden',!(host&&canVsBot(st)));th.textContent=tt;th.classList.toggle('hidden',!tt); }
  $('#startHint').textContent=startHint(st,{isHost:canEdit(src)});
  /* Hauptknopf: Host startet, alle anderen sagen "bereit" */
  const start=$('#lbStart'),ready=$('#lbReady'),isHost=canEdit(src);
  start.classList.toggle('hidden',!isHost);ready.classList.toggle('hidden',isHost);
  start.disabled=!st.canStart||st.phase==='game';
  start.textContent=online?'Spiel starten':'Anstoß';
  if(!isHost&&me){ready.textContent=me.ready?'Bereit ✓':'Bereit';ready.setAttribute('aria-pressed',me.ready?'true':'false');ready.classList.toggle('go',!me.ready);}
  renderOnline(online);renderConn();
}
function renderConn(){
  if(!src)return;
  const c=$('#lbConn');
  if(!src.online){c.classList.add('hidden');return;}
  c.classList.remove('hidden');
  const closed=src.status==='closed',p=typeof src.ping==='function'?src.ping():null;
  let t='Raum '+src.code;
  if(closed)t='Verbindung getrennt';
  else if(!src.isHost)t+=p==null?' · verbinde…':' · '+p+' ms';
  else t+=' · du bist Host';
  c.textContent=t;c.className='chip '+(closed?'bad':p==null&&!src.isHost?'wait':p!=null&&p>150?'warn':'ok');
}
function renderOnline(online){
  $('#lbRoomBox').classList.toggle('hidden',!online);
  $('#lbTest2').closest('.rule').classList.toggle('hidden',!online); /* offline gibt es nichts zu testen */
  if(online){
    $('#lbRoomCode').textContent=src.code||'';
    const link=src.link||(src.code?roomLink(src.code,location.href.split('#')[0]):'');
    const l=$('#lbLink');if(l.value!==link)l.value=link;
    $('#lbHostNote').classList.toggle('hidden',!src.isHost);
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
/* Verbindung testen: Server + WebRTC (net/conntest.js, wird erst bei Bedarf geladen), Ergebnis als Ampel unter dem Knopf */
let testing=false;
async function doConnTest(btn){
  if(testing)return;testing=true;
  const res=document.getElementById(btn.id==='lbTest2'?'lbTestRes2':'lbTestRes');
  const label=btn.textContent;
  btn.classList.add('busy');btn.setAttribute('aria-busy','true');btn.textContent='Teste …';
  res.className='testRes hidden';res.textContent='';
  let out;
  try{const m=await import('../net/conntest.js');out=evaluateConnTest(await m.runConnTest());}
  catch(e){out=evaluateConnTest({server:false});}
  btn.classList.remove('busy');btn.removeAttribute('aria-busy');btn.textContent=label;testing=false;
  res.textContent='';const t=document.createElement('b');t.textContent=out.title;res.append(t,out.text);
  res.className='testRes '+out.level;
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
