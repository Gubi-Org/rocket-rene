/* Sprung-Eingabepuffer ohne Browser: node tests/sprungpuffer.test.mjs
   Nachgebaut wird das echte Eingabe-Timing: Bildschirm-Frames (60, 144, 240 Hz), Physik in festen 1/120-s-Schritten, Sprung-Flanken wie in input.js pollInput
   (frische Flanke, Tastendruck zwischen zwei Frames = jumpQueued, unverbrauchte Flanke bleibt stehen, Loslassen+Drücken zwischen zwei Frames meldet jumpHeld=false).
   Geprüft: (1) ein Doppelsprung mit typischem Timing wird nie verschluckt, (2) ein Druck löst nie zwei Sprünge aus, (3) Springen kurz vor/nach der Landung klappt (Puffer 0,1 s),
   auch nach Flips mit längerem Kippen, (4) ein zu früher Druck verfällt, (5) der Puffer steht in CAR_SIM_FIELDS (Online-Vorhersage). */
import assert from 'node:assert/strict';
import {UU,DT} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {H} from '../js/config/handling.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU;
function frisch(speed=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,-u(3000),0);rene.boost=0;rene.autoUpright=true;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  rene.vel.set(0,0,1).applyQuaternion(rene.q).multiplyScalar(u(speed));P.resetSimClock();return rene;
}
/* Tastendrücke presses=[{t,hold}] (s), Frame-Rate fps, Phase ph (0..1 Frame): pollInput + simulate je Frame, Rückruf pre(c,tick) vor jedem Schritt */
function treiber(c,fps,presses,ph=0,axes=()=>({})){
  const dt=1/fps;let ft=ph*dt,last=-dt,prev=false,acc=0,tick=0;
  const down=t=>presses.some(p=>t>=p.t&&t<p.t+p.hold);
  return{frame(pre){
    const inp=c.input,held=down(ft),pend=!!inp.jumpPressed;
    const queued=presses.some(p=>p.t>last&&p.t<=ft);
    Object.assign(inp,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false},axes(ft));
    const fresh=held&&!prev;inp.jumpHeld=held;inp.jumpPressed=fresh||queued||pend;
    if(queued&&!fresh&&held&&prev)inp.jumpHeld=false;
    prev=held;last=ft;acc+=dt;
    while(acc>=DT){if(pre)pre(c,tick);P.step(DT);acc-=DT;tick++;}
    ft+=dt;},get tick(){return tick;}};
}
const hatGeflippt=c=>!c.canFlip&&!c.onSurf&&c.didJump===1;

/* (1) Doppelsprung: Bodensprung (Haltezeit 30-150 ms), zweiter Druck 30-300 ms nach dem ersten, bei 60/144/240 Hz und vier Frame-Phasen: nie verschluckt */
{let n=0;
  for(const fps of [60,144,240])for(const h1 of [.03,.06,.1,.15])for(let gap=.03;gap<=.3001;gap+=.01){
    if(gap<h1+.01)continue;
    for(let ph=0;ph<4;ph++){
      const c=frisch(0),t0=.05,d=treiber(c,fps,[{t:t0,hold:h1},{t:t0+gap,hold:.06}],ph/4);let ok=false;
      for(let i=0;i<Math.round(1.2*fps)&&!ok;i++){d.frame();if(hatGeflippt(c))ok=true;}
      n++;assert.ok(ok,`Doppelsprung verschluckt: ${fps} Hz, Halten ${h1} s, Abstand ${gap.toFixed(2)} s, Phase ${ph}`);
    }}
  console.log('Doppelsprung: '+n+' Versuche, keiner verschluckt');}

/* (2) ein Druck = ein Sprung: einzelner Bodensprung (auch kurz angetippt, auch bei 144 Hz mit Frames ohne Schritt) löst keinen Doppelsprung aus */
for(const fps of [60,144])for(const hold of [.02,.06,.2]){
  const c=frisch(0),d=treiber(c,fps,[{t:.05,hold}]);let sprang=false;
  for(let i=0;i<Math.round(.6*fps);i++){d.frame();if(c.jumping||c.didJump===1)sprang=true;}
  assert.ok(sprang,`${fps} Hz, Halten ${hold}: Bodensprung`);assert.ok(c.canFlip&&!c.hasFlipped,`${fps} Hz, Halten ${hold}: kein ungewollter Doppelsprung`);
  assert.ok(c.jumpBuf===0,'Puffer nach dem Sprung leer');
}

/* (3) Landung: Fall aus 150 uu auf die Räder, Druck kurz VOR dem Aufsetzen wird beim Aufsetzen ausgeführt (Bodensprung, kein Flip) */
function fall(preMs,fps=144){
  const c=frisch(0);c.onSurf=false;c.canFlip=false;c.didJump=1;c.airT=2;c.stickCd=0;c.pos.set(0,u(150),-u(3000));c.vel.set(0,0,0);c.ang.set(0,0,0);
  let tOn=null;{const f=frisch(0);f.onSurf=false;f.canFlip=false;f.didJump=1;f.airT=2;f.stickCd=0;f.pos.set(0,u(150),-u(3000));for(let i=0;i<600;i++){P.step(DT);if(f.onSurf){tOn=i;break;}}}
  assert.ok(tOn!==null,'Landung');
  const c2=frisch(0);c2.onSurf=false;c2.canFlip=false;c2.didJump=1;c2.airT=2;c2.stickCd=0;c2.pos.set(0,u(150),-u(3000));
  const tPress=(tOn-Math.round(preMs/1000/DT))*DT+1e-6,d=treiber(c2,fps,[{t:tPress,hold:.05}]);
  let sprung=null,tick0=0;
  for(let i=0;i<Math.round(1.6*fps)&&sprung===null;i++){d.frame((c,t)=>{});if(c2.jumping&&c2.didJump===1&&c2.jumpT<.03)sprung=d.tick;}
  return{sprung,tOn,c:c2};
}
for(const pre of [0,20,50,90]){const r=fall(pre);assert.ok(r.sprung!==null,`Druck ${pre} ms vor dem Aufsetzen: Bodensprung`);
  for(let i=0;i<40;i++)P.step(DT);assert.ok(r.c.canFlip&&!r.c.hasFlipped,`Druck ${pre} ms vor dem Aufsetzen: danach kein Doppelsprung`);}
{const r=fall(250);assert.ok(r.sprung===null,'Druck 250 ms vor dem Aufsetzen (Flip verbraucht): verfällt, kein Sprung beim Aufsetzen');}
{ // Puffer läuft nach 0,1 s ab: Druck in der Luft ohne Flip, Landung später -> kein Sprung
  const c=frisch(0);c.onSurf=false;c.canFlip=false;c.didJump=1;c.airT=2;c.stickCd=0;c.pos.set(0,u(2000),-u(3000));c.input.jumpPressed=true;P.step(DT);
  assert.ok(c.jumpBuf>0&&c.jumpBuf<=H.JUMP_BUFFER_T,'Druck ohne Möglichkeit wird gepuffert');
  for(let i=0;i<Math.round((H.JUMP_BUFFER_T+.02)/DT);i++)P.step(DT);assert.equal(c.jumpBuf,0,'Puffer verfällt nach '+H.JUMP_BUFFER_T+' s');}

/* (4) nach Flips: Aufsetzen mit Kippen (weniger als 3 Räder); ein Druck bis 0,1 s vor dem dritten Rad geht durch, genau einmal */
function flipLauf(art,d,pressRel){
  const c=frisch(800),I=c.input;let left=false,tOn=null,ground=0,first=null;
  const pr=pressRel===null?null:pressRel;
  for(let i=0;i<Math.round(5/DT);i++){const t=i*DT;
    Object.assign(I,{throttle:0,steer:0,pitch:0,roll:0,jumpHeld:false,jumpPressed:false});
    if(t>=.05&&t<.15)I.jumpHeld=true;if(i===Math.round(.05/DT))I.jumpPressed=true;
    if(t>=.05+d&&t<.05+d+.06){I.jumpHeld=true;Object.assign(I,art);}if(i===Math.round((.05+d)/DT))I.jumpPressed=true;
    if(pr!==null&&i===pr){I.jumpPressed=true;I.jumpHeld=true;}
    const was=c.onSurf;P.step(DT);if(!c.onSurf)left=true;
    if(left&&t>.5&&was&&!c.onSurf&&c.jumping&&c.didJump===1&&c.jumpT<.02){ground++;if(first===null)first=i;}
    if(left&&t>.5&&!was&&c.onSurf&&tOn===null)tOn=i;
    if(pr===null&&tOn!==null&&i>tOn+3)break;if(pr!==null&&i>pr+60)break;
  }
  return{tOn,ground,first,c};
}
for(const [nm,art] of [['vorwärts',{pitch:1}],['seitlich',{steer:1}],['rückwärts',{pitch:-1}]])for(const d of [.2,.35]){
  const b=flipLauf(art,d,null);assert.ok(b.tOn!==null,`Flip ${nm} ${d}: landet`);
  const r=flipLauf(art,d,b.tOn-Math.round(.06/DT));
  assert.equal(r.ground,1,`Flip ${nm} ${d}: Druck 60 ms vor der Landung -> genau ein Bodensprung (${r.ground})`);
  assert.ok(r.first>=b.tOn-1,`Flip ${nm} ${d}: der Sprung kommt erst beim Aufsetzen (${r.first} gegen ${b.tOn})`);
  assert.ok(!r.c.hasFlipped,`Flip ${nm} ${d}: kein zweiter Sprung (Flip) hinterher`);
}

/* (5) Puffer im Zustand für die Online-Vorhersage */
assert.ok(P.CAR_SIM_FIELDS.includes('jumpBuf'),'jumpBuf steht in CAR_SIM_FIELDS');
console.log('OK');
