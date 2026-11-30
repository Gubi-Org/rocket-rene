/* Menü-Logik ohne Browser: node tests/menu.test.mjs
   Seitenstapel (Start -> Lobby -> Garage -> zurück), Bühnen-Ansicht je Seite und der Generator der Einstellungs-Steuerelemente. */
import assert from 'node:assert/strict';
import {createNav,PAGES,stageViewFor,stageEntriesFor,normalizeTabs,DEFAULT_TABS,normalizeItem,controlSpec,stepValue,formatRange,fallbackItems,confirmTarget,confirmKeyAccepted,isConfirmCode} from '../js/lobby/logic.js';

/* ---- Navigation ---- */
let n=createNav();
assert.equal(n.current(),'home');
assert.equal(n.back(),null,'B auf der Startseite tut nichts');
assert.deepEqual(n.stack(),['home']);assert.equal(n.canBack(),false);
assert.ok(n.go('play'));assert.equal(n.current(),'play');
assert.ok(n.go('garage'));assert.equal(n.current(),'garage');
assert.equal(n.back(),'play','aus der Garage zurück in dieselbe Lobby');
assert.equal(n.back(),'home');assert.equal(n.back(),null);
assert.ok(!n.go('home'),'schon auf der Startseite');
assert.ok(!n.go('nix'),'unbekannte Seite');
/* Kein Kreis: zurück zur Startseite über die Kachel schneidet den Stapel ab */
n.go('online');n.go('settings');assert.deepEqual(n.stack(),['home','online','settings']);
n.go('home');assert.deepEqual(n.stack(),['home']);
/* Beitritt per Link springt direkt auf Online, die Startseite darunter */
n.go('garage');n.jump('online');assert.deepEqual(n.stack(),['home','online']);assert.equal(n.back(),'home');
n.jump('home');assert.deepEqual(n.stack(),['home']);
assert.deepEqual(createNav('kaputt').stack(),['home']);
for(const p of PAGES)assert.ok(['team','solo','garage'].includes(stageViewFor(p)));
assert.equal(stageViewFor('play'),'team');assert.equal(stageViewFor('online'),'team');assert.equal(stageViewFor('garage'),'garage');assert.equal(stageViewFor('home'),'solo');

/* ---- Bühne je Seite ---- */
const en=[{id:'a',me:false,skin:'standard',team:1},{id:'b',me:true,skin:'standard',team:0}];
assert.equal(stageEntriesFor('play',en,'b').length,2,'Lobby zeigt alle');
assert.deepEqual(stageEntriesFor('home',en,'b').map(e=>e.id),['b'],'Startseite nur ich');
assert.equal(stageEntriesFor('garage',en,'b',{skin:'gold'})[0].skin,'gold','Garage zeigt die angesehene Auswahl');
assert.equal(en[1].skin,'standard','Vorlage bleibt unverändert');
assert.deepEqual(stageEntriesFor('home',[],'b'),[]);

/* ---- Einstellungs-Generator ---- */
assert.deepEqual(normalizeTabs(null),DEFAULT_TABS);
assert.deepEqual(normalizeTabs(['grafik',{id:'ton',label:'Sound'}]).map(t=>t.id+':'+t.label),['grafik:Grafik','ton:Sound']);
const seg=controlSpec({key:'quality',tab:'grafik',label:'Qualität',type:'segment',options:[{v:'niedrig',label:'Niedrig'},{v:'mittel',label:'Mittel'},{v:'hoch',label:'Hoch'}],value:'mittel'});
assert.equal(seg.kind,'seg');assert.deepEqual(seg.options.map(o=>o.value),['niedrig','mittel','hoch']);assert.equal(seg.options[1].label,'Mittel');
assert.equal(stepValue(seg,1),'hoch');assert.equal(stepValue({...seg,value:'hoch'},1),'hoch','am Rand Stopp');assert.equal(stepValue(seg,-1),'niedrig');
/* Optionen als einfache Texte */
assert.deepEqual(controlSpec({key:'x',type:'segment',options:['a','b'],value:'a'}).options,[{value:'a',label:'a'},{value:'b',label:'b'}]);
const sw=controlSpec({key:'fps',label:'FPS',type:'toggle',value:true,hint:'Hinweis'});
assert.equal(sw.kind,'switch');assert.equal(sw.value,true);assert.equal(sw.hint,'Hinweis');assert.equal(stepValue(sw,-1),false);assert.equal(stepValue(sw,1),true);
const rg=controlSpec({key:'vol',label:'Ton',type:'range',min:0,max:100,step:5,unit:'%',value:80});
assert.equal(rg.kind,'range');assert.equal(rg.text,'80 %');assert.equal(stepValue(rg,1),85);assert.equal(stepValue({...rg,value:100},1),100,'Obergrenze');assert.equal(stepValue({...rg,value:0},-1),0);
assert.equal(controlSpec({key:'v',type:'range',min:0,max:100,step:5,value:250}).value,100,'Wert wird begrenzt');
const fr=controlSpec({key:'stiff',type:'range',min:0,max:1,step:.05,value:.3});
assert.equal(stepValue(fr,1),.35,'keine Gleitkomma-Reste');assert.equal(formatRange({...fr,unit:'%'}),'30 %');
assert.equal(formatRange({value:90,step:1,unit:'°',max:110}),'90 °');
/* Fehlende Felder: Typ aus dem Wert ableiten, Beschriftung = Name */
assert.equal(controlSpec({key:'a',value:true}).kind,'switch');
assert.equal(controlSpec({key:'b',value:.5}).kind,'range');
assert.equal(controlSpec({key:'c',value:'x',options:['x','y']}).kind,'seg');
assert.equal(normalizeItem({key:'z',value:true}).label,'z');
/* Rückfall aus dem bisherigen SCHEMA */
const schema={quality:{def:'mittel'},followWall:{def:false},vibration:{def:true}};
const vals={quality:'hoch',followWall:true,vibration:false};
assert.deepEqual(fallbackItems(schema,vals,'grafik').map(i=>i.key),['quality']);
const st=fallbackItems(schema,vals,'steuerung');
assert.deepEqual(st.map(i=>i.key),['followWall','vibration']);assert.equal(controlSpec(st[0]).kind,'switch');assert.equal(controlSpec(st[0]).value,true);
assert.equal(controlSpec(fallbackItems(schema,vals,'grafik')[0]).kind,'seg');
assert.deepEqual(fallbackItems(schema,vals,'ton'),[]);

console.log('menu.test.mjs: alles ok');

/* ---- Bestätigen: Fokus > Auswahl > Hauptelement, nie "nichts", wenn es etwas Bedienbares gibt ---- */
{
  const a={id:'a'},b={id:'b'},c={id:'c',disabled:true},out={id:'out'},list=[a,b,c];
  assert.equal(confirmTarget({active:b,list,sel:a,main:a}),b,'Fokus gewinnt');
  assert.equal(confirmTarget({active:null,list,sel:b,main:a}),b,'ohne Fokus gilt die Auswahl (Startkachel)');
  assert.equal(confirmTarget({active:out,list,sel:b,main:a}),b,'Fokus außerhalb der Seite zählt nicht');
  assert.equal(confirmTarget({active:null,list,sel:null,main:a}),a,'sonst das Hauptelement');
  assert.equal(confirmTarget({active:c,list,sel:c,main:b}),b,'gesperrte Elemente werden übersprungen');
  assert.equal(confirmTarget({active:null,list:[],sel:a,main:a}),null,'nichts Bedienbares: nichts');
  assert.equal(confirmTarget({active:null,list:null,sel:null,main:null}),null);
  const k=(code,o={})=>confirmKeyAccepted({code,repeat:false,alt:false,ctrl:false,meta:false,typing:false,...o});
  assert.ok(k('Enter')&&k('NumpadEnter')&&k('Space'),'Enter, Num-Enter, Leertaste');
  assert.ok(!k('Enter',{repeat:true}),'gehaltene Taste löst nur einmal aus');
  assert.ok(!k('Enter',{typing:true}),'nicht im Textfeld');
  assert.ok(!k('Enter',{ctrl:true})&&!k('Space',{alt:true}),'nicht mit Strg/Alt');
  assert.ok(!k('KeyA')&&!isConfirmCode('Escape'));
}
console.log('menu: Bestätigen ok');
