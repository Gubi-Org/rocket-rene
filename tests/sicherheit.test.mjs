/* Sicherheit der Konten: kein Geheimnis im Repo, Supabase nur bei Bedarf. node tests/sicherheit.test.mjs
   Suchbegriffe werden aus Teilen zusammengesetzt, damit sich dieser Test nicht selbst findet. Liest nie tools/.env.local. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_PROJECT_REF,PSEUDO_MAIL_DOMAIN} from '../js/config/supabase.js';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const git=a=>execFileSync('git',a,{cwd:ROOT,encoding:'utf8'}).split('\0').filter(Boolean);
/* getrackte und neue (noch nicht getrackte, nicht ignorierte) Dateien */
const files=[...new Set([...git(['ls-files','-z']),...git(['ls-files','-z','--others','--exclude-standard'])])].filter(f=>existsSync(join(ROOT,f)));
assert.ok(files.length>50);
assert.ok(!files.some(f=>/\.env\.local$/.test(f)),'.env.local darf nicht im Repo stehen');
const isBin=f=>/\.(woff2?|png|jpg|ico)$/i.test(f);
const secretKey=new RegExp('sb_'+'secret_(?!HIER_EINTRAGEN)[A-Za-z0-9_-]{8,}');
const jwt=/eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/;
const bad=[];
for(const f of files){
  if(isBin(f))continue;
  const t=readFileSync(join(ROOT,f),'utf8');
  if(secretKey.test(t))bad.push(f+': Secret key');
  if(jwt.test(t))bad.push(f+': JWT/Schlüssel (eyJ…)');
  if(/service_role/.test(t)&&/^(js\/|css\/|index\.html|vorschau\.html)/.test(f))bad.push(f+': service_role im Browser-Code');
}
assert.deepEqual(bad,[]);

/* Keine persönlichen Daten im öffentlichen Repo (nur allgemeine Muster, keine Namen). Muster aus Teilen gebaut, damit der Test sich nicht selbst findet. */
const SEP='[\\\\/]+';
const pathRe=[new RegExp('[A-Za-z]:'+SEP+'Users'+SEP,'i'),new RegExp('/'+'Users/'),new RegExp('/[a-z]/'+'Users/','i'),new RegExp('App'+'Data','i')];
const mailRe=/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const MAIL_OK=[/^contact@gubicraft\.de$/i,/@users\.noreply\.github\.com$/i,/@spieler\.rocketrene\.gubicraft\.de$/i];
const MAIL_VENDOR_OK=[/^team@peerjs\.com$/i,/^lemonad@jovanny\.ru$/i]; /* nur in vendor/: Lizenzköpfe (PeerJS, Schrift-Lizenz) */
const ipRe=/(?<![\w.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\w.])/g;
const isPrivateIp=(a,b)=>a===10||(a===192&&b===168)||(a===172&&b>=16&&b<=31)||(a===100&&b>=64&&b<=127);
const IP_OK={'tests/verbindung.test.mjs':['192.168.'+'1.5']}; /* Beispiel-Kandidat im Verbindungstest */
const hostRe=new RegExp('[A-Za-z0-9-]+\\.ts'+'\\.net\\b','i');
const priv=[];
for(const f of files){
  if(isBin(f))continue;
  const t=readFileSync(join(ROOT,f),'utf8');
  for(const re of pathRe)if(re.test(t))priv.push(f+': lokaler Pfad ('+re.source+')');
  const vendor=f.startsWith('vendor/');
  for(const m of t.match(mailRe)||[]){
    if(MAIL_OK.some(r=>r.test(m)))continue;
    if(vendor&&MAIL_VENDOR_OK.some(r=>r.test(m)))continue;
    priv.push(f+': E-Mail-Adresse '+m);
  }
  for(const m of t.matchAll(ipRe)){
    const o=m.slice(1,5).map(Number);
    if(o.some(n=>n>255)||!isPrivateIp(o[0],o[1]))continue;
    if((IP_OK[f]||[]).includes(m[0]))continue;
    priv.push(f+': private/Tailscale-IP '+m[0]);
  }
  if(hostRe.test(t))priv.push(f+': Tailscale-Hostname');
}
assert.deepEqual(priv,[],'persönliche Daten im Repo');
/* Die Erkennung selbst funktioniert (Beispiele aus Teilen gebaut) */
assert.ok(pathRe[0].test('C'+':\\'+'Users\\x')&&pathRe[1].test('/'+'Users/x')&&pathRe[2].test('/c/'+'Users/x')&&pathRe[3].test('App'+'Data'));
assert.ok(!MAIL_OK.some(r=>r.test('x'+'@example.com'))&&MAIL_OK.some(r=>r.test('12345+x@users.noreply.github.com')));
assert.ok(hostRe.test('pc.tail1234.ts'+'.net'));
assert.ok(isPrivateIp(10,1)&&isPrivateIp(192,168)&&isPrivateIp(172,20)&&isPrivateIp(100,100)&&!isPrivateIp(172,32)&&!isPrivateIp(100,63)&&!isPrivateIp(203,0));
/* Platzhalter in der Vorlage, nie ein echter Key */
const ex=readFileSync(join(ROOT,'tools/.env.example'),'utf8');
assert.ok(ex.includes('HIER_EINTRAGEN')&&!secretKey.test(ex));
/* .env.local ist ignoriert (ohne die Datei zu lesen) */
assert.doesNotThrow(()=>execFileSync('git',['check-ignore','-q','tools/.env.local'],{cwd:ROOT}),'tools/.env.local muss per .gitignore ausgeschlossen sein');

/* Konfiguration */
assert.equal(SUPABASE_URL,'https://'+SUPABASE_PROJECT_REF+'.supabase.co');
assert.ok(SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_'));
assert.equal(PSEUDO_MAIL_DOMAIN,'spieler.rocketrene.gubicraft.de');

/* Die Bibliothek wird nur lazy per import() geladen: kein statischer Import, kein Script-Tag */
const staticImp=/(^|\n)\s*(import|export)\b[^\n;]*\bfrom\s*['"][^'"]*(vendor\/supabase|supabase\.mjs)[^'"]*['"]|import\s*['"][^'"]*vendor\/supabase/;
const dynamic=[];
for(const f of files.filter(f=>/^js\/.*\.js$/.test(f)||/^(index|vorschau)\.html$/.test(f))){
  const t=readFileSync(join(ROOT,f),'utf8');
  assert.ok(!staticImp.test(t),f+': statischer Import von supabase');
  if(/vendor\/supabase/.test(t))dynamic.push(f);
  if(/\.html$/.test(f))assert.ok(!/<script[^>]*supabase/i.test(t),f+': Script-Tag für supabase');
}
assert.deepEqual(dynamic,['js/account/auth.js'],'nur auth.js kennt den Pfad der Bibliothek');
const auth=readFileSync(join(ROOT,'js/account/auth.js'),'utf8');
assert.ok(/=>import\(['"]\.\.\/\.\.\/vendor\/supabase\/supabase\.mjs/.test(auth),'dynamischer import()');
/* main.js hängt nur an js/account/*, nie direkt an der Bibliothek */
const main=readFileSync(join(ROOT,'js/main.js'),'utf8');
assert.ok(!/supabase\.mjs/.test(main));
assert.ok(files.includes('vendor/supabase/supabase.mjs')&&files.includes('vendor/supabase/LICENSE'));
assert.ok(readFileSync(join(ROOT,'THIRD-PARTY.md'),'utf8').includes('vendor/supabase/supabase.mjs'));
/* Cloudflare Turnstile: challenges.cloudflare.com ist der einzige zusätzliche Fremdhost und kommt nur im Code vor (js/account/captcha.js
   und js/config/captcha.js), nie als Script-Tag in den Seiten. Der Site key ist öffentlich; ein Secret key von Turnstile steht nirgends. */
const cfHost=new RegExp('challenges\.cloud'+'flare\.com','i');
const cfFiles=files.filter(f=>!isBin(f)&&!f.startsWith('vendor/')&&cfHost.test(readFileSync(join(ROOT,f),'utf8')));
assert.deepEqual(cfFiles.filter(f=>/^js\//.test(f)||/\.html$/.test(f)&&f!=='datenschutz.html').sort(),['js/account/captcha.js','js/config/captcha.js'],'Turnstile-Host nur im Captcha-Modul und seiner Konfiguration');
const capSrc=readFileSync(join(ROOT,'js/account/captcha.js'),'utf8');
assert.ok(/from '\.\.\/config\/captcha\.js'/.test(capSrc)&&/TURNSTILE_SRC/.test(capSrc),'captcha.js nimmt den Host aus der Konfiguration');
for(const f of ['index.html','vorschau.html'])if(files.includes(f))assert.ok(!/<script[^>]*(cloudflare|turnstile)/i.test(readFileSync(join(ROOT,f),'utf8')),f+': kein Turnstile-Skript');
for(const f of files.filter(f=>/^js\/.*\.js$/.test(f))){
  const t=readFileSync(join(ROOT,f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
  if(f!=='js/account/captcha.js'&&f!=='js/config/captcha.js')assert.ok(!/turnstile\/v0/i.test(t),f+': Turnstile-URL nur in der Konfiguration');
}
const siteKey=/0x4[A-Za-z0-9_-]{15,}/g,keys=[];
for(const f of files){if(isBin(f))continue;for(const m of readFileSync(join(ROOT,f),'utf8').match(siteKey)||[])keys.push(f+': '+m);}
assert.ok(keys.every(k=>k.endsWith('0x4AAAAAAAGbkOjJ7gO8jKP3W')),'nur der öffentliche Site key darf im Repo stehen: '+keys.join(', '));
console.log('sicherheit OK');
