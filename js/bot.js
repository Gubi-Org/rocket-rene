import {A,B,R,BOOSTSPD,SUPER} from './config/constants.js';

/* Arena-Bezug: LS = Faktor der Arena gegenüber der alten (B war 82). Entfernungen, die sich auf die Feldgröße beziehen, skalieren mit; Auto-/Ball-Werte (Dodge-Abstand, Tempo) nicht */
const LS=B/82;
/* Tempo-Schwellen stammen aus dem alten Maßstab (Höchsttempo 56): KV rechnet sie auf das neue Höchsttempo (2300 uu/s) um */
const KV=BOOSTSPD/56;
import {V,clamp} from './util.js';
import {tq2,tA,tB,tC,fwd} from './scratch.js';
import {G} from './state.js';
import {ball} from './ball.js';
import {cars} from './car.js';
import {pads} from './pads.js';

/* ---------- Sigma-Bot ----------
   Rollen pro Team (updateRoles, alle ~0,5 s): 'attack' = Angreifer (bester Platz zum Ball), alle anderen 'back' = hinten, zwischen Ball und eigenem Tor,
   versetzt (ai.backK 0 = zweiter Mann, 1+ = letzter Mann); bei wenig Boost holen sie sich ein großes Pad (ai.fetch). Menschen zählen bei der Verteilung mit. */
export const SK={leicht:{react:.3,boost:.25,dodge:0,thr:.8,pred:.6,dcd:99},normal:{react:.14,boost:.7,dodge:.6,thr:1,pred:1,dcd:4},profi:{react:.05,boost:1,dodge:1,thr:1,pred:1.15,dcd:2.5}};
const ROLE_EVERY=.5,HUMAN_BONUS=.7,KEEP_BONUS=.8,BOOST_LOW=35,BOOST_OK=70;
const atkOf=c=>c.team===0?1:-1;
/* Wie gut steht c zum Ball (kleiner = besser): Abstand, Blickwinkel zum Ball, und ob das Auto schon vor dem Ball (näher am Gegnertor) steht */
export function ballScore(c){
  const dx=ball.pos.x-c.pos.x,dz=ball.pos.z-c.pos.z,d=Math.hypot(dx,dz);
  fwd(c,tC);const fl=Math.hypot(tC.x,tC.z);
  const ang=d>1e-3&&fl>1e-3?Math.acos(clamp((tC.x*dx+tC.z*dz)/(fl*d),-1,1)):0;
  const vor=Math.max(0,(c.pos.z-ball.pos.z)*atkOf(c)); // Auto steht schon hinter dem Ball aus Sicht des Gegnertors: muss erst herum
  let s=d+20*LS*(ang/Math.PI)+vor*.9;
  if(!c.isBot)s*=HUMAN_BONUS;
  if(c.ai.role==='attack')s*=KEEP_BONUS;
  return s;
}
export function updateRoles(list,dt){
  G.roleT=(G.roleT||0)-dt;if(G.roleT>0)return;G.roleT=ROLE_EVERY;
  for(let t=0;t<2;t++){
    const team=[];for(const c of list)if(c.team===t)team.push(c);
    if(!team.length)continue;
    const sc=new Map();for(const c of team)sc.set(c,c.dead>0?Infinity:ballScore(c));
    team.sort((a,b)=>sc.get(a)-sc.get(b)||a.idx-b.idx);
    let k=0;
    team.forEach((c,i)=>{if(i===0){c.ai.role='attack';c.ai.backK=0;}else{c.ai.role='back';c.ai.backK=k++;}});
  }
}
/* Nächstes großes Pad in der eigenen Hälfte (oder nahe der Mitte), das gerade da ist */
function padFor(c){
  const atk=atkOf(c);let best=null,bd=Infinity;
  for(const p of pads){if(!p.big||p.t>0||p.z*atk>12*LS)continue;const d=Math.hypot(p.x-c.pos.x,p.z-c.pos.z);if(d<bd){bd=d;best=p;}}
  return best;
}
/* Gegner voraus in Fahrtrichtung bei Supersonic-Tempo: dann nicht weiter beschleunigen (Bots demolieren nicht absichtlich) */
function enemyAhead(c){
  const sp=Math.hypot(c.vel.x,c.vel.z);if(sp<SUPER*.8)return 0;
  for(const e of cars){if(e.team===c.team||e.dead>0)continue;
    const dx=e.pos.x-c.pos.x,dz=e.pos.z-c.pos.z,d=Math.hypot(dx,dz);
    if(d>12*LS+sp*.9||d<1e-3)continue;
    if((dx*c.vel.x+dz*c.vel.z)/(d*sp)>.8)return Math.sign(c.vel.x*dz-c.vel.z*dx)||1;}
  return 0;
}
export function bot(c,dt,lvl){
  const ai=c.ai,sk=SK[lvl],inp=c.input,atk=atkOf(c),role=ai.role||'attack';
  tq2.copy(c.q).invert();
  ai.t-=dt;ai.dodgeCd-=dt;
  if(ai.t<=0){ai.t=sk.react;
    const dist=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
    const t=clamp(dist/Math.max(c.vel.length()+14*KV,22*KV),0,1.5)*sk.pred;
    const pb=V(clamp(ball.pos.x+ball.vel.x*t,-A+6,A-6),0,clamp(ball.pos.z+ball.vel.z*t,-B+6,B-6));
    const own=-atk*B;
    if(role==='attack'){
      const tg=V(0,0,atk*B).sub(pb).normalize();
      const ahead=(pb.z-c.pos.z)*atk>-2;
      if(G.kickoff){ai.tgt.copy(ball.pos).setY(0);ai.boost=true;}
      else if(ahead){ai.tgt.copy(pb).addScaledVector(tg,-clamp(dist*.3,0,9));ai.boost=dist>22*LS&&Math.random()<sk.boost;}
      else{ai.tgt.set(clamp(pb.x*.35+(c.pos.x>pb.x?12:-12)*LS,-A+10,A-10),0,own*.84);ai.boost=Math.abs(c.pos.z-own*.84)>40*LS&&Math.random()<sk.boost;}
      ai.fetch=false;
    }else{
      /* hinten: Punkt auf der Linie eigenes Tor -> Ball, je weiter hinten der Mann, desto näher am Tor; seitlich versetzt; bei wenig Boost zum großen Pad */
      if(c.boost<BOOST_LOW)ai.fetch=true;else if(c.boost>=BOOST_OK)ai.fetch=false;
      const pad=ai.fetch?padFor(c):null;
      if(pad){ai.tgt.set(pad.x,0,pad.z);ai.boost=Math.hypot(pad.x-c.pos.x,pad.z-c.pos.z)>30*LS&&Math.random()<sk.boost;}
      else{
        const f=ai.backK===0?.4:.2,side=((c.idx|0)%2?1:-1)*(ai.backK===0?1:-1);
        const gz=own*.9,x=clamp(ball.pos.x*f+side*14*LS,-A+10,A-10);
        let z=gz+(pb.z-gz)*f;z=atk*Math.min(atk*z,10*LS);
        ai.tgt.set(x,0,z);ai.boost=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z)>40*LS&&Math.random()<sk.boost;
      }
    }
    if(ball.vel.z*-atk>18*KV&&ball.pos.z*-atk>0&&Math.random()<sk.boost)ai.boost=true;
    ai.dodgeOk=role==='attack'&&Math.random()<sk.dodge;
  }
  tA.copy(ai.tgt).sub(c.pos).applyQuaternion(tq2);const ang=Math.atan2(-tA.x,tA.z);
  inp.steer=c.onSurf?clamp(ang*2.6,-1,1):0;inp.throttle=sk.thr;inp.pitch=0;inp.roll=0;
  inp.slide=Math.abs(ang)>1.7&&c.vel.length()>12*KV&&c.onSurf;
  inp.boost=ai.boost&&Math.abs(ang)<.4&&c.onSurf&&c.n.y>.8;
  /* kein Kurs auf einen Gegner bei Supersonic: Gas weg, bremsen, ausweichen */
  const ev=c.onSurf?enemyAhead(c):0;
  if(ev){inp.boost=false;inp.throttle=-1;inp.steer=clamp(inp.steer+ev*.8,-1,1);}
  if(c.onSurf&&c.vel.length()<2){ai.stuck+=dt;if(ai.stuck>.8){ai.rev=.7;ai.stuck=0;}}else ai.stuck=0;
  if(ai.rev>0){ai.rev-=dt;inp.throttle=-1;inp.steer*=-1;inp.boost=false;}
  inp.jumpHeld=false;
  /* Liegt das Auto ohne Räder an der Fläche (Dach/Seite, RocketSim-Verhalten): Eingaben weg, alle 0,35 s springen = Auto-Flip richtet es auf (physics.js autoFlip) */
  if(!c.onSurf&&c.contact){ai.turt=(ai.turt||0)+dt;inp.steer=0;inp.throttle=0;inp.boost=false;if(ai.turt>.35){ai.turt=0;inp.jumpPressed=true;}}else ai.turt=0;
  tB.copy(ball.pos).sub(c.pos);const bd=tB.length();tB.applyQuaternion(tq2);const bang=Math.atan2(-tB.x,tB.z),bh=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
  if(ai.js===0&&c.onSurf&&c.n.y>.8){
    /* Flip (Dodge) nur, wenn er sich lohnt: Angreifer, Ball nah und vor dem Auto in Richtung Gegnertor, Pause zwischen zwei Flips */
    if(ai.dodgeOk&&ai.dodgeCd<=0&&bd<DODGE_D+c.vel.length()*.05&&Math.abs(bang)<.35&&ball.pos.y<R+1.6&&(ball.pos.z-c.pos.z)*atk>-4){ai.js=1;ai.jt=0;ai.dodgeCd=sk.dcd;}
    else if(lvl!=='leicht'&&role==='attack'&&ai.dodgeCd<=0&&bh<6&&ball.pos.y>5&&ball.pos.y<12&&ball.vel.y<=2){ai.js=3;ai.jt=0;ai.dodgeCd=sk.dcd*.5;}
  }
  if(ai.js===1){ai.jt+=dt;inp.jumpHeld=true;if(ai.jt<=dt*1.01)inp.jumpPressed=true;else if(ai.jt>.1){inp.jumpPressed=true;inp.pitch=1;inp.steer=clamp(bang*1.5,-1,1);ai.js=2;}}
  else if(ai.js===2){if(c.onSurf)ai.js=0;}
  else if(ai.js===3){ai.jt+=dt;inp.jumpHeld=true;if(ai.jt<=dt*1.01)inp.jumpPressed=true;if(ai.jt>.3)ai.js=2;}
}
const DODGE_D=6;
