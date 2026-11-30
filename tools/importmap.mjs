/* Schreibt die versionierte Import-Map in index.html und vorschau.html neu.
   Aufruf im Projektordner:  node tools/importmap.mjs
   Warum: GitHub Pages cached Dateien ~10 min. Ohne Version könnte der Browser nach einem Update
   alte und neue Module mischen (SyntaxError: ... does not provide an export named ...).
   Mit der Map hat jede JS-Datei dieselbe ?v=<GAME_VERSION>-URL, also kommen alle aus derselben Version. */
import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
export const THREE_FILE='vendor/three/three.module.js';
export const PAGES=[
  {file:'index.html',entry:'js/main.js'},
  {file:'vorschau.html',entry:'js/vorschau.js'}
];
export const CSS=['css/fonts.css','css/style.css'];

export function readVersion(root=ROOT){
  const m=/GAME_VERSION\s*=\s*'([^']+)'/.exec(readFileSync(join(root,'js/config/version.js'),'utf8'));
  if(!m)throw new Error('GAME_VERSION in js/config/version.js nicht gefunden');
  return m[1];
}
function walk(dir,out){
  for(const n of readdirSync(dir).sort()){
    const p=join(dir,n);
    if(statSync(p).isDirectory())walk(p,out);else if(n.endsWith('.js'))out.push(relative(ROOT,p).split(String.fromCharCode(92)).join('/'));
  }
  return out;
}
/* alle JS-Dateien unter js/ plus das Three-Modul, relativ zum Projektordner */
export function listFiles(){return [...walk(join(ROOT,'js'),[]),THREE_FILE].sort();}
export function buildMap(version,files=listFiles()){
  const imports={};
  for(const f of files)imports['./'+f]='./'+f+'?v='+version;
  return {imports};
}
export function mapBlock(version){
  const json=JSON.stringify(buildMap(version).imports,null,1).replace(/^\{\n|\n\}$/g,'');
  return '<script type="importmap">\n{"imports":{\n'+json+'\n}}\n</script>';
}
export function entryBlock(entry){return '<script type="module">import \'./'+entry+'\';</script>';}

function replaceBetween(html,name,body,file){
  const a='<!-- '+name+':start -->',b='<!-- '+name+':end -->';
  const i=html.indexOf(a),j=html.indexOf(b);
  if(i<0||j<i)throw new Error(file+': Marker '+a+' / '+b+' fehlen');
  return html.slice(0,i+a.length)+'\n'+body+'\n'+html.slice(j);
}
export function renderPage(html,page,version){
  html=replaceBetween(html,'importmap',mapBlock(version),page.file);
  html=replaceBetween(html,'entry',entryBlock(page.entry),page.file);
  for(const c of CSS){
    const start='href="'+c;
    let i=0;
    while((i=html.indexOf(start,i))>=0){
      const end=html.indexOf('"',i+start.length);
      html=html.slice(0,i)+start+'?v='+version+html.slice(end);
      i+=start.length;
    }
  }
  return html;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const v=readVersion();
  for(const p of PAGES){
    const path=join(ROOT,p.file);
    const old=readFileSync(path,'utf8');
    const neu=renderPage(old,p,v);
    if(neu!==old)writeFileSync(path,neu);
    console.log(p.file+': '+(neu!==old?'aktualisiert':'unverändert')+' (Version '+v+')');
  }
  console.log(listFiles().length+' Einträge in der Import-Map.');
}
