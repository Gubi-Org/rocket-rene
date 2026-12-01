/* Jede JS-Datei im Spiel muss sich parsen lassen (auch Module, die am DOM hängen und in keinem anderen Test geladen werden). node tests/syntax.test.mjs */
import {execFileSync} from 'node:child_process';
import {readdirSync,statSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const files=[];
(function walk(d){for(const n of readdirSync(d)){const p=join(d,n);if(statSync(p).isDirectory())walk(p);else if(n.endsWith('.js'))files.push(p);}})(join(ROOT,'js'));
const bad=[];
for(const f of files){try{execFileSync(process.execPath,['--check',f],{stdio:'pipe'});}catch(e){bad.push(f.slice(ROOT.length+1)+': '+String(e.stderr).split('\n').find(l=>/Error/.test(l)));}}
if(bad.length){console.error(bad.join('\n'));process.exit(1);}
if(files.length<40)throw new Error('zu wenige Dateien gefunden: '+files.length);
console.log('syntax OK ('+files.length+' Dateien)');
