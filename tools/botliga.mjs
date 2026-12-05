/* Bot-Liga: Bots spielen in Node gegeneinander (rs4, ohne Grafik, feste Startwerte, jede Paarung mit getauschten Seiten) und werden gezählt.
   Aufruf: node tools/botliga.mjs [--alt=<Ordner>] [--seeds=6] [--sec=120] [--modi=1v1,2v2] [--paare=normal:profi,leicht:normal] [--zeit]
   Stufen: leicht | normal | profi (Anzeige Leicht / Mittel / Schwer). Mit --alt=<Projektordner einer älteren Fassung> ist 'alt:profi' usw. spielbar
   (dessen js/bot.js + js/bot/decide.js; die Fassung benutzt Ball, Autos und Physik des aktuellen Projekts).
   Ausgabe je Paarung (Summe über alle Spiele, aus Sicht der ersten Stufe A gegen B): Siege/Remis/Niederlagen, Tore, Trefferquote geplanter Ballkontakte,
   Schüsse aufs Tor, Eigentore, längste Zeit „festgefahren“, Rechenzeit der Bots je Frame. */
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {runMatch} from '../tests/botlib.mjs';

const arg=Object.fromEntries(process.argv.slice(2).map(a=>{const m=a.replace(/^--/,'').split('=');return [m[0],m[1]===undefined?true:m[1]];}));
const SEEDS=+arg.seeds||6,SEC=+arg.sec||120,MODI=(arg.modi||'1v1,2v2').split(',');
let alt=null;
if(arg.alt){
  const root=path.resolve(arg.alt);
  const b=await import(pathToFileURL(path.join(root,'js/bot.js')).href);
  const d=await import(pathToFileURL(path.join(root,'js/bot/decide.js')).href);
  alt={bot:b.bot,updateRoles:b.updateRoles,S:d.S};
}
const std=alt?['alt:leicht:alt:normal','alt:normal:alt:profi','normal:alt:profi','profi:alt:profi','leicht:alt:leicht','leicht:normal','normal:profi']:['leicht:normal','normal:profi','leicht:profi'];
const PAARE=(arg.paare?arg.paare.split(','):std).map(p=>{const m=p.match(/^((?:alt:)?\w+):((?:alt:)?\w+)$/);if(!m)throw new Error('Paarung? '+p);return [m[1],m[2]];});
const pct=(a,b)=>b?Math.round(100*a/b)+'%':'-';
const zeilen=[];
for(const mode of MODI){
  for(const [A,Bs] of PAARE){
    const t={w:0,d:0,l:0,tore:[0,0],plans:[0,0],hits:[0,0],shots:[0,0],og:[0,0],touch:[0,0],stuck:0,turtle:0,ms:0,msMax:0,n:0};
    for(let seed=1;seed<=SEEDS;seed++){
      for(const swap of [0,1]){
        const lv=swap?[Bs,A]:[A,Bs];
        const r=runMatch({mode,levels:lv,seconds:SEC,seed:seed*2+swap,alt});
        const a=swap?1:0,b=1-a; // a = Team der Stufe A
        t.tore[0]+=r.score[a];t.tore[1]+=r.score[b];
        if(r.score[a]>r.score[b])t.w++;else if(r.score[a]<r.score[b])t.l++;else t.d++;
        for(const k of ['plans','hits','shots','og']){t[k][0]+=r[k][a];t[k][1]+=r[k][b];}
        t.touch[0]+=r.touches[a];t.touch[1]+=r.touches[b];
        t.stuck=Math.max(t.stuck,r.stuck);t.turtle=Math.max(t.turtle,r.turtle);t.ms+=r.botMsPerFrame;t.msMax=Math.max(t.msMax,r.botMsMax);t.n++;
      }
    }
    zeilen.push(`${mode} ${A} gegen ${Bs}  (${t.n} Spiele à ${SEC} s)`);
    zeilen.push(`   Siege/Remis/Niederl. ${t.w}/${t.d}/${t.l}   Tore ${t.tore[0]}:${t.tore[1]}   Kontakte ${t.touch[0]}:${t.touch[1]}`);
    zeilen.push(`   Trefferquote ${pct(t.hits[0],t.plans[0])} (${t.hits[0]}/${t.plans[0]}) : ${pct(t.hits[1],t.plans[1])} (${t.hits[1]}/${t.plans[1]})   Schüsse aufs Tor ${t.shots[0]}:${t.shots[1]}   Eigentore ${t.og[0]}:${t.og[1]}`);
    zeilen.push(`   festgefahren max ${t.stuck} s   Dach max ${t.turtle} s   Bots ${(t.ms/t.n).toFixed(3)} ms/Frame (Spitze ${t.msMax.toFixed(2)})`);
    console.log(zeilen.slice(-4).join('\n'));
  }
}
