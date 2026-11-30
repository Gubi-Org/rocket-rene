/* Bildrate messen, FPS-Anzeige (auf allen Geräten) und automatische Qualität (nur Touch-Geräte).
   Läuft mit eigenem requestAnimationFrame-Zähler, die Spielschleife (main.js) bleibt unberührt. Der Zähler läuft nur, solange die Anzeige
   an ist (jedes Gerät) oder die automatische Qualität etwas tun darf (Touch-Gerät, Einstellung an). Gestartet wird er von settings.js (loadSettings/Schalter).
   Die Entscheidungslogik (makeAutoQuality) ist reine Rechnung ohne DOM und wird in tests/einstellungen.test.mjs geprüft. */
import {G} from './state.js';
import {LEVELS,getQuality} from './textures.js';

/* iPadOS meldet sich als Mac, hat aber Touch-Punkte (maxTouchPoints > 1): gleiche Regel wie IS_TOUCH in platform.js */
export function detectTouch(nav=globalThis.navigator,mm=globalThis.matchMedia){
  try{
    if(nav&&nav.maxTouchPoints>1)return true;
    if(typeof mm==='function'&&mm('(pointer:coarse)').matches)return true;
  }catch(e){}
  return false;
}

/* Konstanten der Automatik */
export const AUTO={
  windowMs:5000,   // Beobachtungsfenster: Mittel über 5 s
  warmupMs:3000,   // nach Start, Zurückkehren aus dem Hintergrund und nach jeder Umstellung zählt nichts (Shader/Texturen laden noch)
  minFps:50,       // darunter gilt das Fenster als zu langsam
  maxDtMs:250,     // längere Frames = Tab war im Hintergrund oder Ruckler beim Laden: Fenster verwerfen
};
/* Zustände, in denen gemessen wird: Lobby (Menü mit 3D-Bühne) und Spiel; nicht beim Laden, in der Pause, Garage oder im Endbildschirm */
export const AUTO_STATES=['menu','countdown','play','goal'];

/* Automatik als kleine Zustandsmaschine.
   opts: isTouch(), isEnabled(), getLevel(), downgrade(neueStufe). frame(dtMs, aktiv) liefert die neue Stufe, wenn heruntergestellt wurde, sonst null.
   Es geht nur nach unten (eine Stufe je Entscheidung), und jede Stufe höchstens einmal pro Sitzung (kein Hin und Her, auch wenn der Spieler wieder hochstellt). */
export function makeAutoQuality(opts,cfg=AUTO){
  const done=new Set();let t=0,frames=0,warm=cfg.warmupMs;
  return{
    done,
    reset(){t=0;frames=0;warm=cfg.warmupMs;},
    frame(dt,active){
      if(!(dt>0)||dt>cfg.maxDtMs){t=0;frames=0;warm=cfg.warmupMs;return null;}
      if(!active){t=0;frames=0;return null;}
      if(warm>0){warm-=dt;return null;}
      t+=dt;frames++;
      if(t<cfg.windowMs)return null;
      const fps=frames*1000/t;t=0;frames=0;
      if(!opts.isEnabled()||!opts.isTouch()||fps>=cfg.minFps)return null;
      const lv=opts.getLevel(),i=LEVELS.indexOf(lv);
      if(i<=0||done.has(lv))return null;
      done.add(lv);const to=LEVELS[i-1];
      opts.downgrade(to);warm=cfg.warmupMs;return to;
    },
  };
}

/* ---------- Laufzeit ---------- */
let showFps=false,autoOn=true,touchDev=null,raf=0,last=0,avg=16.7,shown=0,meter=null;
let downgradeFn=null,notifyFn=null;
const isTouch=()=>touchDev===null?(touchDev=detectTouch()):touchDev;
export function setTouchDevice(v){touchDev=v===null?null:!!v;ensureLoop();} // für Tests
/* settings.js trägt hier ein, wie die Stufe gesetzt wird (setSetting('quality',…)), damit perf.js settings.js nicht importieren muss */
export const onDowngrade=fn=>{downgradeFn=fn;};
export const setNotifier=fn=>{notifyFn=fn;};
const auto=makeAutoQuality({
  isTouch,isEnabled:()=>autoOn,getLevel:getQuality,
  downgrade:l=>{if(downgradeFn)downgradeFn(l);notify('Grafik auf '+({niedrig:'Niedrig',mittel:'Mittel',hoch:'Hoch'}[l]||l)+' gestellt, damit es flüssig läuft');},
});
export const autoQuality=auto;

/* Hinweis: toast aus ui.js (erst bei Bedarf geladen, damit perf.js ohne DOM testbar bleibt), sonst ein kleines eigenes Element */
function notify(text){
  if(notifyFn){notifyFn(text);return;}
  import('./ui.js').then(m=>{if(document.getElementById('toast'))m.toast(text);else ownNote(text);}).catch(()=>ownNote(text));
}
function ownNote(text){
  try{
    const e=document.createElement('div');e.id='perfNote';e.textContent=text;
    e.style.cssText='position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:70;pointer-events:none;padding:8px 14px;border-radius:10px;background:rgba(8,14,34,.9);color:#fff;font:700 14px "Exo 2",system-ui,sans-serif';
    document.body.appendChild(e);setTimeout(()=>e.remove(),3500);
  }catch(x){}
}

/* Anzeige-Element: Aussehen steht in css/style.css (#fpsMeter, pointer-events:none). Fehlt der body noch (sehr früher Aufruf), wird später neu versucht. */
function meterEl(){
  if(meter||typeof document==='undefined'||!document.body)return meter;
  try{
    meter=document.createElement('div');meter.id='fpsMeter';meter.setAttribute('aria-hidden','true');
    meter.style.display='none';
    document.body.appendChild(meter);
  }catch(e){meter=null;}
  return meter;
}
const want=()=>showFps||(autoOn&&isTouch());
function tick(now){
  raf=0;
  if(!want())return; // nichts zu tun: Schleife endet, ensureLoop startet sie bei Bedarf neu
  raf=requestAnimationFrame(tick);
  const dt=last?now-last:0;last=now;
  if(dt>0&&dt<=AUTO.maxDtMs)avg+=(dt-avg)*.06; // gleitender Mittelwert der Frame-Zeit
  auto.frame(dt,AUTO_STATES.includes(G.state));
  if(showFps&&now-shown>500){
    shown=now;const m=meterEl();
    if(m){const f=1000/avg;m.textContent=Math.round(f)+' FPS';m.classList.toggle('low',f<45);if(m.style.display!=='block')m.style.display='block';}
  }
}
function ensureLoop(){
  if(typeof requestAnimationFrame!=='function')return;
  if(want()&&!raf){last=0;raf=requestAnimationFrame(tick);}
}
export function setFpsVisible(v){
  showFps=!!v;
  const m=showFps?meterEl():meter;if(m)m.style.display=showFps?'block':'none';
  ensureLoop();
}
export function setAutoQuality(v){autoOn=!!v;if(autoOn)auto.reset();ensureLoop();}
/* Aktueller Mittelwert (FPS), 0 vor der ersten Messung */
export const currentFps=()=>avg>0?1000/avg:0;
export function startPerf(){ensureLoop();}
