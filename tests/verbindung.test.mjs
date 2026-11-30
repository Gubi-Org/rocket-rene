/* Verbindungstest, reine Auswertung: node tests/verbindung.test.mjs
   Teilergebnisse (Server, DataChannel, STUN-/TURN-Kandidat) -> Ampel und deutsche Meldung. Der Browser-Teil (net/conntest.js) braucht WebRTC und wird nicht in Node geprüft. */
import assert from 'node:assert/strict';
import {evaluateConnTest,candidateType} from '../js/lobby/logic.js';

const ev=(server,channel,srflx,relay)=>evaluateConnTest({server,channel,srflx,relay});
/* grün */
let r=ev(true,true,true,true);assert.equal(r.level,'ok');assert.equal(r.text,'Bereit – Online-Spielen sollte funktionieren.');
r=ev(true,true,true,false);assert.equal(r.level,'ok');assert.ok(!/Relay/.test(r.text));
r=ev(true,true,false,true);assert.equal(r.level,'ok');assert.match(r.text,/über Relay/);
/* gelb: Server und Kanal gehen, aber kein STUN/TURN */
r=ev(true,true,false,false);assert.equal(r.level,'warn');assert.match(r.text,/Könnte in diesem Netz Probleme geben/);
/* rot: Server nicht erreichbar oder kein DataChannel, egal was sonst ist */
for(const x of [ev(false,true,true,true),ev(false,false,false,false),ev(true,false,true,true),ev(true,false,false,false)]){
  assert.equal(x.level,'bad');assert.match(x.text,/blockiert|nicht zu/);assert.match(x.text,/Handy-Hotspot/);
}
assert.match(ev(false,true,true,true).title,/blockiert/);
/* fehlende Eingabe zählt als rot, wirft nicht */
assert.equal(evaluateConnTest().level,'bad');assert.equal(evaluateConnTest({}).level,'bad');
/* Kandidatentypen */
assert.equal(candidateType('candidate:842163049 1 udp 1677729535 203.0.113.7 51372 typ srflx raddr 0.0.0.0 rport 0'),'srflx');
assert.equal(candidateType('candidate:1 1 udp 41885439 198.51.100.2 3478 typ relay raddr 0.0.0.0 rport 0'),'relay');
assert.equal(candidateType('candidate:1 1 udp 2122260223 192.168.1.5 5000 typ host'),'host');
assert.equal(candidateType(''),null);assert.equal(candidateType(undefined),null);
console.log('verbindung: alle Tests bestanden');
