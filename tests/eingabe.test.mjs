/* Eingabe-Test ohne Browser: node tests/eingabe.test.mjs
   Gamepad-Attrappen (null-Einträge, fehlende Funktion, fehlende Achsen/Aktuatoren), Belegung, Menü-Richtung, Einstellungen, Wand-Kamera. */
import assert from 'node:assert/strict';
import {PAD,listPads,pickPad,markPadUsed,resetPadChoice,readPad,navDir,makeRepeater,rumble,bValue} from '../js/gamepad.js';
import {SETTINGS,SETTINGS_KEY,loadSettings,setSetting} from '../js/settings.js';
import {CAM,camFlatFwd} from '../js/config/camera.js';
import {V} from '../js/util.js';

const mk=(over={})=>({index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),...over});
const press=(g,i,v=1)=>{g.buttons[i]={pressed:v>.5,value:v};return g;};

/* Erkennung: kaputte Umgebungen */
assert.deepEqual(listPads({}),[]);assert.deepEqual(listPads(null),[]);
assert.deepEqual(listPads({getGamepads:()=>null}),[]);assert.deepEqual(listPads({getGamepads:()=>[null,null,null,null]}),[]);
assert.deepEqual(listPads({getGamepads:()=>{throw new Error('x');}}),[]);
assert.equal(pickPad([]),null);
/* Auswahl: Standard-Mapping vor anderem, zuletzt benutztes bevorzugt */
const a=mk({index:0,mapping:''}),b=mk({index:1}),c2=mk({index:2});
assert.equal(pickPad([a,b,c2]).index,1);markPadUsed(c2);assert.equal(pickPad([a,b,c2]).index,2);
assert.equal(pickPad([a]).index,0);resetPadChoice();
assert.equal(listPads({getGamepads:()=>[null,b,{...c2,connected:false}]}).length,1);

/* Belegung */
let g=mk(),s=readPad(g);assert.equal(s.active,false);assert.equal(s.thr,0);
g=mk({axes:[.8,-.6,0,0]});press(g,7,.5);press(g,6,.1);press(g,0);press(g,1);press(g,2);press(g,3);press(g,4);press(g,9);press(g,12);
s=readPad(g);
assert.equal(s.steer,.8);assert.equal(s.pitch,.6);assert.ok(Math.abs(s.thr-.4)<1e-9);
assert.ok([PAD.A,PAD.B,PAD.X,PAD.Y,PAD.LB,PAD.START,PAD.UP].every(i=>s.down[i]));assert.ok(!s.down[PAD.RB]);assert.equal(s.active,true);
/* Deadzone, Trigger nur mit pressed (Safari), fehlende/kaputte Daten */
assert.equal(readPad(mk({axes:[.05,.08,0,0]})).steer,0);assert.equal(readPad(mk({axes:[.1,.14,0,0]}),.2).steer,0,'eigene Totzone');
assert.equal(bValue({buttons:[{pressed:true,value:0}]},0),1);
assert.doesNotThrow(()=>readPad({}));assert.doesNotThrow(()=>readPad({axes:[undefined,NaN],buttons:[null,undefined,{},5]}));
assert.equal(readPad({axes:[NaN,undefined],buttons:[]}).steer,0);

/* Menü-Richtung und Wiederholung */
assert.equal(navDir(readPad(press(mk(),13))),'down');
assert.equal(navDir(readPad(mk({axes:[-.9,.2,0,0]}))),'left');assert.equal(navDir(readPad(mk({axes:[.3,-.4,0,0]}))),null);
assert.equal(navDir(readPad(mk({axes:[.2,-.9,0,0]}))),'up');assert.equal(navDir(null),null);
const rep=makeRepeater(400,150);
assert.equal(rep('down',0),'down');assert.equal(rep('down',100),null);assert.equal(rep('down',400),'down');assert.equal(rep('down',500),null);assert.equal(rep('down',560),'down');
assert.equal(rep(null,600),null);assert.equal(rep('down',610),'down');

/* Vibration */
assert.equal(rumble(mk(),1,100),false);assert.equal(rumble(null),false);
let got=null;
assert.equal(rumble(mk({vibrationActuator:{type:'dual-rumble',playEffect:(t,p)=>{got=[t,p];return Promise.reject(new Error('nein'));}}}),.5,120),true);
assert.equal(got[0],'dual-rumble');assert.equal(got[1].duration,120);assert.equal(got[1].strongMagnitude,.5);
assert.equal(rumble(mk({vibrationActuator:{playEffect(){throw new Error('x');}}}),1,10),false);
await new Promise(r=>setTimeout(r,5)); // abgelehntes Promise darf nichts auslösen

/* Einstellungen */
const mem=()=>{const d={};return {d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=v;}};};
let st=mem();loadSettings(st);assert.equal(SETTINGS.followWall,false);assert.equal(SETTINGS.vibration,true);assert.equal(CAM.followWall,false);
assert.equal(setSetting('followWall',true,st),true);assert.equal(CAM.followWall,true);assert.equal(JSON.parse(st.d[SETTINGS_KEY]).followWall,true);
assert.equal(setSetting('followWall','ja',st),false);assert.equal(setSetting('gibtsnicht',1,st),false);
st=mem();st.d[SETTINGS_KEY]=JSON.stringify({followWall:true,vibration:'kaputt'});loadSettings(st);assert.equal(CAM.followWall,true);assert.equal(SETTINGS.vibration,true);
st=mem();st.d[SETTINGS_KEY]='{{kaputt';loadSettings(st);assert.equal(CAM.followWall,false);
assert.doesNotThrow(()=>loadSettings(null));
assert.match(SETTINGS_KEY,/^[\x20-\x7e]+$/);

/* Wand-Kamera ohne Mitdrehen: waagerechte Blickrichtung, senkrecht = letzte Richtung, nie NaN */
const out=V(),prev=V(1,0,0);
camFlatFwd(V(0,.2,1),prev,out);assert.ok(out.y===0&&Math.abs(out.length()-1)<1e-9&&out.z>.99);
camFlatFwd(V(0,1,0),prev,out);assert.deepEqual([out.x,out.y,out.z],[1,0,0]);
camFlatFwd(V(.01,-1,.01),V(0,0,0),out);assert.deepEqual([out.x,out.y,out.z],[0,0,1]);
const f=V(0,.5,.5);camFlatFwd(f,prev,f);assert.ok(Math.abs(f.z-1)<1e-9&&f.y===0);
console.log('eingabe.test: ok');

/* Gieren in der Luft: Seitflip per Yaw-Taste (Eingabe -> steer, Air Roll aus) und kein Rollen mit Air Roll */
{const {applyAirYaw}=await import('../js/binds.js');
 const {G}=await import('../js/state.js');const {rene,julius}=await import('../js/car.js');const {ball}=await import('../js/ball.js');
 const {pads,initPadData}=await import('../js/pads.js');const P=await import('../js/physics.js');
 initPadData(()=>({position:V()}));
 const flip=(yaw,steer,slide)=>{
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);
  const ay=applyAirYaw(false,yaw,steer,slide);
  Object.assign(rene.input,{throttle:0,steer:ay.steer,pitch:0,roll:0,boost:false,slide:ay.slide,jumpHeld:false,jumpPressed:false});
  P.startFlip(rene);return {tz:rene.flipTz,flipped:rene.hasFlipped,inp:rene.input};};
 const r=flip(1,0,false);assert.equal(r.flipped,true,'Yaw-Taste allein löst Flip aus');assert.ok(r.tz>0,'Seitflip nach rechts');
 const l=flip(-1,0,false);assert.ok(l.tz<0,'Seitflip nach links');
 const m=flip(1,-1,true);assert.equal(m.inp.slide,true,'Yaw + Air Roll: Air Roll bleibt (RL wandelt in Rollen)');assert.ok(m.tz>0,'Flip folgt der Yaw-Richtung (als Rollen)');
 const n=flip(0,0,false);assert.equal(n.flipped,false,'ohne Eingabe kein Flip');
}
