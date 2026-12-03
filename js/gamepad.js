/* Gamepad-Hilfen ohne DOM (damit sie sich in Node testen lassen).
   Safari/iPad meldet Controller oft erst nach dem ersten Tastendruck, liefert null-Einträge oder gar kein getGamepads:
   alles hier liest defensiv und wirft nie. Belegung = Standard-Mapping (Rocket-League-Layout). */
/* Standard-Totzone des Sticks (Rocket League: 0,10); der Spieler stellt sie in den Einstellungen ein (deadzone, Prozent) */
export const PAD_DEADZONE=.10;
export const PAD={A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,BACK:8,START:9,L3:10,R3:11,UP:12,DOWN:13,LEFT:14,RIGHT:15};
let lastIdx=-1;

const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0;
/* Alle verbundenen Gamepads (ohne null-Einträge); nav ist austauschbar für Tests */
export function listPads(nav){
  const out=[];
  try{
    if(nav===undefined)nav=typeof navigator!=='undefined'?navigator:null;
    const g=nav&&typeof nav.getGamepads==='function'?nav.getGamepads():null;
    if(g&&typeof g.length==='number')for(let i=0;i<g.length;i++){const p=g[i];if(p&&p.connected!==false)out.push(p);}
  }catch(e){}
  return out;
}
/* Bevorzugt: zuletzt benutzt (und Standard-Mapping), dann erstes mit Standard-Mapping, dann erstes verbundenes */
export function pickPad(pads){
  if(!pads)pads=listPads();
  if(!pads.length)return null;
  return pads.find(p=>p.index===lastIdx&&p.mapping==='standard')||pads.find(p=>p.mapping==='standard')||pads.find(p=>p.index===lastIdx)||pads[0];
}
export const markPadUsed=gp=>{if(gp&&typeof gp.index==='number')lastIdx=gp.index;};
export const forgetPad=idx=>{if(lastIdx===idx)lastIdx=-1;};
export const resetPadChoice=()=>{lastIdx=-1;};

const btnObj=(gp,i)=>{const b=gp&&gp.buttons?gp.buttons[i]:null;return b===undefined?null:b;};
/* Knopf gedrückt (auch wenn nur value gesetzt ist) */
export function bDown(gp,i){const b=btnObj(gp,i);if(b===null)return false;if(typeof b==='number')return b>.5;return !!b.pressed||num(b.value)>.5;}
/* Analogwert 0..1 (Trigger); Safari: value, sonst pressed als 1 */
export function bValue(gp,i){const b=btnObj(gp,i);if(b===null)return 0;if(typeof b==='number')return Math.max(0,Math.min(1,num(b)));const v=num(b.value);return v>0?Math.min(v,1):(b.pressed?1:0);}
export function axis(gp,i,dz=PAD_DEADZONE){const v=num(gp&&gp.axes?gp.axes[i]:0);return Math.abs(v)>dz?v:0;}
/* Radiale Totzone für einen Stick (x,y): innerhalb dz = 0, dahinter wird auf 0..1 neu skaliert (voller Ausschlag bleibt 1, Ecken des quadratischen
   Wertebereichs werden auf Länge 1 begrenzt). Keine Glättung, keine Verzögerung. out optional (wiederverwendbares Objekt, spart Müll pro Frame). */
export function radialDeadzone(x,y,dz=PAD_DEADZONE,out={x:0,y:0}){
  x=num(x);y=num(y);dz=Math.max(0,Math.min(.95,dz));const m=Math.hypot(x,y);
  if(m<=dz||m===0){out.x=0;out.y=0;return out;}
  const k=Math.min(1,(m-dz)/(1-dz))/m;out.x=x*k;out.y=y*k;return out;
}
/* Lenk-Empfindlichkeit: Wert mal Faktor (1 = unverändert), auf -1..1 begrenzt; die Tastatur (immer ±1) bleibt davon unberührt */
export const applySensitivity=(v,sens=1)=>Math.max(-1,Math.min(1,num(v)*sens));

/* Ein Frame Controller-Zustand. down[i] = Knopf i gedrückt (0..16). */
export function readPad(gp,dz=PAD_DEADZONE){
  const down=[];for(let i=0;i<17;i++)down.push(bDown(gp,i));
  const rt=bValue(gp,PAD.RT),lt=bValue(gp,PAD.LT),st=radialDeadzone(gp&&gp.axes?gp.axes[0]:0,gp&&gp.axes?gp.axes[1]:0,dz),lx=st.x,ly=st.y;
  const active=down.some(Boolean)||rt>.2||lt>.2||Math.hypot(lx,ly)>.4;
  return {down,rt,lt,lx,ly,steer:lx,pitch:-ly,thr:rt-lt,active};
}

/* Rechter Stick (Standard-Mapping Achsen 2/3) für das Umsehen der Kamera. Bewusst getrennt von readPad/c.input: die Kamera ist rein lokal
   und darf weder Fahreingaben noch Online-Protokoll berühren. Gibt {x,y} (x rechts, y runter, je -1..1, radiale Totzone dz); ohne Pad {0,0}. */
export function readLookStick(dz=PAD_DEADZONE,gp,out={x:0,y:0}){
  try{if(gp===undefined)gp=pickPad();}catch(e){gp=null;}
  if(!gp||!gp.axes)return radialDeadzone(0,0,dz,out);
  return radialDeadzone(gp.axes[2],gp.axes[3],dz,out);
}

/* Menü-Richtung aus Steuerkreuz oder linkem Stick (Stick: dominante Achse, ab 0,6) */
export function navDir(c){
  if(!c)return null;
  const d=c.down;
  if(d[PAD.UP])return 'up';if(d[PAD.DOWN])return 'down';if(d[PAD.LEFT])return 'left';if(d[PAD.RIGHT])return 'right';
  const ax=Math.abs(c.lx),ay=Math.abs(c.ly);
  if(Math.max(ax,ay)<.6)return null;
  return ax>ay?(c.lx<0?'left':'right'):(c.ly<0?'up':'down');
}
/* Wiederholung: erster Druck sofort, dann nach `first` ms alle `rep` ms (kein Durchrasen) */
export function makeRepeater(first=380,rep=150){
  let cur=null,next=0;
  return (dir,now)=>{
    if(!dir){cur=null;return null;}
    if(dir!==cur){cur=dir;next=now+first;return dir;}
    if(now>=next){next=now+rep;return dir;}
    return null;
  };
}

/* Vibration: nur wenn ein Aktuator da ist (iPad/Safari meist nicht). Fehler und abgelehnte Promises werden verschluckt. */
export function rumble(gp,strength=.5,ms=100){
  try{
    if(!gp)return false;
    const s=Math.max(0,Math.min(1,num(strength))),d=Math.max(1,Math.round(num(ms)));
    const act=gp.vibrationActuator;
    if(act&&typeof act.playEffect==='function'){
      const r=act.playEffect(act.type||'dual-rumble',{startDelay:0,duration:d,weakMagnitude:Math.min(1,s*.8),strongMagnitude:s});
      if(r&&typeof r.catch==='function')r.catch(()=>{});
      return true;
    }
    const h=gp.hapticActuators&&gp.hapticActuators[0];
    if(h&&typeof h.pulse==='function'){const r=h.pulse(s,d);if(r&&typeof r.catch==='function')r.catch(()=>{});return true;}
  }catch(e){}
  return false;
}
