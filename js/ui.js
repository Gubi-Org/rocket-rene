import {$} from './util.js';
import {G} from './state.js';
import {SKINS} from './config/skins.js';
import {prog,saveProg,unlocked,skinById} from './progress.js';
import {sfx,updateEngine} from './audio.js';
import {rene,julius} from './car.js';
import {DRIVERS,driverById} from './config/drivers.js';
import {encodeProgress,decodeProgress,mergeProgress} from './savecode.js';
import {ball} from './ball.js';
import {place} from './physics.js';
import {setLook} from './carmodel.js';
import {SETTINGS,setSetting} from './settings.js';

/* ---------- HUD und Bildschirme ---------- */
export const hud=$('#hud'),feed=$('#feed'),bnEl=$('#banner'),bnBig=$('#bnBig'),bnSmall=$('#bnSmall'),countEl=$('#count'),hintEl=$('#hint');
export function chat(who,msg,col){const d=document.createElement('div');d.className='msg';const b=document.createElement('b');b.textContent=who+': ';b.style.color=col;d.append(b,msg);feed.prepend(d);
  setTimeout(()=>d.classList.add('out'),3600);setTimeout(()=>d.remove(),4200);while(feed.children.length>5)feed.lastChild.remove();}
/* Kleine Meldung unten in der Mitte (auch im Menü sichtbar), z. B. "Controller verbunden" */
let toastT=0;
export function toast(text){const e=$('#toast');if(!e)return;e.textContent=text;e.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('show'),3200);}
export function banner(big,small,col,dur=2){bnBig.textContent=big;bnBig.style.color=col;bnSmall.textContent=small;bnEl.classList.add('show');G.bnT=dur;}
export function hideScreens(){for(const id of['#menu','#end','#pause','#garage','#xport'])$(id).classList.add('hidden');}
/* Namen im Scoreboard und Menü-Knopf */
export function applyNames(){$('#n0').textContent=driverById(rene.driver).name.toUpperCase();$('#n1').textContent=driverById(julius.driver).name.toUpperCase();}
export function updMenuLabel(){$('#curSkin').textContent=driverById(prog.driver).name+' · '+skinById(prog.skin).name;}
/* Garage */
export function showSkin(){
  const s=SKINS[G.gIdx],ok=unlocked(s);
  const d=driverById(prog.driver);setLook(s.id,d.id);
  $('#dName').textContent=d.name;$('#dName').style.color=d.farbe;
  place(rene,0,0,0);ball.mesh.visible=false;
  $('#gName').textContent=s.name;$('#gDesc').textContent=s.desc;
  const st=$('#gState');
  if(ok){st.textContent=prog.skin===s.id?'Ausgewählt':'Freigeschaltet';st.className='ok';$('#gBar').style.width='100%';}
  else{const cur=Math.min(prog[s.need[0]],s.need[1]);st.textContent='Gesperrt: '+s.req+' ('+cur+' / '+s.need[1]+')';st.className='lock';$('#gBar').style.width=(cur/s.need[1]*100)+'%';}
  const btn=$('#gSelect');btn.disabled=!ok||prog.skin===s.id;btn.textContent=prog.skin===s.id?'Ausgewählt':ok?'Auswählen':'Gesperrt';
  $('#gDots').innerHTML=SKINS.map((k,i)=>`<span class="${i===G.gIdx?'cur':unlocked(k)?'':'lk'}"></span>`).join('');
}
export function updHud(dt){
  const tl=G.overtime?Math.floor(G.timeLeft):Math.ceil(G.timeLeft);
  $('#tTxt').textContent=(G.overtime?'+':'')+Math.floor(tl/60)+':'+String(tl%60).padStart(2,'0');
  $('#time').classList.toggle('low',!G.overtime&&G.timeLeft<=10);
  $('#bNum').textContent=Math.round(rene.boost);$('#bArc').style.strokeDasharray=(235.6*rene.boost/100)+' 999';
  if(G.bnT>0){G.bnT-=dt;if(G.bnT<=0)bnEl.classList.remove('show');}
  if(G.countT>0){G.countT-=dt;if(G.countT<=0)countEl.textContent='';}
  if(G.hintT>0){G.hintT-=dt;if(G.hintT<=0)hintEl.style.opacity=0;}
  G.chatCd-=dt;
  updateEngine(G.state==='play'||G.state==='goal'||G.state==='countdown',rene);
}

/* Buttons verdrahten (die Spielablauf-Funktionen kommen aus match.js und werden von main.js übergeben) */
export function bindUI({startMatch,toMenu,togglePause,openGarage}){
  const stepDriver=n=>{const i=Math.max(0,DRIVERS.findIndex(d=>d.id===prog.driver));prog.driver=DRIVERS[(i+n+DRIVERS.length)%DRIVERS.length].id;saveProg();sfx.pad();updMenuLabel();showSkin();};
  $('#dPrev').onclick=()=>stepDriver(-1);$('#dNext').onclick=()=>stepDriver(1);
  bindExport();
  $('#gPrev').onclick=()=>{G.gIdx=(G.gIdx+SKINS.length-1)%SKINS.length;showSkin();};
  $('#gNext').onclick=()=>{G.gIdx=(G.gIdx+1)%SKINS.length;showSkin();};
  $('#gSelect').onclick=()=>{const s=SKINS[G.gIdx];if(!unlocked(s))return;prog.skin=s.id;saveProg();sfx.pad();showSkin();};
  $('#gBack').onclick=toMenu;
  for(const seg of document.querySelectorAll('.seg'))seg.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;for(const x of seg.children)x.classList.toggle('on',x===b);
    if(seg.dataset.k==='diff')G.diff=b.dataset.v;else if(seg.dataset.k==='wallcam')setSetting('followWall',b.dataset.v==='1');else G.matchLen=+b.dataset.v;});
  /* gespeicherte Einstellung im Umschalter anzeigen */
  for(const b of document.querySelectorAll('.seg[data-k=wallcam] button'))b.classList.toggle('on',(b.dataset.v==='1')===SETTINGS.followWall);
  $('#play').onclick=startMatch;$('#again').onclick=startMatch;$('#restart').onclick=startMatch;$('#resume').onclick=togglePause;$('#toMenu').onclick=toMenu;$('#toMenu2').onclick=toMenu;
  $('#toGarage').onclick=openGarage;$('#endGarage').onclick=openGarage;$('#pauseBtn').addEventListener('click',togglePause);
  updMenuLabel();applyNames();
}

/* ---------- Fortschritt exportieren / importieren ---------- */
const xport=()=>$('#xport');
export const exportOpen=()=>!xport().classList.contains('hidden');
export function closeExport(){xport().classList.add('hidden');const b=$('#gProg');if(b)b.focus();}
function xMsg(el,text,kind){el.textContent=text;el.className='xmsg '+(kind||'');}
function bindExport(){
  const out=$('#xOut'),inp=$('#xIn'),msgC=$('#xCopyMsg'),msgI=$('#xMsg');
  $('#gProg').onclick=()=>{out.value=encodeProgress(prog);inp.value='';xMsg(msgC,'');xMsg(msgI,'');xport().classList.remove('hidden');$('#xCopy').focus();};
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
    out.value=encodeProgress(prog);inp.value='';updMenuLabel();showSkin();
  };
}
