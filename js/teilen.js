/* Teilen und Kopieren ohne DOM-Abhängigkeit (testbar mit node). Die Aufrufer müssen direkt aus einem Klick/Tipp heraus laufen:
   navigator.share() wird synchron aufgerufen (vor jedem await), sonst lehnt Safari es als "keine Nutzergeste" ab.
   Ergebnis (Promise): 'shared' (Teilen-Menü), 'copied' (in die Zwischenablage), 'abort' (Nutzer hat abgebrochen, kein Fehler), 'manual' (nichts ging, Text markieren) */
const nav0=()=>{try{return globalThis.navigator;}catch(e){return undefined;}};

export function copyText(text,nav=nav0()){
  try{if(nav&&nav.clipboard&&typeof nav.clipboard.writeText==='function')return Promise.resolve(nav.clipboard.writeText(text)).then(()=>'copied',()=>'manual');}catch(e){}
  return Promise.resolve('manual');
}
export function shareLink(url,nav=nav0(),title='Rocket René',text='Mein Spielstand in Rocket René'){
  if(nav&&typeof nav.share==='function'){
    let p;
    try{p=nav.share({title,text,url});}catch(e){p=Promise.reject(e);}
    return Promise.resolve(p).then(()=>'shared',e=>(e&&e.name==='AbortError')?'abort':copyText(url,nav));
  }
  return copyText(url,nav);
}
