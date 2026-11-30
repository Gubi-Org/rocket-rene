import {IS_TOUCH} from './platform.js';
import {$} from './util.js';
import {G} from './state.js';
import {rene} from './car.js';
import {toggleMute} from './audio.js';
import {chat,hintEl,exportOpen,closeExport} from './ui.js';
import {driverById} from './config/drivers.js';
import {playEmote} from './emotes.js';
import {toMenu,togglePause} from './match.js';

/* ---------- Eingabe ---------- */
export const touchEl=$('#touch');
const keys={};let mouseIgn=0,mouseL=false,mouseR=false,jumpQueued=false,prevJump=false,prevCam=false,prevStart=false;const prevPad=[false,false,false,false];
export const touch={active:false,x:0,y:0,jump:false,boost:false,slide:false,cam:false};
/* Quick Chat: Texte und Animationen kommen vom gewählten Fahrer (config/drivers.js). i = 0..3 */
const CHAT_STATES=['play','goal','countdown'];
export function sendQuick(i){
  if(!CHAT_STATES.includes(G.state)||G.chatCd>0)return false;
  const d=driverById(rene.driver),q=d.quickChats[i];if(!q)return false;
  chat(d.name,q.text,d.farbe);playEmote(rene,q.anim,1.8);G.chatCd=1.2;return true;
}
/* Touch-Menü für Quick Chat */
const chatMenu=$('#chatMenu');let chatMenuT=0;
export function closeChatMenu(){chatMenuT=0;chatMenu.classList.add('hidden');$('#chatBtn').setAttribute('aria-expanded','false');}
function openChatMenu(){
  const d=driverById(rene.driver);
  chatMenu.querySelectorAll('button').forEach((b,i)=>{b.textContent=d.quickChats[i]?d.quickChats[i].text:'';});
  chatMenu.classList.remove('hidden');$('#chatBtn').setAttribute('aria-expanded','true');chatMenuT=performance.now()+6000;
}
export function initInput(){
  const canvas=$('#c');
  addEventListener('keydown',e=>{
    /* In Textfeldern (Export-Dialog) soll normal getippt werden */
    if(e.target&&e.target.closest&&e.target.closest('textarea,input')){if(e.code==='Escape'&&exportOpen())closeExport();return;}
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.repeat)return;keys[e.code]=true;
    if(e.code==='KeyJ')jumpQueued=true; // Flanke merken, auch wenn die Taste vor dem nächsten Frame wieder losgelassen wird
    if(e.code==='Escape'){if(exportOpen())closeExport();else if(G.state==='garage')toMenu();else togglePause();}
    if(G.state==='garage'&&!exportOpen()){
      if(e.code==='ArrowLeft'||e.code==='KeyA')$('#gPrev').click();if(e.code==='ArrowRight'||e.code==='KeyD')$('#gNext').click();
      if(e.code==='ArrowUp'||e.code==='KeyW')$('#dPrev').click();if(e.code==='ArrowDown'||e.code==='KeyS')$('#dNext').click();}
    if(e.code==='KeyM')toggleMute();
    if(e.code==='KeyH'){G.hintT=0;hintEl.style.opacity=hintEl.style.opacity==='0'?1:0;}
    const qi=['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code);
    if(qi>=0)sendQuick(qi);
  });
  addEventListener('keyup',e=>{keys[e.code]=false;});
  addEventListener('blur',()=>{for(const k in keys)keys[k]=false;mouseL=mouseR=false;mouseIgn=0;jumpQueued=false;releaseTouchButtons();});
  /* Maus: Zustand immer aus e.buttons (Bit 1 links, Bit 2 rechts) holen, damit Chords (links+rechts) nicht hängen bleiben.
     Klicks auf Knöpfe/Menüs/Textfelder zählen nicht als Boost/Sprung, auch nicht, wenn die Maus danach mit gedrückter Taste bewegt wird. */
  const istUI=t=>!!(t&&t.closest&&t.closest('button,a,input,textarea,select,label,.screen,#touch'));
  const syncMouse=e=>{mouseIgn&=e.buttons;const b=e.buttons&~mouseIgn;mouseL=!!(b&1);mouseR=!!(b&2);};
  addEventListener('mousedown',e=>{
    if(istUI(e.target))mouseIgn|=(e.button===0?1:e.button===2?2:0);
    else if(e.button===2)jumpQueued=true;
    syncMouse(e);
  },true);
  addEventListener('mouseup',syncMouse,true);addEventListener('mousemove',syncMouse,true);
  addEventListener('contextmenu',e=>e.preventDefault());
  if(IS_TOUCH){
    document.body.classList.add('touch');
    $('#chatBtn').addEventListener('click',()=>{if(chatMenu.classList.contains('hidden'))openChatMenu();else closeChatMenu();});
    chatMenu.querySelectorAll('button').forEach((b,i)=>b.addEventListener('click',()=>{sendQuick(i);closeChatMenu();}));
    const zone=$('#stickZone'),base=$('#stickBase'),knob=$('#stickKnob');let sid=null,ox=0,oy=0;
    zone.addEventListener('pointerdown',e=>{sid=e.pointerId;ox=e.clientX;oy=e.clientY;const r=zone.getBoundingClientRect();base.style.display='block';base.style.left=(ox-r.left-60)+'px';base.style.top=(oy-r.top-60)+'px';touch.active=true;zone.setPointerCapture(sid);});
    zone.addEventListener('pointermove',e=>{if(e.pointerId!==sid)return;let dx=(e.clientX-ox)/55,dy=(e.clientY-oy)/55;const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}touch.x=dx;touch.y=dy;knob.style.transform=`translate(${dx*40}px,${dy*40}px)`;});
    const end=e=>{if(e.pointerId!==sid)return;sid=null;touch.active=false;touch.x=touch.y=0;base.style.display='none';knob.style.transform='';};
    zone.addEventListener('pointerup',end);zone.addEventListener('pointercancel',end);
    initTouchButtons();
  }
}
/* Touch-Knöpfe: pro Finger wird der Knopf unter dem Finger bestimmt (kein Pointer-Capture), damit der Daumen von Boost auf Sprung
   rutschen kann. Ein Knopf gilt als gedrückt, solange irgendein Finger darauf liegt; das Betreten von Sprung ist eine neue Flanke. */
const tBtnEls=[],tPtr=new Map();
function syncTouchButtons(){
  const aktiv=new Set(tPtr.values());
  for(const b of tBtnEls){const k=b.dataset.b,v=aktiv.has(k);if(v&&!touch[k]&&k==='jump')jumpQueued=true;touch[k]=v;b.classList.toggle('on',v);}
}
export function releaseTouchButtons(){tPtr.clear();if(tBtnEls.length)syncTouchButtons();}
function initTouchButtons(){
  const wrap=$('#tBtns');for(const b of wrap.querySelectorAll('button'))tBtnEls.push(b);
  /* Knopf unter dem Finger: Lücke zwischen Knöpfen = vorheriger Knopf bleibt, außerhalb des Blocks = keiner */
  const unter=(e,alt)=>{const el=document.elementFromPoint(e.clientX,e.clientY),b=el&&el.closest?el.closest('#tBtns button'):null;
    if(b)return b.dataset.b;return el&&el.closest&&el.closest('#tBtns')?alt:null;};
  wrap.addEventListener('pointerdown',e=>{e.preventDefault();tPtr.set(e.pointerId,unter(e,null));syncTouchButtons();});
  wrap.addEventListener('pointermove',e=>{if(!tPtr.has(e.pointerId))return;const k=unter(e,tPtr.get(e.pointerId));if(k!==tPtr.get(e.pointerId)){tPtr.set(e.pointerId,k);syncTouchButtons();}});
  const ende=e=>{if(tPtr.delete(e.pointerId))syncTouchButtons();};
  wrap.addEventListener('pointerup',ende);wrap.addEventListener('pointercancel',ende);wrap.addEventListener('lostpointercapture',ende);
}
export function pollInput(){
  const k=keys,inp=rene.input;
  let thr=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0),st=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0),pitch=thr;
  let jump=mouseR||!!k.KeyJ||touch.jump,boost=mouseL||!!k.KeyK||touch.boost,slide=!!(k.ShiftLeft||k.ShiftRight)||touch.slide,roll=(k.KeyE?1:0)-(k.KeyQ?1:0),cam=!!k.Space||touch.cam;
  if(touch.active){const m=Math.hypot(touch.x,touch.y);st=Math.abs(touch.x)>.12?touch.x:0;pitch=-touch.y;thr=m<.2?0:(touch.y>.55?-1:1);}
  const gps=navigator.getGamepads?navigator.getGamepads():[];let gp=null;for(const g of gps)if(g){gp=g;break;}
  if(gp){const ax=v=>Math.abs(v||0)>.15?v:0,b=i=>!!(gp.buttons[i]&&gp.buttons[i].pressed),bv=i=>gp.buttons[i]?gp.buttons[i].value:0;
    if(ax(gp.axes[0]))st=ax(gp.axes[0]);if(ax(gp.axes[1]))pitch=-ax(gp.axes[1]);const t=bv(7)-bv(6);if(Math.abs(t)>.05)thr=t;
    jump=jump||b(0);boost=boost||b(1);slide=slide||b(2);cam=cam||b(3);if(b(4))roll=-1;if(b(5))roll=1;
    if(b(9)&&!prevStart)togglePause();prevStart=b(9);
    /* Steuerkreuz: hoch/rechts/runter/links = Quick Chat 1/2/3/4 (nur bei neuem Druck) */
    [12,15,13,14].forEach((bi,i)=>{const d=b(bi);if(d&&!prevPad[i])sendQuick(i);prevPad[i]=d;});}
  else prevPad.fill(false);
  if(chatMenuT>0&&(performance.now()>chatMenuT||!CHAT_STATES.includes(G.state))){chatMenuT=0;closeChatMenu();}
  if(G.state==='menu'||G.state==='garage'){jumpQueued=false;return;}
  Object.assign(inp,{throttle:thr,steer:st,pitch,boost,slide,roll,jumpHeld:jump});
  if((jump&&!prevJump)||jumpQueued)inp.jumpPressed=true;prevJump=jump;jumpQueued=false;
  if(cam&&!prevCam){G.ballCam=!G.ballCam;$('#cam').textContent=G.ballCam?'Ball-Cam':'Auto-Cam';}prevCam=cam;
}
