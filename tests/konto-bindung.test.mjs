/* Fortschritt fest ans Konto gebunden: node tests/konto-bindung.test.mjs (ohne Browser, ohne Netz)
   Abmelden/Löschen setzt zurück, Übernahme von fremdem Fortschritt nur einmal pro Konto (Code, Link, Anmelden), Markierung codeUsedAt, SQL-Trigger. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAuth,SESSION_KEY} from '../js/account/auth.js';
import {createAccount,UID_KEY} from '../js/account/account.js';
import {resetLocalProgress} from '../js/account/index.js';
import {prog as realProg} from '../js/progress.js';
import {SETTINGS,SCHEMA,setSetting} from '../js/settings.js';
import {sanitizeData,mergeData,dataFromLocal,emptyData,hasProgress,mergeMark} from '../js/progressmerge.js';
import {codeFromLocal,decodeCode,encodeData,applySaved} from '../js/spielstand.js';
import {PSEUDO_MAIL_DOMAIN} from '../js/config/supabase.js';

const NOW=1.7e12;
const ok={volMaster:v=>typeof v==='number'&&v>=0&&v<=100,ballCam:v=>typeof v==='boolean',quality:v=>['niedrig','mittel','hoch'].includes(v)};
const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);},removeItem:k=>{delete d[k];}};};
const EMPTY={goals:0,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0};

/* ---- Datenformat: codeUsedAt ---- */
{
  assert.equal(emptyData().codeUsedAt,0);
  assert.equal(sanitizeData({codeUsedAt:NOW-5},ok,NOW).codeUsedAt,NOW-5);
  for(const bad of ['x',-3,NaN,null,{},NOW*10])assert.equal(sanitizeData({codeUsedAt:bad},ok,NOW).codeUsedAt,0,String(bad));
  assert.equal(dataFromLocal({codeUsedAt:NOW-1},{},ok,NOW).codeUsedAt,NOW-1);
  const mk=t=>({...emptyData(),codeUsedAt:t});
  assert.equal(mergeData(mk(0),mk(NOW-9)).codeUsedAt,NOW-9,'gesetzt gewinnt (Cloud)');
  assert.equal(mergeData(mk(NOW-9),mk(0)).codeUsedAt,NOW-9,'gesetzt gewinnt (lokal)');
  assert.equal(mergeData(mk(NOW-3),mk(NOW-9)).codeUsedAt,NOW-9,'früherer Zeitpunkt');
  assert.equal(mergeData(mk(0),mk(0)).codeUsedAt,0);
  assert.equal(mergeMark(0,0),0);
  assert.ok(!hasProgress(emptyData())&&!hasProgress({...emptyData(),sel:{skin:'standard',driver:'rene',t:5}}),'Auswahl allein ist kein Fortschritt');
  assert.ok(hasProgress({...emptyData(),seconds:3})&&hasProgress({...emptyData(),counters:{...emptyData().counters,goals:1}}));
}

/* ---- Ein Spielstand-Code überträgt die Markierung nie und setzt sie nie zurück ---- */
{
  const p={goals:9,wins:1,touches:0,demos:0,proWins:0,matches:2,onlineMatches:0,seconds:60,selT:0,setT:0,codeUsedAt:NOW-1,skin:'standard',driver:'rene'};
  const code=codeFromLocal(p,{},{},NOW);
  const r=decodeCode(code,undefined,NOW);assert.ok(r.ok);assert.equal(r.data.codeUsedAt,0,'Code enthält keine Markierung');
  const enc=encodeData({...emptyData(),counters:{...emptyData().counters,goals:4},codeUsedAt:NOW-1});
  assert.equal(decodeCode(enc,undefined,NOW).data.codeUsedAt,0);
  const local={...p,goals:0,codeUsedAt:NOW-7};
  applySaved(local,r.data,{now:NOW});assert.equal(local.codeUsedAt,NOW-7,'Code löscht die Markierung nicht');assert.equal(local.goals,9);
  const l2={...p,codeUsedAt:0};applySaved(l2,{...emptyData(),codeUsedAt:NOW-2},{now:NOW});assert.equal(l2.codeUsedAt,NOW-2,'Cloud-Stand setzt sie');
}

/* ---- Attrappen ---- */
const mkClient=()=>{
  const log=[];const rows={progress:null};
  const user={id:'u1',email:'ben@'+PSEUDO_MAIL_DOMAIN,user_metadata:{username:'Ben'}};
  const state={saveFail:false};
  return{log,rows,state,
    rpc:async(n,a)=>{log.push(['rpc',n,a]);return{data:n==='delete_own_account'?null:true,error:null};},
    auth:{
      signUp:async()=>({data:{user,session:{user}},error:null}),
      signInWithPassword:async()=>({data:{user,session:{user}},error:null}),
      getSession:async()=>({data:{session:{user}},error:null}),
      signOut:async()=>{log.push(['signOut']);return{error:null};},
      onAuthStateChange(){}
    },
    from(tbl){
      const q={filters:[],select(){q.op='select';return q;},update(v){q.op='update';q.v=v;return q;},eq(k,v){q.filters.push([k,v]);return q;},
        async maybeSingle(){log.push(['select',tbl]);return{data:rows.progress,error:null};},
        then(res,rej){log.push([q.op,tbl,q.v]);if(q.op==='update'&&tbl==='progress'&&!state.saveFail)rows.progress={data:q.v.data};return Promise.resolve({data:null,error:state.saveFail?{message:'Failed to fetch'}:null}).then(res,rej);}};
      return q;
    }
  };
};
function setup({cloud=null,prevUid,session=false,adopt=true,lose=false,local={}}={}){
  const c=mkClient();c.rows.progress=cloud?{data:cloud}:null;
  const store=mem();if(prevUid)store.setItem(UID_KEY,prevUid);if(session)store.setItem(SESSION_KEY,'{}');
  const auth=createAuth({load:async()=>({createClient:()=>c}),storage:store});
  const prog={goals:6,wins:2,touches:10,demos:0,proWins:0,matches:5,onlineMatches:1,seconds:200,selT:100,setT:100,codeUsedAt:0,skin:'standard',driver:'rene',...local};
  const subs=[];const cur={volMaster:100,ballCam:false,quality:'mittel'};
  const saveProg=()=>{for(const f of subs)f();};
  const settings={values:()=>({...cur}),okMap:()=>ok,set:(k,v)=>{if(!ok[k](v))return false;cur[k]=v;return true;}};
  const resetLocal=({keepSettings=false}={})=>{for(const k of ['goals','wins','touches','demos','proWins','matches','onlineMatches','seconds','selT','codeUsedAt'])prog[k]=0;prog.skin='standard';prog.driver='rene';if(!keepSettings){prog.setT=0;cur.volMaster=100;cur.ballCam=false;}};
  const asked=[],lostAsked=[],used=[];
  const acc=createAccount({auth,prog,saveProg,onProgSave:f=>subs.push(f),settings,resetLocal,store,now:()=>NOW,
    confirmAdopt:async d=>{asked.push(d);return adopt;},confirmLoseProgress:async()=>{lostAsked.push(1);return lose;},notifyUsed:()=>used.push(1)});
  return{c,store,auth,prog,acc,cur,asked,lostAsked,used,settings};
}
const cloudWith=(goals,extra={})=>({v:1,counters:{goals,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0},seconds:0,sel:null,settings:null,codeUsedAt:0,...extra});
const codeData=goals=>decodeCode(codeFromLocal({...EMPTY,goals,selT:0,setT:0,skin:'standard',driver:'rene'},{},{},NOW),undefined,NOW).data;
const opts=s=>({okMap:ok,settings:s.cur,setSetting:(k,v)=>s.settings.set(k,v),now:NOW});

/* ---- Abmelden setzt zurück ---- */
{
  const s=setup({prevUid:'u1',cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');
  s.prog.goals=20;
  assert.equal(await s.acc.logout(),true);
  const up=s.c.log.filter(l=>l[0]==='update'&&l[1]==='progress').at(-1);
  assert.equal(up[2].data.counters.goals,20,'vor dem Zurücksetzen in die Cloud gespeichert');
  assert.equal(s.c.rows.progress.data.counters.goals,20,'Fortschritt bleibt in der Cloud');
  assert.equal(s.prog.goals,0);assert.equal(s.prog.wins,0);assert.equal(s.prog.seconds,0);assert.equal(s.prog.skin,'standard');assert.equal(s.prog.driver,'rene');
  assert.equal(s.store.getItem(UID_KEY),null,'Besitzer-Markierung entfernt');
  assert.equal(s.acc.state().status,'local');assert.equal(s.acc.state().signedIn,false);assert.equal(s.lostAsked.length,0,'keine Rückfrage, wenn Speichern klappt');
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.prog.goals,20,'Fortschritt kommt beim Anmelden aus der Cloud zurück');assert.equal(s.asked.length,0,'leerer Stand: nichts gefragt');
  assert.equal(s.prog.codeUsedAt,0,'nichts verbraucht');
}
{
  const s=setup({prevUid:'u1',cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');
  s.cur.volMaster=33;s.prog.setT=NOW-5;
  await s.acc.logout();
  assert.equal(s.cur.volMaster,33,'Einstellungen bleiben');assert.equal(s.prog.setT,NOW-5);
}
{
  /* Speichern scheitert: Rückfrage; ohne Bestätigung kein Zurücksetzen und weiter angemeldet */
  const s=setup({prevUid:'u1',cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');
  s.prog.goals=50;s.c.state.saveFail=true;
  assert.equal(await s.acc.logout(),false);
  assert.equal(s.lostAsked.length,1,'Rückfrage gestellt');
  assert.equal(s.prog.goals,50,'nicht zurückgesetzt');assert.ok(s.auth.user(),'weiter angemeldet');assert.equal(s.store.getItem(UID_KEY),'u1');
  assert.ok(!s.c.log.some(l=>l[0]==='signOut'),'nicht abgemeldet');
  const t=setup({prevUid:'u1',cloud:cloudWith(1),lose:true});
  await t.acc.login('Ben','12345678','tok');t.prog.goals=50;t.c.state.saveFail=true;
  assert.equal(await t.acc.logout(),true);assert.equal(t.lostAsked.length,1);
  assert.equal(t.prog.goals,0);assert.equal(t.store.getItem(UID_KEY),null);assert.equal(t.auth.user(),null);
}
{
  /* ohne eingetragene Rückfrage gilt die sichere Antwort (nein) */
  const c=mkClient();c.rows.progress={data:cloudWith(1)};
  const st=mem();st.setItem(UID_KEY,'u1');
  const auth=createAuth({load:async()=>({createClient:()=>c}),storage:st});
  const prog={goals:3,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0,codeUsedAt:0,skin:'standard',driver:'rene'};
  const acc=createAccount({auth,prog,saveProg(){},onProgSave(){},settings:{values:()=>({}),okMap:()=>({}),set(){}},resetLocal:()=>{prog.goals=0;},store:st,now:()=>NOW});
  await acc.login('Ben','12345678','tok');c.state.saveFail=true;prog.goals=9;
  assert.equal(await acc.logout(),false);assert.equal(prog.goals,9);
}
{
  /* Konto löschen setzt zurück */
  const s=setup({prevUid:'u1',cloud:cloudWith(1),session:true});
  await s.acc.login('Ben','12345678','tok');s.prog.goals=30;s.cur.volMaster=44;
  await s.acc.deleteAccount('12345678',true,'tok');
  assert.equal(s.prog.goals,0);assert.equal(s.prog.wins,0);assert.equal(s.store.getItem(UID_KEY),null);assert.equal(s.store.getItem(SESSION_KEY),null);
  assert.equal(s.cur.volMaster,44,'Einstellungen bleiben');assert.equal(s.acc.state().status,'local');
}
{
  /* echtes resetLocalProgress: Zähler, Auswahl, Spielzeit und Markierung weg; Einstellungen bleiben */
  for(const k of Object.keys(EMPTY))realProg[k]=7;
  realProg.skin='standard';realProg.driver='sigma';realProg.codeUsedAt=NOW;realProg.selT=5;
  const key=Object.keys(SCHEMA).find(k=>SCHEMA[k].type==='toggle'&&!['quality','fps','autoQuality'].includes(k)&&typeof SCHEMA[k].def==='boolean');
  setSetting(key,!SCHEMA[key].def);const mid=SETTINGS[key];const sT=realProg.setT;
  resetLocalProgress({keepSettings:true});
  assert.equal(realProg.goals,0);assert.equal(realProg.seconds,0);assert.equal(realProg.driver,'rene');assert.equal(realProg.codeUsedAt,0);assert.equal(realProg.selT,0);
  assert.equal(SETTINGS[key],mid,'Einstellung bleibt');assert.equal(realProg.setT,sT);
  resetLocalProgress();assert.equal(SETTINGS[key],SCHEMA[key].def,'ohne keepSettings (Konto-Wechsel) zurück auf Standard');
}

/* ---- Anmelden mit Fortschritt ohne Besitzer ---- */
{
  /* frei: Rückfrage; ja = übernehmen und verbrauchen */
  const s=setup({cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.asked.length,1);assert.equal(s.asked[0].counters.goals,6,'Rückfrage zeigt den lokalen Stand');
  assert.equal(s.prog.goals,6);assert.equal(s.prog.codeUsedAt,NOW,'Übernahme verbraucht');
  assert.equal(s.c.rows.progress.data.codeUsedAt,NOW,'Markierung in der Cloud');assert.equal(s.acc.state().codeUsed,true);
  assert.equal(s.used.length,0);
}
{
  /* frei, "Nicht übernehmen": lokal zurückgesetzt, Cloud-Stand, nichts verbraucht */
  const s=setup({cloud:cloudWith(1),adopt:false});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.asked.length,1);assert.equal(s.prog.goals,1,'nur der Cloud-Stand');assert.equal(s.prog.wins,0);assert.equal(s.prog.codeUsedAt,0);
  assert.equal(s.c.rows.progress.data.codeUsedAt,0,'nichts verbraucht');assert.equal(s.acc.state().codeUsed,false);
}
{
  /* verbraucht: Hinweis, kein Übernehmen, nur Cloud-Stand */
  const s=setup({cloud:cloudWith(2,{codeUsedAt:NOW-100})});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.asked.length,0,'keine Rückfrage');assert.equal(s.used.length,1,'Hinweis');
  assert.equal(s.prog.goals,2,'Fortschritt ohne Konto nicht übernommen');assert.equal(s.prog.wins,0);assert.equal(s.prog.codeUsedAt,NOW-100);
  assert.equal(s.c.rows.progress.data.codeUsedAt,NOW-100);
}
{
  /* leer: nichts fragen, nichts verbrauchen */
  const s=setup({cloud:cloudWith(2),local:EMPTY});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.asked.length,0);assert.equal(s.used.length,0);assert.equal(s.prog.goals,2);assert.equal(s.prog.codeUsedAt,0);
  const r=setup({local:EMPTY});
  await r.acc.register('Neu','12345678',{privacy_ack:true},'tok');assert.equal(r.asked.length,0);assert.equal(r.prog.codeUsedAt,0);
}
{
  /* gleiche uid: still zusammenführen, keine Übernahme */
  const s=setup({prevUid:'u1',cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.asked.length,0);assert.equal(s.used.length,0);assert.equal(s.prog.goals,6);assert.equal(s.prog.codeUsedAt,0,'keine Übernahme verbraucht');
  const t=setup({prevUid:'u1',cloud:cloudWith(1,{codeUsedAt:NOW-5})});
  await t.acc.login('Ben','12345678','tok');assert.equal(t.used.length,0);assert.equal(t.prog.goals,6);
}
{
  /* Registrieren mit Fortschritt: ebenfalls die Rückfrage */
  const s=setup();await s.acc.register('Ben','12345678',{privacy_ack:true},'tok');
  assert.equal(s.asked.length,1);assert.equal(s.prog.codeUsedAt,NOW);
}
{
  /* Rückfrage nicht eingetragen (Standard): nicht übernehmen */
  const c=mkClient();const st=mem();
  const auth=createAuth({load:async()=>({createClient:()=>c}),storage:st});
  const prog={goals:3,wins:0,touches:0,demos:0,proWins:0,matches:0,onlineMatches:0,seconds:0,selT:0,setT:0,codeUsedAt:0,skin:'standard',driver:'rene'};
  const acc=createAccount({auth,prog,saveProg(){},onProgSave(){},settings:{values:()=>({}),okMap:()=>({}),set(){}},resetLocal:()=>{prog.goals=0;},store:st,now:()=>NOW});
  await acc.login('Ben','12345678','tok');assert.equal(prog.goals,0);assert.equal(prog.codeUsedAt,0);
}

/* ---- Spielstand-Code / Link: nur einmal pro Konto, Logik ohne Oberfläche ---- */
{
  const s=setup({prevUid:'u1',cloud:cloudWith(1),local:EMPTY});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.acc.state().codeUsed,false);
  const r1=await s.acc.importCode(codeData(40),opts(s));
  assert.ok(r1.ok);assert.equal(s.prog.goals,40);assert.equal(s.prog.codeUsedAt,NOW);assert.equal(s.acc.state().codeUsed,true);
  assert.equal(s.c.rows.progress.data.codeUsedAt,NOW,'sofort in der Cloud');assert.equal(s.c.rows.progress.data.counters.goals,40);
  const r2=await s.acc.importCode(codeData(99),opts(s));
  assert.equal(r2.ok,false);assert.equal(r2.reason,'used');assert.equal(s.prog.goals,40,'zweiter Code ändert nichts');
  await s.acc.login('Ben','12345678','tok');assert.equal(s.prog.codeUsedAt,NOW,'Markierung bleibt über den Abgleich');
  /* anderes Gerät: lokaler Stand ohne Markierung, Cloud hat sie -> gesperrt */
  const d=setup({prevUid:'u1',cloud:s.c.rows.progress.data,local:EMPTY});
  await d.acc.login('Ben','12345678','tok');assert.equal(d.acc.state().codeUsed,true);
  assert.equal((await d.acc.importCode(codeData(500),opts(d))).reason,'used');assert.equal(d.prog.goals,40);
}
{
  /* leerer Code verbraucht nichts */
  const s=setup({prevUid:'u1',cloud:cloudWith(1),local:EMPTY});
  await s.acc.login('Ben','12345678','tok');
  const r=await s.acc.importCode(codeData(0),opts(s));assert.ok(r.ok);assert.equal(s.prog.codeUsedAt,0);
  assert.ok((await s.acc.importCode(codeData(3),opts(s))).ok,'danach ist die Übernahme noch frei');
}
{
  /* Konto noch nicht abgeglichen (Server weg): gesperrt statt unbekannt */
  const t=setup({prevUid:'u1',cloud:cloudWith(1)});
  await t.acc.login('Ben','12345678','tok');
  t.c.state.saveFail=true;t.prog.goals=7;await t.acc.flush();
  const u=setup({prevUid:'u1'});
  u.c.state.saveFail=true;await u.acc.login('Ben','12345678','tok').catch(()=>{});
  assert.equal(u.acc.state().status,'offline');
  assert.equal((await u.acc.importCode(codeData(77),opts(u))).reason,'offline');assert.notEqual(u.prog.goals,77);
}
{
  /* Sitzung gespeichert, aber noch nicht wiederhergestellt (Link beim Start): importCode wartet darauf, statt ungeschützt zu laden */
  const s=setup({prevUid:'u1',session:true,cloud:cloudWith(1,{codeUsedAt:NOW-9}),local:EMPTY});
  const r=await s.acc.importCode(codeData(500),opts(s));
  assert.equal(r.ok,false);assert.equal(r.reason,'used');assert.equal(s.prog.goals,1);
}
{
  /* ohne Konto wie bisher: beliebig oft, nur lokal, kein Netz */
  const s=setup();s.prog.goals=0;
  const r1=await s.acc.importCode(codeData(10),opts(s));assert.ok(r1.ok);assert.equal(s.prog.goals,10);assert.equal(s.prog.codeUsedAt,0);
  const r2=await s.acc.importCode(codeData(20),opts(s));assert.ok(r2.ok);assert.equal(s.prog.goals,20);
  assert.equal(s.c.log.length,0,'kein Netzkontakt');
}
{
  /* Abmelden, Code laden, anmelden: der Weg über Fortschritt ohne Besitzer ist nicht frei */
  const s=setup({prevUid:'u1',cloud:cloudWith(1,{codeUsedAt:NOW-9}),local:EMPTY});
  await s.acc.login('Ben','12345678','tok');await s.acc.logout();
  await s.acc.importCode(codeData(900),opts(s));assert.equal(s.prog.goals,900,'ohne Konto lokal erlaubt');
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.prog.goals,1,'beim Anmelden nicht übernommen');assert.equal(s.used.length,1);
}

/* ---- Lücken: nicht wiederherstellbare Sitzung, zwei Tabs, Reihenfolge beim Abmelden ---- */
{
  /* Offline-Start mit gespeicherter Sitzung: Code wird NICHT übernommen */
  const st=mem();st.setItem(SESSION_KEY,'{}');st.setItem(UID_KEY,'u1');
  const auth=createAuth({load:async()=>{throw new TypeError('Failed to fetch');},storage:st});
  const prog={...EMPTY,selT:0,setT:0,codeUsedAt:0,skin:'standard',driver:'rene'};
  const acc=createAccount({auth,prog,saveProg(){},onProgSave(){},settings:{values:()=>({}),okMap:()=>ok,set(){return true;}},resetLocal:()=>{},store:st,now:()=>NOW});
  const r=await acc.importCode(codeData(50),{okMap:ok,now:NOW});
  assert.equal(r.ok,false);assert.equal(r.reason,'offline');assert.equal(prog.goals,0,'nicht übernommen');assert.equal(st.getItem(UID_KEY),'u1');
}
{
  /* Sitzung gespeichert, aber ungültig (restore liefert null): aufräumen wie beim Abmelden, danach wie ohne Konto */
  const s=setup({prevUid:'u1',session:true,local:{goals:5}});
  s.c.auth.getSession=async()=>({data:{session:null},error:null});
  const r=await s.acc.importCode(codeData(50),opts(s));
  assert.equal(s.store.getItem(SESSION_KEY),null,'Sitzungsschlüssel weg');assert.equal(s.store.getItem(UID_KEY),null,'Besitzer weg');
  assert.ok(r.ok);assert.equal(s.prog.goals,50,'wie ohne Konto: lokal geladen (vorher zurückgesetzt, Code 50 > 0)');assert.equal(s.prog.codeUsedAt,0);
  /* nächstes Anmelden: kein stilles Zusammenführen, sondern "ohne Besitzer" -> Rückfrage */
  s.c.rows.progress={data:cloudWith(1)};
  await s.acc.login('Ben','12345678','tok');assert.equal(s.asked.length,1);
}
{
  /* abgemeldet Code laden, UID_KEY noch gesetzt (z. B. Tab beim Abmelden geschlossen): Besitzer wird entfernt */
  const s=setup({prevUid:'u1',cloud:cloudWith(1,{codeUsedAt:NOW-9})});
  await s.acc.importCode(codeData(70),opts(s));
  assert.equal(s.store.getItem(UID_KEY),null);
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.used.length,1,'Übernahme war verbraucht: Hinweis statt stillem Merge');assert.equal(s.prog.goals,1);
}
{
  /* zwei Tabs: Tab 2 sieht die Markierung aus der Cloud */
  const t1=setup({prevUid:'u1',cloud:cloudWith(1),local:EMPTY}),t2=setup({prevUid:'u1',cloud:cloudWith(1),local:EMPTY});
  await t1.acc.login('Ben','12345678','tok');await t2.acc.login('Ben','12345678','tok');
  assert.equal(t2.acc.state().codeUsed,false);
  assert.ok((await t1.acc.importCode(codeData(40),opts(t1))).ok);
  t2.c.rows.progress=t1.c.rows.progress;
  const r=await t2.acc.importCode(codeData(80),opts(t2));
  assert.equal(r.ok,false);assert.equal(r.reason,'used');assert.equal(t2.prog.goals,40,'Cloud-Stand statt Code');
  /* Cloud nicht erreichbar beim Prüfen: nicht übernehmen */
  const t3=setup({prevUid:'u1',cloud:cloudWith(1),local:EMPTY});
  await t3.acc.login('Ben','12345678','tok');
  t3.c.from=()=>{throw new TypeError('Failed to fetch');};
  const r3=await t3.acc.importCode(codeData(80),opts(t3));
  assert.equal(r3.ok,false);assert.equal(r3.reason,'offline');assert.equal(t3.prog.goals,1);
}
{
  /* Abmelden: erst zurücksetzen und Besitzer löschen, DANN signOut */
  const s=setup({prevUid:'u1',cloud:cloudWith(1)});
  await s.acc.login('Ben','12345678','tok');s.prog.goals=9;
  let seen=null;const so=s.c.auth.signOut;
  s.c.auth.signOut=async()=>{seen={goals:s.prog.goals,uid:s.store.getItem(UID_KEY)};return so();};
  await s.acc.logout();
  assert.deepEqual(seen,{goals:0,uid:null},'beim signOut ist schon alles zurückgesetzt');
}

/* ---- Oberfläche (Quelltext) ---- */
{
  const strip=t=>t.replace(/\/\*[\s\S]*?\*\//g,'');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('Spielstand-Codes werden bald entfernt.')&&html.includes('Leg dir am besten ein Konto an, dann bleibt dein Fortschritt sicher gespeichert und ist auf jedem Gerät da.'));
  assert.ok(!/bleibt dein Fortschritt erhalten/.test(html),'Lösch-Warnung sagt nicht mehr, dass der Fortschritt bleibt');
  assert.ok(/id="xLock"/.test(html));
  const ui=strip(readFileSync(new URL('../js/ui.js',import.meta.url),'utf8'));
  assert.ok(ui.includes('Du hast schon einmal Fortschritt in dieses Konto übernommen. Das geht nur einmal.'));
  assert.ok(/account\.importCode\(/.test(ui)&&!/applySaved\(prog/.test(ui),'Laden geht nur über die Konto-Logik');
  const aui=strip(readFileSync(new URL('../js/account/ui.js',import.meta.url),'utf8'));
  assert.ok(aui.includes('Fortschritt von diesem Gerät ins Konto übernehmen? Das geht nur einmal pro Konto.')&&aui.includes("'Übernehmen'")&&aui.includes("'Nicht übernehmen'"));
  assert.ok(aui.includes('Dein letzter Fortschritt konnte nicht gespeichert werden. Trotzdem abmelden? Er geht dann verloren.'));
}

/* ---- SQL: Trigger gegen Löschen der Markierung ---- */
{
  const strip=sql=>sql.split('\n').filter(l=>!l.trim().startsWith('--')).join('\n');
  const norm=x=>x.replace(/\s+/g,' ').trim();
  const rd=f=>strip(readFileSync(new URL('../supabase/'+f,import.meta.url),'utf8')).replace(/\r\n/g,'\n');
  const schema=rd('schema.sql'),mig=rd('migration-konto.sql');
  const get=(c,re)=>{const m=c.match(re);assert.ok(m,String(re));return m[0];};
  const fnRe=/create or replace function public\.keep_code_used_mark\(\)[\s\S]*?\$\$;/;
  const trRe=/drop trigger if exists progress_keep_code_used on public\.progress;\s*create trigger progress_keep_code_used[\s\S]*?;/;
  assert.equal(norm(get(schema,fnRe)),norm(get(mig,fnRe)),'Funktion in beiden Dateien gleich');
  assert.equal(norm(get(schema,trRe)),norm(get(mig,trRe)),'Trigger in beiden Dateien gleich');
  const f=get(schema,fnRe),t=get(schema,trRe);
  assert.match(f,/set search_path = public, pg_temp/);assert.ok(!/security definer/.test(f));
  assert.match(f,/'codeUsedAt'/);assert.match(f,/old\.data/);assert.match(f,/new\.data :=/);
  assert.match(t,/before update on public\.progress\s+for each row execute function public\.keep_code_used_mark\(\)/);
  for(const [n,c] of [['schema',schema],['migration',mig]]){
    assert.match(c,/revoke execute on function public\.keep_code_used_mark\(\) from public, anon, authenticated/,n);
    assert.ok(!/grant[^;]*keep_code_used_mark/i.test(c),n+': kein Grant auf die Funktion');
  }
  assert.match(schema,/grant select, update \(data\) on public\.progress to authenticated/,'Tabellenrechte unverändert');
  assert.ok(!/create policy/.test(mig),'keine neuen Policies in der Migration');
}
console.log('konto-bindung.test.mjs ok');
