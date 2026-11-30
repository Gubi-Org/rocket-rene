/* Physik: kein DOM, keine Sounds/Partikel/UI. Ereignisse laufen synchron über den Event-Bus (events.js):
   jump(c), hit(c,punkt,tempo), pad(c,pad), demo(opfer,killer), ballInGoal(team) */
import {GW,GOALZ,UU,R,CARH,HX,HY,HZ,BOOSTSPD,SUPER,GRAV,BGRAV,FLIP,DT} from './config/constants.js';
import {PAD_CYL_HEIGHT,BOOST_SPAWN} from './config/rl.js';
import {RESPAWN_SPOTS_BLUE,RESPAWN_SPOTS_ORANGE} from './config/kickoff.js';
import {UP,clamp} from './util.js';
import {sdf,normalAt} from './sdf.js';
import {tq,tq2,tv,tv2,tv3,tA,tB,tC,tD,tN,fwd,upOf} from './scratch.js';
import {emit} from './events.js';
import {G} from './state.js';
import {rene,julius,cars} from './car.js';
import {ball} from './ball.js';
import {pads} from './pads.js';
import {H} from './config/handling.js';

/* ---------- Physik ---------- */
function alignTo(c,n){upOf(c,tv3);if(tv3.dot(n)>.99999)return;c.q.premultiply(tq.setFromUnitVectors(tv3,n)).normalize();}
function land(c,n){c.onSurf=true;c.n.copy(n);alignTo(c,n);c.flipT=0;c.jumpHold=0;c.ang.set(0,0,0);c.squash=.25;const vn=c.vel.dot(n);if(vn<0)c.vel.addScaledVector(n,-vn);}
export function updateCar(c,dt){
  const inp=c.input;c.boosting=false;c.stickCd-=dt;
  if(c.onSurf){
    const n=c.n,sp0=c.vel.length();
    /* Wand (nicht Decke): man bleibt dran, solange man Gas gibt (RL); Decke fällt wie bisher bei Tempo < 16 */
    const wand=n.y<.3&&n.y>=-.3,decke=n.y<-.3;
    if((wand&&((Math.abs(inp.throttle)<H.WALL_THROTTLE&&sp0<H.WALL_FALL_IDLE_SPD)||sp0<H.WALL_FALL_MIN_SPD))||(decke&&sp0<16)){c.onSurf=false;c.vel.addScaledVector(n,2.5);c.airT=0;c.canFlip=true;c.jumpHold=0;c.stickCd=.35;}
  }
  if(c.onSurf){
    const n=c.n;alignTo(c,n);
    let f=fwd(c,tv);let fs=c.vel.dot(f);
    const sp=Math.abs(fs),rate=(H.STEER_BASE-H.STEER_LOSS*Math.min(sp/BOOSTSPD,1))*(inp.slide?H.SLIDE_STEER:1);
    c.q.premultiply(tq.setFromAxisAngle(n,-inp.steer*rate*Math.min(1,sp/5)*(fs<-.5?-1:1)*dt));
    f=fwd(c,tv);const rt=tv2.crossVectors(f,n);
    fs=c.vel.dot(f);let ls=c.vel.dot(rt);const t=inp.throttle;
    if(t>.05){if(fs<0)fs+=H.BRAKE*t*dt;else if(fs<H.MAXSPD)fs=Math.min(H.MAXSPD,fs+H.ACCEL0*(1-H.ACCEL_FALL*fs/H.MAXSPD)*t*dt);}
    else if(t<-.05){if(fs>0)fs+=H.BRAKE*t*dt;else if(fs>-H.REV_MAX)fs=Math.max(-H.REV_MAX,fs+H.REV_ACCEL*t*dt);}
    else fs-=Math.sign(fs)*Math.min(Math.abs(fs),H.COAST*dt);
    if(inp.boost&&c.boost>0){fs=Math.min(BOOSTSPD,fs+42*dt);c.boost=Math.max(0,c.boost-33.3*dt);c.boosting=true;}
    ls*=Math.exp(-(inp.slide?H.GRIP_SLIDE:H.GRIP)*dt);
    c.vel.set(f.x*fs+rt.x*ls,f.y*fs+rt.y*ls,f.z*fs+rt.z*ls);
    c.vel.y-=GRAV*dt;const gn=c.vel.dot(n);c.vel.addScaledVector(n,-gn);
    c.fs=fs;
    if(inp.jumpPressed){c.onSurf=false;c.vel.addScaledVector(n,H.JUMP_IMPULSE);c.jumpN.copy(n);c.jumpHold=H.JUMP_HOLD_T;c.airT=0;c.canFlip=true;c.stickCd=.2;inp.jumpPressed=false;emit('jump',c);}
    else{
      const sp1=c.vel.length();c.pos.addScaledVector(c.vel,dt);
      const s2=sdf(c.pos.x,c.pos.y,c.pos.z);normalAt(c.pos,tN);
      if(tN.dot(n)>.6){c.pos.addScaledVector(tN,CARH-s2);n.copy(tN);alignTo(c,n);const vn=c.vel.dot(n);c.vel.addScaledVector(n,-vn);const l=c.vel.length();if(l>1e-4)c.vel.multiplyScalar(sp1/l);}
      else if(s2<CARH){c.pos.addScaledVector(tN,CARH-s2);const vn=c.vel.dot(tN);if(vn<0)c.vel.addScaledVector(tN,-1.3*vn);}
      if(s2>CARH+1.5){c.onSurf=false;c.airT=0;c.canFlip=true;c.jumpHold=0;} // Abfallen ohne Sprung: Flip bleibt erlaubt (RL)
      return;
    }
  }
  // Luft
  c.airT+=dt;
  if(c.jumpHold>0&&inp.jumpHeld){c.vel.addScaledVector(c.jumpN,H.JUMP_HOLD_ACC*dt);c.jumpHold-=dt;}else c.jumpHold=0;
  if(inp.jumpPressed&&c.canFlip&&c.airT<H.FLIP_WINDOW&&c.flipT<=0&&c.airT>0){
    c.canFlip=false;const ix=inp.steer,iy=inp.pitch,m=Math.hypot(ix,iy);
    if(Math.abs(ix)+Math.abs(iy)>=H.FLIP_DEADZONE){const f=fwd(c,tv);f.y=0;if(f.lengthSq()<.01)f.set(0,0,1).applyQuaternion(c.q).setY(0);if(f.lengthSq()<.01)f.set(0,0,1);f.normalize();const rt=tv2.set(-f.z,0,f.x);
      /* Impuls: vorwärts ×1, seitlich und rückwärts wachsen mit dem Tempo (RL) */
      const v=Math.min(Math.hypot(c.vel.x,c.vel.z)/BOOSTSPD,1),fc=iy/m,sc=ix/m,fk=fc<0?1+H.FLIP_BACK_GAIN*v:1,sk=1+H.FLIP_SIDE_GAIN*v;
      const fa=fc*fk*H.FLIP_IMPULSE,sa=sc*sk*H.FLIP_IMPULSE;
      c.vel.x+=f.x*fa+rt.x*sa;c.vel.z+=f.z*fa+rt.z*sa;if(c.vel.y>0)c.vel.y*=H.FLIP_VY_KEEP;c.noGrav=H.FLIP_NOGRAV;
      c.flipT=FLIP;c.flipAxis.set(iy/m,0,ix/m);c.flipQ.copy(c.q);
    }else c.vel.y+=H.DOUBLEJUMP_IMPULSE;
    emit('jump',c);
  }
  /* Flip-Cancel: Stick gegen die Flip-Nickrichtung stoppt die Drehung, die Luftsteuerung übernimmt (Half-Flip) */
  if(c.flipT>0&&Math.abs(c.flipAxis.x)>.3&&inp.pitch*Math.sign(c.flipAxis.x)<-H.FLIP_CANCEL_PITCH){c.flipT=0;c.ang.set(0,0,0);}
  if(c.flipT>0){c.flipT-=dt;const p=clamp(1-c.flipT/FLIP,0,1),e=p<.5?2*p*p:1-(-2*p+2)**2/2;c.q.copy(c.flipQ).multiply(tq.setFromAxisAngle(c.flipAxis,e*Math.PI*2));
    const el=FLIP-c.flipT;if(el>=H.FLIP_DAMP_FROM&&el<H.FLIP_DAMP_TO)c.vel.y*=Math.pow(H.FLIP_DAMP_FACTOR,dt/DT);}
  else{const roll=inp.roll||(inp.slide?inp.steer:0),yawI=inp.slide?0:inp.steer;
    tv.set(inp.pitch*5.2,-yawI*4,roll*5.8);c.ang.lerp(tv,1-Math.exp(-10*dt));
    const a=c.ang.length();if(a>1e-4)c.q.multiply(tq.setFromAxisAngle(tv2.copy(c.ang).divideScalar(a),a*dt));}
  if(inp.boost&&c.boost>0){c.vel.addScaledVector(fwd(c,tv),34*dt);c.boost=Math.max(0,c.boost-33.3*dt);c.boosting=true;}
  c.noGrav-=dt;if(c.noGrav<=0)c.vel.y-=GRAV*dt;
  const s=c.vel.length();if(s>BOOSTSPD)c.vel.multiplyScalar(BOOSTSPD/s);
  c.pos.addScaledVector(c.vel,dt);
  const s2=sdf(c.pos.x,c.pos.y,c.pos.z);
  if(s2<CARH){normalAt(c.pos,tN);c.pos.addScaledVector(tN,CARH-s2);
    if(c.stickCd<=0&&c.vel.dot(tN)<=.5)land(c,tN);
    else{const vn=c.vel.dot(tN);if(vn<0)c.vel.addScaledVector(tN,-vn);}}
}
export function updateBall(dt){
  const p=ball.pos,v=ball.vel;
  v.y-=BGRAV*dt;v.multiplyScalar(Math.exp(-.03*dt));p.addScaledVector(v,dt);
  for(let k=0;k<2;k++){const s=sdf(p.x,p.y,p.z);if(s>=R)break;normalAt(p,tN);p.addScaledVector(tN,R-s);const vn=v.dot(tN);
    if(vn<0){v.addScaledVector(tN,-vn*(vn<-2?1.62:1));const vt=tv.copy(v).addScaledVector(tN,-v.dot(tN));v.addScaledVector(vt,-.015);}
    if(tN.y>.7){const f=Math.exp(-.45*dt);v.x*=f;v.z*=f;}}
  if(Math.abs(p.z)>GOALZ&&Math.abs(p.x)<GW)emit('ballInGoal',p.z>0?0:1); // Tor: Ball-Mittelpunkt hinter der Torlinie (RL 5124,25 uu). Menü: resetKick, Spiel: scored (Handler in wiring.js)
}
export function carBall(c){
  tA.copy(ball.pos).sub(c.pos).applyQuaternion(tq2.copy(c.q).invert());
  tB.set(clamp(tA.x,-HX,HX),clamp(tA.y,-HY,HY),clamp(tA.z,-HZ,HZ)).applyQuaternion(c.q).add(c.pos);
  tC.copy(ball.pos).sub(tB);let d=tC.length();
  if(d>=R)return;
  if(d<1e-4){tC.copy(ball.pos).sub(c.pos);d=tC.length()||1;}
  const n=tC.divideScalar(d);
  ball.pos.copy(tB).addScaledVector(n,R);
  tA.copy(ball.vel).sub(c.vel);const vn=tA.dot(n),rs=Math.min(tA.length(),BOOSTSPD);
  if(vn<0)ball.vel.addScaledVector(n,-1.35*vn);
  if(c.hitCd<=0&&vn<-1.5){
    tD.copy(ball.pos).sub(c.pos);tD.y*=.35;tD.normalize();
    ball.vel.addScaledVector(tD,rs*.34+(c.flipT>0?8:0)+3);
    c.hitCd=.12;c.touches++;G.kickoff=false;
    emit('hit',c,tB,rs); // Sound, Kamerawackeln, Funken
  }
  const s=ball.vel.length();if(s>H.BALL_MAX)ball.vel.multiplyScalar(H.BALL_MAX/s);
}
export function carCar(a,b){
  if(a.dead>0||b.dead>0)return;
  const d=tD.subVectors(b.pos,a.pos),dist=d.length();if(dist>3.4||dist<1e-3)return;const n=d.divideScalar(dist);
  if(a.vel.length()>SUPER&&a.vel.dot(n)>25){demo(b,a);return;}
  if(b.vel.length()>SUPER&&-b.vel.dot(n)>25){demo(a,b);return;}
  const pen=3.4-dist;a.pos.addScaledVector(n,-pen/2);b.pos.addScaledVector(n,pen/2);
  const rv=b.vel.dot(n)-a.vel.dot(n);if(rv<0){const j=-rv*.65;a.vel.addScaledVector(n,-j);b.vel.addScaledVector(n,j);}
}
export function demo(victim,killer){
  victim.dead=H.DEMO_RESPAWN;victim.deathPos.copy(victim.pos);killer.demos++;
  emit('demo',victim,killer); // Explosion, Sound, Wackeln, Chat, Schulterzucken
}
export function place(c,x,z,yaw){c.pos.set(x,CARH,z);c.vel.set(0,0,0);c.q.setFromAxisAngle(UP,yaw===undefined?Math.atan2(-x,-z):yaw);c.vq.copy(c.q);c.n.set(0,1,0);c.onSurf=true;c.flipT=0;c.ang.set(0,0,0);c.boost=BOOST_SPAWN;c.dead=0;c.ai.js=0;c.ai.t=0;c.stickCd=0;}
/* Respawn nach Demo an einem der 4 RL-Plätze (rl.js). RL würfelt; hier reihum, damit die Physik deterministisch bleibt (Online) */
const RESPAWN_ORDER=[1,2,0,3];
export function respawn(c){const s=(c.team?RESPAWN_SPOTS_ORANGE:RESPAWN_SPOTS_BLUE)[RESPAWN_ORDER[(c.respawns|0)%4]];c.respawns=(c.respawns|0)+1;place(c,s.x,s.z,s.yaw);}
const PAD_H=PAD_CYL_HEIGHT*UU;
export function step(dt){
  for(const c of cars){
    if(c.dead>0){c.dead-=dt;c.input.jumpPressed=false;if(c.dead<=0)respawn(c);continue;}
    updateCar(c,dt);c.hitCd-=dt;c.input.jumpPressed=false;
    for(const p of pads){if(p.t>0||c.boost>=100)continue;if(Math.abs(c.pos.y-p.y)<PAD_H&&Math.hypot(c.pos.x-p.x,c.pos.z-p.z)<p.r){c.boost=Math.min(100,c.boost+p.amount);p.t=p.cooldown;emit('pad',c,p);}} // Zylinder um das Pad wie RocketSim (Radius/Höhe in rl.js)
  }
  carCar(rene,julius);
  if(G.ballActive){updateBall(dt);for(const c of cars)if(c.dead<=0&&G.ballActive)carBall(c);}
}
/* Ein Bildschirm-Frame: sammelt die Zeit und rechnet feste 1/120-s-Schritte. Gibt die Zahl der Schritte zurück.
   Eine Sprung-Flanke (input.jumpPressed) bleibt stehen, bis ein Schritt sie verbraucht hat (step() löscht sie). */
let acc=0;
export function simulate(dt){let n=0;acc+=dt;while(acc>=DT){step(DT);acc-=DT;n++;}return n;}
export function resetSimClock(){acc=0;}
