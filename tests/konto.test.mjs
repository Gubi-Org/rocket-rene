/* Test ohne Browser und ohne Netz: node tests/konto.test.mjs (aus dem Projektordner)
   Konto: Namens-/Passwortregeln, Pseudo-Mail, Fehlerübersetzung, Zusammenführen, Drosselung, Ablauf mit Attrappen (keine echte Supabase-Verbindung). */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerBlocked,nameError,nameValid,passwordError,pseudoMail,displayName,translateError,toAccountError,MSG,NAME_MIN,NAME_MAX,PASS_MIN} from '../js/account/names.js';
import {statsRow,STATS_MAX,createThrottle} from '../js/account/sync.js';
import {sanitizeData,dataFromLocal,mergeData,DEVICE_SETTINGS,COUNTERS} from '../js/progressmerge.js';
import {createAuth,hasStoredSession,withTimeout,SESSION_KEY} from '../js/account/auth.js';
import {createAccount,UID_KEY} from '../js/account/account.js';
import {PRIVACY_VERSION,PSEUDO_MAIL_DOMAIN,SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../js/config/supabase.js';

/* ---- Konfiguration ---- */
assert.ok(SUPABASE_URL.startsWith('https://')&&SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_'),'nur Publishable key im Repo');
assert.ok(!/secret|service_role/i.test(SUPABASE_PUBLISHABLE_KEY));

/* ---- Namensregeln ---- */
for(const n of ['abc','Ben','a_b-c','Rocket_Rene-01','A'.repeat(16),'123'])assert.equal(nameError(n),null,n);
assert.equal(NAME_MIN,3);assert.equal(NAME_MAX,16);
for(const n of ['','ab','A'.repeat(17),'René','Jörg','müller','ab cd',' abc','abc ','a.b','a@b','a/b','ab\n','😀😀😀','名前名前名'])assert.ok(nameError(n),'ungültig: '+JSON.stringify(n));
assert.ok(nameValid('Ben')&&!nameValid('Be'));
assert.ok(nameError(null)&&nameError(undefined));
/* ---- Pseudo-Mail ---- */
assert.equal(pseudoMail('BenJM'),'benjm@'+PSEUDO_MAIL_DOMAIN);
assert.equal(pseudoMail('A_b-C'),'a_b-c@'+PSEUDO_MAIL_DOMAIN);
assert.equal(pseudoMail('Ben'),pseudoMail('bEN'),'Groß/Klein ist derselbe Name');
assert.equal(displayName({user_metadata:{username:'BenJM'},email:'benjm@x'}),'BenJM');
assert.equal(displayName({email:'benjm@'+PSEUDO_MAIL_DOMAIN}),'benjm');
assert.equal(displayName({user_metadata:{username:'<b>'},email:'q@x'}),'','unsinnige Namen werden nicht angezeigt');
assert.equal(displayName(null),'');
/* ---- Passwort ---- */
assert.equal(PASS_MIN,8);
assert.ok(passwordError('')&&passwordError('1234567')&&passwordError('x'.repeat(100)));
assert.equal(passwordError('12345678'),null);assert.equal(passwordError('ein langes Passwort mit Leerzeichen'),null);

/* ---- Fehlerübersetzung ---- */
const T=(m,extra={})=>translateError({message:m,...extra}).code;
assert.equal(T('User already registered'),'taken');
assert.equal(T('Database error saving new user',{status:500}),'create','generische Trigger-Meldung ist nicht mehr pauschal "Name vergeben"');
assert.equal(T('privacy_ack_missing'),'privacy');
assert.equal(translateError({message:'ERROR: privacy_ack_missing'}).text,'Bitte bestätige zuerst die Datenschutzhinweise.');
assert.ok(/Datenschutz/.test(MSG.create)&&/vergeben/.test(MSG.create));
assert.equal(T('username_taken'),'taken');
assert.equal(T('x',{code:'user_already_exists'}),'taken');
assert.equal(T('Invalid login credentials',{status:400}),'login');
assert.equal(T('x',{code:'invalid_credentials'}),'login');
assert.equal(T('Password should be at least 8 characters.'),'weak');
assert.equal(T('x',{code:'weak_password'}),'weak');
assert.equal(T('Failed to fetch'),'offline');
assert.equal(T('NetworkError when attempting to fetch resource.'),'offline');
assert.equal(T('Load failed'),'offline');
assert.equal(translateError({name:'TimeoutError',message:'timeout'}).code,'offline');
assert.equal(translateError({name:'AbortError',message:'The operation was aborted'}).code,'offline');
assert.equal(translateError(new TypeError('fetch failed')).code,'offline');
assert.equal(T('email rate limit exceeded',{status:429}),'rate');
assert.equal(T('x',{status:429}),'rate');
assert.equal(T('x',{code:'over_request_rate_limit'}),'rate');
assert.equal(T('User is banned'),'banned');
assert.equal(T('something unexpected',{status:500}),'other');
assert.equal(translateError(null).code,'other');assert.equal(translateError('weird').code,'other');
assert.equal(translateError({message:'Failed to fetch'}).text,MSG.offline);
assert.ok(MSG.offline.includes('lokal weiter'));
/* kein Passwort im Text, auch wenn es in der Originalmeldung steht */
const PW='geheim-Passwort-123';
for(const e of [{message:'Invalid login credentials for '+PW,status:400},{message:'Password '+PW+' is too weak',code:'weak_password'},{message:'Failed to fetch '+PW},{message:PW}]){
  const t=translateError(e),a=toAccountError(e);
  assert.ok(!t.text.includes(PW)&&!a.message.includes(PW)&&!JSON.stringify(a).includes(PW),'Passwort im Fehlertext');
}
assert.equal(toAccountError(toAccountError({message:'User already registered'})).code,'taken','AccountError bleibt unverändert');

/* Datenbank-Trigger-Fehler und weitere Meldungen */
assert.equal(T('Database error saving new user'),'create');
assert.equal(T('Database error saving new user',{status:500,code:'unexpected_failure'}),'create');
assert.equal(T('x',{code:'user_banned'}),'banned');
assert.equal(T('User not allowed',{status:403,code:'user_banned'}),'banned');
for(const c of ['taken','create','privacy','login','weak','offline','rate','banned','other'])assert.ok(MSG[c]&&MSG[c].length>10,c);
for(const f of ['account.js','auth.js','names.js','index.js','ui.js','sync.js'])assert.ok(!/console\./.test(readFileSync(new URL('../js/account/'+f,import.meta.url),'utf8')),'kein console in '+f);

/* ---- Zusammenführen (Regeln in progressmerge.js, hier nur der Anschluss ans Konto) ---- */
const ok={volMaster:v=>typeof v==='number'&&v>=0&&v<=100,ballCam:v=>typeof v==='boolean',quality:v=>['niedrig','mittel','hoch'].includes(v)};
const NOW=1_800_000_000_000;
{
  const d=dataFromLocal({goals:4,wins:1,matches:3,seconds:90,skin:'rucksack',driver:'ben',selT:111,setT:222},{volMaster:70,quality:'hoch',bogus:1,ballCam:'ja'},ok,NOW);
  assert.deepEqual(statsRow(d),{games:3,wins:1,goals:4,seconds_played:90});
  assert.deepEqual(d.settings,{values:{volMaster:70},t:222});
  /* Obergrenzen wie in schema.sql: nie über Maximum, nie negativ, nie NaN */
  assert.deepEqual(statsRow({counters:{matches:2e7,wins:-5,goals:NaN},seconds:9e9}),{games:10000000,wins:0,goals:0,seconds_played:2000000000});
  assert.deepEqual(STATS_MAX,{games:10000000,wins:10000000,goals:10000000,seconds_played:2000000000});
  assert.equal(COUNTERS.length,7);assert.ok(DEVICE_SETTINGS.includes('quality'));
  assert.equal(mergeData(d,sanitizeData(null,ok,NOW)).counters.goals,4);
}

/* ---- Drosselung mit falscher Uhr ---- */
{
  let t=1000,calls=0;const timers=[];
  const setTimer=(f,ms)=>{const o={f,at:t+ms};timers.push(o);return o;};
  const clearTimer=o=>{const i=timers.indexOf(o);if(i>=0)timers.splice(i,1);};
  const th=createThrottle(()=>{calls++;},{wait:10000,now:()=>t,setTimer,clearTimer});
  const advance=async ms=>{t+=ms;for(const o of timers.filter(x=>x.at<=t)){timers.splice(timers.indexOf(o),1);await o.f();}};
  th.schedule();assert.equal(calls,0);await advance(0);assert.equal(calls,1,'erster Lauf sofort');
  for(let i=0;i<50;i++){th.schedule();await advance(100);}
  assert.equal(calls,1,'innerhalb von 10 s nur ein Lauf');
  await advance(5000);assert.equal(calls,2,'danach genau ein weiterer');
  th.schedule();await advance(3000);th.schedule();assert.equal(calls,2);
  await th.flush();assert.equal(calls,3,'flush speichert sofort');
  await th.flush();assert.equal(calls,3,'nichts Neues: kein Lauf');
  th.schedule();th.cancel();await advance(20000);assert.equal(calls,3,'cancel verwirft');
}

/* ---- Auth mit Attrappe (kein Netz) ---- */
const ACK={privacy_ack:true,privacy_ack_version:1};
const mkClient=({fail}={})=>{
  const log=[];const rows={progress:null};
  const user={id:'u1',email:'ben@'+PSEUDO_MAIL_DOMAIN,user_metadata:{username:'Ben'}};
  const client={log,rows,
    rpc:async(n,a)=>{log.push(['rpc',n,a]);return fail==='rpc'?{data:null,error:{message:'Failed to fetch'}}:{data:fail==='taken'?false:true,error:null};},
    auth:{
      signUp:async o=>{log.push(['signUp',o.email,o.options]);return fail==='dbtaken'?{data:{},error:{message:'Database error saving new user',status:500}}:{data:{user,session:{user}},error:null};},
      signInWithPassword:async o=>{log.push(['signIn',o.email,o.options]);return fail==='login'?{data:{},error:{message:'Invalid login credentials',status:400}}:{data:{user,session:{user}},error:null};},
      getSession:async()=>({data:{session:{user}},error:null}),
      signOut:async()=>{log.push(['signOut']);return{error:null};},
      onAuthStateChange(){}
    },
    from(tbl){
      const q={filters:[],select(){q.op='select';return q;},update(v){q.op='update';q.v=v;return q;},eq(k,v){q.filters.push([k,v]);return q;},
        async maybeSingle(){log.push(['select',tbl,q.filters]);return{data:rows.progress,error:null};},
        then(res,rej){log.push([q.op,tbl,q.v,q.filters]);return Promise.resolve({data:null,error:fail==='save'?{message:'Failed to fetch'}:null}).then(res,rej);}};
      return q;
    }
  };
  return client;
};
const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);},removeItem:k=>{delete d[k];}};};
{
  let loads=0;const c=mkClient();
  const auth=createAuth({load:async()=>{loads++;return{createClient:()=>c};},storage:mem()});
  assert.equal(await auth.restore(),null);assert.equal(loads,0,'ohne gespeicherte Sitzung wird nichts geladen');
  await assert.rejects(()=>auth.signUp('Be','12345678',ACK),e=>e.code==='name'&&e.message.length>5);
  await assert.rejects(()=>auth.signUp('Ben','kurz',ACK),e=>e.code==='weak');
  await assert.rejects(()=>auth.signIn('René','x'),e=>e.code==='name');
  assert.equal(loads,0,'ungültige Eingaben laden die Bibliothek nicht');
  const u=await auth.signUp('Ben','12345678',{privacy_ack:true,username:'Evil'},'tok');
  assert.equal(loads,1);assert.equal(u.id,'u1');assert.equal(auth.name(),'Ben');
  assert.deepEqual(c.log[0],['rpc','username_available',{name:'Ben'}],'erst prüfen, ob der Name frei ist');
  assert.deepEqual(c.log[1],['signUp','ben@'+PSEUDO_MAIL_DOMAIN,{data:{privacy_ack:true,username:'Ben'},captchaToken:'tok'}],'Pseudo-Mail klein, weitere Metadaten möglich, Name nicht überschreibbar');
  await auth.signIn('BEN','12345678','tok');assert.equal(c.log.at(-1)[1],'ben@'+PSEUDO_MAIL_DOMAIN);
  await auth.signOut();assert.equal(auth.user(),null);assert.equal(c.log.at(-1)[0],'signOut');
}
for(const [fail,code] of [['taken','taken'],['dbtaken','create'],['rpc','offline'],['login','login']]){
  const auth=createAuth({load:async()=>({createClient:()=>mkClient({fail})}),storage:mem()});
  await assert.rejects(()=>fail==='login'?auth.signIn('Ben','12345678','tok'):auth.signUp('Ben','12345678',ACK,'tok'),e=>e.code===code&&!e.message.includes('12345678'),fail);
  assert.equal(auth.user(),null);
}
{
  const auth=createAuth({load:async()=>{throw new TypeError('Failed to fetch dynamically imported module');}});
  await assert.rejects(()=>auth.signIn('Ben','12345678','tok'),e=>e.code==='offline'&&e.message===MSG.offline);
  const s=mem();s.setItem(SESSION_KEY,'{}');
  const a2=createAuth({load:async()=>{throw new Error('x');},storage:s});
  await assert.rejects(()=>a2.restore(),e=>e.name==='AccountError','mit Sitzung und ohne Bibliothek: Fehler statt Absturz');
  assert.ok(hasStoredSession(s)&&!hasStoredSession(mem()));
  assert.equal(SESSION_KEY,'sb-ybhwaumfqbliahdtsiob-auth-token');
}
await assert.rejects(()=>withTimeout(new Promise(()=>{}),20),e=>e.name==='TimeoutError');
assert.equal(await withTimeout(Promise.resolve(5),50),5);

/* ---- Ablauf: Konto + Fortschritt (Attrappen) ---- */
function setup({cloud=null,fail,prevUid,session=false,adopt=true}={}){
  const c=mkClient({fail});c.rows.progress=cloud?{data:cloud}:null;
  const store=mem();if(prevUid)store.setItem(UID_KEY,prevUid);if(session)store.setItem(SESSION_KEY,'{}');
  let loads=0;
  const auth=createAuth({load:async()=>{loads++;return{createClient:()=>c};},storage:store});
  const prog={goals:6,wins:2,touches:10,demos:0,proWins:0,matches:5,onlineMatches:1,seconds:200,selT:100,setT:100,codeUsedAt:0,skin:'standard',driver:'rene'};
  const subs=[];const cur={volMaster:100,ballCam:false,quality:'mittel'};
  let t=NOW;const timers=[];
  /* wie main.js: jede nicht-geräteabhängige Änderung setzt setT und speichert */
  const saveProg=()=>{for(const f of subs)f();};
  const settings={values:()=>({...cur}),okMap:()=>ok,set:(k,v)=>{if(!ok[k](v))return false;cur[k]=v;if(k!=='quality'){prog.setT=t;saveProg();}return true;}};
  const resetLocal=({keepSettings=false}={})=>{for(const k of ['goals','wins','touches','demos','proWins','matches','onlineMatches','seconds','selT','codeUsedAt'])prog[k]=0;prog.skin='standard';prog.driver='rene';if(!keepSettings){for(const k of ['setT'])prog[k]=0;cur.volMaster=100;cur.ballCam=false;}};
  const asked=[];
  const acc=createAccount({auth,prog,saveProg,onProgSave:f=>subs.push(f),settings,resetLocal,store,confirmAdopt:async d=>{asked.push(d);return adopt;},now:()=>t,wait:10000,
    setTimer:(f,ms)=>{const o={f,at:t+ms};timers.push(o);return o;},clearTimer:o=>{const i=timers.indexOf(o);if(i>=0)timers.splice(i,1);}});
  const advance=async ms=>{t+=ms;for(const o of timers.filter(x=>x.at<=t)){timers.splice(timers.indexOf(o),1);await o.f();}};
  return{c,store,auth,prog,acc,cur,settings,advance,asked,loads:()=>loads};
}
const updates=s=>s.c.log.filter(l=>l[0]==='update').length;
{
  /* kein Kontakt ohne gespeicherte Anmeldung: weder Bibliothek noch Netz, auch nicht bei Spielstand-Änderungen */
  const s=setup();
  assert.equal(await s.acc.init(),'local');assert.equal(s.loads(),0);
  s.prog.goals=9;s.acc.touch();await s.acc.flush();await s.advance(60000);
  assert.equal(s.loads(),0,'Bibliothek nie geladen');assert.equal(s.c.log.length,0,'kein einziger Aufruf');
  assert.equal(await s.acc.retry(),false);assert.equal(s.loads(),0);
}
{
  /* gespeicherte Sitzung: Bibliothek wird geladen und abgeglichen */
  const s=setup({session:true,prevUid:'u1'});
  assert.equal(await s.acc.init(),'in');assert.equal(s.loads(),1);assert.equal(s.acc.state().name,'Ben');
  /* gespeicherte Sitzung, Server weg: Hinweis (offline), Spiel läuft lokal weiter */
  const store=mem();store.setItem(SESSION_KEY,'{}');
  const a=createAuth({load:async()=>{throw new TypeError('Failed to fetch');},storage:store});
  const acc=createAccount({auth:a,prog:{...s.prog},saveProg(){},onProgSave(){},settings:s.settings,store});
  assert.equal(await acc.init(),'offline');assert.equal(acc.state().msg,MSG.offline);assert.equal(acc.state().signedIn,false);
}
{
  /* Anmelden: Cloud hat mehr Siege und neueres Auto */
  const s=setup({cloud:{v:1,counters:{goals:2,wins:9},seconds:50,sel:{skin:'rucksack',driver:'julius',t:NOW-5},settings:{values:{volMaster:30,quality:'hoch'},t:NOW-1}}});
  const seen=[];s.acc.onChange(x=>seen.push(x.status));
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.prog.goals,6);assert.equal(s.prog.wins,9);assert.equal(s.prog.seconds,200);
  assert.equal(s.prog.skin,'rucksack');assert.equal(s.prog.driver,'julius');assert.equal(s.prog.selT,NOW-5);
  assert.equal(s.cur.volMaster,30,'neuere Cloud-Einstellung übernommen');assert.equal(s.cur.quality,'mittel','Geräte-Einstellung bleibt lokal');
  assert.equal(s.prog.setT,NOW-1);
  assert.equal(s.acc.state().status,'in');assert.equal(s.acc.state().name,'Ben');assert.ok(seen.includes('syncing'));
  const up=s.c.log.filter(l=>l[0]==='update');
  assert.equal(up.length,2,'progress und stats zurückgeschrieben');
  const pr=up.find(l=>l[1]==='progress'),st=up.find(l=>l[1]==='stats');
  assert.deepEqual(pr[3],[['user_id','u1']]);assert.equal(pr[2].data.counters.wins,9);assert.equal(pr[2].data.counters.goals,6);
  assert.deepEqual({g:st[2].games,w:st[2].wins,go:st[2].goals,sp:st[2].seconds_played},{g:5,w:9,go:6,sp:200});
  assert.ok(!JSON.stringify(s.c.log).includes('12345678'),'Passwort taucht nicht in Datenbankaufrufen auf');
  assert.equal(s.store.getItem(UID_KEY),'u1','Besitzer des lokalen Fortschritts gemerkt');
  /* gedrosselt speichern */
  const before=updates(s);
  s.prog.goals=7;
  for(let i=0;i<20;i++)s.acc.touch();
  await s.advance(0);
  const after1=updates(s);
  assert.ok(after1>before,'Änderung wird gespeichert');
  for(let i=0;i<20;i++){s.acc.touch();await s.advance(200);}
  assert.equal(updates(s),after1,'innerhalb von 10 s kein weiterer Aufruf');
  await s.acc.flush();assert.ok(updates(s)>after1,'flush speichert sofort');
  /* Abmelden: vorher noch einmal speichern */
  s.prog.goals=8;
  const n0=updates(s);
  await s.acc.logout();
  assert.ok(updates(s)>n0,'vor dem Abmelden gespeichert');
  assert.equal(s.acc.state().status,'local');assert.equal(s.auth.user(),null);
  assert.equal(s.store.getItem(UID_KEY),null,'Besitzer-Markierung nach dem Abmelden weg');
  assert.equal(s.prog.goals,0,'Abmelden setzt den lokalen Fortschritt zurück');
  const n=s.c.log.length;s.acc.touch();await s.advance(20000);assert.equal(s.c.log.length,n,'abgemeldet: keine Netzaufrufe');
}
{
  /* Neues Konto: leere Cloud, lokaler Fortschritt ohne Besitzer wird übernommen und hochgeladen */
  const s=setup();await s.acc.register('Ben','12345678',ACK,'tok');
  assert.equal(s.prog.goals,6);const pr=s.c.log.find(l=>l[0]==='update'&&l[1]==='progress');assert.equal(pr[2].data.counters.goals,6);
  assert.equal(s.acc.state().status,'in');assert.equal(s.store.getItem(UID_KEY),'u1');
  assert.equal(s.c.log.find(l=>l[0]==='signUp')[2].data.privacy_ack,true);
}
{
  /* Konto-Wechsel: anderes Konto als zuletzt auf diesem Gerät bekommt NICHTS vom lokalen Stand */
  const s=setup({prevUid:'andere',cloud:{v:1,counters:{goals:1,wins:0},seconds:5,sel:null,settings:null}});
  s.cur.volMaster=40;
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.prog.goals,1,'Fortschritt des anderen Kontos nicht übernommen');assert.equal(s.prog.seconds,5);
  assert.equal(s.prog.wins,0);assert.equal(s.prog.matches,0);assert.equal(s.prog.skin,'standard');
  assert.equal(s.cur.volMaster,100,'Einstellungen des anderen Kontos nicht übernommen');
  const pr=s.c.log.find(l=>l[0]==='update'&&l[1]==='progress');
  assert.equal(pr[2].data.counters.goals,1);assert.equal(pr[2].data.counters.matches,0,'nichts davon landet in der Cloud des neuen Kontos');
  assert.equal(s.store.getItem(UID_KEY),'u1','Besitzer ist jetzt das neue Konto');
  /* Neues, leeres Konto auf einem Gerät eines anderen Kontos startet leer */
  const n=setup({prevUid:'andere'});await n.acc.register('Neu','12345678',ACK,'tok');
  assert.equal(n.prog.goals,0);assert.equal(n.prog.seconds,0);
  assert.equal(n.c.log.find(l=>l[0]==='update'&&l[1]==='progress')[2].data.counters.goals,0);
  /* dasselbe Konto wie zuletzt: lokaler Stand zählt (höherer Zähler gewinnt) */
  const same=setup({prevUid:'u1',cloud:{v:1,counters:{goals:2,wins:1},seconds:5,sel:null,settings:null}});
  await same.acc.login('Ben','12345678','tok');assert.equal(same.prog.goals,6);assert.equal(same.prog.wins,2);
}
{
  /* Server nicht erreichbar beim Speichern: Spiel läuft lokal weiter, Fortschritt bleibt */
  const bad=setup({fail:'save'});
  await bad.acc.login('Ben','12345678','tok');
  assert.equal(bad.acc.state().status,'offline');assert.equal(bad.acc.state().msg,MSG.offline);assert.equal(bad.prog.goals,6,'lokaler Stand unverändert');
  const dead=setup({fail:'rpc'});
  await assert.rejects(()=>dead.acc.register('Ben','12345678',ACK,'tok'),e=>e.code==='offline');
  assert.equal(dead.acc.state().status,'local');assert.equal(dead.prog.goals,6);
}
{
  /* Cloud-Müll beim Anmelden: wird verworfen, lokaler Stand bleibt */
  const s=setup({cloud:{v:1,counters:{goals:'x',wins:-4},seconds:'q',sel:{skin:'hax',driver:'rene',t:NOW},settings:{values:{volMaster:999},t:NOW}}});
  await s.acc.login('Ben','12345678','tok');
  assert.equal(s.prog.goals,6);assert.equal(s.prog.skin,'standard');assert.equal(s.cur.volMaster,100);
}

/* ---- Teil 2: Passwort ändern, Konto löschen ---- */
{
  const OLD='altes-Passwort-1',NEW='neues-Passwort-2';
  const cmds=s=>s.c.log.filter(l=>['updateUser','rpcdel'].includes(l[0]));
  const signIns=s=>s.c.log.filter(l=>l[0]==='signIn').length;
  const mk=async(opts={})=>{const s=setup({session:true,...opts});s.c.auth.updateUser=async o=>{s.c.log.push(['updateUser',Object.keys(o)]);return opts.upFail?{data:{},error:{message:opts.upFail,code:opts.upCode,status:422}}:{data:{user:{}},error:null};};
    const rp=s.c.rpc;s.c.rpc=async(n,a)=>{if(n==='delete_own_account'){s.c.log.push(['rpcdel']);return{data:null,error:null};}return rp(n,a);};
    await s.acc.login('Ben',OLD,'tok');return s;};
  const texts=[];const rec=async(p)=>{try{await p;return null;}catch(e){texts.push(e.message);return e;}};
  /* Passwort ändern */
  let s=await mk();
  let e=await rec(s.acc.changePassword(OLD,'kurz','tok'));assert.equal(e.code,'weak');assert.equal(cmds(s).length,0,'zu kurz: kein Aufruf');
  const si=signIns(s);
  e=await rec(s.acc.changePassword(OLD,OLD,'tok'));assert.equal(e.code,'same');assert.equal(signIns(s),si,'gleiches Passwort: keine Anfrage');
  s.c.auth.signInWithPassword=async()=>({data:{},error:{message:'Invalid login credentials',status:400}});
  e=await rec(s.acc.changePassword('falsch-falsch',NEW,'tok'));assert.equal(e.message,MSG.oldpw);assert.equal(cmds(s).length,0,'falsches altes Passwort: kein updateUser');
  s=await mk();
  assert.equal(await s.acc.changePassword(OLD,NEW,'tok'),true);assert.equal(cmds(s).length,1);assert.deepEqual(cmds(s)[0][1],['password']);
  assert.equal(s.c.log.filter(l=>l[0]==='signIn').at(-1)[1],'ben@'+PSEUDO_MAIL_DOMAIN,'altes Passwort wird mit der Pseudo-Mail geprüft');
  s=await mk({upFail:'New password should be different from the old password.',upCode:'same_password'});
  e=await rec(s.acc.changePassword(OLD,NEW,'tok'));assert.equal(e.code,'same');
  s=await mk({upFail:'Reauthentication needed',upCode:'reauthentication_needed'});
  e=await rec(s.acc.changePassword(OLD,NEW,'tok'));assert.equal(e.code,'reauth');
  s=await mk({upFail:'Failed to fetch'});
  e=await rec(s.acc.changePassword(OLD,NEW,'tok'));assert.equal(e.code,'offline');
  /* Konto löschen */
  s=await mk();
  e=await rec(s.acc.deleteAccount(OLD));assert.equal(e.code,'confirm');assert.equal(cmds(s).length,0,'ohne Bestätigung kein rpc');
  e=await rec(s.acc.deleteAccount(OLD,'ja'));assert.equal(e.code,'confirm');assert.equal(cmds(s).length,0);
  const real=s.c.auth.signInWithPassword;
  s.c.auth.signInWithPassword=async()=>({data:{},error:{message:'Invalid login credentials',status:400}});
  e=await rec(s.acc.deleteAccount('falsch-falsch',true,'tok'));assert.equal(e.message,MSG.delpw);assert.equal(cmds(s).length,0,'falsches Passwort: kein rpc');
  assert.equal(s.acc.state().signedIn,true);assert.ok(s.store.getItem(UID_KEY));
  s.c.auth.signInWithPassword=real;
  s.prog.goals=11;const prog0=JSON.stringify(s.prog);s.acc.touch();
  assert.equal(await s.acc.deleteAccount(OLD,true,'tok'),true);
  assert.equal(cmds(s).length,1);assert.equal(cmds(s)[0][0],'rpcdel');
  assert.equal(s.store.getItem(SESSION_KEY),null,'Sitzungsschlüssel entfernt');assert.equal(s.store.getItem(UID_KEY),null,'Besitzer-Markierung weg');
  assert.equal(s.auth.user(),null);assert.equal(s.acc.state().status,'local');assert.equal(s.acc.state().signedIn,false);
  assert.equal(s.prog.goals,0,'lokaler Fortschritt nach dem Löschen zurückgesetzt');assert.notEqual(JSON.stringify(s.prog),prog0);
  assert.ok(s.c.log.some(l=>l[0]==='signOut'),'lokal abgemeldet');
  const n=s.c.log.length;s.prog.goals=12;s.acc.touch();await s.acc.flush();await s.advance(60000);
  assert.equal(s.c.log.length,n,'nach dem Löschen keine Cloud-Speicherung mehr');
  /* rpc scheitert: Konto bleibt angemeldet */
  s=await mk();s.c.rpc=async()=>({data:null,error:{message:'Failed to fetch'}});
  e=await rec(s.acc.deleteAccount(OLD,true,'tok'));assert.equal(e.code,'offline');assert.equal(s.acc.state().signedIn,true);assert.ok(s.store.getItem(SESSION_KEY));
  for(const t of texts)assert.ok(!t.includes(OLD)&&!t.includes(NEW)&&!t.includes('falsch-falsch'),'Passwort in Meldung: '+t);
}

/* ---- Teil 3: Datenschutz-Bestätigung beim Registrieren ---- */
{
  assert.equal(registerBlocked('reg',false),true);assert.equal(registerBlocked('reg',undefined),true);assert.equal(registerBlocked('reg','ja'),true);
  assert.equal(registerBlocked('reg',true),false);assert.equal(registerBlocked('login',false),false,'Anmelden braucht keinen Haken');
  assert.equal(PRIVACY_VERSION,1);
  /* ohne Haken: Logikschicht bricht ab, ohne die Bibliothek zu laden oder etwas zu senden */
  let loads=0;const c=mkClient();
  const auth=createAuth({load:async()=>{loads++;return{createClient:()=>c};},storage:mem()});
  for(const extra of [undefined,{},{privacy_ack:false},{privacy_ack:'true'},{privacy_ack:1}]){
    await assert.rejects(()=>auth.signUp('Ben','12345678',extra),e=>e.code==='privacy'&&e.message===MSG.privacy);
  }
  assert.equal(loads,0,'Bibliothek nicht geladen');assert.equal(c.log.length,0,'keine Anfrage');
  const s=setup();
  await assert.rejects(()=>s.acc.register('Ben','12345678'),e=>e.code==='privacy');
  assert.equal(s.loads(),0);assert.equal(s.c.log.length,0);assert.equal(s.acc.state().status,'local');
  /* mit Haken: genau diese Metadaten */
  const extra={privacy_ack:true,privacy_ack_version:PRIVACY_VERSION};
  await auth.signUp('Ben','12345678',extra,'tok');
  const opt=c.log.find(l=>l[0]==='signUp')[2];
  assert.deepEqual(Object.keys(opt.data).sort(),['privacy_ack','privacy_ack_version','username']);
  assert.equal(opt.data.privacy_ack,true);assert.equal(opt.data.privacy_ack_version,1);assert.equal(opt.data.username,'Ben');
  assert.ok(!('privacy_ack_at' in opt.data),'Zeitpunkt setzt die Datenbank');
  /* die Oberfläche liefert dieselben Felder (Quelltext-Prüfung, ui.js braucht den DOM) */
  const ui=readFileSync(new URL('../js/account/ui.js',import.meta.url),'utf8');
  assert.ok(/privacy_ack:true,privacy_ack_version:PRIVACY_VERSION\}/.test(ui)&&!/privacy_ack_at/.test(ui.replace(/\/\*[\s\S]*?\*\//g,'')));
  assert.ok(/registerBlocked\(mode,ack/.test(ui)&&/k==='main'&&registerBlocked\(mode,acked\(\)\)/.test(ui),'Knopf wird über registerBlocked gesperrt');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(/id="acAck" type="checkbox"/.test(html)&&/href="datenschutz\.html" target="_blank" rel="noopener"/.test(html));
  assert.ok(html.includes('Wenn du unter 16 bist, frag bitte kurz deine Eltern.')&&html.includes('Ich habe die Datenschutzhinweise gelesen'));
}

/* ---- Teil 4: Cloudflare Turnstile (CAPTCHA) ---- */
{
  const tk=s=>s.c.log.filter(l=>l[0]==='signIn').map(l=>l[2]&&l[2].captchaToken);
  /* ohne Token: weder Bibliothek noch Anfrage (signUp, signIn, Passwort prüfen, Konto löschen) */
  for(const bad of [undefined,'','  ',null,5]){
    let loads=0;const c=mkClient();
    const auth=createAuth({load:async()=>{loads++;return{createClient:()=>c};},storage:mem()});
    await assert.rejects(()=>auth.signUp('Ben','12345678',ACK,bad),e=>e.code==='captchawait'&&e.message===MSG.captchawait,'signUp ohne Token');
    await assert.rejects(()=>auth.signIn('Ben','12345678',bad),e=>e.code==='captchawait','signIn ohne Token');
    assert.equal(loads,0,'ohne Token wird nichts geladen');assert.equal(c.log.length,0,'ohne Token wird nichts gesendet');
  }
  /* alle vier Aufrufe geben captchaToken mit */
  const OLD='altes-Passwort-1',NEW='neues-Passwort-2';
  const s=setup({session:true});
  s.c.auth.updateUser=async o=>{s.c.log.push(['updateUser',Object.keys(o)]);return{data:{user:{}},error:null};};
  const rp=s.c.rpc;s.c.rpc=async(n,a)=>{if(n==='delete_own_account'){s.c.log.push(['rpcdel']);return{data:null,error:null};}return rp(n,a);};
  await s.acc.login('Ben',OLD,'t-login');
  assert.deepEqual(tk(s),['t-login'],'Anmelden');
  await s.acc.changePassword(OLD,NEW,'t-pw');
  assert.equal(tk(s).at(-1),'t-pw','Passwort ändern prüft das alte Passwort mit Token');
  /* ohne Token: kein weiterer Aufruf */
  const n=s.c.log.length;
  await assert.rejects(()=>s.acc.changePassword(OLD,NEW),e=>e.code==='captchawait');
  await assert.rejects(()=>s.acc.deleteAccount(OLD,true),e=>e.code==='captchawait');
  assert.equal(s.c.log.length,n,'ohne Token: kein signIn, kein updateUser, kein rpc');
  assert.equal(s.acc.state().signedIn,true,'Konto bleibt');
  await s.acc.deleteAccount(OLD,true,'t-del');
  assert.equal(tk(s).at(-1),'t-del','Konto löschen prüft das Passwort mit Token');
  const s2=setup();await s2.acc.register('Ben','12345678',ACK,'t-reg');
  assert.equal(s2.c.log.find(l=>l[0]==='signUp')[2].captchaToken,'t-reg','Registrieren');
  /* Wiederherstellen einer gespeicherten Sitzung: kein Token, keine Anmeldung */
  const s3=setup({session:true});await s3.acc.init();
  assert.equal(s3.c.log.filter(l=>l[0]==='signIn'||l[0]==='signUp').length,0,'restore meldet nicht neu an');
  /* Übersetzung der CAPTCHA-Fehler */
  for(const e of [{message:'captcha verification process failed',code:'captcha_failed',status:400},{message:'captcha protection: request disallowed (timeout-or-duplicate)',status:400},{message:'x',code:'captcha_failed'},{message:'Captcha verification process failed'}]){
    const r=translateError(e);assert.equal(r.code,'captchafail');assert.equal(r.text,'Die Sicherheitsprüfung hat nicht geklappt. Bitte versuch es noch einmal.');
  }
  assert.equal(MSG.captchaload,'Die Sicherheitsprüfung von Cloudflare konnte nicht geladen werden. Ohne Konto kannst du ganz normal spielen.');
  /* Supabase meldet CAPTCHA-Fehler beim Anmelden: AccountError 'captchafail', Passwort nie im Text */
  const auth=createAuth({load:async()=>({createClient:()=>{const c=mkClient();c.auth.signInWithPassword=async()=>({data:{},error:{message:'captcha verification process failed',code:'captcha_failed',status:400}});return c;}}),storage:mem()});
  await assert.rejects(()=>auth.signIn('Ben','12345678','tok'),e=>e.code==='captchafail'&&!e.message.includes('12345678'));
  /* CAPTCHA-Fehler beim Prüfen des alten Passworts ist kein "Passwort falsch" */
  s.c.auth.signInWithPassword=async()=>({data:{},error:{message:'captcha verification process failed',code:'captcha_failed',status:400}});
  const s4=setup({session:true});await s4.acc.login('Ben',OLD,'a');
  s4.c.auth.signInWithPassword=s.c.auth.signInWithPassword;
  await assert.rejects(()=>s4.acc.changePassword(OLD,NEW,'b'),e=>e.code==='captchafail');
}

/* ---- Bibliothek: lokal, lädt ohne Netz ---- */
{
  const fetched=[];globalThis.fetch=(...a)=>{fetched.push(a[0]);return Promise.reject(new TypeError('Failed to fetch'));};
  const lib=await import('../vendor/supabase/supabase.mjs');
  assert.equal(typeof lib.createClient,'function');
  assert.equal(fetched.length,0,'Laden der Bibliothek macht keine Netzaufrufe');
}
console.log('konto.test.mjs ok');
