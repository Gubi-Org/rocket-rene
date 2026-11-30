import {A,B,R,BOOSTSPD} from './config/constants.js';

/* Arena-Bezug: LS = Faktor der Arena gegenüber der alten (B war 82). Entfernungen, die sich auf die Feldgröße beziehen, skalieren mit; Auto-/Ball-Werte (Dodge-Abstand, Tempo) nicht */
const LS=B/82;
/* Tempo-Schwellen stammen aus dem alten Maßstab (Höchsttempo 56): KV rechnet sie auf das neue Höchsttempo (2300 uu/s) um */
const KV=BOOSTSPD/56;
import {V,clamp} from './util.js';
import {tq2,tA,tB} from './scratch.js';
import {G} from './state.js';
import {ball} from './ball.js';

/* ---------- Julius-Bot ---------- */
export const SK={leicht:{react:.3,boost:.25,dodge:0,thr:.8,pred:.6},normal:{react:.14,boost:.7,dodge:.6,thr:1,pred:1},profi:{react:.05,boost:1,dodge:1,thr:1,pred:1.15}};
export function bot(c,dt,lvl){
  const ai=c.ai,sk=SK[lvl],inp=c.input,atk=c.team===0?1:-1;
  tq2.copy(c.q).invert();
  ai.t-=dt;
  if(ai.t<=0){ai.t=sk.react;
    const dist=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
    const t=clamp(dist/Math.max(c.vel.length()+14*KV,22*KV),0,1.5)*sk.pred;
    const pb=V(clamp(ball.pos.x+ball.vel.x*t,-A+6,A-6),0,clamp(ball.pos.z+ball.vel.z*t,-B+6,B-6));
    const tg=V(0,0,atk*B).sub(pb).normalize();
    const ahead=(pb.z-c.pos.z)*atk>-2;
    if(G.kickoff){ai.tgt.copy(ball.pos).setY(0);ai.boost=true;}
    else if(ahead){ai.tgt.copy(pb).addScaledVector(tg,-clamp(dist*.3,0,9));ai.boost=dist>22*LS&&Math.random()<sk.boost;}
    else{const own=-atk*B;ai.tgt.set(clamp(pb.x*.35+(c.pos.x>pb.x?12:-12)*LS,-A+10,A-10),0,own*.84);ai.boost=Math.abs(c.pos.z-own*.84)>40*LS&&Math.random()<sk.boost;}
    if(ball.vel.z*-atk>18*KV&&ball.pos.z*-atk>0&&Math.random()<sk.boost)ai.boost=true;
    ai.dodgeOk=Math.random()<sk.dodge;
  }
  tA.copy(ai.tgt).sub(c.pos).applyQuaternion(tq2);const ang=Math.atan2(-tA.x,tA.z);
  inp.steer=c.onSurf?clamp(ang*2.6,-1,1):0;inp.throttle=sk.thr;inp.pitch=0;inp.roll=0;
  inp.slide=Math.abs(ang)>1.7&&c.vel.length()>12*KV&&c.onSurf;
  inp.boost=ai.boost&&Math.abs(ang)<.4&&c.onSurf&&c.n.y>.8;
  if(c.onSurf&&c.vel.length()<2){ai.stuck+=dt;if(ai.stuck>.8){ai.rev=.7;ai.stuck=0;}}else ai.stuck=0;
  if(ai.rev>0){ai.rev-=dt;inp.throttle=-1;inp.steer*=-1;inp.boost=false;}
  inp.jumpHeld=false;
  tB.copy(ball.pos).sub(c.pos);const bd=tB.length();tB.applyQuaternion(tq2);const bang=Math.atan2(-tB.x,tB.z),bh=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
  if(ai.js===0&&c.onSurf&&c.n.y>.8){
    if(ai.dodgeOk&&bd<7.5+c.vel.length()*.07&&Math.abs(bang)<.5&&ball.pos.y<R+1.6){ai.js=1;ai.jt=0;}
    else if(lvl!=='leicht'&&bh<6&&ball.pos.y>5&&ball.pos.y<12&&ball.vel.y<=2){ai.js=3;ai.jt=0;}
  }
  if(ai.js===1){ai.jt+=dt;inp.jumpHeld=true;if(ai.jt<=dt*1.01)inp.jumpPressed=true;else if(ai.jt>.1){inp.jumpPressed=true;inp.pitch=1;inp.steer=clamp(bang*1.5,-1,1);ai.js=2;}}
  else if(ai.js===2){if(c.onSurf)ai.js=0;}
  else if(ai.js===3){ai.jt+=dt;inp.jumpHeld=true;if(ai.jt<=dt*1.01)inp.jumpPressed=true;if(ai.jt>.3)ai.js=2;}
}
