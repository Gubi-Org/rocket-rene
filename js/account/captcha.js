/* ---------- Konto: Cloudflare Turnstile (CAPTCHA) ----------
   Turnstile lässt sich nicht selbst hosten; das Skript kommt von challenges.cloudflare.com (einziger zusätzlicher Fremdhost, nur hier).
   Es wird NICHT beim Start und nicht beim Öffnen des Konto-Dialogs geladen, sondern erst, wenn ein Formular wirklich benutzt wird
   (ensureLoaded/mount werden von js/account/ui.js beim ersten Fokus bzw. beim Öffnen von "Passwort ändern"/"Konto löschen" gerufen).
   Gespeicherte Anmeldung (restore, Token-Refresh, Speichern) braucht keinen Token und lädt nichts.
   Ein Token gilt nur einmal (und rund 300 s): nach jedem Versuch ruft die Oberfläche reset() am Widget.
   Ohne DOM testbar: Lader (load) und Zeitgeber sind austauschbar. */
import {TURNSTILE_SITE_KEY,TURNSTILE_SRC} from '../config/captcha.js';
import {accountError} from './names.js';
import {withTimeout} from './auth.js';

export const LOAD_TIMEOUT_MS=15000;
const CALLBACK='rrTurnstileReady';

/* Standard-Lader: Skript genau einmal einfügen; liefert das turnstile-Objekt oder wirft (Adblocker, offline) */
export function scriptLoader({win=globalThis.window,doc=globalThis.document,src=TURNSTILE_SRC,cb=CALLBACK}={}){
  /* pending: ein schon eingefügtes Skript, das noch lädt. Läuft das Zeitlimit in ensureLoaded ab, wird beim nächsten Versuch
     dasselbe Skript weiter abgewartet statt ein zweites einzufügen (Cloudflare warnt sonst vor mehrfachem Laden) */
  let pending=null;
  return()=>{
    if(win&&win.turnstile)return Promise.resolve(win.turnstile);
    if(pending)return pending;
    return pending=new Promise((res,rej)=>{
    if(!win||!doc)return rej(new Error('no-dom'));
    const s=doc.createElement('script');
    const fail=e=>{pending=null;try{delete win[cb];}catch(x){win[cb]=undefined;}try{if(s.remove)s.remove();}catch(x){}rej(e||new Error('captcha-script'));};
    win[cb]=()=>{try{delete win[cb];}catch(x){win[cb]=undefined;}win.turnstile?res(win.turnstile):fail(new Error('captcha-api'));};
    s.src=src+'?render=explicit&onload='+cb;s.async=true;s.defer=true;
    s.onerror=()=>fail(new Error('captcha-script'));
    (doc.head||doc.documentElement).appendChild(s);
    });
  };
}

/* createCaptcha: load liefert das turnstile-Objekt ({render,reset,remove}); in Tests eine Attrappe */
export function createCaptcha({load,siteKey=TURNSTILE_SITE_KEY,timeout=LOAD_TIMEOUT_MS,setT,clearT}={}){
  const loader=load||scriptLoader();
  let api=null,loading=null;
  const widgets=new Map(); /* Container -> Widget */
  /* Skript einmal laden; Zeitlimit; bei Fehler AccountError 'captchaload' und beim nächsten Aufruf neuer Versuch */
  function ensureLoaded(){
    if(api)return Promise.resolve(api);
    if(!loading){
      loading=withTimeout(Promise.resolve().then(loader),timeout,setT,clearT).then(a=>{
        if(!a||typeof a.render!=='function')throw new Error('captcha-api');
        api=a;return a;
      }).catch(()=>{loading=null;throw accountError('captchaload');});
    }
    return loading;
  }
  /* Widget in container einsetzen (pro Container nur eines). onChange(art) mit 'token' | 'expired' | 'error'.
     Gibt das Widget zurück: {getToken(), ready(), reset(), remove()} */
  async function mount(container,onChange=()=>{}){
    if(widgets.has(container))return widgets.get(container);
    const a=await ensureLoaded();
    if(widgets.has(container))return widgets.get(container);
    let token='',id=null;
    const note=k=>{try{onChange(k);}catch(e){}};
    const w={
      getToken:()=>token,
      ready:()=>!!token,
      reset(){token='';try{if(id!=null)a.reset(id);}catch(e){}note('reset');},
      remove(){token='';try{if(id!=null)a.remove(id);}catch(e){}widgets.delete(container);}
    };
    try{
      id=a.render(container,{
        sitekey:siteKey,theme:'dark',language:'de',size:'flexible',
        callback:t=>{token=String(t||'');note(token?'token':'error');},
        'expired-callback':()=>{token='';note('expired');},
        'error-callback':()=>{token='';note('error');}
      });
    }catch(e){throw accountError('captchaload');}
    widgets.set(container,w);
    return w;
  }
  return{ensureLoaded,mount,isLoaded:()=>!!api,widgets:()=>widgets.size};
}

/* Gemeinsame Instanz für das Spiel */
export const captcha=createCaptcha();
