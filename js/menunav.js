/* Menüs mit dem Controller: Fokus bewegen (Steuerkreuz / linker Stick), A bestätigen, B zurück.
   Wird jeden Frame aus input.js aufgerufen. Flankengesteuert: ein Druck = eine Aktion. Alles, was ein Menü benutzt hat,
   steht in `swallowed`, bis der Knopf losgelassen wird; so rutscht z. B. das A von "Anstoß" nicht als Sprung ins Spiel. */
import {$} from './util.js';
import {G} from './state.js';
import {exportOpen,closeExport} from './ui.js';
import {toMenu,togglePause} from './match.js';
import {PAD,navDir,makeRepeater} from './gamepad.js';

export const swallowed=new Array(17).fill(false);
const prev=new Array(17).fill(false);
const repeat=makeRepeater();
let lastScreen=null;

/* Welcher Bildschirm nimmt gerade Eingaben an (oberster zuerst), sonst null */
const SCREENS=['xport','garage','pause','end','menu'];
export function menuScreen(){
  for(const id of SCREENS){const e=$('#'+id);if(e&&!e.classList.contains('hidden'))return id;}
  return null;
}
const sel={xport:'#xCopy',garage:'#gNext',pause:'#resume',end:'#again',menu:'#play'};
const focusables=root=>[...root.querySelectorAll('button')].filter(b=>!b.disabled&&b.getClientRects().length>0);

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

function step(dir,root,cur){
  const horiz=dir==='left'||dir==='right';
  /* Segment-Umschalter: links/rechts wechselt den Wert (am Rand bleibt es stehen) */
  const seg=cur.closest('.seg');
  if(seg&&horiz){const kids=[...seg.children],i=kids.indexOf(cur)+(dir==='left'?-1:1);if(kids[i]){setFocus(kids[i]);kids[i].click();}return;}
  /* Garage: links/rechts in der Fahrer- bzw. Auto-Zeile schaltet weiter, hoch/runter wechselt die Zeile */
  const row=cur.closest('.gsel');
  if(row&&horiz){const a=row.querySelectorAll('.arrow');const b=dir==='left'?a[0]:a[a.length-1];if(b)b.click();return;}
  setFocus(nearest(dir,cur,focusables(root)));
}
function back(screen){
  if(screen==='xport')closeExport();
  else if(screen==='garage')toMenu();
  else if(screen==='pause')togglePause();
  else if(screen==='end')toMenu();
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
  if(screen&&padMode){
    const root=$('#'+screen),list=focusables(root);
    const act=document.activeElement;
    const needFocus=screen!==lastScreen||!list.includes(act);
    if(needFocus){const d=root.querySelector(sel[screen]);setFocus(d&&!d.disabled&&list.includes(d)?d:list[0]);}
    else if(!fresh){
      const cur=act,dir=repeat(navDir(c),now);
      if(dir)step(dir,root,cur);
      else if(edge(PAD.A))cur.click();
      else if(edge(PAD.B))back(screen);
      else if(screen==='garage'){
        if(edge(PAD.X))clickIf($('#gSelect'));
        else if(edge(PAD.LB))$('#dPrev').click();
        else if(edge(PAD.RB))$('#dNext').click();
      }
    }
  }else repeat(null,now);
  lastScreen=screen;
  for(let i=0;i<down.length;i++)prev[i]=down[i];
}
