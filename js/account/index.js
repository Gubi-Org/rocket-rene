/* ---------- Konto: Verdrahtung mit dem Spiel (der einzige Ort, der auth, Fortschritt und Einstellungen zusammensteckt) ----------
   initAccount() beim Start rufen: stellt eine gespeicherte Sitzung wieder her und verbindet Seitenwechsel/Spielende mit dem Speichern.
   Ohne gespeicherte Anmeldung (Schlüssel sb-<ref>-auth-token fehlt) passiert nichts: keine Supabase-Bibliothek, kein Netzaufruf.
   Erst wenn im Konto-Dialog wirklich Registrieren/Anmelden abgeschickt wird, wird geladen und kontaktiert. */
import {prog,saveProg,onProgSave} from '../progress.js';
import {SCHEMA,SETTINGS,setSetting} from '../settings.js';
import {DEVICE_SETTINGS} from '../progressmerge.js';
import {on} from '../events.js';
import {createAuth} from './auth.js';
import {createAccount} from './account.js';

const lsStore=()=>{try{return globalThis.localStorage||null;}catch(e){return null;}};

/* Lokalen Fortschritt auf "leer" setzen (Konto-Wechsel auf demselben Gerät): Zähler 0, Standard-Auto/-Fahrer, Standard-Einstellungen
   (Geräte-Einstellungen wie Grafik bleiben). Wird nur innerhalb eines Abgleichs gerufen. */
export function resetLocalProgress(){
  for(const k of ['goals','wins','touches','demos','proWins','matches','onlineMatches','seconds','selT','setT'])prog[k]=0;
  prog.skin='standard';prog.driver='rene';
  for(const k in SCHEMA)if(!DEVICE_SETTINGS.includes(k))setSetting(k,SCHEMA[k].def);
  prog.setT=0; /* setSetting hat den Zeitstempel auf "jetzt" gesetzt */
  saveProg();
}

export const auth=createAuth();
export const account=createAccount({
  auth,prog,saveProg,onProgSave,
  settings:{
    values:()=>({...SETTINGS}),
    okMap:()=>{const m={};for(const k in SCHEMA)m[k]=SCHEMA[k].ok;return m;},
    set:(k,v)=>setSetting(k,v)
  },
  resetLocal:resetLocalProgress,
  store:lsStore()
});

let started=false;
export function initAccount(){
  if(started)return;started=true;
  /* Sitzung erst nach dem Start prüfen, damit das Spiel nicht darauf wartet. Ohne gespeicherte Sitzung kehrt init() sofort zurück. */
  setTimeout(()=>{account.init().catch(()=>{});},1200);
  on('matchEnd',()=>{account.flush();});
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')account.flush();});
  if(typeof addEventListener==='function'){
    addEventListener('pagehide',()=>{account.flush();});
    /* Verbindung wieder da: ausstehende Speicherung bzw. Anmeldung nachholen */
    addEventListener('online',()=>{if(account.state().status==='offline')account.retry().catch(()=>{});});
  }
}
