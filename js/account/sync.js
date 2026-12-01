/* ---------- Konto: Zeile für die Statistik und gedrosseltes Speichern (reine Logik, ohne DOM und ohne Netz) ----------
   Das Zusammenführen selbst (Zähler max, Auswahl/Einstellungen nach Zeitstempel, Geräte-Einstellungen bleiben lokal)
   macht js/progressmerge.js; derselbe Weg wie beim Spielstand-Code (js/spielstand.js applySaved). Hier liegt nur, was das Konto zusätzlich braucht. */

/* Zeile für die Tabelle stats (games/wins/goals/seconds_played) */
export const STATS_MAX={games:10000000,wins:10000000,goals:10000000,seconds_played:2000000000}; /* gleiche Obergrenzen wie die Constraints in schema.sql */
const lim=(v,max)=>{const n=Math.floor(Number(v));return Number.isFinite(n)?Math.min(max,Math.max(0,n)):0;};
export function statsRow(data){
  const c=data.counters;
  return{games:lim(c.matches,STATS_MAX.games),wins:lim(c.wins,STATS_MAX.wins),goals:lim(c.goals,STATS_MAX.goals),seconds_played:lim(data.seconds,STATS_MAX.seconds_played)};
}

/* ---------- Drosselung ----------
   Höchstens ein Speichern alle `wait` ms. schedule() merkt eine Änderung vor: ist die letzte Ausführung lange genug her, läuft fn sofort
   (nächster Tick), sonst zum frühestmöglichen Zeitpunkt. flush() führt eine vorgemerkte Änderung sofort aus (Spielende, Seite verlassen).
   Zeit und Timer sind einsetzbar (Tests mit falscher Uhr). fn darf ein Promise liefern; währenddessen startet kein zweiter Lauf. */
export function createThrottle(fn,{wait=10000,now=()=>Date.now(),setTimer=(f,ms)=>setTimeout(f,ms),clearTimer=t=>clearTimeout(t)}={}){
  let dirty=false,timer=null,last=-Infinity,running=false;
  const run=async()=>{
    timer=null;
    if(!dirty)return;
    if(running){timer=setTimer(run,250);return;}
    dirty=false;last=now();running=true;
    try{await fn();}catch(e){dirty=true;}
    finally{running=false;}
  };
  return{
    schedule(){
      dirty=true;
      if(timer!==null)return;
      const delay=Math.max(0,last+wait-now());
      timer=setTimer(run,delay);
    },
    flush(){if(timer!==null){clearTimer(timer);timer=null;}return run();},
    cancel(){if(timer!==null){clearTimer(timer);timer=null;}dirty=false;},
    pending:()=>dirty
  };
}
