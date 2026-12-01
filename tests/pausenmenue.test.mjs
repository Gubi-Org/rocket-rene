/* Pausenmenü ohne Browser: node tests/pausenmenue.test.mjs
   Offline pausiert, online läuft weiter (Eingaben neutral), Schließen stellt wieder her, Verlassen nur nach Bestätigung,
   Spielstand-Dialog kommt aus einer Funktion (Quelltext-Prüfung). */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {togglePauseState,gateInput,NEUTRAL_INPUT,askLeave,leaveDialog,PAUSABLE} from '../js/lobby/logic.js';

/* ---- Offline: Spiel hält an, Schließen setzt den alten Zustand zurück ---- */
let s={state:'play',prevState:undefined,net:false,open:false};
let r=togglePauseState(s);
assert.equal(r.changed,true);assert.equal(r.open,true);assert.equal(r.state,'paused');assert.equal(r.prevState,'play');
assert.equal(s.state,'play','Eingabe bleibt unverändert');
r=togglePauseState(r);
assert.equal(r.open,false);assert.equal(r.state,'play');
for(const st of PAUSABLE){const o=togglePauseState({state:st,net:false,open:false}),c=togglePauseState(o);assert.equal(o.state,'paused');assert.equal(c.state,st);}
/* nicht pausierbar: Menü, Garage, Ende */
for(const st of ['menu','garage','end','paused'])assert.equal(togglePauseState({state:st,net:false,open:false}).changed,false,st);

/* ---- Online: Zustand läuft weiter, nur das Menü geht auf ---- */
r=togglePauseState({state:'play',net:true,open:false});
assert.equal(r.open,true);assert.equal(r.state,'play','online kein Anhalten');
r=togglePauseState(r);assert.equal(r.open,false);assert.equal(r.state,'play');
r=togglePauseState({state:'countdown',net:true,open:false});assert.equal(r.state,'countdown');

/* ---- Eingaben: bei offenem Menü neutral, danach wieder normal ---- */
const raw={throttle:1,steer:-1,pitch:1,boost:true,slide:true,roll:1,jumpHeld:true,jumpPressed:true};
assert.deepEqual(gateInput(raw,true),NEUTRAL_INPUT);
assert.notEqual(gateInput(raw,true),NEUTRAL_INPUT,'Kopie, kein geteiltes Objekt');
assert.equal(gateInput(raw,false),raw,'geschlossen: echte Eingabe');
assert.equal(NEUTRAL_INPUT.throttle,0);assert.equal(NEUTRAL_INPUT.steer,0);assert.equal(NEUTRAL_INPUT.boost,false);
assert.equal(NEUTRAL_INPUT.jumpHeld,false);assert.equal(NEUTRAL_INPUT.jumpPressed,false);
const n=gateInput(raw,true);n.throttle=5;assert.equal(NEUTRAL_INPUT.throttle,0,'Vorlage bleibt unverändert');

/* ---- Verlassen nur nach Bestätigung ---- */
for(const online of [false,true]){
  let shown=null,left=0;
  askLeave(online,d=>{shown=d;},()=>{left++;});
  assert.equal(left,0,'ohne Bestätigung wird nicht verlassen');
  assert.ok(shown&&shown.buttons.length===2);
  assert.equal(shown.buttons[0].action,undefined,'erster Knopf (Weiterspielen) tut nichts');
  assert.equal(shown.buttons[0].label,leaveDialog(online).stay);
  shown.buttons[1].action();assert.equal(left,1);
}
assert.match(leaveDialog(true).leave,/Raum/);assert.doesNotMatch(leaveDialog(false).leave,/Raum/);

/* ---- Spielstand-Dialog: eine Funktion (openExport), ein Dialog (#xport) ---- */
const ui=readFileSync(new URL('../js/ui.js',import.meta.url),'utf8');
const lobby=readFileSync(new URL('../js/lobby/lobby.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.equal((ui.match(/export function openExport\(/g)||[]).length,1);
assert.match(ui,/on\('#pSave',openExport\)/,'Pausenmenü');
assert.match(lobby,/onExport:openExport/,'Garage');
assert.equal((html.match(/id="xport"/g)||[]).length,1,'ein Dialog');
assert.match(lobby,/data-act="spielstand".{0,40}openExport\(\)/,'Hauptmenü');
assert.match(html,/id="pSave"/);assert.match(html,/id="tSave"/);assert.match(html,/id="gaProg"/);
console.log('pausenmenue ok');
