/* Bot-gegen-Bot ohne Grafik (1v1 und 2v2, immer mit dem Vier-Rad-Modell rs4): node tests/bots.test.mjs
   Spielt je Paarung mehrere Spiele mit festen Startwerten und getauschten Seiten (Hilfsmodul botlib.mjs) und gibt Tore, Ballkontakte, Trefferquote geplanter Ballkontakte,
   Schüsse aufs Tor, Eigentore, Zeiten „festgefahren“ und Rechenzeit aus. Den größeren Vergleich (auch mit älteren Fassungen) macht tools/botliga.mjs.
   Geprüft: Tore fallen, Bots stecken nicht fest, Schwer (profi) schlägt Mittel (normal), Mittel schlägt Leicht klar, Leicht trifft den Ball nicht ständig daneben
   und schießt nicht dauernd Eigentore, alle Stufen treffen ihre geplanten Ballkontakte meistens. */
import assert from 'node:assert/strict';
import {runMatch} from './botlib.mjs';

const SEC=120,SEEDS=[1,2,3,4,5];
function serie(name,mode,A,B){
  const t={w:0,l:0,d:0,tore:[0,0],plans:[0,0],hits:[0,0],shots:[0,0],og:[0,0],touch:[0,0],fest:0,turtle:0,demos:0,ms:0,n:0};
  for(const seed of SEEDS)for(const swap of [0,1]){
    const r=runMatch({mode,levels:swap?[B,A]:[A,B],seconds:SEC,seed:seed*2+swap});
    const a=swap?1:0,b=1-a;
    t.tore[0]+=r.score[a];t.tore[1]+=r.score[b];
    if(r.score[a]>r.score[b])t.w++;else if(r.score[a]<r.score[b])t.l++;else t.d++;
    for(const k of ['plans','hits','shots','og']){t[k][0]+=r[k][a];t[k][1]+=r[k][b];}
    t.touch[0]+=r.touches[a];t.touch[1]+=r.touches[b];t.fest=Math.max(t.fest,r.stuck);t.turtle=Math.max(t.turtle,r.turtle);t.demos+=r.demos;t.ms+=r.botMsPerFrame;t.n++;
  }
  const q=i=>t.plans[i]?Math.round(100*t.hits[i]/t.plans[i]):0;
  console.log(`${mode} ${name} (${t.n} Spiele): Siege ${t.w}, Remis ${t.d}, Niederlagen ${t.l}, Tore ${t.tore.join(':')}, Kontakte ${t.touch.join(':')}, Trefferquote ${q(0)}%:${q(1)}%, Schüsse ${t.shots.join(':')}, Eigentore ${t.og.join(':')}, festgefahren max ${t.fest} s, Bots ${(t.ms/t.n).toFixed(3)} ms/Frame`);
  return {...t,q:[q(0),q(1)]};
}
const sm=serie('Schwer gegen Mittel','1v1','profi','normal');
const ml=serie('Mittel gegen Leicht','1v1','normal','leicht');
const pl=serie('Schwer gegen Leicht','1v1','profi','leicht');
const sm2=serie('Schwer gegen Mittel','2v2','profi','normal');
const ml2=serie('Mittel gegen Leicht','2v2','normal','leicht');
for(const s of [sm,ml,pl,sm2,ml2]){
  assert.ok(s.tore[0]+s.tore[1]>=4,'zu wenige Tore');
  assert.ok(s.touch[0]+s.touch[1]>=SEEDS.length*2*20,'zu wenige Ballkontakte: '+(s.touch[0]+s.touch[1]));
  assert.ok(s.fest<8,'ein Bot steckt zu lange fest: '+s.fest+' s');
  assert.ok(s.turtle<8,'ein Bot liegt zu lange auf dem Dach: '+s.turtle+' s');
  assert.ok(s.demos/(SEEDS.length*2*SEC/60)<1.5,'Bots demolieren zu oft');
}
assert.ok(sm.w>sm.l,`Schwer muss Mittel öfter schlagen als verlieren (${sm.w}:${sm.l})`);
assert.ok(sm.tore[0]>sm.tore[1],`Schwer muss gegen Mittel mehr Tore schießen (${sm.tore.join(':')})`);
assert.ok(ml.w>=2*ml.l&&ml.w>=ml.d,`Mittel muss Leicht klar schlagen (${ml.w}:${ml.l}, Remis ${ml.d})`);
assert.ok(pl.w>=7&&pl.l<=1,`Schwer muss Leicht fast immer schlagen (${pl.w}:${pl.l})`);
assert.ok(ml2.w>=ml2.l,`2v2: Mittel darf gegen Leicht nicht öfter verlieren (${ml2.w}:${ml2.l})`);
/* Leicht: schlecht, aber nicht dumm. Er trifft die geplanten Kontakte meistens, und Eigentore sind selten (höchstens ein Eigentor je Spiel im Mittel) */
assert.ok(ml.q[1]>=50,`Leicht trifft geplante Ballkontakte zu selten (${ml.q[1]}%)`);
assert.ok(ml.og[1]<=ml.n*1,`Leicht schießt zu viele Eigentore (${ml.og[1]} in ${ml.n} Spielen)`);
assert.ok(ml.q[0]>=55&&sm.q[0]>=60&&sm.q[1]>=55,`Trefferquote Mittel/Schwer zu niedrig (${ml.q[0]}% / ${sm.q[0]}% / ${sm.q[1]}%)`);
console.log('OK');
