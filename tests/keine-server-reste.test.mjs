/* Das Spiel nutzt keinen Server für Spielerdaten: kein Rest davon darf im Repo stehen. node tests/keine-server-reste.test.mjs
   Die Suchbegriffe werden aus Teilen zusammengesetzt, damit sich dieser Test nicht selbst findet (er schließt sich zusätzlich aus). */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const SELF='tests/keine-server-reste.test.mjs';
const terms=[['supa','base'],['ybh','waum'],['sb_','publishable'],['sb_','secret'],['spieler.','rocketrene'],['datenschutz','.html'],['supabase','.co']].map(p=>p.join('').toLowerCase());
const files=execFileSync('git',['ls-files','-z'],{cwd:ROOT,encoding:'utf8'}).split('\0').filter(f=>f&&f!==SELF);
assert.ok(files.length>50);
const hits=[];
for(const f of files){
  if(!existsSync(join(ROOT,f)))continue; /* getrackt, aber lokal gelöscht */
  const low=readFileSync(join(ROOT,f)).toString('latin1').toLowerCase();
  const name=f.toLowerCase();
  for(const t of terms){
    if(low.includes(t))hits.push(f+': '+t);
    if(name.includes(t))hits.push(f+' (Name): '+t);
  }
}
assert.deepEqual(hits,[]);
const bad=['vendor/'+'supa'+'base','js/account','tools/admin.mjs','supa'+'base'];
for(const b of bad){
  assert.equal(existsSync(join(ROOT,b)),false,b+' darf nicht existieren');
  assert.equal(files.some(f=>f===b||f.startsWith(b+'/')),false,b+' darf nicht getrackt sein');
}
console.log('keine-server-reste OK');
