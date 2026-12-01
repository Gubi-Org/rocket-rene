/* ---------- Einstellungsseite (Reiter) ----------
   Baut sich generisch aus settings.js auf: SETTINGS_TABS (Reiter), settingsFor(tab) (Einträge mit label, type, options/min/max/step/unit, hint,
   value), setSetting, onSettingChange, resetSettings. Fehlen diese Erweiterungen, greift ein Rückfall auf die bisherigen Einträge (SCHEMA).
   Der Reiter 'tasten' zeigt einen Platzhalter und die aktuelle Belegung (Vorlage #tpKeys in index.html).
   Die Steuerelemente: Segmente (.seg), Schalter (.switch, role=switch), Schieberegler (input[type=range] mit Wertanzeige).
   Controller: links/rechts ändert den Wert (menunav.js), LB/RB wechselt den Reiter. */
import {$} from './util.js';
import * as S from './settings.js';
import {normalizeTabs,controlSpec,fallbackItems,roundTo,formatRange} from './lobby/logic.js';

let tab='grafik',built=false,controls=new Map(),offChange=null;

const tabs=()=>normalizeTabs(typeof S.SETTINGS_TABS!=='undefined'?S.SETTINGS_TABS:null);
function items(t){
  let list=null;
  if(typeof S.settingsFor==='function'){try{list=S.settingsFor(t);}catch(e){list=null;}}
  if(!Array.isArray(list))list=fallbackItems(S.SCHEMA,S.SETTINGS,t);
  return list.map(controlSpec).filter(c=>c.key).sort((a,b)=>a.order-b.order);
}
const current=key=>{const v=typeof S.getSetting==='function'?S.getSetting(key):S.SETTINGS[key];return v;};
function change(key,v){if(typeof S.setSetting==='function')S.setSetting(key,v);refreshValues();}

/* ---------- Steuerelemente ---------- */
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
function segControl(c,row){
  const seg=el('div','seg');seg.setAttribute('role','group');seg.setAttribute('aria-label',c.label);
  for(const o of c.options){const b=el('button',null,o.label);b.type='button';b.dataset.v=String(o.value);b.onclick=()=>change(c.key,o.value);seg.append(b);}
  const upd=v=>{for(const b of seg.children){const on=b.dataset.v===String(v);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');}};
  row.append(seg);return upd;
}
function switchControl(c,row,lab){
  const b=el('button','switch');b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-labelledby',lab.id);
  const track=el('i');track.setAttribute('aria-hidden','true');const txt=el('span','swTxt');b.append(track,txt);
  b.onclick=()=>change(c.key,b.getAttribute('aria-checked')!=='true');
  const upd=v=>{b.setAttribute('aria-checked',v?'true':'false');txt.textContent=v?'An':'Aus';};
  row.append(b);return upd;
}
function rangeControl(c,row,lab){
  const wrap=el('div','rangeWrap');
  const inp=el('input');inp.type='range';inp.min=c.min;inp.max=c.max;inp.step=c.step;inp.setAttribute('aria-labelledby',lab.id);
  const out=el('output','rangeOut');
  inp.addEventListener('input',()=>{const v=roundTo(+inp.value,c.step);out.textContent=formatRange(Object.assign({},c,{value:v}));fillRange(inp);change(c.key,v);});
  wrap.append(inp,out);row.append(wrap);
  return v=>{if(document.activeElement!==inp||+inp.value!==v)inp.value=v;out.textContent=formatRange(Object.assign({},c,{value:v}));fillRange(inp);};
}
/* Füllung links vom Regler (CSS-Variable) */
function fillRange(inp){const a=+inp.min,b=+inp.max;inp.style.setProperty('--fill',(b>a?(inp.value-a)/(b-a)*100:0)+'%');}

function buildTab(t){
  const body=$('#stBody');body.textContent='';controls=new Map();
  if(t==='tasten'){
    const tp=$('#tpKeys');if(tp)body.append(tp.content.cloneNode(true));
    $('#stReset').classList.add('hidden');return;
  }
  const list=items(t);
  $('#stReset').classList.toggle('hidden',!list.length);
  if(!list.length){body.append(el('p','stSoon','Hier gibt es noch nichts einzustellen.'));return;}
  list.forEach((c,i)=>{
    const row=el('div','stRow');
    const lab=el('label',null,c.label);lab.id='stL'+i;
    row.append(lab);
    let upd;
    if(c.kind==='seg')upd=segControl(c,row);else if(c.kind==='range')upd=rangeControl(c,row,lab);else upd=switchControl(c,row,lab);
    if(c.hint){const h=el('p','stHint',c.hint);row.append(h);}
    body.append(row);
    controls.set(c.key,upd);upd(current(c.key)!==undefined?current(c.key):c.value);
  });
}
function refreshValues(){for(const [k,upd] of controls){const v=current(k);if(v!==undefined)upd(v);}}

/* ---------- Reiter ---------- */
function buildTabs(){
  const wrap=$('#stTabs');wrap.textContent='';
  for(const t of tabs()){
    const b=el('button','tab',t.label);b.type='button';b.id='stTab_'+t.id;b.dataset.tab=t.id;b.setAttribute('role','tab');
    b.onclick=()=>openTab(t.id);wrap.append(b);
  }
}
export function openTab(id){
  const list=tabs();if(!list.some(t=>t.id===id))id=list[0].id;
  tab=id;
  for(const b of $('#stTabs').children){const on=b.dataset.tab===id;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');b.tabIndex=on?0:-1;}
  $('#stBody').setAttribute('aria-labelledby','stTab_'+id);
  buildTab(id);
}
function reset(){
  const keys=[...controls.keys()];
  if(typeof S.resetSettings==='function')S.resetSettings(tab);
  else for(const k of keys){const sc=S.SCHEMA&&S.SCHEMA[k];if(sc)change(k,sc.def);}
  refreshValues();
}

/* ---------- Einstieg ---------- */
export function initSettingsUI(){
  if(built)return;built=true;
  buildTabs();
  $('#stReset').onclick=reset;
  if(typeof S.onSettingChange==='function'){try{offChange=S.onSettingChange(()=>refreshValues());}catch(e){offChange=null;}}
}
/* Dieselbe Einstellungsseite im Spiel: die Tafel (#stPanel) wird in ein Overlay umgehängt und beim Schließen zurückgesetzt (ein DOM, eine Logik) */
let home=null;
export function mountSettings(host){
  const p=$('#stPanel');if(!p||!host)return;
  if(!home)home={parent:p.parentNode,next:p.nextSibling};
  host.append(p);enterSettings();
}
export function unmountSettings(){
  const p=$('#stPanel');if(!p||!home||p.parentNode===home.parent)return;
  home.parent.insertBefore(p,home.next&&home.next.parentNode===home.parent?home.next:null);
}
/* Seite öffnen: zuletzt benutzten Reiter neu aufbauen (Werte können sich anderswo geändert haben) */
export function enterSettings(){initSettingsUI();openTab(tab);}
