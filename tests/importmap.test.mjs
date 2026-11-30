/* Prüft die versionierte Import-Map (siehe tools/importmap.mjs) */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readVersion,listFiles,PAGES,CSS,THREE_FILE} from '../tools/importmap.mjs';
import {NET} from '../js/config/net.js';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const HINT=' -> bitte "node tools/importmap.mjs" ausführen';
const V=readVersion();
const files=listFiles();
assert.ok(files.includes(THREE_FILE)&&files.includes('js/main.js'),'Dateiliste unvollständig');

for(const p of PAGES){
  const html=readFileSync(join(ROOT,p.file),'utf8');
  const m=/<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m,p.file+': keine Import-Map gefunden'+HINT);
  const imports=JSON.parse(m[1]).imports;
  /* vor dem ersten Modul-Skript */
  assert.ok(html.indexOf('type="importmap"')<html.indexOf('type="module"'),p.file+': Import-Map muss vor dem ersten Modul stehen');
  for(const f of files){
    const v=imports['./'+f];
    assert.ok(v,p.file+': Eintrag für '+f+' fehlt'+HINT);
    assert.equal(v,'./'+f+'?v='+V,p.file+': falsche Version für '+f+' (erwartet '+V+')'+HINT);
  }
  for(const [k,v] of Object.entries(imports)){
    const path=k.replace(/^\.\//,'');
    assert.ok(existsSync(join(ROOT,path)),p.file+': Datei aus der Map existiert nicht: '+k+HINT);
    assert.equal(v,k+'?v='+V,p.file+': Version in der Map stimmt nicht mit GAME_VERSION '+V+' überein: '+k+HINT);
  }
  assert.ok(html.includes("import './"+p.entry+"'"),p.file+': Einstiegsskript '+p.entry+' wird nicht geladen'+HINT);
  assert.ok(!/<script[^>]+src="js\//.test(html),p.file+': Skript ohne Map geladen (src="js/...")');
  for(const c of CSS)if(html.includes('href="'+c))assert.ok(html.includes('href="'+c+'?v='+V+'"'),p.file+': '+c+' ohne ?v='+V+HINT);
}
assert.equal(NET.peerScript.split('?v=')[1],V,'peerScript braucht ?v=GAME_VERSION');
console.log('importmap.test.mjs ok ('+files.length+' Einträge, Version '+V+')');
