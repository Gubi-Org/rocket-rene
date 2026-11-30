/* Physik-Test ohne Browser/DOM: node tests/physik.test.mjs (aus dem Projektordner)
   Zwei Autos + Ball wie beim Anstoß, ~10 s Spielzeit mit festen Eingaben.
   Prüft: keine NaN, alles bleibt in der Arena, Ereignisse (jump, hit, pad, demo, ballInGoal) kommen an. */
import assert from 'node:assert/strict';
import {DT,R,CARH,A,H,GZ1,GOALZ} from '../js/config/constants.js';
import {KICK_BLUE} from '../js/config/kickoff.js';
import {sdf} from '../js/sdf.js';
import {on} from '../js/events.js';
import {G} from '../js/state.js';
import {rene,julius,cars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,place,kickoffPlace} from '../js/physics.js';
import {V} from '../js/util.js';

/* Math.random mit festem Startwert (die Physik braucht es nicht, der Test bleibt trotzdem reproduzierbar) */
{let s=12345;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

initPadData(()=>({position:V()})); // ohne Meshes

const ev={jump:0,hit:0,pad:0,demo:0,ballInGoal:0};
on('jump',()=>ev.jump++);
on('hit',(c,pt,rs)=>{ev.hit++;assert.ok(Number.isFinite(rs)&&pt&&Number.isFinite(pt.x));});
on('pad',(c,p)=>{ev.pad++;assert.ok(p&&c);});
on('demo',(victim,killer)=>{ev.demo++;assert.ok(victim!==killer);});
on('ballInGoal',team=>{ev.ballInGoal++;assert.ok(team===0||team===1);ball.pos.set(0,R,0);ball.vel.set(0,0,0);});

const win=(t,a,b)=>t>=a&&t<b;
function inputs(t,c,k){
  const i=c.input;
  i.throttle=1;i.steer=Math.sin(t*(1.1+.3*k)+k*1.7)*(k?.7:.5);
  i.pitch=0;i.roll=0;i.slide=false;i.jumpHeld=false;
  i.boost=win(t,.3+k*.4,3.5)||win(t,6,8);
  if(win(t,2,2.2)||win(t,4.3,4.4))i.jumpHeld=true;     // Sprung halten
  if(win(t,2.3,2.5))i.pitch=k?-1:1;                     // Flip-Richtung
  if(win(t,5,6.2))i.slide=true;                         // Powerslide
  if(win(t,8,9))i.roll=k?-1:1;                          // Air Roll
}
const PRESS=[[2,0],[2.35,0],[4.3,0],[4.6,1],[7.1,0],[7.4,0],[9.3,1],[9.5,0]];

function check(label,i){
  for(const c of cars){
    for(const v of [c.pos.x,c.pos.y,c.pos.z,c.vel.x,c.vel.y,c.vel.z,c.q.x,c.q.y,c.q.z,c.q.w,c.boost])
      assert.ok(Number.isFinite(v),`${label}: NaN bei Auto ${c.team}, Schritt ${i}`);
    if(c.dead<=0)assert.ok(sdf(c.pos.x,c.pos.y,c.pos.z)>0,`${label}: Auto ${c.team} außerhalb (sdf<=0), Schritt ${i}`);
    assert.ok(Math.abs(c.pos.x)<A+5&&Math.abs(c.pos.z)<GZ1+5&&c.pos.y>-1&&c.pos.y<H+5,`${label}: Auto ${c.team} weit draußen, Schritt ${i}`);
  }
  for(const v of [ball.pos.x,ball.pos.y,ball.pos.z,ball.vel.x,ball.vel.y,ball.vel.z])
    assert.ok(Number.isFinite(v),`${label}: NaN beim Ball, Schritt ${i}`);
  assert.ok(sdf(ball.pos.x,ball.pos.y,ball.pos.z)>0,`${label}: Ball außerhalb (sdf<=0), Schritt ${i}`);
  assert.ok(Math.abs(ball.pos.x)<A+5&&Math.abs(ball.pos.z)<GZ1+5&&ball.pos.y>-1&&ball.pos.y<H+5,`${label}: Ball weit draußen, Schritt ${i}`);
}

function run(label,setup,seconds,extra){
  G.ballActive=true;G.kickoff=true;G.state='play';
  ball.pos.set(0,R,0);ball.vel.set(0,0,0);
  for(const p of pads)p.t=0;
  setup();
  for(const c of cars){c.touches=0;c.demos=0;c.input.jumpPressed=false;}
  const n=Math.round(seconds/DT);
  for(let i=0;i<n;i++){
    const t=i*DT;
    inputs(t,rene,0);inputs(t,julius,1);
    for(const [pt,k] of PRESS)if(Math.round(pt/DT)===i)(k?julius:rene).input.jumpPressed=true;
    if(extra)extra(i,t);
    step(DT);
    check(label,i);
  }
}

// 1) Anstoß: 10 s, Rene und Julius fahren auf den Ball zu
/* Anstoß-Plätze aus config/kickoff.js: Blau Platz i, Orange punktgespiegelt */
const kick=(i)=>{const s=KICK_BLUE[i];place(rene,s.x,s.z,s.yaw);place(julius,-s.x,-s.z,s.yaw+Math.PI);};
run('anstoss',()=>kick(4),10);

// 2) Seitlicher Anstoß mit Wandfahrt
run('seite',()=>kick(0),10);

// 3) Frontal mit Boost, damit es eine Demo gibt (Supersonic + Treffer mit der Front)
/* Ball steht seitlich: er gibt dem Auto jetzt einen Gegenimpuls (Masse 30 zu 180) und würde das Tempo vor dem Zusammenstoß senken */
run('frontal',()=>{place(rene,0,-100,0);place(julius,0,100,Math.PI);ball.pos.set(80,R,0);},6,()=>{   // 200 Einheiten Abstand: mit Boost reicht es für Supersonic (2200 uu/s) vor dem Zusammenstoß
  for(const c of cars){c.input.boost=true;c.input.throttle=1;c.input.steer=0;c.input.pitch=0;c.input.jumpPressed=false;c.input.jumpHeld=false;c.input.slide=false;}   // geradeaus ohne Sprung
});

// 3b) Ball treffen: Rene fährt mit Boost auf den ruhenden Ball zu (hit-Ereignis, Ball bekommt Tempo)
run('treffer',()=>{place(rene,0,-30,0);place(julius,60,40,Math.PI);ball.pos.set(0,R,-12);},2,()=>{rene.input.boost=true;rene.input.steer=0;});
assert.ok(ball.vel.length()>0||ev.hit>0,'Treffer: Ball unberührt');

// 4) Ball ins Tor schieben: ballInGoal muss kommen
run('tor',()=>{place(rene,-30,-20);place(julius,30,20);ball.pos.set(0,3,GOALZ-2);ball.vel.set(0,0,25);},1);

assert.ok(ev.jump>=2,`zu wenige jump-Ereignisse: ${ev.jump}`);
assert.ok(ev.hit>=1,`kein hit-Ereignis: ${ev.hit}`);
assert.ok(ev.demo>=1,`kein demo-Ereignis: ${ev.demo}`);
assert.ok(ev.ballInGoal>=1,`kein ballInGoal-Ereignis: ${ev.ballInGoal}`);
assert.ok(CARH>0);
/* 5) Drei Autos: Anstoß für ungleiche Teams (2 gegen 1) aus kickoffPlace, alle Paare in step(), keine NaN */
{const extra=makeState(0,null,'rene');cars.push(extra);
  try{run('drei',()=>{extra.team=0;kickoffPlace(cars);},6,(i,t)=>{inputs(t,extra,2);});
    assert.equal(cars.length,3);}
  finally{cars.length=2;}}

console.log('Ereignisse:',JSON.stringify(ev));
console.log('OK');
