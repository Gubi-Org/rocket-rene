import {IS_TOUCH} from './platform.js';
import {$} from './util.js';
import {G} from './state.js';
import {localCar,getLocalPid} from './car.js';
import {toggleMute} from './audio.js';
import {chat,hintEl,exportOpen,closeExport,toast,setBoard,psetOpen,closePset,gameMenuOpen} from './ui.js';
import {gateInput} from './lobby/logic.js';
import {driverById} from './config/drivers.js';
import {playEmote} from './emotes.js';
import {toMenu,togglePause,resetFreeplay,freeplayDo,skipReplay} from './match.js';
import {RP} from './replay.js';
import {FP_ACTIONS} from './freeplay.js';
import {PAD,pickPad,listPads,markPadUsed,forgetPad,readPad,rumble,radialDeadzone,applySensitivity} from './gamepad.js';
import {menuUpdate,swallowed} from './menunav.js';
import {getSetting,setSetting} from './settings.js';
import {getBinds,lookup,actionsForKey,actionsForMouse,kbHeld,padAction,applyAirYaw,hasBind,MOUSE_BIT,isCapturing} from './binds.js';

/* ---------- Eingabe ---------- */
export const touchEl=$('#touch');
const keys={};let mouseIgn=0,mouseMask=0,jumpQueued=false,prevJump=false,prevCam=false,prevStart=false,prevR3=false,prevSkip=false;const CHAT_ACTS=['chat1','chat2','chat3','chat4'];const prevPad=[false,false,false,false];
export const touch={active:false,x:0,y:0,jump:false,boost:false,slide:false,cam:false};
/* Stick-Einstellungen (Prozent -> Faktor); wird nur gelesen, keine Glättung: Werte gehen direkt vom Ereignis ins nächste pollInput */
const dzNow=()=>(getSetting('deadzone')??10)/100,sensNow=()=>(getSetting('sensitivity')??100)/100,_r={x:0,y:0};
/* Controller zuletzt benutzt: Fokus-Rahmen in den Menüs, Touch-Knöpfe weg (body.padmode). Berührung, Maus-Klick oder Taste schaltet zurück. */
let padMode=false,padKnown=false,curPad=null,touchBoard=false;
function setPadMode(on){
  if(on===padMode)return;padMode=on;document.body.classList.toggle('padmode',on);
  if(on){closeChatMenu();touch.active=false;touch.x=touch.y=0;releaseTouchButtons();}
}
function padFound(){if(padKnown)return;padKnown=true;toast('Controller verbunden');}
/* Vibration: stärkeabhängig, nur mit Aktuator und eingeschalteter Einstellung; sonst still nichts */
export function rumbleNow(strength,ms){if(!getSetting('vibration')||!curPad)return false;return rumble(curPad,strength,ms);}
/* Quick Chat: Texte und Animationen kommen vom gewählten Fahrer (config/drivers.js). i = 0..3 */
const CHAT_STATES=['play','goal','countdown'];
export function sendQuick(i){
  if(gameMenuOpen())return false; /* Menü offen: Tasten 1-4 gehören nicht dem Spiel */
  if(G.freeplay)return freeplayDo(i); /* Freeplay: kein Quick Chat, stattdessen Übungsfunktionen */
  if(!CHAT_STATES.includes(G.state)||G.chatCd>0)return false;
  const me=localCar(),d=driverById(me.driver),q=d.quickChats[i];if(!q)return false;
  /* Online-Client: nur anfragen; Text, Animation und Cooldown kommen vom Host (Ereignis 'chat' an alle, auch an mich) */
  if(G.net&&G.net.role==='client'){if(!me||me.pid!==getLocalPid())return false;G.net.sendChat(i);G.chatCd=1.2;return true;}
  chat(me.name||d.name,q.text,d.farbe);playEmote(me,q.anim,1.8);G.chatCd=1.2;
  if(G.net&&G.net.localChat)G.net.localChat(i); /* Host: an alle weitergeben */
  return true;
}
/* Touch-Menü für Quick Chat */
const chatMenu=$('#chatMenu');let chatMenuT=0;
export function closeChatMenu(){chatMenuT=0;chatMenu.classList.add('hidden');$('#chatBtn').setAttribute('aria-expanded','false');}
function openChatMenu(){
  const d=driverById(localCar().driver);
  chatMenu.querySelectorAll('button').forEach((b,i)=>{b.textContent=G.freeplay?FP_ACTIONS[i].label:(d.quickChats[i]?d.quickChats[i].text:'');});
  chatMenu.classList.remove('hidden');$('#chatBtn').setAttribute('aria-expanded','true');chatMenuT=performance.now()+6000;
}
/* Flanken-Aktionen (Sprung merken, Pause, Freeplay-Reset, Quick Chat), ausgelöst von Taste oder Maustaste; die Belegung kommt aus binds.js.
   Esc (Pause/Menü) und Start sind fest und stehen nicht hier. */
const gameBound=()=>CHAT_STATES.includes(G.state)&&!gameMenuOpen();
function fireEdge(acts){
  for(const a of acts){
    if(a==='jump')jumpQueued=true; // Flanke merken, auch wenn die Taste vor dem nächsten Frame wieder losgelassen wird
    else if(a==='pause'){if(!psetOpen()&&!exportOpen())togglePause();} // wie Esc: Pausenmenü auf/zu (bei offenem Dialog nichts)
    else if(a==='skipReplay')skipReplay(); // Wiederholung überspringen (tut nichts außerhalb einer Wiederholung)
    else if(a==='reset'){if(G.freeplay&&!gameMenuOpen())resetFreeplay();} // Freeplay: Ball und Auto zurücksetzen
    else{const qi=CHAT_ACTS.indexOf(a);if(qi>=0)sendQuick(qi);}
  }
}
export function initInput(){
  const canvas=$('#c');
  addEventListener('keydown',e=>{
    if(isCapturing())return; // Umbelegen läuft (settingsui.js): keine Spieleingabe
    /* In Textfeldern (Export-Dialog) soll normal getippt werden */
    if(e.target&&e.target.closest&&e.target.closest('textarea,input:not([type=range])')){if(e.code==='Escape'&&exportOpen())closeExport();return;}
    /* F3 schaltet die FPS-Anzeige um (gespeichert); der Browser-Standard (Suche) wird unterdrückt */
    if(e.code==='F3'&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();if(!e.repeat)setSetting('fps',!getSetting('fps'));return;}
    const acts=actionsForKey(lookup(),e.code);
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(acts.length&&CHAT_STATES.includes(G.state)&&!gameMenuOpen()&&!e.ctrlKey&&!e.altKey&&!e.metaKey)e.preventDefault(); // belegte Tasten (z. B. Tab = Scoreboard) gehören im Spiel dem Spiel, nicht dem Browser; bei offenem Menü/Dialog (Pause, Einstellungen) nie, dort gelten Tab/Enter/Leertaste normal
    if(e.repeat)return;keys[e.code]=true;
    if(e.code==='Escape'){if(exportOpen())closeExport();else if(psetOpen())closePset();else if(G.state==='garage')toMenu();else togglePause();}
    if(G.state==='garage'&&!exportOpen()){
      if(e.code==='ArrowLeft'||e.code==='KeyA')$('#gPrev').click();if(e.code==='ArrowRight'||e.code==='KeyD')$('#gNext').click();
      if(e.code==='ArrowUp'||e.code==='KeyW')$('#dPrev').click();if(e.code==='ArrowDown'||e.code==='KeyS')$('#dNext').click();}
    if(e.code==='KeyM')toggleMute();
    if(e.code==='KeyH'){G.hintT=0;hintEl.style.opacity=hintEl.style.opacity==='0'?1:0;}
    fireEdge(acts);
  });
  addEventListener('keyup',e=>{keys[e.code]=false;});
  addEventListener('keydown',e=>{if(e.isTrusted!==false)setPadMode(false);},true);
  addEventListener('pointerdown',()=>setPadMode(false),true);
  addEventListener('gamepadconnected',e=>{if(e.gamepad)padFound();});
  addEventListener('gamepaddisconnected',e=>{
    if(e.gamepad)forgetPad(e.gamepad.index);
    if(!listPads().length){padKnown=false;curPad=null;setPadMode(false);toast('Controller getrennt');}
  });
  addEventListener('blur',()=>{for(const k in keys)keys[k]=false;mouseMask=0;mouseIgn=0;jumpQueued=false;releaseTouchButtons();});
  /* Maus: Zustand immer aus e.buttons (Bit 1 links, 2 rechts, 4 Mitte, 8/16 Seitentasten) holen, damit Chords (links+rechts) nicht hängen bleiben.
     Klicks auf Knöpfe/Menüs/Textfelder zählen nicht als Boost/Sprung, auch nicht, wenn die Maus danach mit gedrückter Taste bewegt wird. */
  const istUI=t=>!!(t&&t.closest&&t.closest('button,a,input,textarea,select,label,.screen,#touch'));
  const syncMouse=e=>{mouseIgn&=e.buttons;mouseMask=e.buttons&~mouseIgn;};
  addEventListener('mousedown',e=>{
    if(isCapturing()){mouseIgn|=(MOUSE_BIT[e.button]||0);return;} // Umbelegen: Klick gehört der Aufnahme
    if(istUI(e.target))mouseIgn|=(MOUSE_BIT[e.button]||0);
    else{const acts=actionsForMouse(lookup(),e.button);if(acts.length&&e.button!==0&&e.button!==2&&gameBound())e.preventDefault();fireEdge(acts);} // Mitte/Seitentasten: kein Autoscroll
    syncMouse(e);
  },true);
  /* Belegte Mitte-/Seitentasten im Spiel: auch mouseup/auxclick unterdrücken (sonst Zurück/Vor im Browser), nicht auf Menüs und Knöpfen */
  const noNav=e=>{if(e.button>=1&&e.button!==2&&!istUI(e.target)&&actionsForMouse(lookup(),e.button).length&&gameBound())e.preventDefault();};
  addEventListener('mouseup',noNav,true);addEventListener('auxclick',noNav,true);
  addEventListener('mouseup',syncMouse,true);addEventListener('mousemove',syncMouse,true);
  addEventListener('contextmenu',e=>e.preventDefault());
  if(IS_TOUCH){
    document.body.classList.add('touch');
    $('#boardBtn').addEventListener('click',()=>{touchBoard=!touchBoard;$('#boardBtn').setAttribute('aria-pressed',touchBoard?'true':'false');});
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
  /* Knopf unter dem Finger: Lücke zwischen Knöpfen = vorheriger Knopf bleibt, außerhalb des Blocks = keiner.
     Die Kreise der Knöpfe werden einmal pro Fingerdruck gemessen (nicht bei jeder Bewegung: elementFromPoint/getBoundingClientRect erzwingen sonst bei jedem pointermove ein Layout). */
  let kreise=[],block=null;
  const messen=()=>{const w=wrap.getBoundingClientRect();block=w;kreise=tBtnEls.map(b=>{const r=b.getBoundingClientRect();return{k:b.dataset.b,x:r.left+r.width/2,y:r.top+r.height/2,r:Math.min(r.width,r.height)/2};});};
  const unter=(e,alt)=>{
    for(const c of kreise)if(Math.hypot(e.clientX-c.x,e.clientY-c.y)<=c.r)return c.k;
    return block&&e.clientX>=block.left&&e.clientX<=block.right&&e.clientY>=block.top&&e.clientY<=block.bottom?alt:null;};
  wrap.addEventListener('pointerdown',e=>{e.preventDefault();messen();tPtr.set(e.pointerId,unter(e,null));syncTouchButtons();});
  wrap.addEventListener('pointermove',e=>{if(!tPtr.has(e.pointerId))return;const k=unter(e,tPtr.get(e.pointerId));if(k!==tPtr.get(e.pointerId)){tPtr.set(e.pointerId,k);syncTouchButtons();}});
  const ende=e=>{if(tPtr.delete(e.pointerId))syncTouchButtons();};
  wrap.addEventListener('pointerup',ende);wrap.addEventListener('pointercancel',ende);wrap.addEventListener('lostpointercapture',ende);
}
export function pollInput(){
  const k=keys,me=localCar(),inp=me.input,L=(getBinds(),lookup()),H=a=>kbHeld(L,a,k,mouseMask);
  /* Tastatur + Maus nach Belegung (binds.js). Gas/Bremse nicken in der Luft mit; Nicken hoch/runter kommt dazu. Powerslide und Air Roll teilen sich c.input.slide (Physik kennt nur eins): am Boden (me.onSurf) zählt nur die Powerslide-Belegung, in der Luft nur Air Roll; Touch unverändert. */
  let thr=(H('gas')?1:0)-(H('brake')?1:0),st=(H('right')?1:0)-(H('left')?1:0),pitch=Math.max(-1,Math.min(1,thr+(H('pitchUp')?1:0)-(H('pitchDown')?1:0)));
  let jump=H('jump')||touch.jump,boost=H('boost')||touch.boost,slide=(me.onSurf?H('slide'):H('airRoll'))||touch.slide,roll=(H('rollR')?1:0)-(H('rollL')?1:0),cam=H('cam')||touch.cam;
  /* Gieren in der Luft je Gerät: eigene Gier-Belegung ersetzt in der Luft das Lenken (applyAirYaw in binds.js) */
  const kbYawB=hasBind(L,'kb','airYawL')||hasBind(L,'kb','airYawR');
  if(kbYawB)st=applyAirYaw(me.onSurf,(H('airYawR')?1:0)-(H('airYawL')?1:0),st,slide,true).steer;
  if(touch.active){const r=radialDeadzone(touch.x,touch.y,dzNow(),_r);st=applySensitivity(r.x,sensNow());pitch=-r.y;thr=Math.hypot(touch.x,touch.y)<.2?0:(touch.y>.55?-1:1);}
  /* Controller (Standard-Mapping): defensiv lesen, Menüs zuerst (was ein Menü braucht, zählt nicht im Spiel) */
  const gp=pickPad(),c=gp?readPad(gp,dzNow()):null;curPad=gp;
  if(c){padFound();if(c.active){markPadUsed(gp);}}
  const fresh=!!(c&&c.active&&!padMode);if(fresh)setPadMode(true);
  menuUpdate(c,performance.now(),padMode,fresh);
  /* Scoreboard: Tab / Back (Share) halten; auf Touch schaltet der kleine Knopf um */
  const showBoard=CHAT_STATES.includes(G.state)&&(H('board')||touchBoard||!!(c&&padAction(L,'board',c,swallowed)>.5));
  setBoard(showBoard);
  if(c){const A=a=>padAction(L,a,c,swallowed),D=a=>A(a)>.5;
    /* Controller nach Belegung: Lenken/Nicken/Gas analog (Standard: linker Stick, RT/LT), Knöpfe 0/1; von Menüs verbrauchte Knöpfe zählen nicht (swallowed) */
    const padYawB=hasBind(L,'pad','airYawL')||hasBind(L,'pad','airYawR');
    let ps=A('right')-A('left');if(padYawB)ps=applyAirYaw(me.onSurf,A('airYawR')-A('airYawL'),ps,slide,true).steer;
    if(ps)st=applySensitivity(ps,sensNow());
    const pp=A('pitchUp')-A('pitchDown');if(pp)pitch=pp;
    const tt=A('gas')-A('brake');if(Math.abs(tt)>.05)thr=tt;
    jump=jump||D('jump');boost=boost||D('boost');slide=slide||(me.onSurf?D('slide'):D('airRoll'));cam=cam||D('cam');if(D('rollL'))roll=-1;if(D('rollR'))roll=1;
    /* Freeplay-Reset (Standard R3); Chat/Übungen: Standard Steuerkreuz hoch/rechts/runter/links (nur bei neuem Druck) */
    const sk=D('skipReplay');if(sk&&!prevSkip)skipReplay();prevSkip=sk;
    const r3=D('reset');if(r3&&!prevR3&&G.freeplay)resetFreeplay();prevR3=r3;
    /* Start ist fest (Pause/Menü, nicht umbelegbar); eine zweite Pause-Taste ist frei belegbar */
    const sp=!!c.down[PAD.START]||D('pause');if(sp&&!prevStart)togglePause();prevStart=sp;
    CHAT_ACTS.forEach((a,i)=>{const p=D(a);if(p&&!prevPad[i])sendQuick(i);prevPad[i]=p;});}
  else{prevPad.fill(false);prevStart=false;prevR3=false;prevSkip=false;}
  if(chatMenuT>0&&(performance.now()>chatMenuT||!CHAT_STATES.includes(G.state))){chatMenuT=0;closeChatMenu();}
  if(G.state==='menu'||G.state==='garage'){jumpQueued=false;return;}
  /* Menü offen (Pause, Einstellungen, Dialog): neutrale Eingabe. Online läuft das Spiel weiter, dann geht nur Neutral an den Host bzw. in die Vorhersage.
     Gehaltene Tasten gelten erst nach dem Schließen wieder, ohne dass sie als frischer Druck zählen (prevJump/prevCam folgen der echten Eingabe). */
  const blocked=gameMenuOpen()||RP.on; // Wiederholung: Auto steht, Eingaben neutral (Überspringen läuft über fireEdge/Pad oben)
  const pend=!!inp.jumpPressed; // Flanke, die noch kein Physik-Schritt verbraucht hat (Frame ohne Schritt bei > 120 Hz, Zeitlupe): nicht überschreiben, sonst geht der Druck verloren
  Object.assign(inp,gateInput({throttle:thr,steer:st,pitch,boost,slide,roll,jumpHeld:jump,jumpPressed:false},blocked));
  if(blocked){jumpQueued=false;prevJump=jump;prevCam=cam;return;}
  /* Taste zwischen zwei Frames losgelassen und wieder gedrückt (nur jumpQueued, keine sichtbare Flanke): für diesen Frame als losgelassen melden, damit die Halte-Phase des ersten Sprungs endet und der zweite Druck als Doppelsprung zählt */
  const jumpEdge=jump&&!prevJump;
  if(pend||jumpEdge||jumpQueued)inp.jumpPressed=true;
  if(jumpQueued&&!jumpEdge&&jump&&prevJump)inp.jumpHeld=false;
  prevJump=jump;jumpQueued=false;
  if(cam&&!prevCam){G.ballCam=!G.ballCam;$('#cam').textContent=G.ballCam?'Ball-Cam':'Auto-Cam';}prevCam=cam;
}
