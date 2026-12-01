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
console.log('sicherheit OK');
