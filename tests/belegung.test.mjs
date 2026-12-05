/* Test ohne Browser: node tests/belegung.test.mjs
   Freie Tastenbelegung (js/binds.js): Standard = bisherige Belegung, Doppelte, Laden/Speichern, reservierte Wege ins Menü, Aufnahme, Abbildung Ereignis -> Aktion. */
import assert from 'node:assert/strict';
import * as B from '../js/binds.js';
import {PAD,readPad} from '../js/gamepad.js';

const mem=()=>{const d={};return{d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);}};};
const mk0=()=>({index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))});
const def=B.defaultBinds(),L=B.compile(def);
const kbOf=a=>B.slotsOf(def,'kb',a).filter(Boolean),padOf=a=>B.slotsOf(def,'pad',a).filter(Boolean);

/* ---- Standard = bisherige Werte (input.js / gamepad.js vor der Umstellung) ---- */
const OLD_KB={gas:['k:KeyW','k:ArrowUp'],brake:['k:KeyS','k:ArrowDown'],left:['k:KeyA','k:ArrowLeft'],right:['k:KeyD','k:ArrowRight'],boost:['m:0','k:KeyK'],
  slide:['k:ShiftLeft','k:ShiftRight'],jump:['m:2','k:KeyJ'],airRoll:['k:ShiftLeft','k:ShiftRight'],rollL:['k:KeyQ'],rollR:['k:KeyE'],cam:['k:Space'],board:['k:Tab'],
  skipReplay:['k:Enter'],chat1:['k:Digit1'],chat2:['k:Digit2'],chat3:['k:Digit3'],chat4:['k:Digit4'],reset:['k:KeyR'],pause:['k:KeyP'],pitchUp:[],pitchDown:[],airYawL:[],airYawR:[]};
const OLD_PAD={jump:[`b:${PAD.A}`],boost:[`b:${PAD.B}`],slide:[`b:${PAD.X}`],airRoll:[`b:${PAD.X}`],cam:[`b:${PAD.Y}`],rollL:[`b:${PAD.LB}`],rollR:[`b:${PAD.RB}`],
  gas:[`b:${PAD.RT}`],brake:[`b:${PAD.LT}`],left:['a:0-'],right:['a:0+'],pitchUp:['a:1-'],pitchDown:['a:1+'],board:[`b:${PAD.BACK}`],reset:[`b:${PAD.R3}`],
  chat1:[`b:${PAD.UP}`],chat2:[`b:${PAD.RIGHT}`],chat3:[`b:${PAD.DOWN}`],chat4:[`b:${PAD.LEFT}`],skipReplay:[`b:${PAD.A}`],pause:[],airYawL:[],airYawR:[]};
for(const a of B.ACTION_IDS){assert.deepEqual(kbOf(a),OLD_KB[a],'kb '+a);assert.deepEqual(padOf(a),OLD_PAD[a],'pad '+a);}
assert.equal(Object.keys(OLD_KB).length,B.ACTION_IDS.length);
assert.equal(PAD.R3,11);assert.equal(PAD.START,9);
/* Standard ist gültig und hat keine Doppelten (Powerslide/Air Roll teilen sich bewusst Platz) */
for(const d of B.DEVICES){assert.equal(B.findDuplicates(def,d).size,0,'keine Doppelten im Standard '+d);assert.ok(B.isDefault(def,d));
  for(const a of B.ACTION_IDS)for(const s of B.slotsOf(def,d,a))if(s)assert.ok(B.validInput(d,s),s);}
assert.deepEqual(B.FIXED.kb.pause,['k:Escape']);assert.deepEqual(B.FIXED.pad.pause,['b:9']);

/* ---- Abbildung Tastatur/Maus: alter Code (hart verdrahtet) gegen neue Tabelle, alle Teilmengen der belegten Tasten ---- */
const codes=['KeyW','ArrowUp','KeyS','ArrowDown','KeyD','ArrowRight','KeyA','ArrowLeft','KeyJ','KeyK','ShiftLeft','ShiftRight','KeyE','KeyQ','Space','Tab'];
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
for(let n=0;n<2000;n++){
  const k={};for(const c of codes)if(rnd()<.35)k[c]=true;const mask=Math.floor(rnd()*4); /* Bit 1 links, 2 rechts */
  const o={thr:(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0),st:(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0),jump:!!(mask&2)||!!k.KeyJ,boost:!!(mask&1)||!!k.KeyK,
    slide:!!(k.ShiftLeft||k.ShiftRight),roll:(k.KeyE?1:0)-(k.KeyQ?1:0),cam:!!k.Space,board:!!k.Tab};
  const H=a=>B.kbHeld(L,a,k,mask);
  const thr=(H('gas')?1:0)-(H('brake')?1:0),pitch=Math.max(-1,Math.min(1,thr+(H('pitchUp')?1:0)-(H('pitchDown')?1:0)));
  assert.equal(thr,o.thr);assert.equal(pitch,o.thr,'Nicken = Gas/Bremse wie bisher');
  assert.equal((H('right')?1:0)-(H('left')?1:0),o.st);assert.equal(H('jump'),o.jump);assert.equal(H('boost'),o.boost);
  assert.equal(H('slide')||H('airRoll'),o.slide);assert.equal((H('rollR')?1:0)-(H('rollL')?1:0),o.roll);assert.equal(H('cam'),o.cam);assert.equal(H('board'),o.board);
}
/* Powerslide/Air Roll nach Bodenkontakt (wie input.js: onSurf ? slide : airRoll). Standard = gleiche Taste: am Boden und in der Luft identisch zu vorher */
{const sl=(lk,k,onSurf)=>onSurf?B.kbHeld(lk,'slide',k,0):B.kbHeld(lk,'airRoll',k,0);
 for(const onSurf of [true,false])for(const k of [{},{ShiftLeft:true},{ShiftRight:true},{KeyQ:true}])assert.equal(sl(L,k,onSurf),!!(k.ShiftLeft||k.ShiftRight),'Standard unverändert');
 const sp=B.compile(B.withSlot(B.withSlot(def,'kb','slide',0,'k:KeyX'),'kb','airRoll',0,'k:KeyZ'));
 assert.equal(sl(sp,{KeyX:true},true),true);assert.equal(sl(sp,{KeyX:true},false),false,'Powerslide-Taste in der Luft: kein slide');
 assert.equal(sl(sp,{KeyZ:true},false),true);assert.equal(sl(sp,{KeyZ:true},true),false,'Air-Roll-Taste am Boden: kein slide');
 const pc=B.compile(B.withSlot(def,'pad','airRoll',0,'b:10')),c=readPad(Object.assign(mk0(),{}));
 const g2=mk0();g2.buttons[10]={pressed:true,value:1};const c2=readPad(g2);
 assert.equal(B.padHeld(pc,'airRoll',c2),true);assert.equal(B.padHeld(pc,'slide',c2),false);}
/* Maus: Seitentasten und Mitte */
const mb=B.withSlot(def,'kb','cam',0,'m:3');assert.equal(B.kbHeld(B.compile(mb),'cam',{},B.MOUSE_BIT[3]),true);assert.equal(B.kbHeld(B.compile(mb),'cam',{},1),false);
/* Ereignis -> Aktionen */
assert.deepEqual([...B.actionsForKey(L,'KeyR')],['reset']);assert.deepEqual([...B.actionsForKey(L,'KeyJ')],['jump']);assert.deepEqual([...B.actionsForMouse(L,2)],['jump']);
assert.deepEqual([...B.actionsForKey(L,'ShiftLeft')].sort(),['airRoll','slide']);assert.deepEqual([...B.actionsForKey(L,'Digit3')],['chat3']);assert.deepEqual([...B.actionsForKey(L,'KeyP')],['pause']);
assert.deepEqual([...B.actionsForKey(L,'Escape')],[],'Esc ist fest, nicht in der Tabelle');assert.deepEqual([...B.actionsForKey(L,'KeyX')],[]);

/* ---- Controller: alter Code gegen neue Tabelle ---- */
const mk=(over={})=>({index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),...over});
for(let n=0;n<1500;n++){
  const g=mk({axes:[rnd()*2-1,rnd()*2-1,0,0]});
  for(let i=0;i<17;i++){const v=rnd()<.25?(i===6||i===7?rnd():1):0;g.buttons[i]={pressed:v>.5,value:v};}
  const c=readPad(g,.1),sw=new Array(17).fill(false);if(rnd()<.2)sw[PAD.A]=true;
  const d=i=>c.down[i]&&!sw[i],A=a=>B.padAction(L,a,c,sw);
  assert.ok(Math.abs((A('right')-A('left'))-c.steer)<1e-9,'Lenken');assert.ok(Math.abs((A('pitchUp')-A('pitchDown'))-c.pitch)<1e-9,'Nicken');
  assert.ok(Math.abs((A('gas')-A('brake'))-c.thr)<1e-9,'Gas');
  assert.equal(A('jump')>.5,d(PAD.A));assert.equal(A('boost')>.5,d(PAD.B));assert.equal(A('slide')>.5,d(PAD.X));assert.equal(A('cam')>.5,d(PAD.Y));
  assert.equal(A('rollL')>.5,d(PAD.LB));assert.equal(A('rollR')>.5,d(PAD.RB));assert.equal(A('board')>.5,d(PAD.BACK));assert.equal(A('reset')>.5,d(PAD.R3));
  [PAD.UP,PAD.RIGHT,PAD.DOWN,PAD.LEFT].forEach((bi,i)=>assert.equal(A('chat'+(i+1))>.5,d(bi)));
}
/* Trigger auf Knopf legen: analog; Knopf auf Achse: nur die Richtung */
{const t=B.compile(B.withSlot(def,'pad','jump',0,'b:7'));const c=readPad(Object.assign(mk(),{buttons:mk().buttons.map((b,i)=>i===7?{pressed:false,value:.3}:b)}));assert.ok(Math.abs(B.padAction(t,'jump',c)-.3)<1e-9);assert.equal(B.padHeld(t,'jump',c),false);}

/* ---- Doppelte ---- */
{let b=B.withSlot(def,'kb','jump',0,'k:KeyK');const d=B.findDuplicates(b,'kb');assert.deepEqual(d.get('k:KeyK').sort(),['boost','jump']);
 assert.deepEqual(B.conflictsFor(b,'kb','jump','k:KeyK'),['boost']);assert.equal(d.size,1);
 /* gleiche Eingabe zweimal in einer Aktion: der alte Platz wird frei, kein Doppelter */
 b=B.withSlot(def,'kb','rollL',1,'k:KeyQ');assert.deepEqual(B.slotsOf(b,'kb','rollL'),[null,'k:KeyQ']);assert.equal(B.findDuplicates(b,'kb').size,0);
 /* Powerslide getrennt von Air Roll */
 b=B.withSlot(def,'pad','airRoll',0,'b:10');assert.equal(B.findDuplicates(b,'pad').size,0);assert.deepEqual(B.slotsOf(b,'pad','slide'),['b:2',null]);
 b=B.withSlot(b,'pad','rollL',0,'b:10');assert.deepEqual(B.findDuplicates(b,'pad').get('b:10').sort(),['airRoll','rollL']);}
/* Pad-Standard ändern, Tastatur bleibt */
{const b=B.withSlot(def,'pad','jump',0,'b:3');assert.deepEqual(B.slotsOf(b,'kb','jump'),B.slotsOf(def,'kb','jump'));assert.deepEqual(B.findDuplicates(b,'pad').get('b:3').sort(),['cam','jump']);
 assert.ok(!B.isDefault(b,'pad')&&B.isDefault(b,'kb'));const r=B.resetDevice(b,'pad');assert.ok(B.isDefault(r,'pad'));
 const b2=B.resetDevice(B.withSlot(b,'kb','jump',0,'k:KeyY'),'pad');assert.deepEqual(B.slotsOf(b2,'kb','jump')[0],'k:KeyY','Standard nur pro Gerät');}
/* withSlot ändert das Argument nicht, lehnt Ungültiges und Gerätefremdes ab */
{const before=B.serializeBinds(def);B.withSlot(def,'kb','jump',0,'k:KeyY');assert.equal(B.serializeBinds(def),before);
 assert.deepEqual(B.slotsOf(B.withSlot(def,'kb','jump',0,'b:3'),'kb','jump'),B.slotsOf(def,'kb','jump'),'Controller-Knopf nicht auf Tastatur');
 assert.deepEqual(B.slotsOf(B.withSlot(def,'pad','jump',0,'k:KeyY'),'pad','jump'),B.slotsOf(def,'pad','jump'));
 assert.deepEqual(B.slotsOf(B.withCleared(def,'kb','jump'),'kb','jump'),[null,null]);}

/* ---- Menüs bleiben bedienbar: feste Wege sind nicht belegbar ---- */
for(const s of ['k:Escape','k:F3','k:F5','k:F12','k:KeyM','k:KeyH','k:MetaLeft'])assert.ok(B.isReserved(s)&&!B.validInput('kb',s),s);
assert.ok(B.isReserved('b:9')&&!B.validInput('pad','b:9'));assert.ok(B.validInput('kb','k:Enter')&&B.validInput('pad','b:0'),'Enter/A sind belegbar, die Menüs lesen die Belegung nie');
for(const a of B.ACTION_IDS){const b=B.withSlot(B.withSlot(def,'kb',a,0,'k:Escape'),'pad',a,0,'b:9');assert.ok(!B.slotsOf(b,'kb',a).includes('k:Escape'));assert.ok(!B.slotsOf(b,'pad',a).includes('b:9'));}
/* Selbst ein manipulierter Speicher kann Esc/Start nicht wegbelegen */
{const raw={v:1,kb:{jump:['k:Escape','k:F3'],gas:['k:KeyM',null]},pad:{boost:['b:9','b:99'],gas:['b:99']}};const n=B.normalizeBinds(raw);
 assert.deepEqual(B.slotsOf(n,'kb','jump'),[null,null]);assert.deepEqual(B.slotsOf(n,'kb','gas'),[null,null]);assert.deepEqual(B.slotsOf(n,'pad','boost'),[null,null]);
 const l=B.compile(n);assert.deepEqual([...B.actionsForKey(l,'Escape')],[]);}

/* ---- Laden / Speichern ---- */
assert.equal(B.BINDS_KEY,'rocketRene.binds.v1');assert.ok(/^[\x20-\x7e]+$/.test(B.BINDS_KEY));
{const st=mem();assert.ok(B.isDefault(B.loadBindsFrom(st),'kb'),'leer = Standard');
 let b=B.withSlot(B.withSlot(def,'kb','jump',0,'k:KeyY'),'pad','boost',1,'b:5');assert.equal(B.saveBindsTo(b,st),true);
 assert.ok(/^[\x20-\x7e]+$/.test(st.d[B.BINDS_KEY]),'ASCII');
 const r=B.loadBindsFrom(st);assert.deepEqual(B.slotsOf(r,'kb','jump'),['k:KeyY','k:KeyJ']);assert.deepEqual(B.slotsOf(r,'pad','boost'),['b:1','b:5']);assert.equal(B.serializeBinds(r),B.serializeBinds(b));}
for(const raw of ['kaputt{','null','42','{"v":2}','{"v":1}','[]','{"v":1,"kb":5,"pad":null}']){const st=mem();st.d[B.BINDS_KEY]=raw;assert.ok(B.isDefault(B.loadBindsFrom(st),'kb')&&B.isDefault(B.loadBindsFrom(st),'pad'),raw);}
assert.ok(B.isDefault(B.loadBindsFrom({getItem(){throw new Error('x');}}),'kb'),'Speicher wirft');
assert.equal(B.saveBindsTo(def,{setItem(){throw new Error('voll');}}),false);assert.equal(B.saveBindsTo(def,null),false);
/* Teilweise Daten: fehlende Aktionen = Standard, leerer Platz bleibt leer */
{const n=B.normalizeBinds({v:1,kb:{jump:[null,'k:KeyY']}});assert.deepEqual(B.slotsOf(n,'kb','jump'),[null,'k:KeyY']);assert.deepEqual(B.slotsOf(n,'kb','boost'),['m:0','k:KeyK']);}
/* Gemeinsamer Zustand mit Abo */
{const st=mem();let got=0;const off=B.onBindsChange(()=>got++);B.setBinds(B.withSlot(def,'kb','cam',0,'k:KeyC'),st);assert.equal(got,1);assert.deepEqual([...B.actionsForKey(B.lookup(),'KeyC')],['cam']);assert.deepEqual([...B.actionsForKey(B.lookup(),'Space')],[]);
 assert.ok(st.d[B.BINDS_KEY]);off();B.setBinds(def,st);assert.deepEqual([...B.actionsForKey(B.lookup(),'Space')],['cam']);}
/* Aufnahme-Sperre */
assert.equal(B.isCapturing(),false);B.setCapturing(true);assert.equal(B.isCapturing(),true);B.setCapturing(false);

/* ---- Aufnahme (Umbelegen) ---- */
assert.deepEqual(B.captureKey('Escape'),{kind:'cancel'});assert.deepEqual(B.captureKey('Delete'),{kind:'clear'});assert.deepEqual(B.captureKey('Backspace'),{kind:'clear'});
assert.equal(B.captureKey('F3').kind,'reserved');assert.equal(B.captureKey('KeyM').kind,'reserved');assert.deepEqual(B.captureKey('KeyY'),{kind:'set',input:'k:KeyY'});assert.deepEqual(B.captureKey('Enter'),{kind:'set',input:'k:Enter'});
assert.deepEqual(B.captureMouse(0),{kind:'set',input:'m:0'});assert.deepEqual(B.captureMouse(4),{kind:'set',input:'m:4'});assert.equal(B.captureMouse(9).kind,'none');
{const none=readPad(mk());assert.equal(B.capturePad(none,none.down),null);assert.equal(B.padNeutral(none),true);
 const press=(i,v=1)=>{const g=mk();g.buttons[i]={pressed:v>.5,value:v};return readPad(g);};
 assert.deepEqual(B.capturePad(press(3),none.down),{kind:'set',input:'b:3'});assert.equal(B.capturePad(press(3),press(3).down),null,'gehalten zählt nicht');
 assert.deepEqual(B.capturePad(press(7,.9),none.down),{kind:'set',input:'b:7'});assert.deepEqual(B.capturePad(press(9),none.down),{kind:'cancel'},'Start bricht ab');
 assert.deepEqual(B.capturePad(press(1),none.down),{kind:'set',input:'b:1'},'B ist belegbar');
 const st=readPad(mk({axes:[-.9,.1,0,0]}));assert.deepEqual(B.capturePad(st,none.down),{kind:'set',input:'a:0-'});assert.equal(B.capturePad(st,none.down,{'a:0-':true}),null);
 assert.deepEqual(B.capturePad(readPad(mk({axes:[0,-.95,0,0]})),none.down),{kind:'set',input:'a:1-'});assert.equal(B.capturePad(readPad(mk({axes:[.4,0,0,0]})),none.down),null);
 assert.equal(B.padNeutral(press(0)),false);assert.equal(B.padNeutral(readPad(mk({axes:[.9,0,0,0]}))),false);assert.equal(B.capturePad(null,null),null);}

/* ---- Gieren in der Luft (airYawL/airYawR) ---- */
{const d=B.defaultBinds();
 for(const dev of ['kb','pad'])for(const a of ['airYawL','airYawR'])assert.deepEqual(B.slotsOf(d,dev,a),[null,null],'Standard leer '+a);
 const L=B.ACTIONS.filter(a=>a.id.startsWith('airYaw'));assert.equal(L.length,2);assert.ok(L.every(a=>a.group==='Luft'&&a.sub));
 /* belegbar (Taste, Maus, Knopf, Stick-Halbachse), gespeichert, Standard leert wieder */
 let b=B.withSlot(d,'kb','airYawL',0,'k:KeyZ');b=B.withSlot(b,'kb','airYawR',0,'k:KeyC');b=B.withSlot(b,'pad','airYawL',0,'a:0-');b=B.withSlot(b,'pad','airYawR',0,'a:0+');
 const st=mem();B.saveBindsTo(b,st);const r=B.loadBindsFrom(st);
 assert.deepEqual(B.slotsOf(r,'kb','airYawL'),['k:KeyZ',null]);assert.deepEqual(B.slotsOf(r,'pad','airYawR'),['a:0+',null]);
 const lk=B.compile(r);assert.equal(B.kbHeld(lk,'airYawL',{KeyZ:true},0),true);assert.equal(B.kbHeld(lk,'airYawR',{KeyZ:true},0),false);
 assert.equal(B.padAction(lk,'airYawL',{down:[],lx:-.6,ly:0},null),.6);assert.equal(B.padAction(lk,'airYawR',{down:[],lx:-.6,ly:0},null),0);
 assert.ok(B.isDefault(B.resetDevice(B.resetDevice(b,'kb'),'pad'),'kb'));assert.deepEqual(B.slotsOf(B.resetDevice(b,'pad'),'pad','airYawL'),[null,null]);
 /* alte gespeicherte Tabellen ohne die neuen Aktionen laden mit leerem Standard */
 assert.deepEqual(B.slotsOf(B.normalizeBinds({v:1,kb:{jump:['k:KeyY']}}),'kb','airYawR'),[null,null]);
 /* doppelt: gleiche Taste für Lenken und Gieren ist erlaubt, für andere Aktionen nicht */
 const sh=B.withSlot(B.withSlot(d,'kb','airYawL',0,'k:KeyA'),'kb','airYawR',0,'k:KeyD');
 assert.equal(B.findDuplicates(sh,'kb').size,0);assert.deepEqual(B.conflictsFor(sh,'kb','airYawL','k:KeyA'),[]);
 const bad=B.withSlot(d,'kb','airYawL',0,'k:KeyW');assert.deepEqual([...B.findDuplicates(bad,'kb').get('k:KeyW')].sort(),['airYawL','gas']);
 /* Eingabe: Luft mit Yaw ersetzt Lenken, bleibt Gieren (Air Roll aus); Boden: keine Wirkung; ohne Yaw bleibt alles */
 assert.deepEqual(B.applyAirYaw(false,1,-1,false),{steer:1,slide:false},'Luft: Yaw ersetzt Lenken');
 assert.deepEqual(B.applyAirYaw(false,-.5,1,true),{steer:-.5,slide:true},'Yaw + Air Roll: Air Roll wandelt den Gier-Wert in Rollen (RL)');
assert.deepEqual(B.applyAirYaw(false,0,1,false,true),{steer:0,slide:false},'eigene Gier-Belegung gesetzt: Lenken wirkt in der Luft nicht');
assert.deepEqual(B.applyAirYaw(true,0,1,false,true),{steer:1,slide:false},'Boden: Lenken wie immer');
 assert.deepEqual(B.applyAirYaw(false,0,.7,true),{steer:.7,slide:true},'leer: Lenken wirkt, Air Roll wie bisher');
 assert.deepEqual(B.applyAirYaw(true,1,-1,true),{steer:-1,slide:true},'Boden: keine Wirkung');
}

/* ---- Beschriftung ---- */
assert.equal(B.inputLabel('k:KeyW'),'W');assert.equal(B.inputLabel('k:Digit1'),'1');assert.equal(B.inputLabel('k:Space'),'Leertaste');assert.equal(B.inputLabel('m:2'),'Rechtsklick');
assert.equal(B.inputLabel('b:11'),'R3');assert.equal(B.inputLabel('a:0-'),'Stick links');assert.equal(B.inputLabel('x'),'');assert.equal(B.inputLabel('k:Escape'),'Esc');
for(const a of B.ACTIONS)assert.ok(a.label&&a.group,a.id);
console.log('belegung OK ('+B.ACTION_IDS.length+' Aktionen)');
