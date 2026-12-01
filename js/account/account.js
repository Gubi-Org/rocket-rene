/* ---------- Konto: Ablauf (Registrieren, Anmelden, Abmelden, Fortschritt abgleichen und speichern) ----------
   Ohne DOM und ohne feste Abhängigkeiten (alles kommt über `deps`), damit es mit Attrappen getestet werden kann; die echte Verdrahtung steht in js/account/index.js.
   Zustand status: 'local' (kein Konto), 'syncing' (gleicht gerade ab), 'in' (angemeldet, Cloud aktuell), 'offline' (Server nicht erreichbar; angemeldet oder Sitzung noch nicht prüfbar).
   Ablauf nach Anmeldung: Cloud-Fortschritt laden -> mit dem lokalen Stand zusammenführen -> lokal speichern -> in die Cloud schreiben.
   Zusammenführen heißt wie beim Spielstand-Code (js/spielstand.js applySaved, Regeln in js/progressmerge.js): Zähler = höherer Wert,
   Auswahl/Einstellungen = zuletzt geänderter Stand, Geräte-Einstellungen (Grafik) bleiben lokal.
   Danach wird bei jeder Änderung gedrosselt (höchstens alle 10 s) gespeichert; beim Spielende, Abmelden und Seitenwechsel sofort (flush).
   Konto-Wechsel: UID_KEY merkt, welchem Konto (user id) der lokale Fortschritt gehört. Meldet sich ein ANDERES Konto an, wird der lokale Stand
   zuerst zurückgesetzt (deps.resetLocal), das Konto startet also mit seinem Cloud-Stand bzw. leer – nichts wandert von einem Konto ins andere.
   Lokaler Stand ohne Besitzer (Spielen ohne Konto) wird beim ersten Anmelden ins Konto zusammengeführt. */
import {sanitizeData,dataFromLocal,sameData} from '../progressmerge.js';
import {applySaved} from '../spielstand.js';
import {statsRow,createThrottle} from './sync.js';
import {toAccountError,accountError,MSG} from './names.js';

export const UID_KEY='rocketRene.account.uid';

export function createAccount(deps){
  const {auth,prog,saveProg,onProgSave,settings,resetLocal=()=>{},store,now=()=>Date.now(),wait=10000,setTimer,clearTimer}=deps;
  const state={status:'local',name:'',msg:'',signedIn:false};
  const subs=[];
  let synced=false,applying=false,syncing=null,deleting=false;
  const emit=()=>{for(const fn of subs.slice()){try{fn({...state});}catch(e){}}};
  const set=(status,msg='')=>{state.status=status;state.msg=msg;state.signedIn=!!auth.user();state.name=state.signedIn?auth.name():'';emit();};
  const kget=k=>{try{return store?store.getItem(k):null;}catch(e){return null;}};
  const kset=(k,v)=>{try{if(store)store.setItem(k,v);}catch(e){}};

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
        applying=true;
        try{
          if(switched)resetLocal();
          applySaved(prog,cloud,{okMap,settings:settings.values(),setSetting:(k,v)=>settings.set(k,v),now:now()});
          saveProg();
        }finally{applying=false;}
        kset(UID_KEY,u.id);
        const after=localData();
        if(!raw||!sameData(after,cloud))await auth.saveProgress(after,statsRow(after));
        synced=true;set('in');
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
    async init(){
      let u=null;
      try{u=await auth.restore();}
      catch(e){if(toAccountError(e).code==='offline')set('offline',MSG.offline);return state.status;}
      if(u){set('syncing');await syncNow();}
      return state.status;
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
    /* Abmelden: vorher noch einmal speichern (höchstens 3 s warten, Fehler egal); der lokale Fortschritt bleibt auf dem Gerät */
    async logout(){
      if(auth.user()&&synced){
        let tm;
        try{await Promise.race([save(),new Promise(r=>{tm=setTimeout(r,3000);})]);}catch(e){}
        clearTimeout(tm);
      }
      throttle.cancel();
      await auth.signOut();
      synced=false;set('local');
    },
    async changePassword(oldPw,newPw,captchaToken){return auth.changePassword(oldPw,newPw,captchaToken);},
    /* Konto löschen (Passwort + Bestätigung nötig). Danach: keine Cloud-Speicherung mehr, Besitzer-Markierung weg,
       lokaler Fortschritt bleibt als Fortschritt ohne Konto erhalten. */
    async deleteAccount(password,confirmed,captchaToken){
      if(confirmed!==true)throw accountError('confirm');
      deleting=true;throttle.cancel();
      try{await auth.deleteAccount(password,confirmed,captchaToken);}
      catch(e){deleting=false;throw e;}
      try{if(store)store.removeItem(UID_KEY);}catch(e){}
      throttle.cancel();synced=false;deleting=false;set('local');
      return true;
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
