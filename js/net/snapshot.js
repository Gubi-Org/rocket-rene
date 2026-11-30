/* ---------- Snapshots (Host -> Clients, ~30/s) + Interpolations-Puffer für Clients ----------
   Reine Logik (kein DOM, kein PeerJS, kein Three.js). Vektoren = Arrays [x,y,z], Quaternionen = [x,y,z,w].

   world (einfaches Objekt, das encodeSnapshot erwartet und decodeSnapshot / SnapBuffer.sample zurückgeben):
   {
     tick:  Host-Tick (ganze Zahl, zählt hoch),
     time:  Host-Zeit in Sekunden (Spielzeit des Hosts, monoton),
     game:  {state:'menu'|'countdown'|'play'|'goal'|'end'|'paused', timeLeft, overtime:bool, score:[blau,orange],
             cdT (Countdown-Rest), goalT (Torjubel-Rest), timeScale (Zeitlupe), ballActive:bool, kickoff:bool},
     ball:  {pos, vel, q, ang},                         // ang = Winkelgeschwindigkeit (rad/s)
     cars:  [{key:'team:idx', pos, q, vel, boost, onSurf, boosting, dead, sup, steer,
              emote:null|{name, t},                     // t = Restzeit in s
              goals, touches, demos}],                  // Statistik pro Slot
     pads:  [bool]                                      // true = Pad verfügbar, Index wie in pads.js (initPadData-Reihenfolge)
   }
   Wire-Format: encodeSnapshot(world) -> JSON-taugliches Objekt mit kurzen Schlüsseln; als Nachricht {type:'snap', ...enc}.
   Ereignisse (Tor, Demo, Boost-Pad, Sprung ...) kommen getrennt als 'event'-Nachrichten. */

const STATES=['menu','countdown','play','goal','end','paused'];
const rd=(v,d)=>{const f=10**d;const r=Math.round(v*f)/f;return r===0?0:r;};
const v3=(a,d)=>[rd(a[0],d),rd(a[1],d),rd(a[2],d)];
function normQ(q){const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l];}
function quat(q){const n=normQ(q);return[rd(n[0],3),rd(n[1],3),rd(n[2],3),rd(n[3],3)];}
const F_SURF=1,F_BOOST=2,F_DEAD=4,F_SUP=8;
const isNum=x=>typeof x==='number'&&Number.isFinite(x);

/* Auto als Array: [key, px,py,pz, qx,qy,qz,qw, vx,vy,vz, boost, flags, steer*100, goals, touches, demos, (emoteName, emoteT)] */
export function encodeSnapshot(w){
  const g=w.game;
  const enc={
    n:w.tick|0,
    T:rd(w.time,3),
    g:[Math.max(0,STATES.indexOf(g.state)),rd(g.timeLeft,2),g.overtime?1:0,g.score[0]|0,g.score[1]|0,rd(g.cdT||0,2),rd(g.goalT||0,2),rd(g.timeScale==null?1:g.timeScale,2),g.ballActive?1:0,g.kickoff?1:0],
    b:[...v3(w.ball.pos,2),...v3(w.ball.vel,2),...quat(w.ball.q),...v3(w.ball.ang,1)],
    c:w.cars.map(c=>{
      const fl=(c.onSurf?F_SURF:0)|(c.boosting?F_BOOST:0)|(c.dead?F_DEAD:0)|(c.sup?F_SUP:0);
      const a=[c.key,...v3(c.pos,2),...quat(c.q),...v3(c.vel,1),Math.round(c.boost),fl,Math.round((c.steer||0)*100),c.goals|0,c.touches|0,c.demos|0];
      if(c.emote&&c.emote.name)a.push(c.emote.name,rd(c.emote.t,1));
      return a;
    })
  };
  /* Pads: Bitmaske der NICHT verfügbaren Pads als Hex-Zeichenkette (Bit i = Pad i), p = [Anzahl, hex] */
  let hex='';const n=w.pads.length;
  for(let i=0;i<n;i+=4){let nib=0;for(let j=0;j<4&&i+j<n;j++)if(!w.pads[i+j])nib|=1<<j;hex+=nib.toString(16);}
  enc.p=[n,hex];
  return enc;
}

/* -> world oder null bei kaputten Daten */
export function decodeSnapshot(d){
  if(!d||typeof d!=='object'||!Array.isArray(d.g)||!Array.isArray(d.b)||!Array.isArray(d.c)||!Array.isArray(d.p))return null;
  const g=d.g,b=d.b;
  if(g.length<10||b.length<13||!g.every(isNum)||!b.every(isNum)||!isNum(d.T)||!isNum(d.n))return null;
  if(d.c.length>16)return null;
  const cars=[];
  for(const a of d.c){
    if(!Array.isArray(a)||a.length<17||typeof a[0]!=='string'||a[0].length>8||!a.slice(1,17).every(isNum))return null;
    const f=a[12];
    const c={key:a[0],pos:[a[1],a[2],a[3]],q:normQ([a[4],a[5],a[6],a[7]]),vel:[a[8],a[9],a[10]],boost:a[11],
      onSurf:!!(f&F_SURF),boosting:!!(f&F_BOOST),dead:!!(f&F_DEAD),sup:!!(f&F_SUP),steer:a[13]/100,goals:a[14],touches:a[15],demos:a[16],emote:null};
    if(typeof a[17]==='string'&&a[17].length<=32&&isNum(a[18]))c.emote={name:a[17],t:a[18]};
    cars.push(c);
  }
  const n=d.p[0],hex=String(d.p[1]);
  if(!Number.isInteger(n)||n<0||n>256||hex.length!==Math.ceil(n/4)||!/^[0-9a-f]*$/.test(hex))return null;
  const pads=[];
  for(let i=0;i<n;i++){const nib=parseInt(hex[i>>2],16);pads.push(!((nib>>(i&3))&1));}
  return{
    tick:d.n,time:d.T,
    game:{state:STATES[g[0]]||'play',timeLeft:g[1],overtime:!!g[2],score:[g[3],g[4]],cdT:g[5],goalT:g[6],timeScale:g[7],ballActive:!!g[8],kickoff:!!g[9]},
    ball:{pos:[b[0],b[1],b[2]],vel:[b[3],b[4],b[5]],q:normQ([b[6],b[7],b[8],b[9]]),ang:[b[10],b[11],b[12]]},
    cars,pads
  };
}

/* world aus den Spielobjekten bauen (reine Lese-Funktion).
   cars = Auto-Zustände (car.js), keys = Slot-Schlüssel 'team:idx' parallel dazu (fehlt: pro Team durchgezählt).
   Gelesene Felder: c.pos/vel (THREE.Vector3), c.q (Quaternion), c.boost, c.onSurf, c.boosting, c.dead, c.sup, c.input.steer, c.emote{name,t}, c.goals/touches/demos;
   ball.pos/vel/angVel/q; pads[i].t (>0 = in Abklingzeit); G.state/timeLeft/overtime/score/cdT/goalT/timeScale/ballActive/kickoff. */
export function worldFromGame({G,cars,ball,pads,keys,tick=0,time=0}){
  const cnt=[0,0];
  const v=o=>[o.x,o.y,o.z],qq=o=>[o.x,o.y,o.z,o.w];
  return{
    tick,time,
    game:{state:G.state,timeLeft:G.timeLeft,overtime:!!G.overtime,score:[G.score[0],G.score[1]],cdT:G.cdT||0,goalT:G.goalT||0,timeScale:G.timeScale==null?1:G.timeScale,ballActive:!!G.ballActive,kickoff:!!G.kickoff},
    ball:{pos:v(ball.pos),vel:v(ball.vel),q:qq(ball.q),ang:v(ball.angVel)},
    cars:cars.map((c,i)=>({
      key:keys?keys[i]:c.team+':'+(cnt[c.team]++),
      pos:v(c.pos),q:qq(c.q),vel:v(c.vel),boost:c.boost,onSurf:!!c.onSurf,boosting:!!c.boosting,dead:c.dead>0,sup:!!c.sup,
      steer:(c.input&&c.input.steer)||0,
      emote:c.emote&&c.emote.name&&c.emote.t>0?{name:c.emote.name,t:c.emote.t}:null,
      goals:c.goals||0,touches:c.touches||0,demos:c.demos||0})),
    pads:pads.map(p=>!(p.t>0))
  };
}

/* ---------- Interpolation ---------- */
const lerp=(a,b,t)=>a+(b-a)*t;
const lerp3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
export function slerp(a,b,t){
  let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];
  let s=1;if(d<0){d=-d;s=-1;}
  let k0,k1;
  if(d>.9995){k0=1-t;k1=t*s;}
  else{const th=Math.acos(d),sn=Math.sin(th);k0=Math.sin((1-t)*th)/sn;k1=Math.sin(t*th)/sn*s;}
  return normQ([a[0]*k0+b[0]*k1,a[1]*k0+b[1]*k1,a[2]*k0+b[2]*k1,a[3]*k0+b[3]*k1]);
}
const dist3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const add3=(p,v,t)=>[p[0]+v[0]*t,p[1]+v[1]*t,p[2]+v[2]*t];
const clone=o=>JSON.parse(JSON.stringify(o));

export class SnapBuffer{
  /* opts: delay (s) Interpolationsverzögerung, maxExtrap (s), teleport (Sprung-Schwelle in Spiel-Einheiten zwischen zwei Snapshots),
     clockWindow (Anzahl Messwerte fürs Uhr-Minimum), keep (s Verlauf) */
  constructor(opts={}){
    this.delay=opts.delay==null?.1:opts.delay;
    this.maxExtrap=opts.maxExtrap==null?.1:opts.maxExtrap;
    this.teleport=opts.teleport==null?15:opts.teleport;
    this.clockWindow=opts.clockWindow||90;
    this.keep=opts.keep==null?1:opts.keep;
    this.snaps=[];this.diffs=[];this.offset=null;this.fixed=false;
  }
  /* Uhrabgleich: offset = lokale Zeit minus Host-Zeit, geschätzt als gleitendes Minimum von (recvTime - snap.time)
     (das Minimum enthält die kleinste Laufzeit, Jitter macht nur größere Werte). Alternativ setClock(offsetFromPong(...)). */
  get clockOffset(){return this.offset;}
  setClock(offset){this.offset=offset;this.fixed=true;}
  push(snap,recvTime){
    if(!snap)return;
    const last=this.snaps[this.snaps.length-1];
    if(last&&snap.time<=last.time)return; // alt/doppelt
    this.snaps.push(snap);
    if(!this.fixed){
      this.diffs.push(recvTime-snap.time);
      if(this.diffs.length>this.clockWindow)this.diffs.shift();
      this.offset=Math.min(...this.diffs);
    }
    const lim=snap.time-this.keep;
    while(this.snaps.length>2&&this.snaps[1].time<lim)this.snaps.shift();
  }
  /* Host-Zeit, die zur lokalen Zeit `now` angezeigt werden soll */
  renderHostTime(now){return now-(this.offset||0)-this.delay;}
  /* sample(now): interpolierter world-Zustand für die lokale Zeit `now`; null, wenn noch nichts da.
     Ergebnis.meta = {extrapolated:bool, alpha, hostTime} */
  sample(now){
    const S=this.snaps;if(!S.length)return null;
    const ht=this.renderHostTime(now);
    if(ht<=S[0].time)return withMeta(clone(S[0]),{extrapolated:false,alpha:0,hostTime:ht});
    const last=S[S.length-1];
    if(ht>=last.time){
      const dt=Math.min(ht-last.time,this.maxExtrap);
      const w=clone(last);
      if(dt>0){
        w.ball.pos=add3(last.ball.pos,last.ball.vel,dt);
        for(const c of w.cars)if(!c.dead)c.pos=add3(c.pos,c.vel,dt);
      }
      return withMeta(w,{extrapolated:dt>0,alpha:1,hostTime:ht});
    }
    let i=S.length-2;while(i>0&&S[i].time>ht)i--;
    const a=S[i],b=S[i+1],t=(ht-a.time)/(b.time-a.time);
    return withMeta(this._mix(a,b,t),{extrapolated:false,alpha:t,hostTime:ht});
  }
  _mix(a,b,t){
    const tp=this.teleport;
    const w=clone(a);
    w.time=lerp(a.time,b.time,t);
    if(dist3(a.ball.pos,b.ball.pos)<=tp){
      w.ball={pos:lerp3(a.ball.pos,b.ball.pos,t),vel:lerp3(a.ball.vel,b.ball.vel,t),q:slerp(a.ball.q,b.ball.q,t),ang:lerp3(a.ball.ang,b.ball.ang,t)};
    }
    const bm=new Map(b.cars.map(c=>[c.key,c]));
    for(const m of w.cars){
      const cb=bm.get(m.key);
      if(!cb)continue; // Slot verschwindet erst mit dem nächsten Snapshot
      if(!m.dead&&!cb.dead&&dist3(m.pos,cb.pos)<=tp){
        m.pos=lerp3(m.pos,cb.pos,t);m.vel=lerp3(m.vel,cb.vel,t);m.q=slerp(m.q,cb.q,t);
        m.boost=lerp(m.boost,cb.boost,t);m.steer=lerp(m.steer,cb.steer,t);
      }
    }
    return w;
  }
}
function withMeta(w,m){w.meta=m;return w;}

/* Uhr-Offset (lokal - Host) aus einem ping/pong: Client schickte bei t0, Antwort kam bei t1 (lokale Zeit), h = Host-Zeit beim Antworten */
export const offsetFromPong=(t0,t1,h)=>t1-(h+(t1-t0)/2);
