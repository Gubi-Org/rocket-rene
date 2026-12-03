/* Test Umsehen mit rechtem Stick: node tests/kamera-stick.test.mjs */
import assert from 'node:assert/strict';
import {readLookStick,readPad,radialDeadzone} from '../js/gamepad.js';
import {lookTarget,lookStep,lookRate,applyLook,wrapAngle} from '../js/camlook.js';
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} statt ${b}`);
/* Stick -> Ziel */
let t=lookTarget(0,0);assert.deepEqual([t.yaw,t.pitch],[0,0]);
near(lookTarget(1,0).yaw,Math.PI/2,1e-9,'rechts = 90°');near(lookTarget(-1,0).yaw,-Math.PI/2,1e-9,'links');
near(Math.abs(lookTarget(0,1).yaw),Math.PI,1e-9,'runter = hinten');
assert.ok(lookTarget(0,-1).pitch>0,'hoch hebt');assert.equal(lookTarget(0,1).pitch<=0,true);
/* Totzone über readLookStick (Achsen 2/3) */
const gp=a=>({axes:a,connected:true,mapping:'standard',buttons:[]});
let s=readLookStick(.1,gp([0,0,.05,.05]));assert.deepEqual([s.x,s.y],[0,0]);
s=readLookStick(.1,gp([0,0,1,0]));near(s.x,1,1e-9,'voll');
s=readLookStick(.1,gp([0,0,.55,0]));assert.ok(s.x>0&&s.x<.55);
s=readLookStick(.1,null);assert.deepEqual([s.x,s.y],[0,0]);
s=readLookStick(.1,{axes:[0,0]});assert.deepEqual([s.x,s.y],[0,0],'kurze Achsenliste (Safari)');
/* Nachführen und Zurückschwenken */
const st={yaw:0,pitch:0};for(let i=0;i<120;i++)lookStep(st,1,0,1/60,4.7);near(st.yaw,Math.PI/2,.01,'erreicht Ziel');
for(let i=0;i<10;i++)lookStep(st,0,0,1/60,4.7);assert.ok(st.yaw>0&&st.yaw<Math.PI/2,'schwenkt weich zurück');
for(let i=0;i<300;i++)lookStep(st,0,0,1/60,4.7);near(st.yaw,0,1e-3,'zurück bei 0');
/* Rückwärts-Übergang auf kürzestem Weg */
const b={yaw:3.0,pitch:0};lookStep(b,0,0,1/60,4.7);assert.ok(Math.abs(b.yaw)<3.0&&b.yaw>0);
near(wrapAngle(4),4-2*Math.PI,1e-9,'wrap');
/* swivel wirkt */
const slow={yaw:0,pitch:0},fast={yaw:0,pitch:0};for(let i=0;i<6;i++){lookStep(slow,1,0,1/60,2);lookStep(fast,1,0,1/60,9);}
assert.ok(fast.yaw>slow.yaw*1.5,'hoher Swivel schneller');assert.ok(lookRate(9)>lookRate(2));
/* applyLook: Drehung um up, Länge bleibt, yaw 0 = unverändert; Blick rechts -> Kamera links (-x entspricht rechts bei +z)... Kamera hinter dem Auto wandert bei +yaw nach +x */
const p={x:1,y:0,z:2},up={x:0,y:1,z:0},q={x:1,y:3,z:-8};
applyLook(q,p,up,{yaw:0,pitch:0});assert.deepEqual(q,{x:1,y:3,z:-8});
applyLook(q,p,up,{yaw:Math.PI/2,pitch:0});near(Math.hypot(q.x-p.x,q.z-p.z),10,1e-9,'Radius');near(q.y,3,1e-9,'Höhe');near(q.x-p.x,10,1e-9,'seitlich (+x = linke Seite bei Blick +z)');
/* Keine Änderung an Physik-Eingaben: readPad kennt den rechten Stick nicht, readLookStick verändert nichts */
const pad=gp([.3,-.2,1,1]);const before=JSON.stringify(readPad(pad));readLookStick(.1,pad);assert.equal(JSON.stringify(readPad(pad)),before);
assert.deepEqual(Object.keys(readPad(pad)).sort(),['active','down','lt','lx','ly','pitch','rt','steer','thr'].sort());
console.log('kamera-stick OK');
