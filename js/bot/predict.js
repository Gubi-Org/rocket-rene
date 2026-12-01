import {GW,GOALZ,BALL_RA,BALL_MAX,BALL_REST_SPD,BGRAV,BOOSTSPD} from '../config/constants.js';
import {BALL_DRAG,BALL_FRICTION,BALL_RESTITUTION,ARENA_FRICTION,ARENA_RESTITUTION,BALL_MAX_ANG_SPEED} from '../config/rl.js';
import {H,curve} from '../config/handling.js';
import {T} from '../config/bots.js';
import {sdf,normalAt} from '../sdf.js';
import {ball} from '../ball.js';
import {V} from '../util.js';

/* ---------- Ballvorhersage ----------
   Vorwärtssimulation des Balls mit denselben Formeln wie physics.js updateBall (Schwerkraft, Drag, Abprall mit Reibung und Drall an Boden, Wänden, Decke, Rampen),
   aber auf eigenen Zahlen statt auf `ball` und ohne Auto-Kontakte (die Bots wissen nicht, wer den Ball trifft). Schritt = T.predDt (1/60 s).
   Das Ergebnis liegt in `pred` (Zeitreihe px,py,pz,vx,vy,vz; Index i = Zeit i·predDt nach pred.t0). Ein Cache ({stamp}) sorgt dafür, dass alle Bots eine Rechnung teilen. */
const N=T.predN,DT=T.predDt;
const mk=()=>new Float64Array(N+1);
export const pred={n:N,dt:DT,px:mk(),py:mk(),pz:mk(),vx:mk(),vy:mk(),vz:mk(),
  last:N,        // letzter gültiger Index (nach einem Tor endet die Reihe)
  goalI:-1,      // Index des ersten Schritts hinter der Torlinie (-1 = kein Tor)
  goalTeam:-1,   // Team, das trifft (0 = Blau trifft bei +z)
  t0:0};         // Uhr (bot.js) zum Zeitpunkt der Rechnung
const DRAG_LN=Math.log(1-BALL_DRAG);
const E_ARENA=Math.max(BALL_RESTITUTION,ARENA_RESTITUTION),MU_ARENA=Math.min(BALL_FRICTION,ARENA_FRICTION),K=2/5;
const p=V(),v=V(),w=V(),nrm=V(),rr=V(),cv=V(),tg=V();

/* Simuliert ab dem gegebenen Zustand (Zahlen; w = Winkelgeschwindigkeit) `steps` Schritte der Länge dt in das Feld `out` (Form von `pred`) */
export function simulateBall(out,px,py,pz,vx,vy,vz,wx,wy,wz,steps=N,dt=DT){
  p.set(px,py,pz);v.set(vx,vy,vz);w.set(wx,wy,wz);
  out.px[0]=px;out.py[0]=py;out.pz[0]=pz;out.vx[0]=vx;out.vy[0]=vy;out.vz[0]=vz;
  out.goalI=-1;out.goalTeam=-1;out.last=steps;
  const drag=Math.exp(DRAG_LN*dt);
  for(let i=1;i<=steps;i++){
    v.y-=BGRAV*dt;v.multiplyScalar(drag);p.addScaledVector(v,dt);
    for(let k=0;k<4;k++){
      const s=sdf(p.x,p.y,p.z);if(s>=BALL_RA)break;
      normalAt(p,nrm);p.addScaledVector(nrm,BALL_RA-s);
      rr.copy(nrm).multiplyScalar(-BALL_RA);
      cv.crossVectors(w,rr).add(v);
      const vn=cv.dot(nrm);if(vn>=0)continue;
      const jn=-(1+(-vn>BALL_REST_SPD?E_ARENA:0))*vn;
      v.addScaledVector(nrm,jn);
      tg.copy(cv).addScaledVector(nrm,-vn);const vt=tg.length();
      if(vt>1e-9){const jt=Math.min(vt*K/(1+K),MU_ARENA*jn);tg.multiplyScalar(-jt/vt);v.add(tg);
        cv.crossVectors(rr,tg);w.addScaledVector(cv,1/(K*BALL_RA*BALL_RA));}
    }
    const sp=v.length();if(sp>BALL_MAX)v.multiplyScalar(BALL_MAX/sp);
    const a=w.length();if(a>BALL_MAX_ANG_SPEED)w.multiplyScalar(BALL_MAX_ANG_SPEED/a);
    out.px[i]=p.x;out.py[i]=p.y;out.pz[i]=p.z;out.vx[i]=v.x;out.vy[i]=v.y;out.vz[i]=v.z;
    if(Math.abs(p.z)>GOALZ&&Math.abs(p.x)<GW){out.goalI=i;out.goalTeam=p.z>0?0:1;out.last=i;break;}
  }
  return out;
}
/* Vorhersage vom echten Ball; clock = aktuelle Bot-Uhr (für pred.t0) */
export function predictBall(clock){
  simulateBall(pred,ball.pos.x,ball.pos.y,ball.pos.z,ball.vel.x,ball.vel.y,ball.vel.z,ball.angVel.x,ball.angVel.y,ball.angVel.z);
  pred.t0=clock;
}
/* Index (gerundet) für die Zeit t Sekunden nach pred.t0, in den gültigen Bereich geklemmt */
export const predIndex=t=>{const i=Math.round(t/DT);return i<0?0:i>pred.last?pred.last:i;};

/* ---------- Ankunftszeit ----------
   reachTable: Strecke D[k], die ein Auto in k·DT Sekunden auf gerader Strecke zurücklegt (Antrieb nach der echten Kurve, optional Boost bis Boost-Vorrat leer).
   timeFor(d): kleinste Zeit, in der D(t) ≥ d erreicht wird (Binärsuche, Zeit sonst Unendlich). Kurvenzeit kommt aus turnCost. */
export const reach={D:new Float64Array(N+1),n:0};
export function buildReach(speed,boost,useBoost,n=N){
  const D=reach.D;let v=Math.max(0,speed),d=0,b=boost;D[0]=0;
  for(let k=1;k<=n;k++){
    let a=H.ACCEL*curve(H.DRIVE,v);
    if(useBoost&&b>0){a+=H.BOOST_GROUND;b-=H.BOOST_USE*DT;}
    v=Math.min(v+a*DT,BOOSTSPD);d+=v*DT;D[k]=d;
  }
  reach.n=n;return reach;
}
export function timeFor(d){
  const D=reach.D,n=reach.n;if(d<=0)return 0;if(d>D[n])return Infinity;
  let lo=0,hi=n;while(hi-lo>1){const m=(lo+hi)>>1;if(D[m]>=d)hi=m;else lo=m;}
  return hi*DT;
}
/* Zusatzzeit fürs Drehen um ang Radiant (0 = geradeaus) */
export const turnCost=ang=>Math.abs(ang)*T.turnTime;
