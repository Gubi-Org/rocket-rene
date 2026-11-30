/* Aufstellung: node tests/teams.test.mjs */
import assert from 'node:assert/strict';
import {PER_TEAM,defaultConfig,buildRoster,canStart} from '../js/teams.js';

const H=(pid,team)=>({pid,name:'P'+pid,driver:'rene',skin:'standard',team});
const kinds=s=>s.map(x=>x.team+':'+x.idx+'='+x.kind).join(' ');
const cfg=(mode,fill)=>({...defaultConfig(),mode,fill});

assert.deepEqual(defaultConfig(),{mode:'1v1',matchLen:180,diff:'normal',fill:[true,true]});
assert.deepEqual(PER_TEAM,{'1v1':1,'2v2':2,'3v3':3});

// 1v1 allein: Mensch blau, Bot orange
let s=buildRoster(cfg('1v1',[true,true]),[H(1,0)]);
assert.equal(kinds(s),'0:0=human 1:0=bot');
assert.equal(s[1].name,'Sigma-Bot');assert.equal(s[1].driver,'sigma');assert.equal(s[1].skin,'standard');
assert.ok(canStart(s));

// 2v1: 3 Menschen, keine Bots
s=buildRoster(cfg('2v2',[false,false]),[H(1,0),H(2,0),H(3,1)]);
assert.equal(kinds(s),'0:0=human 0:1=human 1:0=human 1:1=empty');
assert.ok(canStart(s));

// 2v2 mit 3 Menschen + 1 Bot
s=buildRoster(cfg('2v2',[false,true]),[H(1,0),H(2,0),H(3,1)]);
assert.equal(kinds(s),'0:0=human 0:1=human 1:0=human 1:1=bot');
assert.equal(s[3].name,'Sigma-Bot');

// 3v3 allein gegen 3 Bots, Nummerierung
s=buildRoster(cfg('3v3',[true,true]),[H(1,0)]);
assert.equal(kinds(s),'0:0=human 0:1=bot 0:2=bot 1:0=bot 1:1=bot 1:2=bot');
assert.deepEqual(s.filter(x=>x.kind==='bot').map(x=>x.name),['Sigma-Bot 1','Sigma-Bot 2','Sigma-Bot 3','Sigma-Bot 4','Sigma-Bot 5']);

// Mensch ersetzt Bot, Bots werden neu nummeriert
s=buildRoster(cfg('2v2',[true,true]),[H(1,0),H(2,0)]);
assert.deepEqual(s.filter(x=>x.kind==='bot').map(x=>x.name),['Sigma-Bot 1','Sigma-Bot 2']);

// Team voll -> anderes Team; beide voll -> Zuschauer; stabile Reihenfolge
s=buildRoster(cfg('1v1',[false,false]),[H(1,0),H(2,0),H(3,0)]);
assert.equal(kinds(s),'0:0=human 1:0=human');
assert.equal(s[0].pid,1);assert.equal(s[1].pid,2);
assert.deepEqual(s.spectators.map(x=>x.pid),[3]);
s=buildRoster(cfg('2v2',[false,false]),[H(1,1),H(2,1),H(3,1)]);
assert.deepEqual(s.filter(x=>x.team===1).map(x=>x.pid),[1,2]);
assert.deepEqual(s.filter(x=>x.team===0).map(x=>x.pid),[3,null]);

// manuelle Slots
s=buildRoster(cfg('2v2',[true,true]),[H(1,0)],{'0:1':'empty','1:0':'human','1:1':'bot'});
assert.equal(kinds(s),'0:0=human 0:1=empty 1:0=empty 1:1=bot');
assert.equal(s[2].reserved,true);
assert.equal(s[3].name,'Sigma-Bot');
s=buildRoster(cfg('1v1',[false,false]),[H(1,0)],{'1:0':'bot'});
assert.equal(s[1].kind,'bot');
s=buildRoster(cfg('2v2',[true,true]),[H(1,0)],{'1:1':'empty'});
assert.equal(s[3].kind,'empty');

// canStart false-Fälle
assert.ok(!canStart(buildRoster(cfg('1v1',[false,false]),[H(1,0)])));
assert.ok(!canStart(buildRoster(cfg('2v2',[false,false]),[H(1,0)],{'1:0':'human'})));
assert.ok(!canStart(buildRoster(cfg('1v1',[false,true]),[])));
assert.ok(canStart(buildRoster(cfg('1v1',[true,true]),[])));
console.log('teams.test.mjs: alles grün');
