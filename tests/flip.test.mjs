/* Flip-Test ohne Browser: node tests/flip.test.mjs
   Luftdrehung eines Flips wie RocketSim (Car.cpp _UpdateAirTorque): 0,65 s lang Winkelbeschleunigung 224 rad/s² (Nicken) direkt am Starrkörper, ohne Luftsteuerung und ohne Dämpfung,
   Winkeltempo erst NACH der Drehung des Ticks auf 5,5 rad/s begrenzt (effektiv ~7,4 rad/s im Flip); danach Luftsteuerung mit Dämpfung 30 · 0,0958738. Vergleich mit einer einachsigen Rechnung derselben Formeln, Pitch-Tabelle (console.log),
   und: ein Flip vom Boden dreht weiter, bis das Auto mit mindestens 3 Radstrahlen aufkommt (keine Landung/Nullsetzung der Drehung davor). */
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
function frisch(){
  G.ballActive=false;G.kickoff=false;G.state='play';ball.pos.set(0,5,0);ball.vel.set(0,0,0);for(const p of pads)p.t=1e9;
  P.place(julius,100,100);julius.dead=1e9;P.place(rene,0,0,0);rene.boost=0;
  Object.assign(rene.input,{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false});
  return rene;
}
/* Nickwinkel (rad, + = Nase runter) aus der Vorwärtsachse in der Senkrechtebene; aufgerollt über Vollkreise */
function winkel(c,vorher){const f=V(0,0,1).applyQuaternion(c.q);let a=Math.atan2(-f.y,f.z);while(a-vorher>Math.PI)a-=2*Math.PI;while(a-vorher<-Math.PI)a+=2*Math.PI;return a;}
/* einachsige Vergleichsrechnung nach RS: Torque-Phase flipT < 0,65, danach Dämpfung, gleiche Euler-Reihenfolge wie die Physik */
function rechnung(vz,tEnd){
  const S=H.AIR_SCALE,D=H.AIR_DAMPING[0],out=[];let w=0,th=0,flipT=0;
  for(let i=1;i<=Math.round(tEnd/DT);i++){
    if(flipT<H.FLIP_TORQUE_T)w+=vz*H.FLIP_TORQUE_PITCH*DT;else w+=S*(-D*w)*DT;
    th+=w*DT;w=Math.max(-H.MAX_ANG,Math.min(H.MAX_ANG,w));flipT+=DT;out.push([i*DT,th,w]);} // RS: Lage dreht mit dem unbegrenzten ω_alt+Δω, danach erst Begrenzung (Arena::Step, Car.cpp:198)
  return out;
}

/* ---- Flip in der Luft (hoch genug): vorwärts und rückwärts ---- */
for(const vz of [1,-1]){
  const c=frisch();c.onSurf=false;c.pos.set(0,u(1900),0);c.canFlip=true;c.didJump=0;c.stickCd=0;c.wheels=0;
  c.input.pitch=vz;c.input.jumpPressed=true;
  const ref=rechnung(vz,1.8),rows=[];let th=0,t=0;
  for(let i=1;i<=Math.round(1.8/DT);i++){
    P.step(DT);t=i*DT;if(i===2){c.input.jumpPressed=false;c.input.pitch=0;}
    th=winkel(c,th);const w=c.ang.length();
    if(t<=H.FLIP_TORQUE_T-.05&&t>=.05)assert.ok(w>=H.MAX_ANG-.02,`${vz>0?'vorwärts':'rückwärts'}: Winkeltempo bleibt bis 0,65 s bei ${H.MAX_ANG} (t ${t.toFixed(2)} s: ${w.toFixed(2)})`);
    if(i%12===0)rows.push({t:+t.toFixed(2),pitch_grad:Math.round(th*180/Math.PI),sim_rad:+th.toFixed(2),rs_rad:+ref[i-1][1].toFixed(2),omega:+w.toFixed(2),hoehe_uu:Math.round(c.pos.y/UU)});
    if(i%6===0&&Math.abs(th-ref[i-1][1])>.15)assert.fail(`${vz>0?'vorwärts':'rückwärts'}: Winkel t ${t.toFixed(2)} s ${th.toFixed(3)} gegen RS-Rechnung ${ref[i-1][1].toFixed(3)}`);
  }
  console.log(`Flip ${vz>0?'vorwärts':'rückwärts'} in der Luft (Pitch aufgerollt, + = Nase runter)`);console.table(rows.filter((_,k)=>k%2===1));
  const ges=Math.abs(th)*180/Math.PI;assert.ok(ges>350&&ges<395,`Gesamtdrehung nach 1,8 s etwa 6,5 rad = 372° (RS-Reihenfolge: Lage dreht mit ω_alt+Δω) (${ges.toFixed(0)}°)`);
}

/* ---- Flip vom Boden (Sprung, Flip nach 0,1 s): Drehung läuft bis zum Aufkommen weiter, Landung erst mit >= 3 Radstrahlen ---- */
function bodenFlip(vz,tFlip=.1){
  const c=frisch(),I=c.input;I.jumpPressed=true;I.jumpHeld=true;
  let t=0,th=0,flipOn=null,landT=null,wMax=0,minRatio=1,wPrev=0,thLand=null,rows=[];
  for(let i=0;i<Math.round(3/DT);i++){
    if(t>=.05)I.jumpHeld=false;
    if(flipOn===null&&t>=tFlip){Object.assign(I,{pitch:vz,jumpPressed:true});flipOn=t;}else if(flipOn!==null&&t>flipOn+DT*1.5)Object.assign(I,{pitch:0,jumpPressed:false});
    const war=c.onSurf;P.step(DT);t+=DT;th=winkel(c,th);const w=c.ang.length();
    if(flipOn!==null&&!c.onSurf){
      if(c.contact<=0&&wPrev>.5)minRatio=Math.min(minRatio,w/wPrev); // freie Luft: keine abrupte Nullsetzung
      if(t-flipOn<H.FLIP_TORQUE_T-.05&&t-flipOn>.05)assert.ok(w>=H.MAX_ANG-.05||c.contact>0,`Flip ${vz>0?'vorwärts':'rückwärts'} vom Boden: Tempo bleibt ${H.MAX_ANG} (t ${(t-flipOn).toFixed(2)} s: ${w.toFixed(2)})`);
      wMax=Math.max(wMax,w);}
    if(flipOn!==null&&Math.round(t/DT)%12===0&&landT===null)rows.push({t:+(t-flipOn).toFixed(2),pitch_grad:Math.round(th*180/Math.PI),omega:+w.toFixed(2),hoehe_uu:Math.round(c.pos.y/UU),Rad:c.onSurf?'Boden':c.wheels});
    if(flipOn!==null&&c.onSurf&&!war&&t>flipOn+.05){landT=t-flipOn;thLand=th;assert.ok(c.wheels>=3,`Landung nur mit >= 3 Radstrahlen (${c.wheels})`);break;}
    wPrev=w;
  }
  return {landT,thLand,minRatio,wMax,rows};
}
for(const vz of [1,-1]){
  const r=bodenFlip(vz);const n=vz>0?'vorwärts':'rückwärts';
  console.log(`Flip ${n} vom Boden (Sprung, Flip nach 0,1 s); Landung nach ${r.landT?.toFixed(2)} s bei Pitch ${Math.round(r.thLand*180/Math.PI)}°`);console.table(r.rows);
  assert.ok(r.landT!==null,n+': landet');assert.ok(r.minRatio>=.5,`${n}: Drehtempo bricht in freier Luft nicht ab (kleinstes Verhältnis ${r.minRatio.toFixed(2)})`);
  assert.ok(r.wMax>=H.MAX_ANG-.05,n+': Drehtempo erreicht '+H.MAX_ANG);
}
/* verschiedene Flip-Zeitpunkte: nie Landung mit weniger als 3 Radstrahlen, immer gelandet */
for(const vz of [1,-1])for(const tF of [.06,.1,.2,.4,.7]){const r=bodenFlip(vz,tF);assert.ok(r.landT!==null,`Flip ${vz>0?'vorwärts':'rückwärts'} bei ${tF} s: landet`);}
console.log('OK');
