import {$} from './util.js';
import {G} from './state.js';
import {prog,saveProg,skinById} from './progress.js';
import {updateEngine} from './audio.js';
import {cars,localCar} from './car.js';
import {defaultConfig,buildRoster,canStart,PER_TEAM} from './teams.js';
import {driverById} from './config/drivers.js';
import {codeFromLocal,decodeCode,applySaved,buildLink,parseSaveHash,summaryText,takeExportHint,markExported} from './spielstand.js';
import {copyText,shareLink} from './teilen.js';
import {SCHEMA,SETTINGS,setSetting,getSetting} from './settings.js';
import {createNav,askLeave,askRestart} from './lobby/logic.js';
import {mountSettings,unmountSettings} from './settingsui.js';
import {storedName} from './lobby/garage.js';
import {account} from './account/index.js';
import {RP,HOLD} from './replay.js';
import {IS_TOUCH} from './platform.js';
import {getBinds,slotsOf,inputLabel} from './binds.js';

/* ---------- HUD und Bildschirme ---------- */
export const hud=$('#hud'),feed=$('#feed'),bnEl=$('#banner'),bnBig=$('#bnBig'),bnSmall=$('#bnSmall'),countEl=$('#count'),hintEl=$('#hint');
export function chat(who,msg,col){const d=document.createElement('div');d.className='msg';const b=document.createElement('b');b.textContent=who+': ';b.style.color=col;d.append(b,msg);feed.prepend(d);
  setTimeout(()=>d.classList.add('out'),3600);setTimeout(()=>d.remove(),4200);while(feed.children.length>5)feed.lastChild.remove();}
/* Kleine Meldung unten in der Mitte (auch im Menü sichtbar), z. B. "Controller verbunden" */
let toastT=0;
export function toast(text){const e=$('#toast');if(!e)return;e.textContent=text;e.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('show'),3200);}
export function banner(big,small,col,dur=2){bnBig.textContent=big;bnBig.style.color=col;bnSmall.textContent=small;bnEl.classList.add('show');G.bnT=dur;}
/* hooks.hide: die Lobby (lobby/lobby.js) meldet sich hier ab, sobald ein Bildschirm-Wechsel die Menüs schließt (Spielstart).
   hooks.back: eine Seite zurück (Zurück-Knopf, Esc, B); hooks.refresh: Anzeigen der Menüseiten auffrischen (nach Fortschritt-Import).
   nav: welche Menüseite offen ist (Startseite, Spielen, Online, Garage, Einstellungen), siehe createNav in lobby/logic.js */
export const hooks={hide:null,back:null,refresh:null};
export const nav=createNav('home');
export const menuPage=()=>nav.current();
export function menuBack(){return hooks.back?hooks.back():false;}
export function hideScreens(){closePset();dismissNotice();for(const id of['#menu','#end','#pause','#xport','#account','#notice']){const e=$(id);if(e)e.classList.add('hidden');}if(hooks.hide)hooks.hide();}
/* Einstellungen im Spiel (Overlay über dem Pausenmenü): dieselbe Tafel wie im Hauptmenü, Zurück führt ins Pausenmenü */
export const psetOpen=()=>{const e=$('#pset');return !!e&&!e.classList.contains('hidden');};
export function openPset(){const e=$('#pset');if(!e)return;mountSettings($('#psHost'));e.classList.remove('hidden');const t=e.querySelector('#stTabs .tab.on');if(t)try{t.focus();}catch(x){}}
export function closePset(){
  const e=$('#pset');if(!e||e.classList.contains('hidden'))return;
  e.classList.add('hidden');unmountSettings();
  const b=$('#pSet');if(b&&b.getClientRects().length)try{b.focus();}catch(x){}
}
/* Ist im Spiel ein Menü oder Dialog offen? Dann bekommt das Auto neutrale Eingaben und Spieltasten tun nichts (input.js) */
export const gameMenuOpen=()=>['#pause','#pset','#xport','#account','#notice'].some(id=>{const e=$(id);return !!e&&!e.classList.contains('hidden');});
/* Namen im Scoreboard und Menü-Knopf */
/* Hat ein Team genau ein Auto, steht dessen Name im Spielstand, sonst "BLAU" / "ORANGE" */
export function applyNames(){
  for(const t of [0,1]){const cs=cars.filter(c=>c.team===t);
    $('#n'+t).textContent=(cs.length===1?cs[0].name:(t?'ORANGE':'BLAU')).toUpperCase();}
}
/* ---------- Scoreboard (Tab / Back halten, Touch-Knopf) und Tabelle im Endbildschirm ---------- */
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function boardHTML(list,score,me,kopf=true){
  const head=!kopf?'':`<div class="bdHead"><span class="bdTeam b">Blau</span><span class="bdScore"><b class="b">${score[0]}</b><i>:</i><b class="o">${score[1]}</b></span><span class="bdTeam o">Orange</span></div>`;
  const tab=t=>{
    const cs=list.filter(c=>c.team===t).sort((a,b)=>a.idx-b.idx);
    const rows=cs.map(c=>`<tr${c===me?' class="me"':''}><th scope="row"><div class="pn"><span class="nm">${esc(c.name)}</span>${c.isBot?'<span class="bot">BOT</span>':''}</div></th><td>${c.goals}</td><td>${c.touches}</td><td>${c.demos}</td></tr>`).join('');
    return `<table class="bdTab ${t?'o':'b'}"><caption>Team ${t?'Orange':'Blau'}</caption><thead><tr><th scope="col">Spieler</th><th scope="col">Tore</th><th scope="col">Kontakte</th><th scope="col">Demos</th></tr></thead><tbody>${rows}</tbody></table>`;
  };
  return head+tab(0)+tab(1);
}
let boardOn=false,boardT=0;
function fillBoard(){$('#sbBody').innerHTML=boardHTML(cars,G.score,localCar());}
export function setBoard(on){
  if(on===boardOn)return;boardOn=on;$('#sboard').classList.toggle('hidden',!on);
  if(on){fillBoard();boardT=.25;}
}
/* Offline-Aufstellung aus dem Menü: der lokale Spieler im gewählten Team, der Rest nach "Mit Bots auffüllen" (teams.js) */
export function offlineConfig(){return Object.assign(defaultConfig(),{mode:G.cfg.mode,matchLen:G.matchLen,diff:G.diff,fill:G.cfg.fill.slice()});}
export function offlineRoster(){
  const d=driverById(prog.driver);
  return buildRoster(offlineConfig(),[{pid:'local',name:d.name,driver:prog.driver,skin:prog.skin,team:G.cfg.team}]);
}
const NO_START='Ein Team hätte keinen Spieler. Stelle "mit Bots füllen" auf Ja oder wähle ein anderes Team.';
export function updStartHint(){const ok=canStart(offlineRoster());const e=$('#startHint');if(e)e.textContent=ok?'':NO_START;return ok;}
/* Spielerkarte auf der Startseite: Name groß, darunter "Fahrer · Auto", Kreis mit Initiale (Rand in der Fahrerfarbe) */
export function updMenuLabel(){
  const n=$('#hmName');if(!n)return;
  const d=driverById(prog.driver),name=storedName()||d.name;
  n.textContent=name;$('#hmSub').textContent=d.name+' · '+skinById(prog.skin).name;
  const av=$('#hmAv');av.textContent=(name[0]||'R').toUpperCase();av.style.setProperty('--dc',d.farbe||'#fff');
}
/* Die Garage ist jetzt eine Menüseite (lobby/garage.js). showSkin bleibt nur, weil match.js openGarage() es noch aufruft */
export function showSkin(){if(hooks.refresh)hooks.refresh();}
/* Freeplay-Anzeige: HUD zeigt FREEPLAY und den Torzähler statt Spielstand und Uhr; im Pause-Menü heißt "Neustart" dann "Ball zurücksetzen" */
export function applyFreeplayUI(on){
  hud.classList.toggle('freeplay',!!on);
  const p=$('#pause');if(p)p.classList.toggle('freeplay',!!on);
  const r=$('#restart b');if(r)r.textContent=on?'Ball zurücksetzen':'Neustart';
}
/* "∞ Boost" im Freeplay-HUD an/aus */
export function setFpBoostUI(on){hud.classList.toggle('fpInf',!!on);}
/* Banner der Tor-Wiederholung (#rpBar): erscheint/verschwindet mit RP.on, zeigt Schützen, Überspringen-Taste und Fortschritt */
let rpShown=false,rpWait=false;
function skipKeyLabel(){
  if(IS_TOUCH&&!document.body.classList.contains('padmode'))return '';
  const dev=document.body.classList.contains('padmode')?'pad':'kb';
  const s=slotsOf(getBinds(),dev,'skipReplay').find(Boolean)||slotsOf(getBinds(),dev==='kb'?'pad':'kb','skipReplay').find(Boolean);
  return s?inputLabel(s):'';
}
export function updReplayBar(){
  const bar=$('#rpBar');if(!bar)return;
  const on=!!RP.on;
  if(on!==rpShown){
    rpShown=on;rpWait=false;bar.classList.toggle('hidden',!on);hud.classList.toggle('replay',on);
    if(on){
      $('#rpWho').textContent=RP.name?RP.name+' trifft':'';bar.dataset.team=RP.team?'1':'0';
      const k=skipKeyLabel(),kb=$('#rpKey');kb.textContent=k;kb.style.display=k?'':'none';
      $('#rpTxt').textContent=k?'Überspringen':'Tippen zum Überspringen';
    }
  }
  if(!on)return;
  if(RP.skipMine!==rpWait){rpWait=RP.skipMine;bar.classList.toggle('wait',rpWait);if(rpWait)$('#rpTxt').textContent=G.net?'Warte auf die anderen …':'Überspringe …';}
  const tot=RP.t1-RP.t0+HOLD;$('#rpProg').style.transform='scaleX('+(tot>0?Math.min(1,Math.max(0,(RP.t-RP.t0)/tot)):1).toFixed(3)+')';
}
export function updHud(dt){
  updReplayBar();
  const fp=G.freeplay;
  const tl=G.overtime?Math.floor(G.timeLeft):Math.ceil(G.timeLeft);
  if(!fp){$('#tTxt').textContent=(G.overtime?'+':'')+Math.floor(tl/60)+':'+String(tl%60).padStart(2,'0');
  $('#time').classList.toggle('low',!G.overtime&&G.timeLeft<=10);}
  const me=localCar();$('#bNum').textContent=Math.round(me.boost);$('#bArc').style.strokeDasharray=(235.6*me.boost/100)+' 999';
  if(boardOn){boardT-=dt;if(boardT<=0){boardT=.25;fillBoard();}}
  if(G.bnT>0){G.bnT-=dt;if(G.bnT<=0)bnEl.classList.remove('show');}
  if(G.countT>0){G.countT-=dt;if(G.countT<=0)countEl.textContent='';}
  if(G.hintT>0){G.hintT-=dt;if(G.hintT<=0)hintEl.style.opacity=0;}
  G.chatCd-=dt;
  updateEngine(G.state==='play'||G.state==='goal'||G.state==='countdown',me);
}

/* Buttons verdrahten (die Spielablauf-Funktionen kommen aus match.js und werden von main.js übergeben).
   Die Lobby-Bedienung selbst (Segmente, Fahrer, Auto, Start, Online) steckt in lobby/lobby.js. */
export function bindUI({rematch,toMenu,togglePause,skipReplay}){
  G.cfg=Object.assign(defaultConfig(),{team:0});
  const on=(sel,fn)=>{const e=$(sel);if(e)e.onclick=fn;};
  bindExport();
  on('#again',rematch);on('#restart',()=>{if(G.net||G.freeplay){rematch();return;}askRestart(showNotice,rematch);});on('#resume',togglePause);on('#toMenu2',toMenu);
  /* Pausenmenü: Spiel verlassen erst nach Rückfrage; Einstellungen und Spielstand öffnen dieselben Seiten/Dialoge wie im Hauptmenü */
  on('#toMenu',()=>askLeave(!!G.net,showNotice,toMenu));
  on('#pSet',openPset);on('#pAccount',openAccount);on('#psBack',closePset);on('#pSave',openExport);
  on('#pauseBtn',togglePause);on('#rpBar',()=>{if(skipReplay)skipReplay();});
  updMenuLabel();applyNames();
  toMenuFn=toMenu;
}
/* "Zur Lobby" für menunav.js (B-Taste): nutzt dieselbe Funktion wie die Knöpfe */
let toMenuFn=null;
export function backToLobby(){if(toMenuFn)toMenuFn();}

/* ---------- Dialoge: Fortschritt, Hinweis, Steuerung ----------
   exportOpen() / closeExport() heißen noch so, weil input.js (Esc) und menunav.js (B) sie benutzen; sie gelten jetzt für jeden offenen Dialog. */
const DIALOGS=['notice','xport','account'];
/* Konto-Dialog: js/account/ui.js hängt sich hier ein (onOpen beim Öffnen, onClose beim Schließen), damit ui.js nichts vom Konto importiert */
export const accountHook={onOpen:null,onClose:null};
let opener=null;
const dlgOpen=id=>{const e=$('#'+id);return !!e&&!e.classList.contains('hidden');};
export const exportOpen=()=>DIALOGS.some(dlgOpen);
function openDlg(id){opener=document.activeElement;$('#'+id).classList.remove('hidden');}
function closeDlg(id){
  $('#'+id).classList.add('hidden');
  if(id==='notice')dismissNotice();
  if(id==='account'&&accountHook.onClose)accountHook.onClose();
  const o=opener;opener=null;
  if(o&&o.isConnected&&o.getClientRects().length){try{o.focus();}catch(e){}}
}
export const closeAccount=()=>{if(dlgOpen('account'))closeDlg('account');};
export function openAccount(){
  if(dlgOpen('account'))return;
  openDlg('account');
  if(accountHook.onOpen)accountHook.onOpen();
  const f=$('#acMode .on')||$('#acOut');if(f&&f.getClientRects().length)try{f.focus();}catch(e){}
}
export function closeExport(){for(const id of DIALOGS)if(dlgOpen(id)){closeDlg(id);return;}}
/* Hinweis-Dialog: {title, text, buttons:[{label, action}]}; Knopf 0 ist der Hauptknopf (auch primary:true), Esc/B schließt ohne Aktion */
let noticeDismiss=null;
/* Hinweis ohne Knopfdruck weg (Esc, B, Bildschirmwechsel, nächster Hinweis): onDismiss einmal rufen */
function dismissNotice(){const f=noticeDismiss;noticeDismiss=null;if(f){try{f();}catch(e){}}}
export function showNotice({title='Hinweis',text='',buttons,onDismiss}={}){
  dismissNotice();
  noticeDismiss=typeof onDismiss==='function'?onDismiss:null;
  $('#nTitle').textContent=title;$('#nText').textContent=text;
  const wrap=$('#nBtns');wrap.textContent='';
  const list=buttons&&buttons.length?buttons:[{label:'OK'}];
  list.forEach((b,i)=>{
    const el=document.createElement('button');el.type='button';el.className='btn'+(i===0||b.primary?' go':'');el.textContent=b.label||b.text||'OK';
    el.onclick=()=>{noticeDismiss=null;closeDlg('notice');if(typeof b.action==='function')b.action();};wrap.append(el);
  });
  if(dlgOpen('xport'))closeDlg('xport');
  openDlg('notice');const f=wrap.querySelector('button');if(f)f.focus();
}
/* ---------- Spielstand-Code: sichern, teilen, laden ----------
   Logik in spielstand.js (Format, Link, Zusammenführen, Hinweis), Teilen/Kopieren in teilen.js. Hier nur Dialog und Verdrahtung.
   Nichts davon geht ins Netz: der Code steht nur im Dialog bzw. im Link nach dem # (der Browser schickt den Hash nie an einen Server). */
const okMap=()=>Object.fromEntries(Object.entries(SCHEMA).map(([k,v])=>[k,v.ok]));
const currentCode=()=>codeFromLocal(prog,SETTINGS,okMap());
const store=()=>{try{return localStorage;}catch(e){return null;}};
/* Angemeldet und Übernahme schon verbraucht: Einfügen/Laden gesperrt (die Logik prüft es zusätzlich, account.importCode) */
export const CODE_USED_TEXT='Du hast schon einmal Fortschritt in dieses Konto übernommen. Das geht nur einmal.';
function codeGate(){
  const used=!!account.state().codeUsed,inp=$('#xIn'),ap=$('#xApply');
  if(inp)inp.disabled=used;if(ap)ap.disabled=used;
  const n=$('#xLock');if(n){n.textContent=used?CODE_USED_TEXT:'';n.classList.toggle('hidden',!used);}
  return used;
}
export function openExport(){
  $('#xOut').value=currentCode();$('#xIn').value='';xMsg($('#xCopyMsg'),'');xMsg($('#xMsg'),'');codeGate();
  const l=$('#xLink');l.classList.add('hidden');l.value='';
  openDlg('xport');$('#xCopy').focus();
}
function xMsg(el,text,kind){if(el){el.textContent=text;el.className='xmsg '+(kind||'');}}
/* Code kopieren (aus einem Klick heraus). sel = Textfeld, das bei Misserfolg markiert wird; Ergebnis: true, wenn kopiert */
async function doCopy(msg,sel){
  const txt=currentCode();
  if(await copyText(txt)==='copied'){markExported(prog,store());xMsg(msg,'Kopiert.','ok');return true;}
  if(sel){sel.value=txt;sel.focus();sel.select();try{sel.setSelectionRange(0,txt.length);}catch(e){}}
  let ok=false;try{ok=!!sel&&document.execCommand('copy');}catch(e){}
  if(ok)markExported(prog,store());
  xMsg(msg,ok?'Kopiert.':(sel?'Markiert. Jetzt lange tippen und Kopieren wählen.':'Kopieren geht hier nicht. Öffne "Spielstand" im Menü.'),ok?'ok':'');
  return ok;
}
/* Link teilen: Teilen-Menü (iPad), sonst Zwischenablage, sonst Link markieren. Muss synchron aus dem Klick heraus aufgerufen werden. */
function doShare(msg,onManual){
  const link=buildLink(currentCode());
  shareLink(link).then(res=>{
    if(res==='shared'){markExported(prog,store());xMsg(msg,'Geteilt.','ok');}
    else if(res==='copied'){markExported(prog,store());xMsg(msg,'Link kopiert.','ok');}
    else if(res==='manual'){
      markExported(prog,store());
      if(onManual)onManual(link);
    }
  });
}
function bindExport(){
  const out=$('#xOut'),inp=$('#xIn'),msgC=$('#xCopyMsg'),msgI=$('#xMsg'),lnk=$('#xLink');
  $('#xClose').onclick=closeExport;
  out.addEventListener('focus',()=>out.select());
  lnk.addEventListener('focus',()=>lnk.select());
  $('#xCopy').onclick=()=>{doCopy(msgC,out);};
  $('#xShare').onclick=()=>doShare(msgC,link=>{lnk.value=link;lnk.classList.remove('hidden');lnk.focus();lnk.select();xMsg(msgC,'Link markiert. Jetzt lange tippen und Kopieren wählen.');});
  $('#xApply').onclick=()=>{
    if(codeGate()){xMsg(msgI,CODE_USED_TEXT,'err');return;}
    const r=decodeCode(inp.value,okMap());
    if(!r.ok){xMsg(msgI,r.error,'err');return;}
    askLoad(r,{onDone:text=>{openExport();xMsg($('#xMsg'),text,'ok');},onCancel:()=>openExport()});
  };
  /* Hinweis am Ende einer Runde */
  const hm=$('#shMsg');
  $('#shCopy').onclick=()=>{doCopy(hm,null).then(ok=>{if(!ok)openExport();});};
  $('#shShare').onclick=()=>doShare(hm,()=>openExport());
  $('#shClose').onclick=()=>$('#saveHint').classList.add('hidden');
}
/* Rückfrage vor dem Laden (r = Ergebnis von decodeCode): Zusammenfassung des Codes, dann zusammenführen oder abbrechen.
   Mit Konto geht das nur einmal; die endgültige Prüfung macht account.importCode (auch wenn die Anmeldung beim Start noch nicht wiederhergestellt war). */
function askLoad(r,{onDone,onCancel}={}){
  const cancel=()=>{if(onCancel)onCancel();};
  const blocked=reason=>showNotice({title:'Fortschritt laden',buttons:[{label:'OK',action:cancel}],onDismiss:cancel,
    text:reason==='used'?CODE_USED_TEXT:'Dein Konto ist gerade nicht abgeglichen (Server nicht erreichbar). Bitte versuche es später noch einmal.'});
  const st=account.state();
  if(st.signedIn&&st.codeUsed){blocked('used');return;}
  const once=st.signedIn?'\n\nAchtung: Mit einem Konto geht das nur einmal. Danach kannst du keinen weiteren Fortschritt in dieses Konto übernehmen.':'';
  showNotice({
    title:'Fortschritt laden?',
    text:'Der Code enthält: '+summaryText(r.data).replace(/\.$/,'')+'.\n\nZusammenführen: Höhere Zähler bleiben, nichts geht verloren. Auto, Fahrer und Einstellungen kommen vom neueren Stand.'+once,
    buttons:[
      {label:'Zusammenführen',action:async()=>{
        const res=await account.importCode(r.data,{okMap:okMap(),settings:SETTINGS,setSetting:(k,v)=>setSetting(k,v)});
        if(!res.ok){blocked(res.reason);return;}
        updMenuLabel();if(hooks.refresh)hooks.refresh();
        const text=res.notes.length?'Zusammengeführt. '+res.notes.join(' · '):'Nichts Neues: dein Stand ist schon gleich oder höher.';
        if(onDone)onDone(text);else toast(text);
      }},
      {label:'Abbrechen',action:cancel}
    ],
    onDismiss:cancel
  });
}
/* Beim Start: liegt #spielstand=<Code> in der Adresse? Dann sofort aus der Adresszeile entfernen (auch bei Abbrechen/ungültig) und nachfragen.
   Der Hash geht nie an einen Server. Raum-Links (#raum-…) bleiben unberührt. Ergebnis: true, wenn ein Spielstand-Link da war. */
export function checkSaveLink(){
  const code=parseSaveHash(location.hash);
  if(code===null)return false;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
  const r=decodeCode(code,okMap());
  if(!r.ok){showNotice({title:'Spielstand-Link',text:r.error+' Es wurde nichts verändert.',buttons:[{label:'OK'}]});return true;}
  askLoad(r);
  return true;
}
/* Nach einem Spiel: einmal pro Sitzung "Code sichern?" anzeigen, wenn es neuen Fortschritt gibt und der Schalter an ist */
export function maybeShowSaveHint(){
  const h=$('#saveHint');if(!h)return;
  h.classList.add('hidden');xMsg($('#shMsg'),'');
  if(takeExportHint(prog,{enabled:getSetting('exportHint')!==false,storage:store()}))h.classList.remove('hidden');
}
