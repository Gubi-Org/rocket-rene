/* Besucherzähler: lädt das selbst gehostete GoatCounter-Skript (vendor/goatcounter/count.js) nur auf der echten Domain (STATS_HOST) und meldet ein paar feste Ereignisse.
   Ohne Skript (Werbeblocker, Schulnetz, anderer Host) passiert nichts, das Spiel läuft normal weiter.
   Es werden nie Namen, Raumcodes, Peer-IDs oder andere Daten gesendet, nur die festen Ereignisnamen unten. */
import {GOATCOUNTER_CODE,STATS_HOST} from './config/stats.js';
import {GAME_VERSION} from './config/version.js';

export const EVT={
  OFFLINE:'spielstart-offline',
  ROOM_CREATED:'online-raum-erstellt',
  ROOM_JOINED:'online-raum-beigetreten',
  MATCH_END:'spiel-beendet'
};
const NAMES=new Set(Object.values(EVT));

const onHost=()=>{try{return globalThis.location&&globalThis.location.hostname===STATS_HOST;}catch(e){return false;}};

/* Beim Start einmal aufrufen; der Seitenaufruf wird dann von GoatCounter selbst gezählt */
export function initStats(){
  try{
    if(!onHost()||!globalThis.document||!document.body)return;
    const s=document.createElement('script');
    s.async=true;
    s.dataset.goatcounter='https://'+GOATCOUNTER_CODE+'.goatcounter.com/count';
    s.src='vendor/goatcounter/count.js?v='+GAME_VERSION; /* selbst gehostet (ISC), relativ zur Seite */
    s.onerror=()=>{}; /* blockiert (Werbeblocker, Schulnetz): Spiel läuft normal weiter */
    document.body.appendChild(s);
  }catch(e){}
}

/* Ereignis melden (nur feste Namen aus EVT); wirft nie und wartet nie */
export function countEvent(name){
  try{
    if(!NAMES.has(name)||!onHost())return;
    const gc=globalThis.window&&window.goatcounter;
    if(!gc||typeof gc.count!=='function')return;
    gc.count({path:name,title:name,event:true});
  }catch(e){}
}
