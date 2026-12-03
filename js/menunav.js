/* Menüs mit Controller und Tastatur: Fokus bewegen (Steuerkreuz / linker Stick / Pfeiltasten), A bzw. Enter bestätigen, B bzw. Esc zurück.
   Controller: menuUpdate() wird jeden Frame aus input.js aufgerufen. Flankengesteuert: ein Druck = eine Aktion. Alles, was ein Menü benutzt hat,
   steht in `swallowed`, bis der Knopf losgelassen wird; so rutscht z. B. das A von "Anstoß" nicht als Sprung ins Spiel.
   Beim Öffnen einer Seite bekommt das Hauptelement den Fokus (Spielen, Anstoß, Auto-Pfeil, aktiver Reiter ...). */
import {$} from './util.js';
import {closeExport,exportOpen,backToLobby,menuPage,menuBack,closePset} from './ui.js';
import {togglePause} from './match.js';
import {PAD,navDir,makeRepeater} from './gamepad.js';
import {isCapturing} from './binds.js';
import {isConfirmCode,confirmTarget,confirmKeyAccepted} from './lobby/logic.js';

export const swallowed=new Array(17).fill(false);
const prev=new Array(17).fill(false);
const repeat=makeRepeater();
let lastKey=null;

/* Welcher Bildschirm nimmt gerade Eingaben an (oberster zuerst), sonst null */
const SCREENS=['notice','xport','account','pset','pause','end','menu'];
export function menuScreen(){
  for(const id of SCREENS){const e=$('#'+id);if(e&&!e.classList.contains('hidden'))return id;}
  return null;
}
/* Wurzel, in der der Fokus wandert: bei der Menü-Oberfläche nur die gerade offene Seite */
const rootOf=screen=>screen==='menu'?($('#menu .page:not(.hidden)')||$('#menu')):$('#'+screen);
/* Kandidaten für den Fokus beim Öffnen (der erste sichtbare, nicht gesperrte gewinnt) */
const MAIN={
  notice:['#nBtns button'],xport:['#xCopy'],account:['#acMode .on','#acOut'],pset:['#stTabs .tab.on'],pause:['#resume'],end:['#again'],
  home:['#tPlay'],play:['#lbStart','#lbReady','#pgLobby .seg .on'],online:['#lbCreate','#lbStart','#lbReady'],
  garage:['#gaSNext'],settings:['#stTabs .tab.on']
};
/* Im Konto-Dialog zählen auch die Textfelder (Name, Passwort); sonst nur Knöpfe und Regler */
const focusables=root=>[...root.querySelectorAll(root.id==='account'?'button,input[type=range],input[type=text],input[type=password],input[type=checkbox]':'button,input[type=range]')].filter(b=>!b.disabled&&b.getClientRects().length>0);
const keyOf=screen=>screen==='menu'?'menu:'+menuPage():screen;
const mainList=screen=>MAIN[screen==='menu'?menuPage():screen]||[];

/* Nächstes Element in Richtung dir (Mittelpunkte; Abweichung quer zählt stärker) */
export function nearest(dir,cur,list){
  const r=cur.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let best=null,bs=Infinity;
  for(const e of list){
    if(e===cur)continue;
    const q=e.getBoundingClientRect(),x=q.left+q.width/2-cx,y=q.top+q.height/2-cy;
    const main=dir==='left'?-x:dir==='right'?x:dir==='up'?-y:y;
    if(main<=4)continue;
    const s=main+(dir==='left'||dir==='right'?Math.abs(y):Math.abs(x))*2.5;
    if(s<bs){bs=s;best=e;}
  }
  return best;
}
function setFocus(el){if(el)try{el.focus();}catch(e){}}
function defaultFocus(screen,list){
  for(const sel of mainList(screen)){
    const e=rootOf(screen).querySelector(sel);
    if(e&&!e.disabled&&list.includes(e))return e;
  }
  return list[0]||null;
}
/* Von außen (lobby.js, nach einem Seitenwechsel): Hauptelement der offenen Seite fokussieren */
export function focusMain(){
  const screen=menuScreen();if(screen!=='menu')return;
  const root=rootOf(screen);if(!root)return;
  setFocus(defaultFocus(screen,focusables(root)));
}

function step(dir,root,cur){
  const horiz=dir==='left'||dir==='right';
  /* Segment-Umschalter: links/rechts wechselt den Wert (am Rand bleibt es stehen) */
  const seg=cur.closest('.seg');
  if(seg&&horiz){const kids=[...seg.children].filter(b=>!b.disabled),i=kids.indexOf(cur)+(dir==='left'?-1:1);if(kids[i]){setFocus(kids[i]);kids[i].click();}return;}
  /* Schieberegler: links/rechts ändert den Wert um einen Schritt */
  if(cur.type==='range'&&horiz){if(dir==='left')cur.stepDown();else cur.stepUp();cur.dispatchEvent(new Event('input',{bubbles:true}));return;}
  /* Schalter: links = aus, rechts = an */
  if(cur.getAttribute&&cur.getAttribute('role')==='switch'&&horiz){const on=cur.getAttribute('aria-checked')==='true';if(on===(dir==='left'))cur.click();return;}
  /* Fahrer- und Auto-Zeile (Garage): links/rechts schaltet weiter, hoch/runter wechselt die Zeile */
  const row=cur.closest('.gsel');
  if(row&&horiz){const a=row.querySelectorAll('.arrow');const b=dir==='left'?a[0]:a[a.length-1];if(b)b.click();return;}
  /* Reiter: links/rechts wechselt den Reiter */
  if(cur.classList.contains('tab')&&horiz){tabStep(dir==='left'?-1:1);return;}
  setFocus(nearest(dir,cur,focusables(root)));
}
function tabStep(n){
  const tabs=[...document.querySelectorAll('#stTabs .tab')],i=tabs.findIndex(t=>t.classList.contains('on')),t=tabs[i+n];
  if(t){t.click();if(document.activeElement&&document.activeElement.classList.contains('tab'))setFocus(t);}
}
function back(screen){
  if(screen==='notice'||screen==='xport'||screen==='account')closeExport();
  else if(screen==='end')backToLobby();
  else if(screen==='pset')closePset();
  else if(screen==='pause')togglePause();
  else if(screen==='menu')menuBack();
}
const clickIf=el=>{if(el&&!el.disabled)el.click();};

/* c = readPad()-Ergebnis oder null; padMode = Controller wurde zuletzt benutzt (sonst nur Zustand nachführen) */
export function menuUpdate(c,now,padMode,fresh){
  const down=c?c.down:prev.map(()=>false);
  const screen=menuScreen();
  for(let i=0;i<down.length;i++){
    if(swallowed[i]&&!down[i])swallowed[i]=false;
    if(screen&&down[i]&&!prev[i])swallowed[i]=true;
  }
  const edge=i=>down[i]&&!prev[i];
  const key=screen?keyOf(screen):null;
  /* Umbelegen (settingsui.js) läuft: der Controller gehört der Aufnahme, nur der Zustand wird nachgeführt */
  if(isCapturing()){repeat(null,now);lastKey=key;for(let i=0;i<down.length;i++)prev[i]=down[i];return;}
  if(screen&&padMode){
    const root=rootOf(screen),list=focusables(root);
    const act=document.activeElement;
    const needFocus=key!==lastKey||!list.includes(act);
    if(needFocus){
      /* Fokus lag außerhalb (z. B. nach Mausklick ins Leere): A bestätigt trotzdem genau das Auswahl-/Hauptelement */
      if(key===lastKey&&!fresh&&edge(PAD.A)){
        const el=confirmTarget({active:act,list,sel:root.querySelector('.tile.sel'),main:defaultFocus(screen,list)});
        setFocus(el);if(el)el.click();
      }else setFocus(defaultFocus(screen,list));
    }
    else if(!fresh){
      const cur=act,dir=repeat(navDir(c),now);
      if(dir)step(dir,root,cur);
      else if(edge(PAD.A))cur.click();
      else if(edge(PAD.B))back(screen);
      else if(screen==='pset'){
        if(edge(PAD.LB))tabStep(-1);else if(edge(PAD.RB))tabStep(1);
      }else if(screen==='menu'){
        const pg=menuPage();
        if(pg==='garage'){
          if(edge(PAD.LB))clickIf($('#gaDPrev'));else if(edge(PAD.RB))clickIf($('#gaDNext'));
        }else if(pg==='settings'){
          if(edge(PAD.LB))tabStep(-1);else if(edge(PAD.RB))tabStep(1);
        }else if(pg==='play'||pg==='online'){
          /* Lobby: Y startet (Host) bzw. meldet bereit (alle anderen) */
          if(edge(PAD.Y)){const s=$('#lbStart');clickIf(s&&!s.classList.contains('hidden')?s:$('#lbReady'));}
        }
      }
    }
  }else repeat(null,now);
  lastKey=key;
  for(let i=0;i<down.length;i++)prev[i]=down[i];
}

/* ---------- Tastatur: Pfeile bewegen den Fokus, Esc geht eine Seite zurück, Enter/Leertaste bestätigen ---------- */
const ARROW={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
if(typeof addEventListener==='function')addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||isCapturing())return;
  const screen=menuScreen();if(!screen)return;
  const t=e.target,typing=t&&t.closest&&t.closest('textarea,input:not([type=range])');
  /* Enter / Leertaste: löst genau EIN Element genau EINMAL aus (Fokus, sonst Auswahl, sonst Hauptelement). Der Browser-Standard (Klick auf den
     fokussierten Knopf, bei Leertaste erst beim Loslassen) und die Spiel-Eingabe in input.js werden unterdrückt, damit nichts doppelt oder gar nicht läuft. */
  if(isConfirmCode(e.code)&&!typing){
    if(t&&t.type==='range')return; /* Regler: Enter/Leertaste tun nichts */
    e.preventDefault();e.stopPropagation();
    if(!confirmKeyAccepted({code:e.code,repeat:e.repeat,typing:false}))return;
    const root=rootOf(screen),list=focusables(root);
    const el=confirmTarget({active:document.activeElement,list,sel:root.querySelector('.tile.sel'),main:defaultFocus(screen,list)});
    if(el){setFocus(el);el.click();}
    return;
  }
  if(e.code==='Escape'){
    /* Dialog offen: die Esc-Behandlung in input.js schließt ihn. Sonst in der Menü-Oberfläche eine Seite zurück */
    if(screen!=='menu'||exportOpen())return;
    if(typing){t.blur();return;}
    menuBack();return;
  }
  const dir=ARROW[e.code];if(!dir||typing)return;
  /* Spiel läuft hinter dem Pause-Menü nicht: Pfeile gehören dann dem Menü */
  const root=rootOf(screen),list=focusables(root),cur=document.activeElement;
  if(!list.length)return;
  e.preventDefault();
  if(!list.includes(cur)){setFocus(defaultFocus(screen,list));return;}
  step(dir,root,cur);
},true);
/* Leertaste: auch das Loslassen unterdrücken (sonst klickt der Browser den fokussierten Knopf noch einmal) */
if(typeof addEventListener==='function')addEventListener('keyup',e=>{
  if(e.code!=='Space'||!menuScreen()||isCapturing())return;
  const t=e.target;if(t&&t.closest&&t.closest('textarea,input:not([type=range])'))return;
  e.preventDefault();
},true);
