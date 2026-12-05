import {A,B,GW} from '../config/constants.js';
import {T} from '../config/bots.js';
import {fwd} from '../scratch.js';
import {sdf,normalAt} from '../sdf.js';
import {V} from '../util.js';
import {pred,buildReach,timeFor,turnCost} from './predict.js';
import {wrap} from './drive.js';

/* ---------- Schuss finden ----------
   Nach VirxERLU (Unlicense, util/tools.py find_shot / get_slices): die Ballvorhersage wird Scheibe für Scheibe (Zeit) durchsucht, der erste Kontakt, den das Auto rechtzeitig und mit passender
   Schussrichtung schafft, wird genommen. Schussrichtung h = Richtung Auto->Ball, auf das Fenster zwischen den Pfosten (beim Klären: weit nach vorn) begrenzt (VirxERLU: car_to_ball_norm.clamp(Ziel links, Ziel rechts)).
   Statt ihrer C-Erweiterung: Ankunftstabelle (predict.js) plus Wegstrecke der Verfolgungskurve aus drive.js. (Eine volle Anfahrt-Simulation je Scheibe war in der Liga schlechter: sie verwarf zu viele Kontakte.) */
const tv=V(),PV=V(),NV=V();
export const CD=4.2;      // Abstand Auto-Ursprung zu Ball-Mittelpunkt beim Treffen (Boxvorderkante + Ballradius)
const W={mid:0,half:0};

/* Winkelfenster (Welt-Kurswinkel atan2(x,z)) der erlaubten Schussrichtungen vom Ball aus */
function window(atk,bx,bz,kind){
  if(kind===0){
    const gz=atk*(B+4),m=GW*.8;
    const a1=Math.atan2(-m-bx,gz-bz),a2=Math.atan2(m-bx,gz-bz);
    W.half=Math.abs(wrap(a2-a1))/2;W.mid=a1+wrap(a2-a1)/2;
  }else{
    W.mid=atk>0?0:Math.PI;W.half=kind===1?1.0:1.15;   // 1 = weit nach vorn (kein Torschuss möglich), 2 = klären
  }
  return W;
}
/* Frühester machbarer Schuss. Liefert den Index (>0) und füllt out {i,t,px,pz,hx,hz,by,wall,tNeed,boostUsed}, sonst -1.
   kind: 0 Torschuss, 1 weit nach vorn, 2 klären (Winkelfenster). noiseA: Zielfehler (rad), noiseT: Zeitfehler (Anteil) für schwächere Stufen. maxSims: höchstens so viele Simulationen je Aufruf. */
const OPT={noiseA:0,noiseT:0,now:0,iMin:5,iMax:1e9};
export function findShot(c,L,kind,useBoost,out,opt=OPT){
  if(!c.onSurf||c.n.y<.8)return -1;
  const noiseA=opt.noiseA||0,noiseT=opt.noiseT||0;
  const age=Math.max(0,opt.now-pred.t0);          // Alter der Ballvorhersage: Scheibe i liegt age Sekunden hinter dem Zeitpunkt „jetzt“
  const atk=c.team===0?1:-1;
  fwd(c,tv);const psi=Math.atan2(tv.x,tv.z),spd=Math.hypot(c.vel.x,c.vel.z);
  const nmax=Math.min(pred.last,Math.floor((L.horizon+age)/pred.dt),opt.iMax),bo=useBoost&&c.boost>6;
  buildReach(spd,c.boost,bo,Math.min(nmax,pred.last));
  const canJump=L.flip>.2;
  for(let i=Math.max(2,opt.iMin);i<=nmax;i+=2){
    const by=pred.py[i],bx=pred.px[i],bz=pred.pz[i];
    if(by>T.groundReach&&!(by<=T.jumpReach&&canJump))continue;
    if(Math.abs(bz)>B-1&&Math.abs(bx)<GW)continue;     // Ball im Tor
    const dx=bx-c.pos.x,dz=bz-c.pos.z;
    const w=window(atk,bx,bz,kind),ac=Math.atan2(dx,dz);
    let ha=w.mid+Math.max(-w.half,Math.min(w.half,wrap(ac-w.mid)))+noiseA;
    let hx=Math.sin(ha),hz=Math.cos(ha);
    let px=bx-hx*CD,pz=bz-hz*CD;
    /* Treffpunkt in der Wand oder Ecke: ins befahrbare Feld ziehen, die Schussrichtung folgt (am Rand entlang statt gegen die Wand) */
    let sd=sdf(px,3,pz);
    if(sd<2.6){
      for(let k=0;k<3&&sd<2.6;k++){normalAt(PV.set(px,3,pz),NV);px+=NV.x*(2.6-sd);pz+=NV.z*(2.6-sd);sd=sdf(px,3,pz);}
      const ex=bx-px,ez=bz-pz,el=Math.hypot(ex,ez);
      if(el<2.5||sd<2.2)continue;
      hx=ex/el;hz=ez/el;ha=Math.atan2(hx,hz);
      if(kind===2&&(hz*atk)<-.3)continue;   // klären darf nicht Richtung eigenes Tor gehen
    }
    const ti=i*pred.dt-age;
    if(ti<.08)continue;
    /* grobe Zeit: Strecke zum Treffpunkt + Drehzeit zum Treffpunkt (Messung: je optimistischer, desto genauer die Treffer; die Drehung auf die Schussrichtung zusätzlich zu bestrafen verschlechterte sie) */
    const dP=Math.hypot(px-c.pos.x,pz-c.pos.z);
    const ang=Math.abs(wrap(Math.atan2(px-c.pos.x,pz-c.pos.z)-psi));
    const tNeed=(timeFor(dP)+turnCost(ang)+.05+(by>T.groundReach?.12:0))*(1+noiseT)/Math.max(.5,L.thr);   // schwächere Stufen geben nicht Vollgas: die Ankunftstabelle gilt für Vollgas
    if(tNeed>ti)continue;
    out.i=i;out.t=ti;out.px=px;out.pz=pz;out.hx=hx;out.hz=hz;out.by=by;out.wall=false;out.tNeed=tNeed;
    return i;
  }
  return -1;
}
