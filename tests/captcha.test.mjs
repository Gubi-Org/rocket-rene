/* Test ohne Browser und ohne Netz: node tests/captcha.test.mjs
   Cloudflare Turnstile: Laden (einmal, mit Zeitlimit, sauberer Fehler), Widget-Optionen, Token/Reset, kein Laden bei Start und Restore. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createCaptcha,scriptLoader} from '../js/account/captcha.js';
import {createAuth,SESSION_KEY} from '../js/account/auth.js';
import {TURNSTILE_SITE_KEY,TURNSTILE_SRC} from '../js/config/captcha.js';
import {MSG} from '../js/account/names.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
assert.equal(TURNSTILE_SITE_KEY,'0x4AAAAAAAGbkOjJ7gO8jKP3W');
assert.equal(TURNSTILE_SRC,'https://challenges.cloudflare.com/turnstile/v0/api.js');

/* Attrappe für das turnstile-Objekt */
const fakeApi=()=>{
  const a={renders:[],resets:[],removes:[],n:0,
    render(el,o){a.renders.push({el,o});return 'w'+(++a.n);},
    reset(id){a.resets.push(id);},remove(id){a.removes.push(id);}};
  return a;
};

/* ---- Laden: einmal, danach Cache ---- */
{
  let loads=0;const api=fakeApi();
  const c=createCaptcha({load:async()=>{loads++;return api;}});
  assert.equal(c.isLoaded(),false);assert.equal(loads,0,'Erzeugen lädt nichts');
  const [a,b]=await Promise.all([c.ensureLoaded(),c.ensureLoaded()]);
  assert.equal(a,api);assert.equal(b,api);assert.equal(loads,1,'parallel: nur ein Laden');
  await c.ensureLoaded();assert.equal(loads,1,'danach aus dem Cache');assert.ok(c.isLoaded());
}
/* ---- Laden scheitert (Adblocker, offline): saubere Meldung, nächster Versuch möglich ---- */
{
  const c=createCaptcha({load:async()=>{throw new Error('captcha-script');}});
  await assert.rejects(()=>c.ensureLoaded(),e=>e.name==='AccountError'&&e.code==='captchaload'&&e.message===MSG.captchaload);
  await assert.rejects(()=>c.mount({}),e=>e.code==='captchaload');
  assert.ok(/Ohne Konto kannst du ganz normal spielen/.test(MSG.captchaload)&&/Cloudflare/.test(MSG.captchaload));
}
{
  let n=0;const api=fakeApi();
  const c=createCaptcha({load:()=>{if(++n===1)return Promise.reject(new Error('x'));return Promise.resolve(api);}});
  await assert.rejects(()=>c.ensureLoaded(),e=>e.code==='captchaload');
  assert.equal(await c.ensureLoaded(),api,'zweiter Versuch klappt');assert.equal(n,2);
}
/* Zeitlimit */
{
  const c=createCaptcha({load:()=>new Promise(()=>{}),timeout:20});
  await assert.rejects(()=>c.ensureLoaded(),e=>e.code==='captchaload');
}
/* Skript geladen, aber ohne brauchbares turnstile-Objekt */
{
  const c=createCaptcha({load:async()=>({})});
  await assert.rejects(()=>c.ensureLoaded(),e=>e.code==='captchaload');
}
/* render wirft */
{
  const api=fakeApi();api.render=()=>{throw new Error('boom');};
  const c=createCaptcha({load:async()=>api});
  await assert.rejects(()=>c.mount({}),e=>e.code==='captchaload');
}

/* ---- Widget: Optionen, Token, Reset ---- */
{
  const api=fakeApi();const c=createCaptcha({load:async()=>api});const el={};const ev=[];
  const w=await c.mount(el,k=>ev.push(k));
  assert.equal(api.renders.length,1);const o=api.renders[0].o;
  assert.equal(api.renders[0].el,el);
  assert.equal(o.sitekey,TURNSTILE_SITE_KEY);assert.equal(o.theme,'dark');assert.equal(o.language,'de');assert.equal(o.size,'flexible');
  assert.deepEqual(['callback','expired-callback','error-callback'].map(k=>typeof o[k]),['function','function','function']);
  assert.equal(w.getToken(),'');assert.equal(w.ready(),false);
  o.callback('tok-1');assert.equal(w.getToken(),'tok-1');assert.ok(w.ready());assert.deepEqual(ev,['token']);
  w.reset();assert.equal(w.getToken(),'','nach reset kein Token mehr');assert.deepEqual(api.resets,['w1']);assert.equal(ev.at(-1),'reset');
  o.callback('tok-2');o['expired-callback']();assert.equal(w.getToken(),'');assert.equal(ev.at(-1),'expired');
  o.callback('tok-3');o['error-callback']();assert.equal(w.getToken(),'');assert.equal(ev.at(-1),'error');
  assert.equal(await c.mount(el),w,'pro Container ein Widget');assert.equal(api.renders.length,1);
  const w2=await c.mount({});assert.notEqual(w2,w);assert.equal(c.widgets(),2);
  w.remove();assert.deepEqual(api.removes,['w1']);assert.equal(c.widgets(),1);
  /* ein Fehler in onChange wirft nicht in Cloudflares Callback hinein */
  const w3=await c.mount({},()=>{throw new Error('ui');});api.renders.at(-1).o.callback('x');assert.equal(w3.getToken(),'x');
}

/* ---- Standard-Lader: Skript einmal einfügen (Attrappe für window/document) ---- */
{
  const mkEnv=()=>{const added=[];const win={};
    const doc={head:{appendChild:s=>added.push(s)},createElement:()=>({remove(){this.removed=true;}})};
    return{win,doc,added};};
  /* Erfolg */
  let e=mkEnv();const p=scriptLoader({win:e.win,doc:e.doc})();
  assert.equal(e.added.length,1);const s=e.added[0];
  assert.ok(s.src.startsWith(TURNSTILE_SRC+'?')&&/render=explicit/.test(s.src)&&/onload=rrTurnstileReady/.test(s.src));
  assert.equal(s.async,true);assert.equal(typeof e.win.rrTurnstileReady,'function');
  const api=fakeApi();e.win.turnstile=api;e.win.rrTurnstileReady();assert.equal(await p,api);
  assert.ok(!('rrTurnstileReady' in e.win),'globaler Callback wird aufgeräumt');
  /* schon geladen: kein zweites Skript */
  e=mkEnv();e.win.turnstile=api;assert.equal(await scriptLoader({win:e.win,doc:e.doc})(),api);assert.equal(e.added.length,0);
  /* Blockade (Adblocker): onerror */
  e=mkEnv();const q=scriptLoader({win:e.win,doc:e.doc})();e.added[0].onerror();
  await assert.rejects(q,/captcha-script/);assert.ok(e.added[0].removed,'kaputtes Skript wird entfernt');
  /* Callback ohne turnstile-Objekt */
  e=mkEnv();const q2=scriptLoader({win:e.win,doc:e.doc})();e.win.rrTurnstileReady();await assert.rejects(q2,/captcha-api/);
  /* ohne DOM */
  await assert.rejects(()=>scriptLoader({win:null,doc:null})());
}

/* ---- Datenschutz: nichts wird bei Start, Dialog-Öffnen oder Restore geladen ---- */
{
  /* Restore mit gespeicherter Sitzung: Supabase wird geladen, Turnstile nicht (es gibt keine Verbindung zu captcha.js) */
  const store={d:{[SESSION_KEY]:'{}'},getItem(k){return this.d[k]??null;},setItem(k,v){this.d[k]=v;},removeItem(k){delete this.d[k];}};
  const user={id:'u1',email:'ben@x',user_metadata:{username:'Ben'}};
  const calls=[];
  const client={auth:{getSession:async()=>({data:{session:{user}},error:null}),signInWithPassword:async()=>{calls.push('signIn');return{data:{},error:null};},signUp:async()=>{calls.push('signUp');return{data:{},error:null};},signOut:async()=>({error:null}),onAuthStateChange(){}}};
  const auth=createAuth({load:async()=>({createClient:()=>client}),storage:store});
  assert.equal((await auth.restore()).id,'u1');assert.deepEqual(calls,[],'restore: keine Anmeldung, kein Token');
  for(const f of ['js/account/auth.js','js/account/account.js','js/account/index.js','js/account/sync.js','js/account/names.js','js/main.js']){
    const t=read(f).replace(/\/\*[\s\S]*?\*\//g,'');
    assert.ok(!/captcha\.js|turnstile|challenges\.cloudflare/i.test(t),f+': kennt Turnstile nicht (nur ui.js und captcha.js)');
  }
  /* index.html und vorschau.html: kein Turnstile-Skript, kein Cloudflare-Host */
  for(const f of ['index.html','vorschau.html'].filter(f=>existsSync(new URL('../'+f,import.meta.url)))){
    const t=read(f);
    assert.ok(!/challenges\.cloudflare\.com|turnstile\/v0|api\.js/i.test(t),f+': kein Turnstile-Skript');
    assert.ok(!/<script[^>]*cloudflare/i.test(t),f);
  }
  /* ui.js: lädt beim Import nichts; Laden nur über arm() (Fokus in ein Feld, Öffnen von Passwort/Löschen oder Absenden) */
  const ui=read('js/account/ui.js').replace(/\/\*[\s\S]*?\*\//g,'');
  assert.ok(/import \{captcha\} from '\.\/captcha\.js'/.test(ui));
  assert.equal((ui.match(/captcha\.mount\(/g)||[]).length,1,'mount nur in arm()');
  assert.ok(!/captcha\.ensureLoaded\(/.test(ui));
  assert.ok(/addEventListener\('focusin'[^\n]*matches\('input'\)[^\n]*arm\('main'\)/.test(ui),'Anmelden/Registrieren: erst beim Fokus in ein Eingabefeld');
  assert.ok(/if\(which==='pw'\|\|which==='del'\)arm\(which\)/.test(ui),'Passwort ändern / Konto löschen: beim Öffnen');
  const onOpen=/accountHook\.onOpen=\(\)=>\{[^}]*\}/.exec(ui)[0];
  assert.ok(!/arm\(/.test(onOpen),'Konto-Dialog öffnen lädt nichts');
  /* Token an die Logikschicht, nach jedem Versuch Reset */
  assert.ok(/account\.register\(name,pw,registerExtras\(\),tok\)/.test(ui)&&/account\.login\(name,pw,tok\)/.test(ui));
  assert.ok(/account\.changePassword\(o,n,tok\)/.test(ui)&&/account\.deleteAccount\(pw,true,tok\)/.test(ui));
  assert.ok(/finally\{busy=false;go\.classList\.remove\('busy'\);capReset\('main'\)/.test(ui));
  assert.ok(/finally\{busy=false;capReset\('pw'\)/.test(ui)&&/finally\{busy=false;capReset\('del'\)/.test(ui));
  /* Knopf gesperrt, bis ein Token da ist */
  assert.ok(/go\.disabled=!capReady\(k\)/.test(ui));
  assert.ok(ui.includes('Sicherheitsprüfung läuft …'));
  /* Markup: Container in allen Formularen, kein Inline-Style */
  const html=read('index.html');
  for(const id of ['acCapBox','acPwCapBox','acDelCapBox'])assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(html.includes('Zum Schutz vor Bots prüft Cloudflare kurz deinen Browser.'));
  assert.ok(!/<[^>]*id="ac(Pw|Del)?Cap[^"]*"[^>]*style=/.test(html),'kein Inline-Style am Widget');
}
console.log('captcha.test ok');

/* Nach Zeitlimit kein zweites Skript: ein noch ladendes Skript wird weiter abgewartet */
{
  const {scriptLoader:sl}=await import('../js/account/captcha.js');
  const added=[];const win={};const doc={createElement:()=>({}),head:{appendChild:s=>added.push(s)}};
  const load=sl({win,doc,src:'https://challenges.cloudflare.com/turnstile/v0/api.js',cb:'cbTest'});
  const p1=load(),p2=load();
  if(added.length!==1)throw new Error('zweites Skript eingefügt: '+added.length);
  if(p1!==p2)throw new Error('zweiter Aufruf soll dasselbe Laden abwarten');
  win.turnstile={render(){},reset(){},remove(){}};win.cbTest();
  if((await p1)!==win.turnstile)throw new Error('Turnstile-Objekt fehlt');
  if((await load())!==win.turnstile||added.length!==1)throw new Error('nach dem Laden kein neues Skript');
  const added2=[];const win2={};const doc2={createElement:()=>({remove(){}}),head:{appendChild:s=>added2.push(s)}};
  const load2=sl({win:win2,doc:doc2,cb:'cbTest2'});
  const q=load2();added2[0].onerror();await q.then(()=>{throw new Error('soll scheitern');},()=>{});
  load2();if(added2.length!==2)throw new Error('nach Fehler soll ein neuer Versuch möglich sein');
  console.log('captcha: Skript wird nicht doppelt geladen OK');
}
