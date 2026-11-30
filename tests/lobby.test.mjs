/* Lobby-Logik ohne Browser: node tests/lobby.test.mjs
   Bühnen-Platzierung, Platz-Umschalter, Hinweise, Eingabe-Bereinigung und die Offline-Quelle (createOfflineSource mit eigenem Starter). */
import assert from 'node:assert/strict';
import {cleanName,normalizeCode,codeValid,roomLink,stageEntries,stageLayout,layoutBounds,slotKindOf,nextSlotKind,slotText,canSwitchTeam,canEdit,startHint,NO_START,SLOT_SPACING,MAX_ON_STAGE,NAME_MAX} from '../js/lobby/logic.js';
import {createOfflineSource} from '../js/lobby/source.js';
import {G} from '../js/state.js';

/* ---- Eingaben ---- */
assert.equal(cleanName('  Max   Mustermann der Dritte  '),'Max Mustermann d');
assert.equal(cleanName('a<b>c\u0001'),'abc');assert.equal(cleanName(null),'');
assert.equal(cleanName('x'.repeat(40)).length,NAME_MAX);
assert.equal(normalizeCode(' ab-c d e!!z '),'ABCDE');assert.equal(normalizeCode('k7m2q9'),'K7M2Q');assert.equal(normalizeCode(null),'');
assert.ok(codeValid('k7m2q'));assert.ok(!codeValid('k7m'));
assert.equal(roomLink('ABCDE','https://x.de/spiel/'),'https://x.de/spiel/#raum-ABCDE');

/* ---- Bühne: Figuren aus dem Lobby-Zustand ---- */
const slot=(team,idx,kind,pid,name,driver='rene',skin='standard')=>({team,idx,kind,pid:pid||null,name:name||'',driver,skin});
const state2v2={phase:'lobby',cfg:{mode:'2v2',fill:[true,true]},players:[{pid:'a',name:'Anna',team:0,ready:true,isHost:true},{pid:'b',name:'Ben',team:1,ready:false,isHost:false}],
  slots:[slot(0,0,'human','a','Anna','julius'),slot(0,1,'bot',null,'Sigma-Bot 1','sigma'),slot(1,0,'human','b','Ben','ben'),slot(1,1,'empty')],canStart:true};
let en=stageEntries(state2v2,'b');
assert.equal(en.length,3,'leerer Platz steht nicht auf der Bühne');
assert.deepEqual(en.map(e=>e.id),['a','bot:0:1','b']);
assert.equal(en.find(e=>e.id==='b').me,true);assert.equal(en.find(e=>e.id==='bot:0:1').bot,true);
assert.equal(en.find(e=>e.id==='a').driver,'julius');

/* ---- Platzierung: ich in der Mitte ---- */
const mk=n=>Array.from({length:n},(_,i)=>({id:'p'+i,team:i%2,idx:Math.floor(i/2)}));
assert.deepEqual(stageLayout([],'x'),[]);
for(let n=1;n<=6;n++){
  const list=mk(n),me='p'+Math.floor(n/2),L=stageLayout(list,me);
  assert.equal(L.length,n,'jede Figur genau einmal');
  assert.equal(new Set(L.map(o=>o.id)).size,n);
  const m=L.find(o=>o.me);assert.equal(m.id,me);assert.equal(m.x,0,'ich bei x=0 (n='+n+')');assert.equal(m.row,0,'ich vorn');
  for(const a of L)for(const b of L)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=SLOT_SPACING-1e-9,'Abstand n='+n);
}
let L3=stageLayout(mk(3),'p1');
assert.deepEqual(L3.map(o=>o.row),[0,0,0]);
assert.deepEqual(L3.map(o=>o.x).sort((a,b)=>a-b),[-SLOT_SPACING,0,SLOT_SPACING],'3 Figuren: links, Mitte, rechts');
let L6=stageLayout(mk(6),'p0');
assert.equal(L6.filter(o=>o.row===0).length,3);assert.equal(L6.filter(o=>o.row===1).length,3);
assert.ok(L6.filter(o=>o.row===1).every(o=>o.z<L6.find(m=>m.me).z),'hintere Reihe liegt weiter hinten');
assert.equal(stageLayout(mk(4),'p0').filter(o=>o.row===1).length,2);assert.equal(stageLayout(mk(5),'p0').filter(o=>o.row===1).length,2);
/* Auto dreht sich zur Mitte: links positiv, rechts negativ */
const Ly=stageLayout(mk(3),'p1');assert.ok(Ly.find(o=>o.x<0).yaw>0);assert.ok(Ly.find(o=>o.x>0).yaw<0);
/* unbekannte eigene Id: erste Figur ist die Mitte */
assert.equal(stageLayout(mk(2),'zzz').find(o=>o.me).x,0);
/* nie mehr als 6 */
const big=[...Array(9)].map((_,i)=>({kind:'bot',team:i%2,idx:i,name:'B'+i}));
assert.equal(stageEntries({slots:big,players:[]},'x').length,MAX_ON_STAGE);
const bnd=layoutBounds(stageLayout(mk(6),'p0'));assert.equal(bnd.rows,2);assert.ok(bnd.maxX>bnd.minX);

/* ---- Plätze umschalten ---- */
assert.equal(slotKindOf(slot(0,1,'bot')),'bot');assert.equal(slotKindOf(slot(0,1,'empty')),'empty');assert.equal(slotKindOf({...slot(0,1,'empty'),reserved:true}),'human');
assert.equal(nextSlotKind(slot(0,1,'bot')),'empty');assert.equal(nextSlotKind(slot(0,1,'empty')),'human');assert.equal(nextSlotKind({...slot(0,1,'empty'),reserved:true}),'bot');
assert.equal(slotText(slot(0,1,'bot',null,'Sigma-Bot 2')).sub,'Bot');assert.equal(slotText(slot(1,1,'empty')).name,'Leer');assert.equal(slotText({...slot(1,1,'empty'),reserved:true}).name,'Offen für Mitspieler');
assert.equal(slotText(slot(0,0,'human','a','Anna','ben'),id=>id.toUpperCase()).sub,'BEN');

/* ---- Team wechseln und Rechte ---- */
assert.equal(canSwitchTeam(state2v2,'a',1),true,'2v2: im Orange-Team ist noch ein Platz frei');
assert.equal(canSwitchTeam({...state2v2,cfg:{mode:'1v1',fill:[true,true]}},'a',1),false,'1v1: Orange ist belegt');
assert.equal(canSwitchTeam({...state2v2,phase:'game'},'a',1),false);assert.equal(canSwitchTeam(state2v2,'nobody',1),false);
assert.equal(canEdit({isHost:true}),true);assert.equal(canEdit({isHost:false}),false);assert.equal(canEdit(null),false);

/* ---- Hinweise ---- */
assert.equal(startHint({phase:'lobby',canStart:false},{isHost:true}),NO_START);
assert.match(startHint({phase:'lobby',canStart:false},{isHost:false}),/Host/);
assert.equal(startHint({phase:'lobby',canStart:true,players:[]},{isHost:true}),'');
assert.match(startHint(state2v2,{isHost:true}),/Ben/);
assert.match(startHint(state2v2,{isHost:false}),/Warte/);
assert.match(startHint({phase:'game'},{isHost:true}),/läuft/);

/* ---- Offline-Quelle ---- */
const calls=[];
const src=createOfflineSource({name:'Ich',driver:'tristan',skin:'kippe'},{startMatch:(slots,pid)=>calls.push({slots,pid})});
assert.equal(src.online,false);assert.equal(src.isHost,true);assert.equal(src.myPid,'local');assert.equal(src.code,null);assert.equal(src.link,null);assert.equal(src.ping(),null);
let st=src.state();
assert.equal(st.phase,'lobby');assert.equal(st.cfg.mode,'1v1');assert.equal(st.canStart,true);
assert.deepEqual(st.slots.map(s=>s.kind),['human','bot']);
assert.equal(st.players[0].name,'Ich');assert.equal(st.players[0].driver,'tristan');assert.equal(st.players[0].skin,'kippe');
let n=0;const off=src.onChange(()=>n++);
/* setConfig */
assert.equal(src.setConfig({mode:'3v3'}),true);assert.equal(n,1);
st=src.state();assert.equal(st.cfg.mode,'3v3');assert.equal(st.slots.length,6);
assert.deepEqual(st.slots.filter(s=>s.kind==='bot').map(s=>s.name),['Sigma-Bot 1','Sigma-Bot 2','Sigma-Bot 3','Sigma-Bot 4','Sigma-Bot 5']);
src.setConfig({fill:[false,true],matchLen:300,diff:'profi'});
st=src.state();assert.deepEqual(st.cfg.fill,[false,true]);assert.equal(st.cfg.matchLen,300);assert.equal(st.cfg.diff,'profi');
assert.deepEqual(st.slots.filter(s=>s.team===0).map(s=>s.kind),['human','empty','empty']);
/* setSlot: Bot / Leer / Offen */
assert.equal(src.setSlot(0,1,'bot'),true);assert.equal(src.state().slots.find(s=>s.team===0&&s.idx===1).kind,'bot');
src.setSlot(1,2,'empty');assert.equal(src.state().slots.find(s=>s.team===1&&s.idx===2).kind,'empty');
src.setSlot(1,1,'human');const sl=src.state().slots.find(s=>s.team===1&&s.idx===1);assert.equal(sl.kind,'empty');assert.equal(sl.reserved,true);
assert.equal(src.setSlot(0,5,'bot'),false,'Platz außerhalb des Modus');
/* setTeam: ich wechsle zu Orange */
assert.equal(src.setTeam(1),true);st=src.state();assert.equal(st.players[0].team,1);
assert.equal(st.slots.find(s=>s.kind==='human').team,1);
src.setTeam(0);
/* setProfile */
src.setProfile({name:'Neu',driver:'sigma',skin:'standard'});
assert.equal(src.state().players[0].name,'Neu');assert.equal(src.state().players[0].driver,'sigma');
assert.ok(n>5,'jede Änderung meldet sich');
const before=n;src.setTeam(0);assert.equal(n,before,'keine Änderung, keine Meldung');
off();src.setConfig({mode:'1v1'});assert.equal(n,before,'abgemeldet');
/* Start: nicht startbar ohne Gegner */
src.setConfig({mode:'1v1',fill:[true,false]});
assert.equal(src.state().canStart,false);assert.equal(src.start(),false);assert.equal(calls.length,0);
/* Start: Aufstellung und Spielwerte */
src.setConfig({fill:[true,true],matchLen:120,diff:'leicht'});
assert.equal(src.start(),true);
assert.equal(calls.length,1);assert.equal(calls[0].pid,'local');
assert.deepEqual(calls[0].slots.map(s=>s.kind),['human','bot']);assert.equal(calls[0].slots[0].pid,'local');assert.equal(calls[0].slots[1].driver,'sigma');
assert.equal(G.matchLen,120);assert.equal(G.diff,'leicht');
assert.equal(src.state().phase,'game');assert.equal(src.state().canStart,false);
/* Nochmal: gleiche Aufstellung, neues Spiel */
assert.equal(src.rematch(),true);assert.equal(calls.length,2);assert.deepEqual(calls[1].slots.map(s=>s.kind),['human','bot']);
/* zurück in die Lobby */
src.backToLobby();assert.equal(src.state().phase,'lobby');assert.equal(src.state().canStart,true);
assert.equal(src.start(),true);assert.equal(calls.length,3);
src.leave();src.backToLobby();
/* ohne Starter (Browser lädt match.js noch) startet nichts und ändert nichts */
const lone=createOfflineSource({});assert.equal(lone.start(),false);assert.equal(lone.state().phase,'lobby');

console.log('lobby: alle Tests bestanden');
