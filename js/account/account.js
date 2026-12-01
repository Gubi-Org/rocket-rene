/* ---------- Konto: Ablauf (Registrieren, Anmelden, Abmelden, Fortschritt abgleichen und speichern) ----------
   Ohne DOM und ohne feste Abhängigkeiten (alles kommt über `deps`), damit es mit Attrappen getestet werden kann; die echte Verdrahtung steht in js/account/index.js.
   Zustand status: 'local' (kein Konto), 'syncing' (gleicht gerade ab), 'in' (angemeldet, Cloud aktuell), 'offline' (Server nicht erreichbar; angemeldet oder Sitzung noch nicht prüfbar).
   Ablauf nach Anmeldung: Cloud-Fortschritt laden -> mit dem lokalen Stand zusammenführen -> lokal speichern -> in die Cloud schreiben.
   Zusammenführen heißt wie beim Spielstand-Code (js/spielstand.js applySaved, Regeln in js/progressmerge.js): Zähler = höherer Wert,
   Auswahl/Einstellungen = zuletzt geänderter Stand, Geräte-Einstellungen (Grafik) bleiben lokal.
   Danach wird bei jeder Änderung gedrosselt (höchstens alle 10 s) gespeichert; beim Spielende, Abmelden und Seitenwechsel sofort (flush).
   Konto-Wechsel: UID_KEY merkt, welchem Konto (user id) der lokale Fortschritt gehört. Meldet sich ein ANDERES Konto an, wird der lokale Stand
   zuerst zurückgesetzt (deps.resetLocal), das Konto startet also mit seinem Cloud-Stand bzw. leer – nichts wandert von einem Konto ins andere.
   Fortschritt ist fest ans Konto gebunden:
   - Abmelden speichert in die Cloud und setzt dann den lokalen Fortschritt zurück (deps.resetLocal, Einstellungen bleiben), die Besitzer-Markierung fällt weg.
     Scheitert das Speichern, fragt deps.confirmLoseProgress; ohne Zustimmung wird nichts zurückgesetzt und man bleibt angemeldet. Konto löschen setzt ebenfalls zurück.
   - Fremden Fortschritt (Spielstand-Code, Link, Fortschritt ohne Konto beim Anmelden) kann ein Konto genau EINMAL übernehmen. Die Markierung codeUsedAt steht
     im Fortschritt in der Cloud (gilt auf allen Geräten, der Server hält sie fest). importCode() und der Abgleich beim Anmelden prüfen das selbst, nicht erst die Oberfläche.
   - Fortschritt ohne Besitzer beim Anmelden: nicht leer + Übernahme frei -> deps.confirmAdopt (ja = zusammenführen und Übernahme verbrauchen, nein = zurücksetzen);
     nicht leer + schon verbraucht -> zurücksetzen und deps.notifyUsed; leer -> nichts fragen, nichts verbrauchen. Gleiche uid = still zusammenführen (keine Übernahme). */
import {sanitizeData,dataFromLocal,sameData,hasProgress} from '../progressmerge.js';
import {applySaved} from '../spielstand.js';
import {statsRow,createThrottle} from './sync.js';
import {toAccountError,accountError,MSG} from './names.js';

export const UID_KEY='rocketRene.account.uid';

export function createAccount(deps){
  const {auth,prog,saveProg,onProgSave,settings,resetLocal=()=>{},confirmAdopt=async()=>false,confirmLoseProgress=async()=>false,notifyUsed=()=>{},store,now=()=>Date.now(),wait=10000,setTimer,clearTimer}=deps;
  const state={status:'local',name:'',msg:'',signedIn:false,codeUsed:false};
  const subs=[];
  let synced=false,applying=false,syncing=null,deleting=false,initing=null,restoreNull=false;
  const emit=()=>{for(const fn of subs.slice()){try{fn({...state});}catch(e){}}};
  const set=(status,msg='')=>{state.status=status;state.msg=msg;state.signedIn=!!auth.user();state.codeUsed=state.signedIn&&Number(prog.codeUsedAt)>0;state.name=state.signedIn?auth.name():'';emit();};
  const kget=k=>{try{return store?store.getItem(k):null;}catch(e){return null;}};
  const kset=(k,v)=>{try{if(store)store.setItem(k,v);}catch(e){}};
  const kdel=k=>{try{if(store)store.removeItem(k);}catch(e){}};
  /* Lokalen Fortschritt zurücksetzen (Einstellungen bleiben); ohne Zwischenspeichern in die Cloud */
  const wipeLocal=()=>{applying=true;try{resetLocal({keepSettings:true});}finally{applying=false;}};

  const localData=()=>dataFromLocal(prog,settings.values(),settings.okMap(),now());
  const throttle=createThrottle(()=>save(),{wait,now,setTimer,clearTimer});

  /* Cloud laden, zusammenführen, lokal übernehmen, zurückschreiben. Wirft nie; bei Fehler status 'offline' (synced bleibt false, später neuer Versuch). */
  async function syncNow(){
    if(syncing)return syncing;
    syncing=(async()=>{
      const u=auth.user();if(!u)return false;
      set('syncing');
      try{
        const raw=await auth.loadProgress();
        const okMap=settings.okMap();
        const cloud=sanitizeData(raw,okMap,now());
        const prev=kget(UID_KEY),switched=!!prev&&prev!==u.id;
        /* Fortschritt ohne Besitzer (Spielen ohne Konto): nur einmal pro Konto übernehmbar, und nur, wenn er nicht leer ist */
        let adopt=false,usedNote=false;
        if(!prev){
          const loc=localData();
          if(hasProgress(loc)){
            if(cloud.codeUsedAt>0){usedNote=true;wipeLocal();}
            else{adopt=!!(await confirmAdopt(loc));if(!adopt)wipeLocal();}
          }
        }
        applying=true;
        try{
          if(switched)resetLocal();
          applySaved(prog,cloud,{okMap,settings:settings.values(),setSetting:(k,v)=>settings.set(k,v),now:now()});
          if(adopt&&!(prog.codeUsedAt>0))prog.codeUsedAt=now();
          saveProg();
        }finally{applying=false;}
        kset(UID_KEY,u.id);
        const after=localData();
        if(!raw||!sameData(after,cloud))await auth.saveProgress(after,statsRow(after));
        synced=true;set('in');
        if(usedNote){try{notifyUsed();}catch(e){}}
        return true;
      }catch(e){
        const t=toAccountError(e);
        set('offline',t.code==='offline'?MSG.offline:t.text);
        return false;
      }finally{syncing=null;}
    })();
    return syncing;
  }
  async function save(){
    if(!auth.user()||deleting)return;
    if(!synced){const ok=await syncNow();if(!ok)throw new Error('sync');return;}
    const d=localData();
    try{await auth.saveProgress(d,statsRow(d));if(state.status!=='in')set('in');}
    catch(e){set('offline',MSG.offline);throw e;}
  }

  onProgSave(()=>{if(!applying&&!deleting&&auth.user())throttle.schedule();});

  return{
    state:()=>({...state}),
    onChange(fn){subs.push(fn);return()=>{const i=subs.indexOf(fn);if(i>=0)subs.splice(i,1);};},
    /* Beim Start: gespeicherte Sitzung wiederherstellen und abgleichen. Ohne gespeicherte Sitzung passiert nichts (kein Netz, keine Bibliothek). */
    init(){
      if(initing)return initing;
      initing=(async()=>{
        let u=null;restoreNull=false;
        try{u=await auth.restore();restoreNull=!u;}
        catch(e){if(toAccountError(e).code==='offline')set('offline',MSG.offline);return state.status;}
        if(u){set('syncing');await syncNow();}
        return state.status;
      })().finally(()=>{initing=null;});
      return initing;
    },
    /* extra = weitere Konto-Metadaten (Teil 3: Datenschutz-Bestätigung) */
    async register(name,password,extra,captchaToken){
      const u=await auth.signUp(name,password,extra,captchaToken);
      synced=false;await syncNow();
      return u;
    },
    async login(name,password,captchaToken){
      const u=await auth.signIn(name,password,captchaToken);
      synced=false;await syncNow();
      return u;
    },
    /* Abmelden: vorher noch einmal speichern (höchstens 3 s warten). Gelingt das nicht, fragt confirmLoseProgress; ohne Zustimmung bleibt alles wie es ist (false).
       Danach: abmelden, lokalen Fortschritt zurücksetzen (Einstellungen bleiben), Besitzer-Markierung entfernen. Der Fortschritt bleibt im Konto in der Cloud. */
    async logout(){
      if(auth.user()){
        let tm,ok=true;
        try{ok=await Promise.race([save().then(()=>true),new Promise(r=>{tm=setTimeout(()=>r(false),3000);})]);}catch(e){ok=false;}
        clearTimeout(tm);
        if(!ok&&!(await confirmLoseProgress()))return false;
      }
      throttle.cancel();
      /* erst zurücksetzen und Besitzer löschen, dann abmelden: wird der Tab dazwischen geschlossen, bleibt kein Fenster offen */
      wipeLocal();kdel(UID_KEY);
      await auth.signOut();
      synced=false;
      set('local');
      return true;
    },
    async changePassword(oldPw,newPw,captchaToken){return auth.changePassword(oldPw,newPw,captchaToken);},
    /* Konto löschen (Passwort + Bestätigung nötig). Danach: keine Cloud-Speicherung mehr, Besitzer-Markierung weg,
       lokaler Fortschritt zurückgesetzt (Einstellungen bleiben): ohne Konto bleibt nichts übrig. */
    async deleteAccount(password,confirmed,captchaToken){
      if(confirmed!==true)throw accountError('confirm');
      deleting=true;throttle.cancel();
      try{await auth.deleteAccount(password,confirmed,captchaToken);}
      catch(e){deleting=false;throw e;}
      kdel(UID_KEY);
      throttle.cancel();synced=false;
      try{wipeLocal();}finally{deleting=false;}
      set('local');
      return true;
    },
    /* Fremden Fortschritt übernehmen (Spielstand-Code oder -Link). data = geprüfte Daten (decodeCode), opts = Optionen für applySaved.
       Ohne Konto: wie bisher, nur lokal. Mit Konto genau einmal: die Prüfung steht hier, nicht in der Oberfläche. Ergebnis {ok:true,notes,changed}
       oder {ok:false,reason:'used'|'offline'} ('offline' = Konto noch nicht abgeglichen, die Markierung ist unbekannt). Wirft nie. */
    async importCode(data,opts={}){
      try{if(initing)await initing;else if(!auth.user()&&auth.hasSession&&auth.hasSession())await this.init();}catch(e){}
      if(!auth.user()&&auth.hasSession&&auth.hasSession()){
        /* gespeicherte Sitzung, aber kein Nutzer: offline/Fehler = Markierung unbekannt, nichts übernehmen;
           Sitzung ungültig (restore lieferte null) = wie abgemeldet aufräumen */
        if(!restoreNull)return{ok:false,reason:'offline'};
        throttle.cancel();wipeLocal();auth.clearSession&&auth.clearSession();synced=false;set('local');
      }
      let signedIn=!!auth.user();
      if(signedIn){
        /* Cloud-Stand frisch holen (zweiter Tab/anderes Gerät kann die Übernahme schon verbraucht haben); scheitert das, nichts übernehmen */
        synced=false;
        if(!(await syncNow())||!auth.user())return{ok:false,reason:'offline'};
        if(Number(prog.codeUsedAt)>0)return{ok:false,reason:'used'};
      }else kdel(UID_KEY); /* abgemeldet: kein Besitzer mehr, das nächste Anmelden läuft über "ohne Besitzer" */
      const clean={...data,codeUsedAt:0}; /* ein Code überträgt die Markierung nie */
      const res=applySaved(prog,clean,opts);
      if(signedIn&&hasProgress(clean))prog.codeUsedAt=now();
      saveProg();
      if(signedIn){set(state.status,state.msg);await this.flush();}
      return{ok:true,notes:res.notes,changed:res.changed};
    },
    /* Vorgemerkte Änderung sofort speichern (Spielende, Seite wird verlassen) */
    flush(){return auth.user()?throttle.flush().catch(()=>{}):Promise.resolve();},
    /* Nach einer Änderung sofort planen; der Drossel-Takt bleibt */
    touch(){if(auth.user())throttle.schedule();},
    /* Erneuter Versuch nach Netzfehler (Verbindung wieder da) */
    async retry(){
      if(auth.user())return syncNow();
      const s=await this.init();return s==='in';
    }
  };
}
