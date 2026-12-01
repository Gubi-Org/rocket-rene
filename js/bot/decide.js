import {A,B,R,GW,BOOSTSPD,MAXSPD,GRAV} from '../config/constants.js';
import {H} from '../config/handling.js';
import {LEVELS,T} from '../config/bots.js';
import {clamp} from '../util.js';
import {fwd} from '../scratch.js';
import {G} from '../state.js';
import {ball} from '../ball.js';
import {cars} from '../car.js';
import {pads} from '../pads.js';
import {pred,predictBall,buildReach,timeFor,turnCost} from './predict.js';
import {V} from '../util.js';

/* ---------- Entscheidungen der Bots ----------
   Gemeinsamer Zustand S (Uhr, Rollen-Takt, Gefahr fürs eigene Tor). Pro Bot und Entscheidung (alle L.react Sekunden):
   Rolle -> Modus -> Ziel (ai.tgt), Wunschtempo (ai.vd), Boost-Erlaubnis, geplanter Ballkontakt (ai.hit/hitT).
   Rollen je Team (updateRoles): 'attack' = Angreifer (frühester erreichbarer Ballkontakt), 'support' = Unterstützer (mittleres Feld), 'defend' = letzter Mann (Schatten-Verteidigung).
   Modi: kickoff, shot (Schuss aufs Tor), clear (klären), defend, support, boost (Pad holen), return (zurück ins Feld), wall, aerial. */
export const S={clock:0,viaRoles:false,round:0,rolesT:0,threat:[false,false],threatT:9};
export const atkOf=c=>c.team===0?1:-1;
const L0={...LEVELS.profi,aimErr:0,timeErr:0,flip:1,boost:1};
const P1={i:0,t:0,qx:0,qz:0,px:0,pz:0,hx:0,hz:1,path:0,by:0,hitI:0,wall:false};
const P2={...P1},PT={...P1};
const tv=V();

/* ---- Uhr und Ballvorhersage (einmal je Bildschirm-Frame für alle Bots) ---- */
export function tick(dt){
  S.clock+=dt;
  let redo=S.clock-pred.t0>=T.predEvery||S.clock<pred.t0;
  if(!redo){
    const i=Math.min(pred.last,Math.round((S.clock-pred.t0)/pred.dt));
    const dx=ball.pos.x-pred.px[i],dy=ball.pos.y-pred.py[i],dz=ball.pos.z-pred.pz[i];
    if(dx*dx+dy*dy+dz*dz>2.25)redo=true; // Ball wurde getroffen oder versetzt
  }
  if(redo){
    predictBall(S.clock);
    for(let t=0;t<2;t++)S.threat[t]=pred.goalI>=0&&pred.goalTeam===1-t;
    S.threatT=pred.goalI>=0?pred.goalI*pred.dt:9;
  }
}
/* Ball zur absoluten Uhrzeit tAbs (Index in der Vorhersage, geklemmt) */
export function ballIdx(tAbs){const i=Math.round((tAbs-pred.t0)/pred.dt);return i<0?0:i>pred.last?pred.last:i;}

/* ---- Ziel eines Schusses ---- */
/* Zielpunkt, auf den der Ball soll: gegnerisches Tor (weiter Pfosten) oder, beim Klären, zur nahen Seitenlinie nach vorn */
function aim(c,bx,bz,clear,out){
  const atk=atkOf(c);
  if(!clear){out.x=clamp(-bx*.5,-GW*.6,GW*.6);out.z=atk*(B+6);}
  else{const sx=bx>1?1:bx<-1?-1:(c.pos.x>bx?-1:1);out.x=sx*A*.85;out.z=clamp(bz+atk*60,-B*.6,B*.6);}
}
const AIM={x:0,z:0};
const CD=4.2; // Abstand Auto-Ursprung zu Ball-Mittelpunkt beim Treffen (Boxvorderkante + Ballradius)

/* Frühester Ballkontakt, den das Auto rechtzeitig erreicht. Liefert Index (>0) und füllt out, sonst -1.
   useBoost: Ankunftstabelle mit Boost. Das Auto muss hinter dem Ball (aus Sicht des Ziels) ankommen: Anfahrpunkt Q = Ball - Schussrichtung · (CD + Bogen), Treffpunkt P = Ball - Schussrichtung · CD. */
function plan(c,L,clear,useBoost,out,noiseA,noiseT){
  const atk=atkOf(c);
  fwd(c,tv);const hdg=Math.atan2(tv.x,tv.z);
  const spd=Math.hypot(c.vel.x,c.vel.z);
  const nmax=Math.min(pred.last,Math.floor(L.horizon/pred.dt));
  buildReach(spd,c.boost,useBoost&&c.boost>6,nmax);
  const canJump=L.flip>.2&&c.onSurf;
  const cs=Math.cos(noiseA),sn=Math.sin(noiseA);
  for(let i=4;i<=nmax;i+=2){
    const by=pred.py[i],bx=pred.px[i],bz=pred.pz[i];
    let wall=false;
    if(by>T.groundReach){
      if(by<=T.jumpReach&&canJump){/* Sprungschuss */}
      else if(L.wall>.3&&by<16&&(Math.abs(bx)>A-8||(Math.abs(bz)>B-8&&Math.abs(bx)>GW+4)))wall=true;
      else continue;
    }
    if(Math.abs(bz)>B-1&&Math.abs(bx)<GW)continue; // Ball im Tor
    aim(c,bx,bz,clear,AIM);
    let hx=AIM.x-bx,hz=AIM.z-bz;const hl=Math.hypot(hx,hz)||1;hx/=hl;hz/=hl;
    const rx=hx*cs-hz*sn;hz=hx*sn+hz*cs;hx=rx;
    const dx=bx-c.pos.x,dz=bz-c.pos.z,dist=Math.hypot(dx,dz)||.001;
    let qx,qz,path;
    if(wall){qx=bx;qz=bz;hx=0;hz=0;path=dist;}
    else{
      const cosA=(dx*hx+dz*hz)/dist;
      const off=CD+clamp(dist*.55*(1-cosA),0,38);
      qx=bx-hx*off;qz=bz-hz*off;
      if(cosA<.2){const side=(c.pos.x-bx)*hz-(c.pos.z-bz)*hx>0?1:-1;qx+=-hz*side*9;qz+=hx*side*9;}
      qx=clamp(qx,-A+4,A-4);qz=clamp(qz,-B+4,B-4);
      path=Math.hypot(qx-c.pos.x,qz-c.pos.z)+Math.hypot(bx-hx*CD-qx,bz-hz*CD-qz);
    }
    const ang=Math.atan2(qx-c.pos.x,qz-c.pos.z)-hdg;
    const a=Math.abs(Math.atan2(Math.sin(ang),Math.cos(ang)));
    const tNeed=(timeFor(path)+turnCost(a)+.08+(by>T.groundReach?.25:0)+(wall?.3:0))*(1+noiseT);
    const ti=i*pred.dt;
    if(tNeed<=ti){out.i=i;out.t=ti;out.qx=qx;out.qz=qz;out.hx=hx;out.hz=hz;out.path=path;out.by=by;out.px=bx-hx*CD;out.pz=bz-hz*CD;out.wall=wall;out.tNeed=tNeed;return i;}
  }
  return -1;
}
/* Ankunftszeit eines Autos am frühesten erreichbaren Ballkontakt (Rollenwahl); nicht erreichbar: groß, nach Abstand */
export function etaBall(c,clear){
  const i=plan(c,L0,clear,true,PT,0,0);
  if(i>0)return PT.t;
  return 6+Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z)/30;
}

/* ---- Rollen ---- */
export function updateRoles(list,dt){
  S.viaRoles=true;tick(dt);
  S.rolesT-=dt;if(S.rolesT>0)return;S.rolesT=T.roleEvery;
  for(let t=0;t<2;t++){
    const team=[];for(const c of list)if(c.team===t&&c.dead<=0)team.push(c);
    for(const c of list)if(c.team===t&&c.dead>0){c.ai.role='defend';}
    if(!team.length)continue;
    const atk=t===0?1:-1,threat=S.threat[t]&&S.threatT<3;
    const sc=new Map();
    for(const c of team){
      let s;
      if(G.kickoff)s=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
      else s=etaBall(c,threat)+Math.max(0,(30-c.boost)/30)*.5;
      if(!c.isBot)s*=.7;
      if(c.ai.role==='attack')s-=.3;
      sc.set(c,s);
    }
    team.sort((a,b)=>sc.get(a)-sc.get(b)||a.idx-b.idx);
    team[0].ai.role='attack';team[0].ai.backK=0;
    const rest=team.slice(1).sort((a,b)=>a.pos.z*atk-b.pos.z*atk||a.idx-b.idx); // hinterster zuerst
    rest.forEach((c,i)=>{c.ai.role=i===0?'defend':'support';c.ai.backK=i;});
    if(rest.length>=2)rest[rest.length-1].ai.role='support';
  }
}

/* ---- Hilfen: Boost-Pad wählen, Verteidigungs- und Unterstützungspunkt ---- */
/* Bestes Pad (großes bevorzugt) mit kleinem Umweg Richtung (gx,gz); null wenn keines lohnt */
export function choosePad(c,gx,gz,maxDetour,bigOnly){
  let best=null,bs=-1e9;const direct=Math.hypot(gx-c.pos.x,gz-c.pos.z),spd=Math.max(20,Math.hypot(c.vel.x,c.vel.z));
  for(const p of pads){
    if(bigOnly&&!p.big)continue;
    const d1=Math.hypot(p.x-c.pos.x,p.z-c.pos.z);
    if(p.t>.4+d1/spd*.8)continue; // kommt zu früh an: Pad noch gesperrt
    const detour=d1+Math.hypot(gx-p.x,gz-p.z)-direct;
    if(detour>maxDetour)continue;
    const s=(p.big?(100-c.boost)*.6:Math.min(12,100-c.boost)*.8)-detour*.9-d1*.15;
    if(s>bs){bs=s;best=p;}
  }
  return bs>0?best:null;
}
function defendPoint(c,L,out){
  const atk=atkOf(c),own=-atk*B,i=ballIdx(S.clock+.7);
  const bx=pred.px[i],bz=pred.pz[i];
  const gx=0,gz=own,dx=bx-gx,dz=bz-gz,dist=Math.hypot(dx,dz)||1;
  const dd=clamp(dist*.42,14,70);
  let x=gx+dx/dist*dd,z=gz+dz/dist*dd;
  x=clamp(x,-GW*1.1-(1-L.shadow)*8,GW*1.1+(1-L.shadow)*8);
  x+=(1-L.shadow)*(c.idx%2?1:-1)*12;
  out.set(x,0,z);
}
function supportPoint(c,att,out){
  const atk=atkOf(c),i=ballIdx(S.clock+1);
  const bx=pred.px[i],bz=pred.pz[i];
  const side=att?(att.pos.x>bx?-1:1):(c.idx%2?1:-1);
  out.set(clamp(bx*.6+side*16,-A+14,A-14),0,clamp(bz-atk*28,-B+34,B-34));
}

/* ---- Hauptentscheidung eines Bots ---- */
export function decide(c,L){decide0(c,L);avoidBall(c);}
function decide0(c,L){
  const ai=c.ai,atk=atkOf(c),role=ai.role||'attack',own=-atk*B;
  // Zufallswerte für Fehler: alle ~0,6 s neu
  if(S.clock>=ai.noiseT){ai.noiseT=S.clock+.6;ai.noiseA=(Math.random()*2-1)*L.aimErr;ai.noiseR=(Math.random()*2-1)*L.timeErr;ai.flipOk=Math.random()<L.flip;ai.boostOk=Math.random()<L.boost;ai.hfOk=Math.random()<L.halfflip;ai.aerOk=Math.random()<L.aerial;ai.sfOk=Math.random()<L.speedFlip;ai.padOk=Math.random()<L.pad;}
  ai.hit=false;ai.aer=false;ai.mode='return';
  ai.vd=BOOSTSPD;
  const team=teamOf(c);
  // einzelner Bot im Team: verteidigt, wenn ein Gegner deutlich eher am Ball ist
  let lone=team.n===1&&!G.kickoff;
  if(lone&&role==='attack'&&!S.threat[c.team]){
    const mine=etaBall(c,false);let opp=99;
    for(const e of cars)if(e.team!==c.team&&e.dead<=0){const t=etaBall(e,false);if(t<opp)opp=t;}
    if(ball.pos.z*atk>=B*.15)ai.loneDef=false;else if(opp<mine-.35)ai.loneDef=true;else if(opp>mine-.1)ai.loneDef=false;
  }else ai.loneDef=false;
  const eff=ai.loneDef?'defend':role;

  /* Anstoß: nächstes Auto fährt mit Boost auf den Ball; die anderen holen Boost bzw. bleiben hinten */
  if(G.kickoff&&Math.hypot(ball.pos.x,ball.pos.z)<3&&ball.vel.lengthSq()<1){
    if(role==='attack'){
      ai.mode='kickoff';ai.hit=true;ai.tgt.set(ball.pos.x,0,ball.pos.z);ai.vd=BOOSTSPD;ai.boostOk=true;ai.hitT=S.clock+1;return;
    }
    const pad=choosePad(c,0,own*.4,70,true);
    if(pad){ai.mode='boost';ai.tgt.set(pad.x,0,pad.z);ai.vd=BOOSTSPD;ai.boostOk=ai.padOk;return;}
  }
  if(eff==='attack'){
    const clear=S.threat[c.team]||ball.pos.z*atk<-B*.45;
    let iA=plan(c,L,clear,true,P1,ai.noiseA,ai.noiseR);
    if(iA>0){
      let use=P1,boostNeeded=true;
      // Boost sparen: reicht die Zeit auch ohne Boost (höchstens 0,5 s später)?
      const iB=plan(c,L,clear,false,P2,ai.noiseA,ai.noiseR);
      if(iB>0&&P2.t-P1.t<.5&&!S.threat[c.team]){use=P2;boostNeeded=false;}
      setShot(c,L,use,clear,boostNeeded);
      // Aerial: Ball hoch und ein Luftschuss ist möglich
      return;
    }
    // Luftschuss prüfen, wenn kein Bodenschuss geht
    if(L.aerial>0&&ai.aerOk&&c.boost>18&&tryAerial(c,L))return;
    // kein Schuss erreichbar: Pad auf dem Weg oder zurück in die Verteidigungsposition
    noShot(c,L,team,ai.loneDef);return;
  }
  if(eff==='defend'){
    if(c.boost<T.boostLow&&ai.padOk){ai.fetch=true;}else if(c.boost>=T.boostOk)ai.fetch=false;
    defendPoint(c,L,ai.tgt);
    ai.mode='defend';
    if(ai.fetch){const pad=choosePad(c,ai.tgt.x,ai.tgt.z,38,false);if(pad){ai.mode='boost';ai.tgt.set(pad.x,0,pad.z);ai.vd=BOOSTSPD;ai.boostOk=ai.padOk;return;}}
    const d=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z);
    ai.vd=clamp(d*1.4,0,BOOSTSPD);ai.boostOk=d>45&&ai.boostOk;ai.hitT=0;
    return;
  }
  // support
  if(c.boost<T.boostLow&&ai.padOk)ai.fetch=true;else if(c.boost>=T.boostOk)ai.fetch=false;
  const att=team.att;
  supportPoint(c,att,ai.tgt);ai.mode='support';
  if(ai.fetch){const pad=choosePad(c,ai.tgt.x,ai.tgt.z,45,false);if(pad){ai.mode='boost';ai.tgt.set(pad.x,0,pad.z);ai.vd=BOOSTSPD;ai.boostOk=ai.padOk;return;}}
  const d=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z);
  ai.vd=clamp(d*1.4,0,BOOSTSPD*.85);ai.boostOk=d>40&&ai.boostOk;
}
/* Rollen-Info des Teams (Zahl der lebenden, Angreifer) ohne Allokation pro Aufruf */
const TEAMI={n:0,att:null};
function teamOf(c){TEAMI.n=0;TEAMI.att=null;for(const o of cars)if(o.team===c.team&&o.dead<=0){TEAMI.n++;if(o.ai.role==='attack'&&o!==c)TEAMI.att=o;}return TEAMI;}

/* Kein Schuss in der Vorausschau erreichbar (Ball weit weg): Angreifer fährt Richtung Ball (Boost-Pad auf dem Weg), einzelner Verteidiger wartet in der Verteidigungsposition und holt Boost */
function noShot(c,L,team,loneDef){
  const ai=c.ai,hi=Math.min(pred.last,Math.floor(L.horizon/pred.dt));
  const chase=!loneDef&&!S.threat[c.team];
  if(chase)ai.tgt.set(clamp(pred.px[hi],-A+8,A-8),0,clamp(pred.pz[hi],-B+8,B-8));else defendPoint(c,L,ai.tgt);
  ai.mode='return';
  const bd=Math.hypot(ball.pos.x-c.pos.x,ball.pos.z-c.pos.z);
  if(c.boost<(chase?T.boostOk:T.boostLow+25)&&ai.padOk){
    const pad=choosePad(c,ai.tgt.x,ai.tgt.z,(c.boost<T.boostLow?45:20)+(chase?0:clamp(bd-60,0,90)),false);
    if(pad){ai.mode='boost';ai.tgt.set(pad.x,0,pad.z);ai.vd=BOOSTSPD;ai.boostOk=ai.padOk;return;}
  }
  const d=Math.hypot(ai.tgt.x-c.pos.x,ai.tgt.z-c.pos.z);
  ai.vd=chase?BOOSTSPD*.9:clamp(d*1.4,0,BOOSTSPD);ai.boostOk=ai.boostOk&&d>45&&(!chase||c.boost>25);
}
function setShot(c,L,p,clear,boostNeeded){
  const ai=c.ai;
  ai.mode=p.wall?'wall':clear?'clear':'shot';ai.hit=true;ai.hitT=S.clock+p.t;ai.hitBy=p.by;
  ai.hx=p.hx;ai.hz=p.hz;
  const bx=pred.px[p.i],bz=pred.pz[p.i];
  const dq=Math.hypot(p.qx-c.pos.x,p.qz-c.pos.z);
  // nah am Anfahrpunkt: durch den Ball hindurch zielen
  if(p.wall){ai.tgt.set(bx,pred.py[p.i],bz);}
  else if(dq<7||Math.hypot(bx-c.pos.x,bz-c.pos.z)<9)ai.tgt.set(bx+p.hx*2,0,bz+p.hz*2);
  else ai.tgt.set(p.qx,0,p.qz);
  ai.vd=boostNeeded?BOOSTSPD:clamp(p.path/Math.max(p.t-.05,.1)*1.1,14,MAXSPD);
  ai.boostOk=boostNeeded&&ai.boostOk;
  ai.aer=false;
}
/* Luftschuss: Ball im Luftschuss-Bereich zu einer Zeit, die erreichbar ist. Das Auto fährt unter den Ball und springt rechtzeitig */
const tFlight=y=>.55+(y-1.5)/20;
function tryAerial(c,L){
  const ai=c.ai,nmax=Math.min(pred.last,Math.floor(L.horizon/pred.dt));
  const spd=Math.hypot(c.vel.x,c.vel.z);fwd(c,tv);const hdg=Math.atan2(tv.x,tv.z);
  buildReach(spd,c.boost,true,nmax);
  for(let i=30;i<=nmax;i+=3){
    const by=pred.py[i];if(by<T.aerialMin||by>T.aerialMax)continue;
    const bx=pred.px[i],bz=pred.pz[i];if(Math.abs(bx)>A-6||Math.abs(bz)>B-12)continue;
    const tf=tFlight(by),ti=i*pred.dt;if(ti<tf+.25)continue;
    const dx=bx-c.pos.x,dz=bz-c.pos.z,dist=Math.hypot(dx,dz);
    const d2=Math.max(0,dist-Math.min(spd*tf*.7,dist));
    const a=Math.abs(Math.atan2(Math.sin(Math.atan2(dx,dz)-hdg),Math.cos(Math.atan2(dx,dz)-hdg)));
    if(timeFor(d2)+turnCost(a)+.1>ti-tf)continue;
    ai.mode='aerial';ai.aer=true;ai.hit=true;ai.hitT=S.clock+ti;ai.aerY=by;ai.aerTf=tf;
    ai.tgt.set(bx-ai.noiseA*10,0,bz);
    const need=Math.max(0,ti-tf);ai.vd=clamp(dist/Math.max(need,.2),14,BOOSTSPD);ai.boostOk=ai.boostOk;
    return true;
  }
  return false;
}
export {tFlight};
/* Fährt ein Bot ohne Schuss (zurück, verteidigen, unterstützen) quer durch den Ball tief in der eigenen Hälfte, schiebt er ihn ins eigene Tor (häufigste Eigentor-Ursache):
   dann ein Zwischenpunkt neben dem Ball statt der geraden Linie */
function avoidBall(c){
  const ai=c.ai;if(ai.hit)return;
  const atk=atkOf(c);if(ball.pos.y>8)return;
  /* Der Ball liegt zwischen Auto und eigenem Tor (jeder Stoß von hier schiebt ihn hinein): erst seitlich herum auf die Torseite des Balls, dort wird wieder geschossen oder geklärt */
  const own=-atk,gx=ball.pos.x-c.pos.x,gz=ball.pos.z-c.pos.z,gd=Math.hypot(gx,gz);
  if(gd<34&&gz*own>2&&ball.pos.z*atk<-B*.45&&(ai.mode==='return'||ai.mode==='defend'||ai.mode==='support')){
    const side=c.pos.x>=ball.pos.x?1:-1;
    ai.tgt.set(clamp(ball.pos.x+side*17,-A+6,A-6),0,clamp(ball.pos.z+own*14,-B+6,B-6));
    ai.vd=Math.min(ai.vd,20);ai.boostOk=false;return;
  }
  if(ball.pos.z*atk>-B*.3)return;
  const ox=ai.tgt.x-c.pos.x,oz=ai.tgt.z-c.pos.z,l2=ox*ox+oz*oz;if(l2<4)return;
  const bx=ball.pos.x-c.pos.x,bz=ball.pos.z-c.pos.z,t=(bx*ox+bz*oz)/l2;if(t<=0||t>1.1)return;
  let px=bx-ox*t,pz=bz-oz*t;const pl=Math.hypot(px,pz);if(pl>11)return;
  if(pl<.5){const l=Math.sqrt(l2);px=-oz/l;pz=ox/l;}else{px/=pl;pz/=pl;} // Richtung vom Weg zum Ball
  ai.tgt.set(clamp(c.pos.x+ox*t-px*16,-A+6,A-6),0,clamp(c.pos.z+oz*t-pz*16,-B+6,B-6));
}
