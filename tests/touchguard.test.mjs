/* Zoom-Sperre (js/touchguard.js) mit Fake-document, ohne Browser; dazu Textprüfung von Viewport-Meta und Schriftgrößen */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {initTouchGuard} from '../js/touchguard.js';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const mkDoc=()=>{const h={};return{h,addEventListener(n,f,o){(h[n]??=[]).push({f,o});},fire(n,e){e.defaultPrevented=false;e.preventDefault=()=>{e.defaultPrevented=true;};for(const l of h[n]||[])l.f(e);return e;}};};
/* Fake-Element: ids/tags = Selektor-Teile, auf die closest() passt */
const el=(...keys)=>({closest(sel){return sel.split(',').map(s=>s.trim()).some(s=>keys.includes(s))?this:null;}});
const menuBtn=el('button'),field=el('input'),canvas=el('canvas'),plain=el(),stick=el('#stickZone','#touch'),btn=el('button','#tBtns','#touch'),chat=el('button','#touch');

const d=mkDoc();initTouchGuard(d);
for(const n of ['gesturestart','gesturechange','gestureend']){
  assert.equal(d.h[n].length,1);assert.equal(d.h[n][0].o.passive,false,n+' muss passive:false sein');
  assert.ok(d.fire(n,{target:canvas}).defaultPrevented,n+' -> preventDefault');
}
/* Doppeltipp auf Nicht-Eingabeelement */
let a=d.fire('touchend',{target:canvas,timeStamp:1000});assert.ok(!a.defaultPrevented,'einzelner Tipp: kein preventDefault');
a=d.fire('touchend',{target:canvas,timeStamp:1200});assert.ok(a.defaultPrevented,'zweiter Tipp <350 ms: preventDefault');
a=d.fire('touchend',{target:plain,timeStamp:2000});assert.ok(!a.defaultPrevented);
a=d.fire('touchend',{target:plain,timeStamp:2400});assert.ok(!a.defaultPrevented,'zweiter Tipp >=350 ms: erlaubt');
/* Menü: Eingabefeld und Knopf bleiben bedienbar */
for(const t of [field,menuBtn]){
  d.fire('touchend',{target:t,timeStamp:5000});
  assert.ok(!d.fire('touchend',{target:t,timeStamp:5100}).defaultPrevented,'Formular/Knopf im Menü: kein preventDefault');
}
/* Tipp auf Knopf, danach sofort Tipp auf Fläche: kein Sperren durch den Knopf-Tipp */
d.fire('touchend',{target:menuBtn,timeStamp:7000});
assert.ok(!d.fire('touchend',{target:plain,timeStamp:7100}).defaultPrevented);
/* Pinch außerhalb der Steuerung */
assert.ok(d.fire('touchmove',{target:canvas,touches:[1,2],scale:1}).defaultPrevented,'Zwei Finger auf Canvas: blockiert');
assert.ok(d.fire('touchmove',{target:plain,touches:[1],scale:1.4}).defaultPrevented,'scale!==1: blockiert');
assert.ok(!d.fire('touchmove',{target:plain,touches:[1],scale:1}).defaultPrevented,'ein Finger: frei (Menü-Scrollen)');
/* Mehrfach-Touch auf der Steuerung bleibt unberührt */
for(const t of [stick,btn,chat])assert.ok(!d.fire('touchmove',{target:t,touches:[1,2],scale:1}).defaultPrevented,'Steuerung: Mehrfach-Touch nicht blockiert');
/* Steuerung über Pointer-Events: touchstart/touchend abbrechen, Menüs/Canvas nicht */
assert.ok(d.fire('touchstart',{target:stick,touches:[1]}).defaultPrevented);
assert.ok(d.fire('touchstart',{target:btn,touches:[1,2]}).defaultPrevented);
assert.ok(!d.fire('touchstart',{target:menuBtn,touches:[1]}).defaultPrevented,'Menü-Knopf: Klick bleibt');
assert.ok(!d.fire('touchstart',{target:field,touches:[1]}).defaultPrevented);
assert.ok(d.fire('touchend',{target:stick,timeStamp:9000}).defaultPrevented);
/* Chat/Scoreboard-Knöpfe nutzen click: touchend nicht abbrechen (Knopf) */
assert.ok(!d.fire('touchend',{target:chat,timeStamp:9100}).defaultPrevented);
/* Kontextmenü */
assert.ok(d.fire('contextmenu',{target:stick}).defaultPrevented);
assert.ok(d.fire('contextmenu',{target:canvas}).defaultPrevented);
assert.ok(!d.fire('contextmenu',{target:field}).defaultPrevented,'Eingabefeld behält Kontextmenü');

/* Textprüfung: Viewport */
for(const f of ['index.html','vorschau.html']){
  const m=/<meta name="viewport" content="([^"]*)"/.exec(readFileSync(join(ROOT,f),'utf8'));
  assert.ok(m,f+': Viewport-Meta fehlt');
  assert.ok(/maximum-scale=1(,|$)/.test(m[1])&&m[1].includes('user-scalable=no')&&m[1].includes('initial-scale=1'),f+': Viewport ohne Zoom-Sperre: '+m[1]);
}
/* Textprüfung: CSS-Schriftgröße der Eingabefelder >= 16px */
const css=readFileSync(join(ROOT,'css/style.css'),'utf8');
const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m=>({sel:m[1].trim(),body:m[2]}));
let n=0;
for(const r of rules){
  if(!/(^|[\s,])(input|textarea|select|#lbCode|#gaName|#lbLink|#acUser|#acPass)(?![\w-])/.test(r.sel)&&!/\.xblock textarea/.test(r.sel))continue;
  if(/range|thumb|track|::|:focus/.test(r.sel))continue;
  const fs=/font-size:\s*([^;]+)/.exec(r.body)||/font:[^;]*?(\d+(?:\.\d+)?)px/.exec(r.body);
  if(!fs)continue;
  const px=/max\(\s*(\d+)px/.exec(fs[1]||'');const v=px?+px[1]:parseFloat(fs[1]);n++;
  assert.ok(v>=16,'Eingabefeld unter 16px: '+r.sel+' ('+v+')');
}
assert.ok(n>=4,'zu wenige Eingabefeld-Regeln gefunden: '+n);
assert.ok(/html,body\{[^}]*touch-action:manipulation/.test(css),'html/body: touch-action manipulation');
assert.ok(/#c\{[^}]*touch-action:none/.test(css),'Canvas: touch-action none');
console.log('touchguard.test ok ('+n+' Eingabefeld-Regeln geprüft)');
