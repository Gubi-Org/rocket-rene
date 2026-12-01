/* Zoom-Sperre für Touch-Geräte (iPad/iPhone Safari): kein Doppeltipp-Zoom, kein Pinch-Zoom im Spiel.
   Reine Ereignis-Filter, einmal beim Start eingerichtet (initTouchGuard). Desktop-Maus löst diese Ereignisse nie aus.
   Die Steuerung selbst nutzt Pointer-Events und Mehrfach-Touch (Stick + Knöpfe gleichzeitig): dort wird Mehrfach-Touch nie blockiert. */
export const DOUBLE_TAP_MS=350;
/* Elemente, die normal bedienbar bleiben (Menüs, Formulare): hier greift die Doppeltipp-Sperre nicht */
export const FORM_SEL='input,textarea,select,button,a,label,[contenteditable],[role=button],[role=menuitem]';
/* Bereich der Touch-Steuerung (Stick, Knöpfe, Chat, Scoreboard) */
export const CONTROL_SEL='#touch';
/* Teile der Steuerung, die rein über Pointer-Events laufen: dort darf touchstart/touchend abgebrochen werden */
export const POINTER_SEL='#stickZone,#tBtns';
/* Fläche, auf der das Kontextmenü (langes Drücken) nie erscheinen soll */
export const NOMENU_SEL='#touch,#hud,canvas';

const inside=(t,sel)=>!!(t&&typeof t.closest==='function'&&t.closest(sel));

export function initTouchGuard(doc=document){
  const opt={passive:false};
  /* Safari-Gesten (Pinch) immer abfangen */
  for(const n of ['gesturestart','gesturechange','gestureend'])doc.addEventListener(n,e=>e.preventDefault(),opt);
  /* Pinch: mehr als ein Finger oder Skalierung ≠ 1 außerhalb der Steuerung. In der Steuerung bleibt Mehrfach-Touch unberührt. */
  doc.addEventListener('touchmove',e=>{
    if(inside(e.target,CONTROL_SEL))return;
    if((e.touches&&e.touches.length>1)||(typeof e.scale==='number'&&e.scale!==1))e.preventDefault();
  },opt);
  /* Steuerung über Pointer-Events: Touch-Standardverhalten (Zoom, Auswahl, Lupe) unterdrücken, Pointer-Events bleiben unberührt */
  doc.addEventListener('touchstart',e=>{if(inside(e.target,POINTER_SEL))e.preventDefault();},opt);
  /* Doppeltipp-Zoom: zweites touchend binnen 350 ms auf Nicht-Formularelementen abbrechen */
  let last=-Infinity;
  doc.addEventListener('touchend',e=>{
    const t=e.timeStamp;
    if(inside(e.target,POINTER_SEL)){e.preventDefault();last=t;return;}
    if(inside(e.target,FORM_SEL)){last=-Infinity;return;}
    if(t-last<DOUBLE_TAP_MS)e.preventDefault();
    last=t;
  },opt);
  doc.addEventListener('contextmenu',e=>{if(inside(e.target,NOMENU_SEL))e.preventDefault();});
}
