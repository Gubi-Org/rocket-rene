/* Freie Tastenbelegung: reine Logik ohne DOM (Test: tests/belegung.test.mjs).
   Gelesen wird nur in input.js; die Belegung ändert also nur, wie Tasten/Knöpfe zu c.input werden (Physik, Netz, Bots bleiben unberührt).
   Gespeichert lokal in localStorage ('rocketRene.binds.v1', nur ASCII), bewusst NICHT im Spielstand-Code (SETTING_SPEC unverändert).

   Eingaben sind Zeichenketten:  'k:KeyW' Taste (KeyboardEvent.code) · 'm:0' Maustaste (0 links, 1 Mitte, 2 rechts, 3/4 Seitentasten)
                                 'b:7' Controller-Knopf (Standard-Mapping 0..16, auch die Trigger LT=6/RT=7 mit Analogwert)
                                 'a:0-' / 'a:0+' / 'a:1-' / 'a:1+' linker Stick (Achse 0 = x, 1 = y; '-' = links bzw. oben), analog.
   Je Gerät ('kb' = Tastatur + Maus, 'pad' = Controller) und Aktion gibt es SLOTS (2) Plätze; ein Platz ist eine Eingabe oder null.

   FESTE Wege ins Menü (nie umbelegbar, nie auf eine andere Aktion legbar): Esc (Tastatur) und Start (Controller) öffnen Pause/Menü, Menü-Navigation
   (Pfeile, Enter, Leertaste, Esc / Steuerkreuz, linker Stick, A, B, Start) steckt in menunav.js/input.js und liest diese Belegung nie.
   Außerdem reserviert: F1-F12, F3 (FPS), M (Ton), H (Hinweis), Windows-/Menütaste, Druck. */

export const BINDS_KEY='rocketRene.binds.v1';
export const SLOTS=2;
export const DEVICES=['kb','pad'];
export const DEVICE_LABEL={kb:'Tastatur + Maus',pad:'Controller'};

/* Aktionen. group = Überschrift in der Oberfläche, sub = Zusatzzeile (Freeplay-Übungen liegen auf denselben Plätzen wie Quick Chat) */
export const ACTIONS=[
  {id:'gas',label:'Gas',group:'Fahren'},
  {id:'brake',label:'Bremse / Rückwärts',group:'Fahren'},
  {id:'left',label:'Lenken links',group:'Fahren'},
  {id:'right',label:'Lenken rechts',group:'Fahren'},
  {id:'boost',label:'Boost',group:'Fahren'},
  {id:'slide',label:'Powerslide',group:'Fahren',sub:'Handbremse, nur am Boden. In der Luft zählt Air Roll.'},
  {id:'jump',label:'Springen',group:'Luft',sub:'Zweimal drücken: Doppelsprung, mit Richtung Flip.'},
  {id:'pitchUp',label:'Nicken hoch',group:'Luft',sub:'Zusätzlich zu Gas / Bremse (die nicken auf der Tastatur in der Luft mit).'},
  {id:'pitchDown',label:'Nicken runter',group:'Luft'},
  {id:'airRoll',label:'Air Roll',group:'Luft',sub:'Nur in der Luft: Lenken dreht das Auto um die Längsachse. Am Boden zählt Powerslide.'},
  {id:'rollL',label:'Air Roll links',group:'Luft'},
  {id:'rollR',label:'Air Roll rechts',group:'Luft'},
  {id:'airYawL',label:'In der Luft nach links drehen',group:'Luft',sub:'Gieren um die Hochachse, nur in der Luft. Leer = normales Lenken dreht auch in der Luft.'},
  {id:'airYawR',label:'In der Luft nach rechts drehen',group:'Luft',sub:'Wie links. Bleibt Gieren, auch mit gehaltenem Air Roll.'},
  {id:'cam',label:'Ball-Cam',group:'Ansicht',sub:'An / aus'},
  {id:'board',label:'Scoreboard',group:'Ansicht',sub:'Halten'},
  {id:'skipReplay',label:'Wiederholung überspringen',group:'Ansicht',sub:'Online endet die Wiederholung, sobald alle Spieler überspringen.'},
  {id:'chat1',label:'Quick Chat 1',group:'Chat und Freeplay',sub:'Freeplay: Ball zurücksetzen'},
  {id:'chat2',label:'Quick Chat 2',group:'Chat und Freeplay',sub:'Freeplay: Ball zu mir'},
  {id:'chat3',label:'Quick Chat 3',group:'Chat und Freeplay',sub:'Freeplay: Ball aufs Dach'},
  {id:'chat4',label:'Quick Chat 4',group:'Chat und Freeplay',sub:'Freeplay: Unendlich Boost'},
  {id:'reset',label:'Freeplay-Reset',group:'Chat und Freeplay',sub:'Ball und Auto zurücksetzen'},
  {id:'pause',label:'Pause / Menü',group:'Menü',sub:'Esc bzw. Start gehen immer; hier kommt eine zweite Taste dazu.'},
];
export const ACTION_IDS=ACTIONS.map(a=>a.id);
export const GROUPS=[...new Set(ACTIONS.map(a=>a.group))];

/* Feste Eingaben je Gerät (für die Anzeige; die Logik dafür steht fest in input.js) */
export const FIXED={kb:{pause:['k:Escape']},pad:{pause:['b:9']}};

/* Standardbelegung = exakt das bisherige Verhalten (siehe input.js/gamepad.js vor der Umstellung) */
const kb=(...a)=>a;
export const DEFAULTS={
  kb:{
    gas:kb('k:KeyW','k:ArrowUp'),brake:kb('k:KeyS','k:ArrowDown'),left:kb('k:KeyA','k:ArrowLeft'),right:kb('k:KeyD','k:ArrowRight'),
    boost:kb('m:0','k:KeyK'),slide:kb('k:ShiftLeft','k:ShiftRight'),
    jump:kb('m:2','k:KeyJ'),pitchUp:kb(),pitchDown:kb(),airRoll:kb('k:ShiftLeft','k:ShiftRight'),rollL:kb('k:KeyQ'),rollR:kb('k:KeyE'),airYawL:kb(),airYawR:kb(),
    cam:kb('k:Space'),board:kb('k:Tab'),skipReplay:kb('k:Enter'),
    chat1:kb('k:Digit1'),chat2:kb('k:Digit2'),chat3:kb('k:Digit3'),chat4:kb('k:Digit4'),reset:kb('k:KeyR'),pause:kb('k:KeyP'),
  },
  pad:{
    gas:kb('b:7'),brake:kb('b:6'),left:kb('a:0-'),right:kb('a:0+'),
    boost:kb('b:1'),slide:kb('b:2'),
    jump:kb('b:0'),pitchUp:kb('a:1-'),pitchDown:kb('a:1+'),airRoll:kb('b:2'),rollL:kb('b:4'),rollR:kb('b:5'),airYawL:kb(),airYawR:kb(),
    cam:kb('b:3'),board:kb('b:8'),skipReplay:kb('b:0'),
    chat1:kb('b:12'),chat2:kb('b:15'),chat3:kb('b:13'),chat4:kb('b:14'),reset:kb('b:11'),pause:kb(),
  },
};
/* Diese Paare dürfen sich einen Platz teilen, ohne als doppelt zu gelten (Standard: Powerslide und Air Roll auf einer Taste) */
export const SHARE_OK=[['jump','skipReplay'],['slide','airRoll'],['left','airYawL'],['right','airYawR'],['left','airYawR'],['right','airYawL']];
const shareOk=(a,b)=>SHARE_OK.some(p=>(p[0]===a&&p[1]===b)||(p[0]===b&&p[1]===a));

/* ---------- Eingaben prüfen ---------- */
const KB_RESERVED=new Set(['Escape','F3','KeyM','KeyH','ContextMenu','PrintScreen','MetaLeft','MetaRight','OSLeft','OSRight']);
const PAD_RESERVED=new Set(['b:9']);
export const PAD_BUTTONS=17;
export function parseInput(s){
  if(typeof s!=='string')return null;
  let m;
  if((m=/^k:([A-Za-z0-9]{1,24})$/.exec(s)))return{t:'k',code:m[1]};
  if((m=/^m:([0-4])$/.exec(s)))return{t:'m',n:+m[1]};
  if((m=/^b:(\d{1,2})$/.exec(s))&&+m[1]<PAD_BUTTONS)return{t:'b',n:+m[1]};
  if((m=/^a:([01])([+-])$/.exec(s)))return{t:'a',axis:+m[1],dir:m[2]==='-'?-1:1};
  return null;
}
export const isReserved=s=>{
  const p=parseInput(s);if(!p)return false;
  if(p.t==='k')return KB_RESERVED.has(p.code)||/^F\d{1,2}$/.test(p.code);
  return PAD_RESERVED.has(s);
};
/* Passt die Eingabe zum Gerät und ist erlaubt (nicht reserviert)? */
export function validInput(dev,s){
  const p=parseInput(s);if(!p||isReserved(s))return false;
  return dev==='kb'?(p.t==='k'||p.t==='m'):dev==='pad'?(p.t==='b'||p.t==='a'):false;
}

/* ---------- Tabellen ---------- */
export const cloneBinds=b=>{const o={kb:{},pad:{}};for(const d of DEVICES)for(const a of ACTION_IDS)o[d][a]=slotsOf(b,d,a);return o;};
export const defaultBinds=()=>cloneBinds(DEFAULTS);
/* Genau SLOTS Plätze (fehlende = null) */
export function slotsOf(b,dev,act){
  const src=b&&b[dev]&&Array.isArray(b[dev][act])?b[dev][act]:[];
  const out=[];for(let i=0;i<SLOTS;i++)out.push(typeof src[i]==='string'?src[i]:null);return out;
}
/* Rohdaten (aus localStorage) prüfen: ungültige oder reservierte Eingaben fallen weg, fehlende Aktionen bekommen den Standard. Wirft nie. */
export function normalizeBinds(raw){
  const out=defaultBinds();
  if(!raw||typeof raw!=='object'||raw.v!==1)return out;
  for(const d of DEVICES){
    const src=raw[d];if(!src||typeof src!=='object')continue;
    for(const a of ACTION_IDS){
      if(!Array.isArray(src[a]))continue;
      const row=[];const seen=new Set();
      for(let i=0;i<SLOTS;i++){const s=src[a][i];const ok=s!=null&&validInput(d,s)&&!seen.has(s);if(ok)seen.add(s);row.push(ok?s:null);}
      out[d][a]=row;
    }
  }
  return out;
}
export const serializeBinds=b=>JSON.stringify({v:1,kb:cloneBinds(b).kb,pad:cloneBinds(b).pad});
const store=()=>{try{return typeof localStorage!=='undefined'?localStorage:null;}catch(e){return null;}};
export function loadBindsFrom(storage=store()){
  try{const raw=storage&&storage.getItem(BINDS_KEY);return normalizeBinds(raw?JSON.parse(raw):null);}catch(e){return defaultBinds();}
}
export function saveBindsTo(b,storage=store()){try{if(!storage)return false;storage.setItem(BINDS_KEY,serializeBinds(b));return true;}catch(e){return false;}}

/* ---------- Ändern (liefert neue Tabellen, ändert nichts am Argument) ---------- */
export function withSlot(b,dev,act,slot,input){
  const o=cloneBinds(b);
  if(!o[dev]||!o[dev][act]||slot<0||slot>=SLOTS)return o;
  if(input!=null&&!validInput(dev,input))return o;
  /* Dieselbe Eingabe nicht zweimal in derselben Aktion */
  if(input!=null)for(let i=0;i<SLOTS;i++)if(i!==slot&&o[dev][act][i]===input)o[dev][act][i]=null;
  o[dev][act][slot]=input==null?null:input;return o;
}
export function withCleared(b,dev,act){const o=cloneBinds(b);if(o[dev]&&o[dev][act])o[dev][act]=slotsOf(null);return o;}
export function resetDevice(b,dev){const o=cloneBinds(b);if(o[dev])o[dev]=cloneBinds(DEFAULTS)[dev];return o;}
export const isDefault=(b,dev)=>ACTION_IDS.every(a=>{const x=slotsOf(b,dev,a),y=slotsOf(DEFAULTS,dev,a);return x.every((v,i)=>v===y[i]);});

/* Doppelte: Map Eingabe -> Aktionen (nur Einträge mit mindestens zwei Aktionen, die sich nicht erlaubt teilen). pause zählt nicht (feste Wege daneben). */
export function findDuplicates(b,dev){
  const by=new Map();
  for(const a of ACTION_IDS)for(const s of slotsOf(b,dev,a)){if(!s)continue;if(!by.has(s))by.set(s,[]);const l=by.get(s);if(!l.includes(a))l.push(a);}
  const out=new Map();
  for(const [s,l] of by){
    let bad=false;
    for(let i=0;i<l.length&&!bad;i++)for(let j=i+1;j<l.length;j++)if(!shareOk(l[i],l[j])){bad=true;break;}
    if(bad)out.set(s,l);
  }
  return out;
}
/* Mit welchen anderen Aktionen teilt sich diese Eingabe (für Hinweise)? */
export function conflictsFor(b,dev,act,input){
  if(!input)return[];
  const l=findDuplicates(b,dev).get(input);if(!l||!l.includes(act))return[];
  return l.filter(a=>a!==act&&!shareOk(a,act));
}

/* ---------- Ereignis -> Aktionen ---------- */
/* Nachschlagetabellen (Aufbau einmal pro Änderung, danach nur noch Zugriffe ohne Speicherallokation) */
export function compile(b){
  const kbKey={},kbMouse={},kbList={},padList={};
  const add=(map,k,a)=>{(map[k]||(map[k]=[])).push(a);};
  for(const a of ACTION_IDS){
    kbList[a]=[];padList[a]=[];
    for(const s of slotsOf(b,'kb',a)){const p=parseInput(s);if(!p||!validInput('kb',s))continue;kbList[a].push(p);if(p.t==='k')add(kbKey,p.code,a);else add(kbMouse,p.n,a);}
    for(const s of slotsOf(b,'pad',a)){const p=parseInput(s);if(!p||!validInput('pad',s))continue;padList[a].push(p);}
  }
  return{kbKey,kbMouse,kbList,padList};
}
const EMPTY=Object.freeze([]);
export const actionsForKey=(lk,code)=>lk.kbKey[code]||EMPTY;
export const actionsForMouse=(lk,n)=>lk.kbMouse[n]||EMPTY;
/* Maustaste n (0 links, 1 Mitte, 2 rechts, 3, 4) -> Bit in MouseEvent.buttons */
export const MOUSE_BIT=[1,4,2,8,16];

/* Tastatur/Maus: Aktion gehalten? lk = compile(), keys = {code:bool}, mask = Bits wie MouseEvent.buttons */
export function kbHeld(lk,act,keys,mask){
  const l=lk.kbList[act];if(!l)return false;
  for(let i=0;i<l.length;i++){const p=l[i];if(p.t==='k'){if(keys[p.code])return true;}else if(mask&MOUSE_BIT[p.n])return true;}
  return false;
}
/* Controller: Wert 0..1 einer Eingabe. c = readPad()-Ergebnis (down, rt, lt, lx, ly), swallowed = von Menüs verbrauchte Knöpfe.
   Trigger (6, 7) liefern den Analogwert, alle anderen Knöpfe 0/1, Stickrichtungen den Betrag der Auslenkung (nach radialer Totzone). */
export function padValueP(p,c,swallowed){
  if(!p||!c)return 0;
  if(p.t==='b'){
    if(p.n===6||p.n===7){const v=p.n===7?c.rt:c.lt;return typeof v==='number'?v:0;}
    return c.down[p.n]&&!(swallowed&&swallowed[p.n])?1:0;
  }
  if(p.t==='a'){const v=p.axis===0?c.lx:c.ly;const d=p.dir<0?-v:v;return d>0?Math.min(1,d):0;}
  return 0;
}
export const padValue=(s,c,swallowed)=>padValueP(parseInput(s),c,swallowed);
/* Gieren in der Luft: Yaw-Eingabe (-1..1, rechts +) ersetzt in der Luft das Lenken und bleibt Gieren: Air Roll (slide) wird dann aus, sonst würde die Physik aus steer Rollen machen.
   Am Boden oder ohne Yaw-Eingabe bleibt alles wie es ist. Rückgabe {steer,slide}. */
/* Gieren in der Luft wie Rocket League ("Steer" und "Yaw" sind getrennte Belegungen, RocketSim CarControls steer/yaw getrennt):
   ist auf einem Gerät eine eigene Gier-Belegung gesetzt (bound), zählt in der Luft NUR sie (auch 0 = nicht drehen), das Boden-Lenken wirkt dort nicht.
   Ohne eigene Belegung dreht das normale Lenken (wie die RL-Standardbelegung, die Lenken und Gieren auf dieselben Tasten legt).
   Air Roll macht aus dem Gier-Wert Rollen (RL: Air Roll wandelt die Gier-Eingabe um), darum bleibt slide unverändert. */
export function applyAirYaw(onSurf,yaw,steer,slide,bound=!!yaw){
  if(onSurf||!bound)return{steer,slide};
  return{steer:yaw,slide};
}
/* Hat die Aktion auf diesem Gerät ('kb' | 'pad') mindestens eine Belegung? */
export const hasBind=(lk,dev,act)=>((dev==='kb'?lk.kbList:lk.padList)[act]||[]).length>0;
/* Größter Wert aller Plätze der Aktion */
export function padAction(lk,act,c,swallowed){
  const l=lk.padList[act];if(!l)return 0;
  let m=0;for(let i=0;i<l.length;i++){const v=padValueP(l[i],c,swallowed);if(v>m)m=v;}return m;
}
export const padHeld=(lk,act,c,swallowed)=>padAction(lk,act,c,swallowed)>.5;

/* ---------- Beschriftung ---------- */
const KEY_NAMES={Space:'Leertaste',ArrowUp:'Pfeil hoch',ArrowDown:'Pfeil runter',ArrowLeft:'Pfeil links',ArrowRight:'Pfeil rechts',
  ShiftLeft:'Shift links',ShiftRight:'Shift rechts',ControlLeft:'Strg links',ControlRight:'Strg rechts',AltLeft:'Alt links',AltRight:'Alt rechts',
  Tab:'Tab',Enter:'Enter',Backspace:'Rücktaste',CapsLock:'Feststelltaste',Delete:'Entf',Insert:'Einfg',Home:'Pos1',End:'Ende',PageUp:'Bild hoch',PageDown:'Bild runter',
  Backquote:'^',Minus:'ß',Equal:'´',Comma:',',Period:'.',Slash:'-',Semicolon:'ö',Quote:'ä',BracketLeft:'ü',BracketRight:'+',Backslash:'#',IntlBackslash:'<',
  NumpadAdd:'Num +',NumpadSubtract:'Num -',NumpadMultiply:'Num *',NumpadDivide:'Num /',NumpadEnter:'Num Enter',NumpadDecimal:'Num ,',Escape:'Esc'};
const MOUSE_NAMES=['Linksklick','Mausrad-Klick','Rechtsklick','Maustaste 4','Maustaste 5'];
const PAD_NAMES=['A','B','X','Y','LB','RB','LT','RT','Back','Start','L3','R3','Steuerkreuz hoch','Steuerkreuz runter','Steuerkreuz links','Steuerkreuz rechts','Mitteltaste'];
const AXIS_NAMES={'0-':'Stick links','0+':'Stick rechts','1-':'Stick hoch','1+':'Stick runter'};
export function inputLabel(s){
  const p=parseInput(s);if(!p)return '';
  if(p.t==='k'){
    if(KEY_NAMES[p.code])return KEY_NAMES[p.code];
    let m;if((m=/^Key([A-Z])$/.exec(p.code)))return m[1];if((m=/^Digit(\d)$/.exec(p.code)))return m[1];if((m=/^Numpad(\d)$/.exec(p.code)))return 'Num '+m[1];
    return p.code;
  }
  if(p.t==='m')return MOUSE_NAMES[p.n];
  if(p.t==='b')return PAD_NAMES[p.n]||'Knopf '+p.n;
  return AXIS_NAMES[p.axis+(p.dir<0?'-':'+')];
}

/* ---------- Aufnahme (Umbelegen): welche Eingabe soll ein Ereignis ergeben? ---------- */
/* Tastatur: 'cancel' bei Esc, 'clear' bei Entf/Rücktaste, 'reserved' wenn nicht belegbar, sonst die Eingabe */
export function captureKey(code){
  if(code==='Escape')return{kind:'cancel'};
  if(code==='Delete'||code==='Backspace')return{kind:'clear'};
  const s='k:'+code;
  if(!validInput('kb',s))return{kind:'reserved',input:s};
  return{kind:'set',input:s};
}
export function captureMouse(button){const s='m:'+button;return validInput('kb',s)?{kind:'set',input:s}:{kind:'none'};}
/* Controller: der erste neu gedrückte Knopf oder die erste neu ausgelenkte Stickrichtung (|Wert| >= 0,7). Start bricht ab (ist fest für das Menü).
   prevDown = Knopfzustand des Vorframes (nur Flanken zählen); c = readPad()-Ergebnis. Rückgabe {kind:'set',input}|{kind:'cancel'}|null */
export function capturePad(c,prevDown,prevAxes={}){
  if(!c)return null;
  if(c.down[9]&&!(prevDown&&prevDown[9]))return{kind:'cancel'};
  /* Trigger vor Knöpfen (sie stehen in down[] erst ab 0,5) */
  for(let i=0;i<PAD_BUTTONS;i++){if(i===9)continue;if(c.down[i]&&!(prevDown&&prevDown[i]))return{kind:'set',input:'b:'+i};}
  const ax=[['a:0-',-c.lx],['a:0+',c.lx],['a:1-',-c.ly],['a:1+',c.ly]];
  let best=null;
  for(const [k,v] of ax)if(v>=.7&&!prevAxes[k]&&(!best||v>best.v))best={k,v};
  return best?{kind:'set',input:best.k}:null;
}
/* Sind alle Knöpfe und Sticks neutral? (Aufnahme beginnt erst dann, damit der startende Druck nicht schon zählt) */
export function padNeutral(c){
  if(!c)return true;
  return !c.down.some(Boolean)&&Math.hypot(c.lx||0,c.ly||0)<.4&&!((c.rt||0)>.3)&&!((c.lt||0)>.3);
}

/* ---------- Gemeinsamer Zustand (Browser) ---------- */
let current=defaultBinds(),lk=compile(current),loaded=false;
const subs=[];
let capturing=false;
export const isCapturing=()=>capturing;
export const setCapturing=v=>{capturing=!!v;};
export function getBinds(){if(!loaded){loaded=true;current=loadBindsFrom();lk=compile(current);}return current;}
export const lookup=()=>{getBinds();return lk;};
export function setBinds(b,storage){current=cloneBinds(b);loaded=true;lk=compile(current);saveBindsTo(current,storage);for(const f of subs.slice()){try{f(current);}catch(e){}}return current;}
export function onBindsChange(fn){subs.push(fn);return()=>{const i=subs.indexOf(fn);if(i>=0)subs.splice(i,1);};}
