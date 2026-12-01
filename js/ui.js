import {$} from './util.js';
import {G} from './state.js';
import {prog,saveProg,skinById} from './progress.js';
import {updateEngine} from './audio.js';
import {cars,localCar} from './car.js';
import {defaultConfig,buildRoster,canStart,PER_TEAM} from './teams.js';
import {driverById} from './config/drivers.js';
import {encodeProgress,decodeProgress,mergeProgress} from './savecode.js';
import {createNav} from './lobby/logic.js';
import {storedName} from './lobby/garage.js';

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
export function hideScreens(){for(const id of['#menu','#end','#pause','#xport','#notice']){const e=$(id);if(e)e.classList.add('hidden');}if(hooks.hide)hooks.hide();}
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
    const rows=cs.map(c=>`<tr${c===me?' class="me"':''}><th scope="row">${esc(c.name)}${c.isBot?'<span class="bot">BOT</span>':''}</th><td>${c.goals}</td><td>${c.touches}</td><td>${c.demos}</td></tr>`).join('');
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
export function updHud(dt){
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
export function bindUI({rematch,toMenu,togglePause}){
  G.cfg=Object.assign(defaultConfig(),{team:0});
  const on=(sel,fn)=>{const e=$(sel);if(e)e.onclick=fn;};
  bindExport();
  on('#again',rematch);on('#restart',rematch);on('#resume',togglePause);on('#toMenu',toMenu);on('#toMenu2',toMenu);
  on('#pauseBtn',togglePause);
  updMenuLabel();applyNames();
  toMenuFn=toMenu;
}
/* "Zur Lobby" für menunav.js (B-Taste): nutzt dieselbe Funktion wie die Knöpfe */
let toMenuFn=null;
export function backToLobby(){if(toMenuFn)toMenuFn();}

/* ---------- Dialoge: Fortschritt, Hinweis, Steuerung ----------
   exportOpen() / closeExport() heißen noch so, weil input.js (Esc) und menunav.js (B) sie benutzen; sie gelten jetzt für jeden offenen Dialog. */
const DIALOGS=['notice','xport'];
let opener=null;
const dlgOpen=id=>{const e=$('#'+id);return !!e&&!e.classList.contains('hidden');};
export const exportOpen=()=>DIALOGS.some(dlgOpen);
function openDlg(id){opener=document.activeElement;$('#'+id).classList.remove('hidden');}
function closeDlg(id){
  $('#'+id).classList.add('hidden');
  const o=opener;opener=null;
  if(o&&o.isConnected&&o.getClientRects().length){try{o.focus();}catch(e){}}
}
export function closeExport(){for(const id of DIALOGS)if(dlgOpen(id)){closeDlg(id);return;}}
/* Hinweis-Dialog: {title, text, buttons:[{label, action}]}; Knopf 0 ist der Hauptknopf (auch primary:true), Esc/B schließt ohne Aktion */
export function showNotice({title='Hinweis',text='',buttons}={}){
  $('#nTitle').textContent=title;$('#nText').textContent=text;
  const wrap=$('#nBtns');wrap.textContent='';
  const list=buttons&&buttons.length?buttons:[{label:'OK'}];
  list.forEach((b,i)=>{
    const el=document.createElement('button');el.type='button';el.className='btn'+(i===0||b.primary?' go':'');el.textContent=b.label||b.text||'OK';
    el.onclick=()=>{closeDlg('notice');if(typeof b.action==='function')b.action();};wrap.append(el);
  });
  if(dlgOpen('xport'))closeDlg('xport');
  openDlg('notice');const f=wrap.querySelector('button');if(f)f.focus();
}
export function openExport(){
  $('#xOut').value=encodeProgress(prog);$('#xIn').value='';xMsg($('#xCopyMsg'),'');xMsg($('#xMsg'),'');
  openDlg('xport');$('#xCopy').focus();
}
function xMsg(el,text,kind){el.textContent=text;el.className='xmsg '+(kind||'');}
function bindExport(){
  const out=$('#xOut'),inp=$('#xIn'),msgC=$('#xCopyMsg'),msgI=$('#xMsg');
  $('#xClose').onclick=closeExport;
  out.addEventListener('focus',()=>out.select());
  $('#xCopy').onclick=async()=>{
    const txt=out.value;
    try{await navigator.clipboard.writeText(txt);xMsg(msgC,'Kopiert.','ok');return;}catch(e){}
    out.focus();out.select();try{out.setSelectionRange(0,txt.length);}catch(e){}
    let ok=false;try{ok=document.execCommand('copy');}catch(e){}
    xMsg(msgC,ok?'Kopiert.':'Markiert. Jetzt lange tippen bzw. Strg+C zum Kopieren.',ok?'ok':'');
  };
  $('#xApply').onclick=()=>{
    const r=decodeProgress(inp.value);
    if(!r.ok){xMsg(msgI,r.error,'err');return;}
    const notes=mergeProgress(prog,r.data);saveProg();
    xMsg(msgI,notes.length?'Übernommen. '+notes.join(' · '):'Nichts Neues: dein Stand ist schon gleich oder höher.','ok');
    out.value=encodeProgress(prog);inp.value='';updMenuLabel();if(hooks.refresh)hooks.refresh();
  };
}
