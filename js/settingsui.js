/* ---------- Einstellungsseite (Reiter) ----------
   Baut sich generisch aus settings.js auf: SETTINGS_TABS (Reiter), settingsFor(tab) (Einträge mit label, type, options/min/max/step/unit, hint,
   value), setSetting, onSettingChange, resetSettings. Fehlen diese Erweiterungen, greift ein Rückfall auf die bisherigen Einträge (SCHEMA).
   Der Reiter 'tasten' ist die freie Tastenbelegung (Logik in binds.js): Umschalter Tastatur + Maus / Controller, je Aktion zwei Plätze,
   Aktion anklicken und Taste, Maustaste, Knopf oder Stick drücken. Esc bzw. Start bricht ab (beide sind fest fürs Menü und nicht belegbar), nach 8 s
   ohne Eingabe bricht es ebenfalls ab; Entf leert den Platz. Während der Aufnahme ist die Menü-Steuerung stumm (binds.js isCapturing).
   Die Steuerelemente: Segmente (.seg), Schalter (.switch, role=switch), Schieberegler (input[type=range] mit Wertanzeige).
   Controller: links/rechts ändert den Wert (menunav.js), LB/RB wechselt den Reiter. */
import {$} from './util.js';
import * as S from './settings.js';
import {pickPad,readPad} from './gamepad.js';
import * as BD from './binds.js';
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
  const body=$('#stBody');cancelCap();body.textContent='';controls=new Map();
  if(t==='tasten'){buildKeys(body);$('#stReset').classList.add('hidden');return;}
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

/* ---------- Tastenbelegung ---------- */
const CAP_MS=8000;
let bindDev='kb',cap=null,bindRoot=null;
const dupNames=(b,dev,act,input)=>BD.conflictsFor(b,dev,act,input).map(a=>BD.ACTIONS.find(x=>x.id===a).label);
function buildKeys(body){
  bindRoot=el('div','bindWrap');
  const seg=el('div','seg');seg.setAttribute('role','group');seg.setAttribute('aria-label','Gerät');
  for(const d of BD.DEVICES){
    const b=el('button',null,BD.DEVICE_LABEL[d]);b.type='button';b.dataset.v=d;
    b.onclick=()=>{cancelCap();bindDev=d;renderBinds();};seg.append(b);
  }
  const intro=el('p','stHint');intro.id='bindIntro';
  const warn=el('p','bindWarnBar hidden');warn.id='bindWarn';warn.setAttribute('role','status');
  const msg=el('p','bindMsg');msg.id='bindMsg';msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  const list=el('div','bindList');list.id='bindList';
  const foot=el('div','bindFoot');const rs=el('button','btn ghost');rs.type='button';rs.id='bindReset';rs.onclick=()=>{cancelCap();BD.setBinds(BD.resetDevice(BD.getBinds(),bindDev));renderBinds();say('Standardbelegung wiederhergestellt.');};
  foot.append(rs);
  bindRoot.append(seg,intro,warn,msg,list,foot);
  body.append(bindRoot);
  const tp=$('#tpKeys');if(tp)body.append(tp.content.cloneNode(true));
  renderBinds();
}
const say=t=>{const m=$('#bindMsg');if(m)m.textContent=t||'';};
/* Liste neu aufbauen; focus = {act,slot,clr}: danach dieses Element fokussieren (nach einer Änderung, damit der Fokus nicht verloren geht) */
function renderBinds(focus){
  if(!bindRoot||!bindRoot.isConnected)return;
  const dev=bindDev,B=BD.getBinds(),dups=BD.findDuplicates(B,dev),list=$('#bindList');
  for(const b of bindRoot.querySelectorAll('.seg button')){const on=b.dataset.v===dev;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');}
  $('#bindIntro').textContent=dev==='kb'
    ?'Aktion anklicken, dann die neue Taste oder Maustaste drücken. Gas und Bremse nicken in der Luft zusätzlich mit.'
    :'Aktion anklicken, dann den neuen Knopf drücken oder den linken Stick in eine Richtung schieben. Trigger (LT, RT) funktionieren analog.';
  $('#bindReset').textContent='Standard wiederherstellen ('+BD.DEVICE_LABEL[dev]+')';
  $('#bindReset').disabled=BD.isDefault(B,dev);
  const n=dups.size,w=$('#bindWarn');w.classList.toggle('hidden',!n);
  w.textContent=n?(n===1?'1 Taste ist doppelt belegt (orange markiert).':n+' Tasten sind doppelt belegt (orange markiert).')+' Das Spiel nimmt dann beide Aktionen gleichzeitig.':'';
  list.textContent='';
  let grp=null;
  BD.ACTIONS.forEach(a=>{
    if(a.group!==grp){grp=a.group;list.append(el('h3','bindGroup',grp));}
    const row=el('div','bindRow');row.dataset.act=a.id;
    const name=el('div','bindName');name.append(el('span','bindLab',a.label));
    if(a.sub)name.append(el('span','bindSub',a.sub));
    const slots=el('div','bindSlots');
    const fx=BD.FIXED[dev]&&BD.FIXED[dev][a.id];
    if(fx)for(const f of fx){const c=el('span','bindFixedChip',BD.inputLabel(f));c.title='Fest, nicht umbelegbar';slots.append(c);}
    const cur=BD.slotsOf(B,dev,a.id),conflicts=new Set();
    cur.forEach((inp,i)=>{
      const b=el('button','bindSlot');b.type='button';b.dataset.slot=String(i);
      const dn=dupNames(B,dev,a.id,inp);
      const lab=inp?BD.inputLabel(inp):'frei';
      b.textContent=lab;b.classList.toggle('empty',!inp);b.classList.toggle('dup',dn.length>0);
      b.setAttribute('aria-label',a.label+', Platz '+(i+1)+': '+(inp?lab:'frei')+(dn.length?', doppelt mit '+dn.join(', '):'')+'. Zum Ändern auswählen.');
      for(const x of dn)conflicts.add(x);
      b.onclick=()=>startCap(a.id,i,b);slots.append(b);
    });
    const clr=el('button','bindClr','×');clr.type='button';clr.setAttribute('aria-label',a.label+' leeren');clr.title='Leeren';
    clr.disabled=!cur.some(Boolean);clr.onclick=()=>{cancelCap();BD.setBinds(BD.withCleared(BD.getBinds(),dev,a.id));renderBinds({act:a.id,clr:true});};
    slots.append(clr);
    if(conflicts.size)name.append(el('span','bindWarn','Doppelt mit: '+[...conflicts].join(', ')));
    row.append(name,slots);list.append(row);
  });
  if(focus){
    const r=list.querySelector('[data-act="'+focus.act+'"]');
    const t=r&&(focus.clr&&!r.querySelector('.bindClr').disabled?r.querySelector('.bindClr'):r.querySelector('[data-slot="'+(focus.slot||0)+'"]'));
    if(t)try{t.focus();}catch(e){}
  }
}
/* ---- Aufnahme ---- */
function startCap(act,slot,btn){
  cancelCap();
  const dev=bindDev,def=BD.ACTIONS.find(x=>x.id===act);
  cap={act,slot,dev,btn,timer:0,raf:0,off:[],armed:false,prevDown:null,prevAx:{}};
  BD.setCapturing(true);
  btn.classList.add('listen');btn.textContent=dev==='kb'?'Taste drücken …':'Knopf drücken …';
  say('„'+def.label+'“: '+(dev==='kb'?'Taste oder Maustaste drücken. Esc bricht ab, Entf leert den Platz.':'Knopf oder Stick drücken. Start bricht ab.')+' Ohne Eingabe bricht es nach 8 Sekunden ab.');
  cap.timer=setTimeout(()=>{if(cap){say('Abgebrochen (keine Eingabe).');endCap(true);}},CAP_MS);
  const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
  const onKey=e=>{
    stop(e);if(e.repeat||!cap)return;
    const r=BD.captureKey(e.code);
    if(r.kind==='cancel'){say('Abgebrochen.');endCap(true);}
    else if(r.kind==='clear')commit(null);
    else if(r.kind==='reserved')say('„'+BD.inputLabel(r.input)+'“ ist fest vergeben und lässt sich nicht belegen. Andere Taste drücken oder Esc zum Abbrechen.');
    else commit(r.input);
  };
  const onMouse=e=>{
    if(!cap||cap.dev!=='kb')return;
    const r=BD.captureMouse(e.button);if(r.kind!=='set')return;
    stop(e);
    /* Der folgende click würde sonst einen Knopf unter dem Zeiger auslösen */
    const eat=ev=>{ev.stopPropagation();ev.preventDefault();};addEventListener('click',eat,true);setTimeout(()=>removeEventListener('click',eat,true),400);
    commit(r.input);
  };
  addEventListener('keydown',onKey,true);addEventListener('mousedown',onMouse,true);
  cap.off.push(()=>removeEventListener('keydown',onKey,true),()=>removeEventListener('mousedown',onMouse,true));
  /* Controller: erst warten, bis alles losgelassen ist (der startende Druck zählt nicht), dann die erste neue Eingabe */
  const tick=()=>{
    if(!cap)return;cap.raf=requestAnimationFrame(tick);
    let gp=null;try{gp=pickPad();}catch(e){}
    const c=gp?readPad(gp,.1):null;if(!c)return;
    if(!cap.armed){if(BD.padNeutral(c)){cap.armed=true;cap.prevDown=c.down.slice();}return;}
    const r=BD.capturePad(c,cap.prevDown,cap.prevAx);
    cap.prevDown=c.down.slice();cap.prevAx={'a:0-':-c.lx>=.7,'a:0+':c.lx>=.7,'a:1-':-c.ly>=.7,'a:1+':c.ly>=.7};
    if(!r)return;
    if(r.kind==='cancel'){say('Abgebrochen.');endCap(true);}
    else if(r.kind==='set'&&cap.dev==='pad')commit(r.input);
  };
  cap.raf=requestAnimationFrame(tick);
}
function commit(input){
  if(!cap)return;
  const {act,slot,dev}=cap,B=BD.getBinds(),before=BD.slotsOf(B,dev,act)[slot];
  BD.setBinds(BD.withSlot(B,dev,act,slot,input));
  const def=BD.ACTIONS.find(x=>x.id===act),dn=input?dupNames(BD.getBinds(),dev,act,input):[];
  say(input?'„'+def.label+'“ = '+BD.inputLabel(input)+(dn.length?'. Achtung: doppelt mit '+dn.join(', ')+'.':'.'):'„'+def.label+'“: Platz '+(slot+1)+' geleert'+(before?'.':' (war schon frei).'));
  endCap(false,{act,slot});
}
/* Aufnahme beenden. Das Menü bleibt noch kurz stumm, damit derselbe Druck nicht gleich wieder etwas im Menü auslöst. */
function endCap(rerender,focus){
  const c=cap;if(!c)return;cap=null;
  clearTimeout(c.timer);cancelAnimationFrame(c.raf);for(const f of c.off)f();
  setTimeout(()=>{if(!cap)BD.setCapturing(false);},250);
  if(c.btn&&c.btn.isConnected)renderBinds(focus||{act:c.act,slot:c.slot});
}
function cancelCap(){if(cap)endCap(false);}
export const cancelKeyCapture=cancelCap;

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
  cancelCap();const p=$('#stPanel');if(!p||!home||p.parentNode===home.parent)return;
  home.parent.insertBefore(p,home.next&&home.next.parentNode===home.parent?home.next:null);
}
/* Seite öffnen: zuletzt benutzten Reiter neu aufbauen (Werte können sich anderswo geändert haben) */
export function enterSettings(){initSettingsUI();openTab(tab);}
