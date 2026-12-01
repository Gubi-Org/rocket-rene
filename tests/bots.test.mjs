/* Bot-gegen-Bot ohne Grafik (1v1): node tests/bots.test.mjs
   Spielt je Paarung mehrere Spiele mit festen Startwerten (Hilfsmodul botlib.mjs) und gibt Tore, Ballkontakte, Sprünge, Zeiten „festgefahren“ und Rechenzeit aus.
   Geprüft: Tore fallen, Bots stecken nicht fest, Profi schlägt Anfänger meistens, Profi gegen Profi ist ausgeglichen. */
import assert from 'node:assert/strict';
import {runMatch} from './botlib.mjs';

const SEC=120,SEEDS=[1,2,3,4,5];
function serie(name,blau,orange){
  const z=[];let w=0,l=0,d=0,tore=[0,0],kontakte=0,fest=0,dauer=0,demos=0,sprung=0,turtle=0;
  for(const seed of SEEDS){
    const r=runMatch({mode:'1v1',levels:[blau,orange],seconds:SEC,seed});
    z.push(`  Startwert ${seed}: ${r.score[0]}:${r.score[1]}, Kontakte ${r.touches.join('/')}, Sprünge ${r.jumps}, festgefahren ${r.stuck} s, auf dem Dach ${r.turtle} s, Demos ${r.demos}`);
    if(r.score[0]>r.score[1])w++;else if(r.score[0]<r.score[1])l++;else d++;
    tore[0]+=r.score[0];tore[1]+=r.score[1];kontakte+=r.touches[0]+r.touches[1];fest=Math.max(fest,r.stuck);turtle=Math.max(turtle,r.turtle);demos+=r.demos;sprung+=r.jumps;dauer+=r.botMsPerFrame;
  }
  console.log(`${name} (${SEEDS.length}×${SEC} s): Siege ${w}, Niederlagen ${l}, Remis ${d}, Tore ${tore[0]}:${tore[1]}`);
  console.log(z.join('\n'));
  console.log(`  Bot-Rechenzeit je Frame (2 Bots): ${(dauer/SEEDS.length).toFixed(3)} ms`);
  return {w,l,d,tore,kontakte,fest,turtle,demos,sprung};
}
const pa=serie('Profi (Blau) gegen Anfänger (Orange)','profi','leicht');
const pp=serie('Profi gegen Profi','profi','profi');
const fa=serie('Fortgeschritten gegen Anfänger','normal','leicht');
for(const s of [pa,pp,fa]){
  assert.ok(s.tore[0]+s.tore[1]>=3,'zu wenige Tore');
  assert.ok(s.kontakte>=SEEDS.length*20,'zu wenige Ballkontakte: '+s.kontakte);
  assert.ok(s.fest<8,'ein Bot steckt zu lange fest: '+s.fest+' s');
  assert.ok(s.turtle<8,'ein Bot liegt zu lange auf dem Dach: '+s.turtle+' s');
  assert.ok(s.demos/(SEEDS.length*SEC/60)<1,'Bots demolieren zu oft');
}
assert.ok(pa.w>=3&&pa.l<=1,`Profi muss Anfänger meistens schlagen (${pa.w}:${pa.l})`);
assert.ok(fa.w>=fa.l,`Fortgeschritten sollte Anfänger nicht verlieren (${fa.w}:${fa.l})`);
assert.ok(Math.abs(pp.tore[0]-pp.tore[1])<=Math.max(5,.6*(pp.tore[0]+pp.tore[1])),`Profi gegen Profi unausgeglichen (${pp.tore.join(':')})`);
console.log('OK');
