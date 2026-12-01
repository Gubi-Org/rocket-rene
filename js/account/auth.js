/* ---------- Konto: Verbindung zu Supabase (Auth + Datenbank) ----------
   Die Bibliothek (vendor/supabase/supabase.mjs, ~220 KB) wird erst geladen, wenn sie gebraucht wird (Anmelden, Registrieren oder
   gespeicherte Sitzung). Das Spiel startet und läuft also ohne Supabase; ist der Dienst blockiert oder nicht erreichbar, bleibt es bei Fehlern
   mit deutscher Meldung. Alle Netzaufrufe haben ein Zeitlimit. Das Passwort wird nur an Supabase gesendet, nie gespeichert oder geloggt. */
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_PROJECT_REF} from '../config/supabase.js';
import {GAME_VERSION} from '../config/version.js';
import {nameError,passwordError,pseudoMail,displayName,toAccountError,accountError,MSG} from './names.js';

export const TIMEOUT_MS=8000;
/* Schlüssel, unter dem supabase-js die Sitzung in localStorage ablegt; es gibt sie nur, wenn schon einmal angemeldet wurde */
export const SESSION_KEY='sb-'+SUPABASE_PROJECT_REF+'-auth-token';

/* Standard-Lader: dynamischer Import, relativ zu dieser Datei; ?v= gegen alten Browser-Cache */
const defaultLoad=()=>import('../../vendor/supabase/supabase.mjs?v='+GAME_VERSION);

export function timeoutError(){const e=new Error('timeout');e.name='TimeoutError';return e;}
/* Promise mit Zeitlimit */
export function withTimeout(p,ms=TIMEOUT_MS,setT=setTimeout,clearT=clearTimeout){
  return new Promise((res,rej)=>{
    const t=setT(()=>rej(timeoutError()),ms);
    Promise.resolve(p).then(v=>{clearT(t);res(v);},e=>{clearT(t);rej(e);});
  });
}
/* fetch mit Zeitlimit (AbortController), für supabase-js als global.fetch */
export function timedFetch(ms=TIMEOUT_MS){
  return (url,opts={})=>{
    const f=globalThis.fetch;
    if(typeof f!=='function')return Promise.reject(timeoutError());
    const ac=typeof AbortController==='function'?new AbortController():null;
    const t=setTimeout(()=>{if(ac)ac.abort();},ms);
    const o=ac?{...opts,signal:opts.signal?opts.signal:ac.signal}:opts;
    return f(url,o).finally(()=>clearTimeout(t));
  };
}
const isOffline=()=>{try{return typeof navigator!=='undefined'&&navigator.onLine===false;}catch(e){return false;}};
export const hasStoredSession=(storage)=>{try{const s=storage||globalThis.localStorage;return !!(s&&s.getItem(SESSION_KEY));}catch(e){return false;}};

/* createAuth: Zustand und Aufrufe des Kontos. load = Funktion, die das Bibliotheks-Modul liefert (in Tests ersetzbar). */
export function createAuth({load=defaultLoad,timeout=TIMEOUT_MS,storage}={}){
  let mod=null,client=null,user=null,loading=null;
  const subs=[];
  const emit=()=>{for(const fn of subs.slice()){try{fn(user);}catch(e){}}};
  const setUser=u=>{const had=user&&user.id,now=u&&u.id;user=u||null;if(had!==now||(u&&!had))emit();};

  async function getClient(){
    if(client)return client;
    if(isOffline())throw accountError('offline');
    if(!loading){
      loading=withTimeout(load(),Math.max(timeout,15000)).then(m=>{
        mod=m;
        client=m.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
          auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},
          global:{fetch:timedFetch(timeout)}
        });
        client.auth.onAuthStateChange((ev,session)=>{
          if(ev==='SIGNED_OUT')setUser(null);
          else if(session&&session.user&&(ev==='TOKEN_REFRESHED'||ev==='USER_UPDATED'))user=session.user;
        });
        return client;
      }).catch(e=>{loading=null;throw toAccountError(e);});
    }
    return loading;
  }
  /* Ergebnis eines Supabase-Aufrufs prüfen: {data,error} -> data oder AccountError */
  const unwrap=r=>{if(r&&r.error)throw toAccountError(r.error);return r?r.data:null;};
  /* Ohne Turnstile-Token wird nichts an Supabase gesendet (auch nicht die Bibliothek geladen). Token gelten nur einmal. */
  const needToken=t=>{if(typeof t!=='string'||!t.trim())throw accountError('captchawait');};
  const guard=async fn=>{try{return await fn();}catch(e){throw toAccountError(e);}};

  return{
    user:()=>user,
    name:()=>displayName(user),
    onChange(fn){subs.push(fn);return()=>{const i=subs.indexOf(fn);if(i>=0)subs.splice(i,1);};},
    isLoaded:()=>!!client,
    hasSession:()=>hasStoredSession(storage),
    clearSession(){try{const s=storage||globalThis.localStorage;if(s)s.removeItem(SESSION_KEY);}catch(e){}},
    /* Gespeicherte Sitzung wiederherstellen. Ohne gespeicherte Sitzung passiert NICHTS (keine Bibliothek, kein Netz) und es kommt null zurück.
       Mit gespeicherter Sitzung: Nutzer, oder null, wenn die Sitzung ungültig ist; bei Netzfehler wirft es einen AccountError (code 'offline'). */
    async restore(){
      if(!hasStoredSession(storage))return null;
      return guard(async()=>{
        const c=await getClient();
        const r=await withTimeout(c.auth.getSession(),timeout);
        if(r&&r.error)throw r.error;
        const s=r&&r.data&&r.data.session;
        setUser(s&&s.user||null);
        return user;
      });
    },
    /* extra = weitere Metadaten für das Konto (z. B. Datenschutz-Bestätigung); der Name in den Metadaten kommt immer aus `name`.
       captchaToken = Turnstile-Token (nötig bei signUp, signIn, verifyPassword, changePassword, deleteAccount; Wiederherstellen, Token-Refresh und updateUser brauchen keins) */
    async signUp(name,password,extra={},captchaToken){
      const ne=nameError(name);if(ne)throw accountError('name',ne);
      const pe=passwordError(password);if(pe)throw accountError('weak',pe);
      /* Ohne Bestätigung der Datenschutzhinweise wird weder geladen noch etwas gesendet (die Datenbank prüft es zusätzlich) */
      if(!extra||extra.privacy_ack!==true)throw accountError('privacy');
      needToken(captchaToken);
      return guard(async()=>{
        const c=await getClient();
        /* erst prüfen, ob der Name frei ist (Datenbankfunktion username_available; prüft Groß/Klein-unabhängig) */
        const av=unwrap(await withTimeout(c.rpc('username_available',{name}),timeout));
        if(av===false)throw accountError('taken');
        const r=await withTimeout(c.auth.signUp({email:pseudoMail(name),password,options:{data:{...(extra&&typeof extra==='object'?extra:{}),username:name},captchaToken}}),timeout);
        const d=unwrap(r);
        if(!d||!d.session||!d.user)throw accountError('other'); /* ohne Sitzung (z. B. Bestätigung nötig) kein Konto nutzbar */
        setUser(d.user);return d.user;
      });
    },
    async signIn(name,password,captchaToken){
      const ne=nameError(name);if(ne)throw accountError('name',ne);
      if(!password)throw accountError('login');
      needToken(captchaToken);
      return guard(async()=>{
        const c=await getClient();
        const d=unwrap(await withTimeout(c.auth.signInWithPassword({email:pseudoMail(name),password,options:{captchaToken}}),timeout));
        if(!d||!d.user)throw accountError('login');
        setUser(d.user);return d.user;
      });
    },
    /* Passwort des angemeldeten Kontos prüfen (Anmeldung mit der Pseudo-Mail); falsch -> AccountError 'login' mit dem Text wrongText */
    async verifyPassword(password,wrongText,captchaToken){
      const u=user;if(!u)throw accountError('login');
      const nm=displayName(u);if(!nm)throw accountError('other');
      if(!password)throw accountError('login',wrongText);
      needToken(captchaToken);
      return guard(async()=>{
        const c=await getClient();
        const r=await withTimeout(c.auth.signInWithPassword({email:pseudoMail(nm),password,options:{captchaToken}}),timeout);
        if(r&&r.error){const e=toAccountError(r.error);if(e.code==='login')throw accountError('login',wrongText);throw e;}
        return true;
      });
    },
    /* Passwort ändern: neues Passwort prüfen (ohne Netz), altes prüfen, dann updateUser */
    async changePassword(oldPw,newPw,captchaToken){
      const pe=passwordError(newPw);if(pe)throw accountError('weak',pe);
      if(newPw===oldPw)throw accountError('same');
      await this.verifyPassword(oldPw,MSG.oldpw,captchaToken);
      return guard(async()=>{
        const c=await getClient();
        unwrap(await withTimeout(c.auth.updateUser({password:newPw}),timeout));
        return true;
      });
    },
    /* Konto löschen: nur mit confirmed===true und richtigem Passwort; danach lokal abgemeldet (Sitzungsschlüssel weg) */
    async deleteAccount(password,confirmed,captchaToken){
      if(confirmed!==true)throw accountError('confirm');
      await this.verifyPassword(password,MSG.delpw,captchaToken);
      await guard(async()=>{
        const c=await getClient();
        unwrap(await withTimeout(c.rpc('delete_own_account'),timeout));
      });
      const c=client;setUser(null);
      try{const s=storage||globalThis.localStorage;if(s)s.removeItem(SESSION_KEY);}catch(e){}
      if(c){try{await withTimeout(c.auth.signOut({scope:'local'}),timeout);}catch(e){}}
      try{const s=storage||globalThis.localStorage;if(s)s.removeItem(SESSION_KEY);}catch(e){}
      return true;
    },
    async signOut(){
      const c=client;setUser(null);
      if(!c)return;
      try{await withTimeout(c.auth.signOut({scope:'local'}),timeout);}catch(e){}
    },
    /* Datenbank: Zeile aus progress laden bzw. progress+stats schreiben (nur eigene Zeilen, regelt die Datenbank per RLS) */
    async loadProgress(){
      return guard(async()=>{
        const c=await getClient();if(!user)throw accountError('login');
        const r=await withTimeout(c.from('progress').select('data').eq('user_id',user.id).maybeSingle(),timeout);
        const d=unwrap(r);return d?d.data:null;
      });
    },
    async saveProgress(data,stats){
      return guard(async()=>{
        const c=await getClient();if(!user)throw accountError('login');
        /* Nur die Spalten schreiben, die die Datenbank per GRANT erlaubt; updated_at setzt der Trigger set_updated_at */
        const st=stats||{};
        const row={games:st.games,wins:st.wins,goals:st.goals,seconds_played:st.seconds_played};
        unwrap(await withTimeout(c.from('progress').update({data}).eq('user_id',user.id),timeout));
        unwrap(await withTimeout(c.from('stats').update(row).eq('user_id',user.id),timeout));
      });
    },
    MSG
  };
}
