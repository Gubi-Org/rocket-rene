import {A,B,SUPER,BOOSTSPD,MAXSPD,GRAV} from '../config/constants.js';
import {H,steerYawRate} from '../config/handling.js';
import {T} from '../config/bots.js';
import {clamp,V} from '../util.js';
import {tq2,tA,tB,tC,tD,fwd,upOf} from '../scratch.js';
import {sdf,normalAt} from '../sdf.js';
import {ball} from '../ball.js';
import {cars} from '../car.js';
import {autoFlipPossible} from '../physics.js';
import {pred} from './predict.js';
import {S,atkOf,ballIdx,tFlight} from './decide.js';
import {aimPoint,speedCtl,steerFromErr,maxTurnSpeed,wrap} from './drive.js';

/* ---------- Fahren und Manöver ----------
   drive(): Steuern, Gas, Boost, Powerslide, Rückwärtsfahren, Ausweichen, Festfahr-Erkennung (jeden Frame, Ziel aus decide.js).
   maneuver(): Zustandsautomat für Sprung, Flip in den Ball, Sprungschuss, Halbflip, Tempo-Flip, Luftschuss und Aufrichten. Alle Eingaben laufen nur über c.input (wie bei Menschen). */
const aV=V(),aN=V();
const O_={thr:0,boost:false};

/* Gegner voraus in Fahrtrichtung bei Supersonic-Tempo: dann nicht weiter beschleunigen (Bots demolieren nicht absichtlich) */
function enemyAhead(c){
  const sp=Math.hypot(c.vel.x,c.vel.z);if(sp<SUPER*.8)return 0;
  for(const e of cars){if(e.team===c.team||e.dead>0)continue;
    const dx=e.pos.x-c.pos.x,dz=e.pos.z-c.pos.z,d=Math.hypot(dx,dz);
    if(d>12+sp*.9||d<1e-3)continue;
    if((dx*c.vel.x+dz*c.vel.z)/(d*sp)>.8)return Math.sign(c.vel.x*dz-c.vel.z*dx)||1;}
  return 0;
}
/* Mitspieler dicht voraus: seitlich ausweichen (Fahrlinie des Angreifers frei halten). Rückgabe: Lenk-Zusatz */
function mateAvoid(c){
  let add=0;
  for(const o of cars){
    if(o===c||o.dead>0||o.team!==c.team)continue;
    const dx=o.pos.x-c.pos.x,dz=o.pos.z-c.pos.z,d=Math.hypot(dx,dz);
    if(d>13||d<1e-3)continue;
    aV.set(dx,0,dz).applyQuaternion(tq2); // lokal
    if(aV.z<=0)continue;
    const side=aV.x>0?-1:1;       // Mitspieler links -> nach rechts
    add+=side*(1-d/13)*(c.ai.role==='attack'?.35:.8);
  }
  return clamp(add,-.8,.8);
}
function reachedBy(c,ai){return ai.mode==='shot'||ai.mode==='clear'||ai.mode==='kickoff'||ai.mode==='wall'||ai.mode==='aerial';}

export function drive(c,dt,L){
  const ai=c.ai,inp=c.input;
  tq2.copy(c.q).invert();
  tA.copy(ai.tgt).sub(c.pos).applyQuaternion(tq2);
  const lx=tA.x,lz=tA.z,dist=Math.hypot(lx,lz);
  let ang=Math.atan2(-lx,lz);
  const fs=c.vel.dot(fwd(c,tB)),spd=c.vel.length(),hitMode=reachedBy(c,ai);
  inp.pitch=0;inp.roll=0;inp.jumpHeld=false;inp.slide=false;inp.boost=false;inp.throttle=0;inp.steer=0;
  ai.wantHF=0;
  if(!c.onSurf)return;
  // Rückwärts fahren, wenn das Ziel dicht hinter dem Auto liegt (kein Umdrehen für kurze Wege)
  if(!hitMode){
    if(!ai.rvs&&Math.abs(ang)>2.4&&dist<26&&Math.abs(fs)<18)ai.rvs=true;
    else if(ai.rvs&&(Math.abs(ang)<1.9||dist>32))ai.rvs=false;
  }else ai.rvs=false;
  let vd=Math.min(ai.vd,BOOSTSPD);
  /* Ohne Schussplan nicht mit Tempo auf einen Ball in der eigenen Hälfte zufahren, wenn die Fahrt ihn Richtung eigenes Tor schiebt (Eigentor) */
  if(!hitMode&&!ai.hit&&ball.pos.y<8){
    const own=c.team===0?-1:1,bdx=ball.pos.x-c.pos.x,bdz=ball.pos.z-c.pos.z,bd=Math.hypot(bdx,bdz);
    if(bd<26&&ball.pos.z*own>B*.2&&c.vel.z*own>6&&(bdx*c.vel.x+bdz*c.vel.z)>.5*bd*spd)vd=Math.min(vd,bd<14?10:16);
  }
  if(ai.rvs){
    inp.steer=clamp(Math.atan2(-lx,-lz)*2.6,-1,1);inp.throttle=dist>2.5?-1:0;
  }else if(ai.hit&&(ai.mode==='shot'||ai.mode==='clear')){
    /* geplanter Schuss: Verfolgungskurve auf den Treffpunkt, Tempo = Rest-Weg / Rest-Zeit (VirxERLU ground_shot) */
    const Tr=Math.max(ai.hitT-S.clock,0),a=aimPoint(c.pos.x,c.pos.z,ai.px,ai.pz,ai.hx,ai.hz,fs);
    const psi=Math.atan2(tB.x,tB.z),e=wrap(Math.atan2(a.x-c.pos.x,a.z-c.pos.z)-psi),ae=Math.abs(e);
    const path=Math.hypot(a.x-c.pos.x,a.z-c.pos.z)+Math.hypot(ai.px-a.x,ai.pz-a.z);
    let ts=Math.min(BOOSTSPD,Math.max(path/Math.max(Tr,.06)*1.2,22));   // so schnell wie für die Ankunftszeit nötig (Boost nur wenn nötig), nie unter 22 Einheiten/s (kein Dauer-Abbremsen vor dem Ball: bremst der Bot, plant er den Kontakt später und bremst weiter)
    ts=Math.min(ts,maxTurnSpeed(Math.hypot(a.x-c.pos.x,a.z-c.pos.z),e));
    inp.steer=steerFromErr(e,c.ang.y);
    speedCtl(fs,ts,ai.boostOk&&c.boost>0,ae<1,O_);
    inp.throttle=Math.min(O_.thr,L.thr);inp.boost=O_.boost&&c.n.y>.5;
    inp.slide=ae>1.05&&spd>14&&dist>10;
  }else{
    // enge Kurve: langsamer fahren und mit Powerslide drehen; Ziel genau hinter dem Auto: Halbflip (Profi) oder weit ausholen
    const aa=Math.abs(ang);
    if(aa>.3)vd=Math.min(vd,Math.max(16,BOOSTSPD*(1-(aa-.3)/1.3)));
    inp.steer=clamp(3.2*ang/Math.max(.4,steerYawRate(Math.abs(fs),c.hb)),-1,1);
    if(fs<vd-1)inp.throttle=L.thr;else if(fs>vd+12)inp.throttle=-1;else if(fs>vd+1)inp.throttle=0;else inp.throttle=.05;
    inp.slide=aa>1.1&&spd>14;
    inp.boost=ai.boostOk&&c.boost>0&&fs<vd-2.5&&aa<.35&&c.n.y>.5&&fs>-1;
    // Halbflip: Ziel liegt hinten, Tempo klein bis mittel, genug Weg
    if(aa>2.5&&dist>24&&ai.hfOk&&ai.dodgeCd<=0&&spd<26&&c.n.y>.9)ai.wantHF=ang>0?-1:1;
  }
  // Mitspieler ausweichen (nicht bei Ballkontakt in letzter Sekunde)
  if(!(hitMode&&dist<14))inp.steer=clamp(inp.steer+mateAvoid(c),-1,1);
  // Gegner voraus bei Supersonic
  const ev=enemyAhead(c);
  if(ev){inp.boost=false;inp.throttle=-1;inp.steer=clamp(inp.steer+ev*.8,-1,1);}
  // Festfahren: auf der Fläche kaum Tempo trotz Gas -> rückwärts, danach Sprung
  if(Math.abs(fs)<2&&Math.abs(inp.throttle)>.3){ai.stuck+=dt;if(ai.stuck>.9){ai.rev=.7;ai.stuck=0;ai.stuckN=(ai.stuckN||0)+1;if(ai.stuckN>=2){ai.stuckN=0;ai.unstick=true;}}}else ai.stuck=Math.max(0,ai.stuck-dt);
  if(ai.rev>0){ai.rev-=dt;inp.throttle=-1;inp.steer*=-1;inp.boost=false;}
}

/* ---------- Manöver ---------- */
function startMan(c,name){const ai=c.ai;ai.man=name;ai.mt=0;ai.js=1;ai.dj=false;ai.touch0=c.touches;}
function endMan(c,cd){const ai=c.ai;ai.man='';ai.mt=0;ai.dodgeCd=cd;}

/* Ausrichten in der Luft: Nase in Richtung d (Welt), Oberseite zur Welt-Oben (up). Setzt c.input.pitch/steer/roll (PD-Regler auf die lokale Winkelgeschwindigkeit) */
function attitude(c,dx,dy,dz,upx,upy,upz,yawToo){
  const inp=c.input;
  tq2.copy(c.q).invert();
  tC.set(dx,dy,dz).applyQuaternion(tq2);                 // gewünschte Nase lokal
  tD.set(upx,upy,upz).applyQuaternion(tq2);              // gewünschtes Oben lokal
  aN.copy(c.ang).applyQuaternion(tq2);                    // Winkelgeschwindigkeit lokal
  const errP=Math.atan2(tC.y,tC.z),errY=Math.atan2(tC.x,tC.z);
  inp.pitch=clamp(-3*errP-.8*aN.x,-1,1);
  inp.steer=yawToo?clamp(-(3*errY-.9*aN.y),-1,1):0;
  inp.roll=clamp(-2.5*tD.x-.35*aN.z,-1,1);
  inp.slide=false;
}
/* Landen auf den Rädern: Oberseite zur nächsten Fläche (oder Welt-Oben im freien Raum), Nase nicht verändern */
function level(c){
  let ux=0,uy=1,uz=0;
  const s=sdf(c.pos.x,c.pos.y,c.pos.z);
  if(s<9){normalAt(c.pos,aV);ux=aV.x;uy=aV.y;uz=aV.z;}
  tq2.copy(c.q).invert();
  tD.set(ux,uy,uz).applyQuaternion(tq2);aN.copy(c.ang).applyQuaternion(tq2);
  const inp=c.input;
  inp.pitch=clamp(3*tD.z-.7*aN.x,-1,1);
  inp.roll=clamp(-3*tD.x-.4*aN.z,-1,1);
  inp.steer=clamp(.3*aN.y,-1,1);
  inp.slide=false;inp.throttle=0;inp.boost=false;
}
function pressJump(c,hold){const inp=c.input;inp.jumpHeld=hold;inp.jumpPressed=true;}

export function maneuver(c,dt,L){
  const ai=c.ai,inp=c.input,atk=atkOf(c);
  ai.dodgeCd-=dt;
  if(ai.js===0&&ai.man){ai.man='';} // place() hat zurückgesetzt (Anstoß, Respawn)
  /* Aufrichten wie ein Spieler in RL (keine automatische Aufrichtung): Dachlage am Boden (RS-Bedingung für den Auto-Flip) -> Sprung = Auto-Flip der Physik;
     sonst (Seite, schräg, Nase/Heck) Luftsteuerung zur Fläche mit Gas (AutoRoll), das Auto kippt dabei auf die Räder */
  if(!c.onSurf&&c.contact&&!ai.man){
    upOf(c,aV);
    if(aV.dot(c.n)<.55){ // wirklich auf Dach oder Seite
      ai.turt=(ai.turt||0)+dt;
      if(autoFlipPossible(c)){inp.steer=0;inp.throttle=0;inp.boost=false;inp.pitch=0;inp.roll=0;if(ai.turt>.2){ai.turt=0;inp.jumpPressed=true;}}
      else{level(c);inp.throttle=1;}
    }else{ai.turt=0;level(c);} // fast auf den Rädern: nur geradeziehen
    return;
  }
  ai.turt=0;
  if(ai.unstick&&c.onSurf){ai.unstick=false;inp.jumpPressed=true;ai.dodgeCd=.5;return;}
  ai.unstick=false;
  if(ai.man){run(c,dt,L);return;}
  if(!c.onSurf){level(c);return;}
  if(c.n.y<.8||ai.dodgeCd>0)return;
  // Luftschuss
  if(ai.aer&&ai.mode==='aerial'){
    const tLeft=ai.hitT-S.clock;
    if(tLeft<=tFlight(ai.aerY)+.04&&tLeft>.25){startMan(c,'aerial');pressJump(c,true);return;}
  }
  // Halbflip
  if(ai.wantHF){ai.hfDir=ai.wantHF;ai.wantHF=0;startMan(c,'halfflip');pressJump(c,true);return;}
  // Flip / Sprungschuss in den Ball
  if(ai.hit&&ai.flipOk&&(ai.mode==='shot'||ai.mode==='clear'||ai.mode==='kickoff')){
    tB.copy(ball.pos).sub(c.pos);const bd=tB.length();
    if(bd<26){
      const u=aV.copy(tB).divideScalar(bd);
      const closing=-(ball.vel.x-c.vel.x)*u.x-(ball.vel.y-c.vel.y)*u.y-(ball.vel.z-c.vel.z)*u.z;
      const tc=(bd-4.6)/Math.max(closing,4);
      tq2.copy(c.q).invert();tA.copy(tB).applyQuaternion(tq2);const bang=Math.atan2(-tA.x,tA.z);
      const by=ball.pos.y;
      if(Math.abs(bang)<.32&&tA.z>0&&closing>2.5){
        if(by<=T.groundReach+1.2&&tc<(ai.mode==='kickoff'?L.koFlip:.16)&&tc>-.05){startMan(c,'flip');pressJump(c,true);ai.flipBang=bang;return;}
        if(by>T.groundReach&&by<=T.jumpReach+1&&tc<.42&&tc>.12){startMan(c,'jumphit');pressJump(c,true);ai.flipBang=bang;return;}
      }
    }
  }
  // Tempo-Flip auf freier Strecke (ohne Boost, geradeaus)
  if(ai.sfOk&&!inp.boost&&inp.throttle>.5&&!ai.rvs&&ai.mode!=='defend'&&Math.abs(Math.atan2(-tA.x,tA.z))<.08){
    const fs=c.vel.dot(fwd(c,tB));
    tq2.copy(c.q).invert();tA.copy(ai.tgt).sub(c.pos).applyQuaternion(tq2);
    if(fs>12&&fs<MAXSPD*.82&&Math.hypot(tA.x,tA.z)>55&&c.n.y>.95){startMan(c,'speedflip');pressJump(c,true);ai.dodgeCd=1.2;return;}
  }
}

function run(c,dt,L){
  const ai=c.ai,inp=c.input;ai.mt+=dt;const m=ai.mt;
  inp.throttle=Math.max(inp.throttle,0);
  switch(ai.man){
    case 'flip':case 'speedflip':case 'jumphit':{
      const hold=ai.man==='jumphit'?.17:.07;
      inp.jumpHeld=m<hold;
      if(ai.js&&m<=dt*1.01&&!ai.pressed){inp.jumpPressed=true;ai.pressed=true;}
      if(!ai.dj&&m>=hold-1e-6){
        ai.dj=true;inp.jumpPressed=true;
        if(ai.man==='speedflip'){inp.pitch=1;inp.steer=0;}
        else{inp.pitch=1;inp.steer=clamp((ai.flipBang||0)*1.6,-1,1);}
      }
      if(m>.9||(c.onSurf&&m>.3)){ai.pressed=false;endMan(c,ai.man==='speedflip'?1.2:L.react*0+1.1);}
      else if(ai.dj&&m>.55&&!c.onSurf){level(c);}
      break;}
    case 'halfflip':{
      // Rückwärts-Flip, dann Gegen-Nick (Flip-Cancel) und Rollen: Auto dreht sich um die Hochachse um 180°
      inp.boost=false;
      inp.jumpHeld=m<.07;
      if(!ai.pressed&&m<=dt*1.01){inp.jumpPressed=true;ai.pressed=true;}
      if(!ai.dj&&m>=.07){ai.dj=true;inp.jumpPressed=true;inp.pitch=-1;inp.steer=0;}
      else if(ai.dj&&m<.35){inp.pitch=m>.17?1:-1;inp.roll=m>.17?ai.hfDir:0;}
      else if(ai.dj){level(c);inp.boost=c.boost>5&&m>.6&&c.vel.dot(fwd(c,aV))>-5;}
      if(m>1.3||(c.onSurf&&m>.4)){ai.pressed=false;endMan(c,1.2);}
      break;}
    case 'aerial':{
      inp.throttle=0;
      inp.jumpHeld=m<.2;
      if(!ai.pressed&&m<=dt*1.01){inp.jumpPressed=true;ai.pressed=true;}
      const tLeft=Math.max(.06,ai.hitT-S.clock);
      const i=ballIdx(ai.hitT),bx=pred.px[i],by=pred.py[i],bz=pred.pz[i];
      // gewünschte Beschleunigung (ohne Schwerkraft): 2(Δ - v t)/t² + g
      const ex=bx-c.pos.x,ey=by-c.pos.y,ez=bz-c.pos.z;
      let ax=2*(ex-c.vel.x*tLeft)/(tLeft*tLeft),ay=2*(ey-c.vel.y*tLeft)/(tLeft*tLeft)+GRAV,az=2*(ez-c.vel.z*tLeft)/(tLeft*tLeft);
      const al=Math.hypot(ax,ay,az)||1;
      const dbl=!ai.dj&&m>=.24&&m<.4&&ey>10&&c.vel.y<H.JUMP_IMPULSE*5;
      if(dbl){ai.dj=true;inp.jumpPressed=true;inp.pitch=0;inp.steer=0;inp.roll=0;}
      else if(m>=.12){
        attitude(c,ax/al,ay/al,az/al,0,1,0,true);
        fwd(c,aV);const al2=(aV.x*ax+aV.y*ay+aV.z*az)/al;
        inp.boost=c.boost>0&&al2>.93&&al>H.BOOST_AIR*.35&&m>.2;
      }
      if(al>H.BOOST_AIR*1.35&&m>.4||c.touches>ai.touch0||m>tFlight(ai.aerY||15)+1.6||(c.onSurf&&m>.3)){ai.pressed=false;endMan(c,1.5);}
      break;}
  }
}
