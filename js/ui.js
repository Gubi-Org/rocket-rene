import {$} from './util.js';
import {G} from './state.js';
import {SKINS} from './config/skins.js';
import {prog,saveProg,unlocked,skinById} from './progress.js';
import {sfx,updateEngine} from './audio.js';
import {cars,rene,localCar} from './car.js';
import {defaultConfig,buildRoster,canStart,PER_TEAM} from './teams.js';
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
export function updStartHint(){const ok=canStart(offlineRoster());$('#startHint').textContent=ok?'':NO_START;return ok;}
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
  const me=localCar();$('#bNum').textContent=Math.round(me.boost);$('#bArc').style.strokeDasharray=(235.6*me.boost/100)+' 999';
  if(boardOn){boardT-=dt;if(boardT<=0){boardT=.25;fillBoard();}}
  if(G.bnT>0){G.bnT-=dt;if(G.bnT<=0)bnEl.classList.remove('show');}
  if(G.countT>0){G.countT-=dt;if(G.countT<=0)countEl.textContent='';}
  if(G.hintT>0){G.hintT-=dt;if(G.hintT<=0)hintEl.style.opacity=0;}
  G.chatCd-=dt;
  updateEngine(G.state==='play'||G.state==='goal'||G.state==='countdown',me);
}

/* Buttons verdrahten (die Spielablauf-Funktionen kommen aus match.js und werden von main.js übergeben) */
export function bindUI({playOffline,rematch,toMenu,togglePause,openGarage}){
  G.cfg=Object.assign(defaultConfig(),{team:0});
  const stepDriver=n=>{const i=Math.max(0,DRIVERS.findIndex(d=>d.id===prog.driver));prog.driver=DRIVERS[(i+n+DRIVERS.length)%DRIVERS.length].id;saveProg();sfx.pad();updMenuLabel();showSkin();};
  $('#dPrev').onclick=()=>stepDriver(-1);$('#dNext').onclick=()=>stepDriver(1);
  bindExport();
  $('#gPrev').onclick=()=>{G.gIdx=(G.gIdx+SKINS.length-1)%SKINS.length;showSkin();};
  $('#gNext').onclick=()=>{G.gIdx=(G.gIdx+1)%SKINS.length;showSkin();};
  $('#gSelect').onclick=()=>{const s=SKINS[G.gIdx];if(!unlocked(s))return;prog.skin=s.id;saveProg();sfx.pad();showSkin();};
  $('#gBack').onclick=toMenu;
  for(const seg of document.querySelectorAll('.seg'))seg.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;for(const x of seg.children)x.classList.toggle('on',x===b);
    const k=seg.dataset.k,v=b.dataset.v;
    if(k==='diff')G.diff=v;else if(k==='wallcam')setSetting('followWall',v==='1');else if(k==='len')G.matchLen=+v;
    else if(k==='mode'&&PER_TEAM[v])G.cfg.mode=v;else if(k==='team')G.cfg.team=+v;else if(k==='fill0')G.cfg.fill[0]=v==='1';else if(k==='fill1')G.cfg.fill[1]=v==='1';
    updStartHint();});
  /* gespeicherte Einstellung im Umschalter anzeigen */
  for(const b of document.querySelectorAll('.seg[data-k=wallcam] button'))b.classList.toggle('on',(b.dataset.v==='1')===SETTINGS.followWall);
  $('#play').onclick=playOffline;$('#again').onclick=rematch;$('#restart').onclick=rematch;$('#resume').onclick=togglePause;$('#toMenu').onclick=toMenu;$('#toMenu2').onclick=toMenu;
  $('#toGarage').onclick=openGarage;$('#endGarage').onclick=openGarage;$('#pauseBtn').addEventListener('click',togglePause);
  updMenuLabel();applyNames();updStartHint();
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
