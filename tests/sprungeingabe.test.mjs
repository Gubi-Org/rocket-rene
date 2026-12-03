/* Sprung-Eingabe wie RocketSim, ohne Puffer: node tests/sprungeingabe.test.mjs
   RS: Sprung wirkt nur mit der Flanke (Taste neu gedrückt) des Ticks, in dem die Bedingung erfüllt ist; kein Nachholen nach einer Wartezeit.
   Der frühere Fehler "Tastendrücke gehen bei > 120 Hz verloren" darf nicht zurückkommen: input.js hält eine Flanke, bis ein Physik-Schritt sie verbraucht (step() löscht sie).
   Nachgebaut wird das echte Eingabe-Timing: Bildschirm-Frames (60, 144, 240, 500 Hz), Physik in festen 1/120-s-Schritten, Sprung-Flanken wie in input.js pollInput
   (frische Flanke, Tastendruck zwischen zwei Frames = jumpQueued, unverbrauchte Flanke bleibt stehen, Loslassen+Drücken zwischen zwei Frames meldet jumpHeld=false).
   Geprüft: (1) Doppelsprung mit typischem Timing wird bei allen Frame-Raten nie verschluckt, (2) ein Druck löst nie zwei Sprünge aus, (3) kurzer Druck zwischen zwei Ticks bei 240/500 Hz kommt an,
   (4) kein Puffer: ein Druck vor der Landung verfällt, (5) kein jumpBuf mehr in CAR_SIM_FIELDS / handling.js. */
import assert from 'node:assert/strict';
import {UU,DT} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {rene,julius} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import * as P from '../js/physics.js';
import {V} from '../js/util.js';
initPadData(()=>({position:V()}));
const u=x=>x*UU;
function frisch(speed=0){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,-u(3000),0);rene.boost=0;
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

/* (1) Doppelsprung: Bodensprung (Haltezeit 30-150 ms), zweiter Druck 30-300 ms nach dem ersten, bei 60/144/240/500 Hz und vier Frame-Phasen: nie verschluckt */
{let n=0;
  for(const fps of [60,144,240,500])for(const h1 of [.03,.06,.1,.15])for(let gap=.03;gap<=.3001;gap+=.01){
    if(gap<h1+.03)continue;   // Loslassen und Neudrücken in unter 30 ms (kürzer als 3 Ticks) ist für Menschen kaum möglich und ginge auch bei RS (120-Hz-Abfrage) verloren
    for(let ph=0;ph<4;ph++){
      const c=frisch(0),t0=.05,d=treiber(c,fps,[{t:t0,hold:h1},{t:t0+gap,hold:.06}],ph/4);let ok=false;
      for(let i=0;i<Math.round(1.2*fps)&&!ok;i++){d.frame();if(hatGeflippt(c))ok=true;}
      n++;assert.ok(ok,`Doppelsprung verschluckt: ${fps} Hz, Halten ${h1} s, Abstand ${gap.toFixed(2)} s, Phase ${ph}`);
    }}
  console.log('Doppelsprung: '+n+' Versuche, keiner verschluckt');}

/* (2) ein Druck = ein Sprung: einzelner Bodensprung (auch kurz angetippt, auch bei 144/240 Hz mit Frames ohne Schritt) löst keinen Doppelsprung aus */
for(const fps of [60,144,240])for(const hold of [.002,.02,.06,.2]){
  const c=frisch(0),d=treiber(c,fps,[{t:.05,hold}]);let sprang=false;
  for(let i=0;i<Math.round(.6*fps);i++){d.frame();if(c.jumping||c.didJump===1)sprang=true;}
  assert.ok(sprang,`${fps} Hz, Halten ${hold}: Bodensprung`);assert.ok(c.canFlip&&!c.hasFlipped,`${fps} Hz, Halten ${hold}: kein ungewollter Doppelsprung`);
}

/* (3) > 120 Hz: mehrere Frames pro Physik-Tick, kurzer Druck (1-6 ms, kürzer als ein Tick) liegt zwischen zwei Ticks -> die Flanke bleibt bis zum nächsten Tick stehen und der Sprung kommt an.
   Alle Phasen des Drucks innerhalb eines Ticks (Schritt 0,5 ms) bei 240/500/1000 Hz */
{let n=0;
  for(const fps of [240,500,1000])for(const hold of [.001,.003,.006])for(let ph=0;ph<17;ph++){
    const c=frisch(0),d=treiber(c,fps,[{t:.1+ph*DT/17,hold}]);let ok=false;
    for(let i=0;i<Math.round(.4*fps)&&!ok;i++){d.frame();if(c.didJump===1)ok=true;}
    n++;assert.ok(ok,`${fps} Hz, Halten ${hold} s, Phase ${ph}: Druck zwischen zwei Ticks geht verloren`);}
  console.log('Druck zwischen zwei Ticks: '+n+' Versuche, keiner verloren');}
/* ein Frame ohne Schritt: die Flanke bleibt stehen, bis der Schritt sie verbraucht (step() löscht sie genau einmal) */
{const c=frisch(0);c.input.jumpPressed=true;P.step(DT);assert.ok(c.didJump===1,'Bodensprung im ersten Tick');assert.equal(c.input.jumpPressed,false,'Flanke vom Schritt verbraucht');}

/* (4) kein Puffer: Fall aus 150 uu auf die Räder, Druck 20/50/90 ms VOR dem Aufsetzen -> beim Aufsetzen kein Sprung (RS: nur die Flanke des Ticks mit erfüllter Bedingung) */
function fall(preMs,fps=144){
  const mk=()=>{const c=frisch(0);c.onSurf=false;c.canFlip=false;c.didJump=1;c.airT=2;c.stickCd=0;c.pos.set(0,u(150),-u(3000));c.vel.set(0,0,0);c.ang.set(0,0,0);return c;};
  let tOn=null;{const f=mk();for(let i=0;i<600;i++){P.step(DT);if(f.onSurf){tOn=i;break;}}}
  assert.ok(tOn!==null,'Landung');
  const c2=mk();const tPress=(tOn-Math.round(preMs/1000/DT))*DT+1e-6,d=treiber(c2,fps,[{t:tPress,hold:.005}]);
  let sprung=false;for(let i=0;i<Math.round(1.6*fps)&&!sprung;i++){d.frame();if(c2.jumping&&c2.didJump===1&&c2.jumpT<.03)sprung=true;}
  return{sprung,tOn};
}
for(const pre of [20,50,90]){const r=fall(pre);assert.ok(!r.sprung,`Druck ${pre} ms vor dem Aufsetzen: kein Sprung beim Aufsetzen (kein Puffer)`);}
/* Druck in der Luft ohne Flip-Möglichkeit wird nicht gemerkt */
{const c=frisch(0);c.onSurf=false;c.canFlip=false;c.didJump=1;c.airT=2;c.stickCd=0;c.pos.set(0,u(2000),-u(3000));c.input.jumpPressed=true;P.step(DT);
  assert.equal(c.input.jumpPressed,false,'Flanke nach dem Schritt weg, auch wenn nichts ausführbar war');assert.ok(!c.jumping&&!c.hasFlipped,'kein Sprung/Flip ohne Möglichkeit');}
/* Doppelsprung-Druck während der Halte-Phase des ersten Sprungs (jumpHeld, < 0,2 s) wird nicht nachgeholt, sondern verfällt */
{const c=frisch(0);c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);assert.ok(c.jumping,'Halte-Phase');c.input.jumpPressed=true;c.input.jumpHeld=true;P.step(DT);
  for(let i=0;i<Math.round(.5/DT);i++){c.input.jumpHeld=false;P.step(DT);}assert.ok(!c.hasFlipped&&c.canFlip,'Druck in der Halte-Phase wird nicht nachgeholt');}

/* (5) Feld und Wert sind weg */
assert.ok(!P.CAR_SIM_FIELDS.includes('jumpBuf'),'jumpBuf nicht mehr in CAR_SIM_FIELDS');
const {H}=await import('../js/config/handling.js');assert.ok(!('JUMP_BUFFER_T' in H),'JUMP_BUFFER_T gibt es nicht mehr');
console.log('OK');
