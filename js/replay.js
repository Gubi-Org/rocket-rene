/* Tor-Wiederholung: Ringpuffer, Wiedergabe und Kameraführung (rein, ohne DOM und ohne Three.js; Test tests/wiederholung.test.mjs).
   Aufgenommen wird die DARSTELLUNG (Pose der Modelle, Ball, Flammen-/Demo-/Supersonic-Flags), nicht der Physik-Zustand: visuals.js ruft rec.tick(dt,...) nach dem Zeichnen der Autos.
   Der Puffer hat feste Größe (vorbelegte Typed Arrays), im Betrieb gibt es keine Allokation. Wiedergabe: RP.cars/RP.ball werden pro Frame interpoliert gefüllt (advance),
   visuals.js legt sie über die Modelle, camera.js fährt die Kamera nach shot(). Der Ablauf nach dem Tor (wann starten, Überspringen, Ende) steht in goalflow.js. */
import {GZ1,GH} from './config/constants.js';

export const REC_HZ=30;          /* Proben pro Sekunde */
export const REC_SECONDS=6.5;    /* Länge des Ringpuffers */
export const REPLAY_LEN=5;       /* so viel vor dem Tor wird gezeigt (höchstens) */
export const HOLD=.9;            /* am Ende noch kurz stehen bleiben */
export const MIN_SAMPLES=8;      /* kürzer als ca. 0,25 s lohnt keine Wiederholung */
export const MAX_CARS=8;
export const F_BOOST=1,F_DEAD=2,F_SUPER=4;
const CF=8,BF=7,STRIDE=1+BF+MAX_CARS*CF;   /* je Probe: Autozahl, Ball (pos 3, q 4), je Auto (pos 3, q 4, flags) */

const poseOf=c=>c.model&&c.model.root?c.model.root:null;   /* Modell-Wurzel (gefederte Pose) oder, ohne Grafik, der Zustand selbst */
const slotCar=()=>({px:0,py:0,pz:0,qx:0,qy:0,qz:0,qw:1,flags:0});
export const makeOut=()=>({n:0,cars:Array.from({length:MAX_CARS},slotCar),ball:{px:0,py:0,pz:0,qx:0,qy:0,qz:0,qw:1}});

export function createBuffer(hz=REC_HZ,seconds=REC_SECONDS){
  const cap=Math.ceil(hz*seconds)+2,data=new Float32Array(cap*STRIDE),times=new Float64Array(cap);
  let head=0,count=0,clock=0,lastT=-1e9;
  const phys=i=>(head-count+i+cap*2)%cap;     /* logischer Index 0 = älteste Probe */
  const tAt=i=>times[phys(i)];
  function push(t,cars,ball){
    const o=head*STRIDE,n=Math.min(MAX_CARS,cars.length);
    times[head]=t;data[o]=n;
    {const p=ball.pos,q=ball.q;data[o+1]=p.x;data[o+2]=p.y;data[o+3]=p.z;data[o+4]=q.x;data[o+5]=q.y;data[o+6]=q.z;data[o+7]=q.w;}
    for(let i=0;i<MAX_CARS;i++){
      const k=o+1+BF+i*CF;
      if(i>=n){data[k+7]=F_DEAD;continue;}
      const c=cars[i],m=poseOf(c),p=m?m.position:c.pos,q=m?m.quaternion:c.q;
      data[k]=p.x;data[k+1]=p.y;data[k+2]=p.z;data[k+3]=q.x;data[k+4]=q.y;data[k+5]=q.z;data[k+6]=q.w;
      data[k+7]=(c.boosting?F_BOOST:0)|(c.dead>0?F_DEAD:0)|(c.sup?F_SUPER:0);
    }
    head=(head+1)%cap;if(count<cap)count++;lastT=t;
  }
  /* aus dem Frame-dt mit REC_HZ schreiben; liefert true, wenn eine Probe geschrieben wurde */
  function tick(dt,cars,ball){
    clock+=dt;
    if(clock-lastT<1/hz-1e-9)return false;
    push(clock,cars,ball);return true;
  }
  /* Nachbarproben zu t: lo/hi logische Indizes und Anteil f (vor der ersten: 0, nach der letzten: letzte) */
  let lo=0,hi=0,fr=0;
  function locate(t){
    if(count===0){lo=hi=0;fr=0;return;}
    if(t<=tAt(0)){lo=hi=0;fr=0;return;}
    if(t>=tAt(count-1)){lo=hi=count-1;fr=0;return;}
    let a=0,b=count-1;
    while(b-a>1){const m=(a+b)>>1;if(tAt(m)<=t)a=m;else b=m;}
    lo=a;hi=b;fr=(t-tAt(a))/(tAt(b)-tAt(a));
  }
  const nlerp=(d,a,b,i,j,f)=>{ /* kürzester Weg, normalisiert */
    let dot=a[i]*b[j]+a[i+1]*b[j+1]+a[i+2]*b[j+2]+a[i+3]*b[j+3];const s=dot<0?-1:1;
    let x=a[i]*(1-f)+s*b[j]*f,y=a[i+1]*(1-f)+s*b[j+1]*f,z=a[i+2]*(1-f)+s*b[j+2]*f,w=a[i+3]*(1-f)+s*b[j+3]*f;
    const l=Math.hypot(x,y,z,w)||1;d.qx=x/l;d.qy=y/l;d.qz=z/l;d.qw=w/l;
  };
  /* Zustand zur Zeit t in out (makeOut) schreiben */
  function sample(t,out){
    locate(t);
    if(count===0){out.n=0;return out;}
    const A=phys(lo)*STRIDE,B=phys(hi)*STRIDE,f=fr,near=f<.5?A:B;
    {const d=out.ball;d.px=data[A+1]+(data[B+1]-data[A+1])*f;d.py=data[A+2]+(data[B+2]-data[A+2])*f;d.pz=data[A+3]+(data[B+3]-data[A+3])*f;nlerp(d,data,data,A+4,B+4,f);}
    const n=data[near];out.n=n;
    for(let i=0;i<n;i++){
      const ka=A+1+BF+i*CF,kb=B+1+BF+i*CF,kn=near+1+BF+i*CF,d=out.cars[i];
      const fa=data[ka+7],fb=data[kb+7],ok=i<data[A]&&i<data[B]&&!(fa&F_DEAD)&&!(fb&F_DEAD)&&distOk(ka,kb);
      if(ok){
        d.px=data[ka]+(data[kb]-data[ka])*f;d.py=data[ka+1]+(data[kb+1]-data[ka+1])*f;d.pz=data[ka+2]+(data[kb+2]-data[ka+2])*f;
        nlerp(d,data,data,ka+3,kb+3,f);
      }else{ /* tot, neu oder weit gesprungen (Respawn): kein Überblenden, die nähere Probe nehmen */
        d.px=data[kn];d.py=data[kn+1];d.pz=data[kn+2];d.qx=data[kn+3];d.qy=data[kn+4];d.qz=data[kn+5];d.qw=data[kn+6];
      }
      d.flags=data[kn+7];
    }
    return out;
  }
  const distOk=(a,b)=>Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2])<60; /* Sprung > 60 Einheiten in 1/30 s ist ein Teleport */
  return{cap,hz,count:()=>count,tmin:()=>count?tAt(0):0,tmax:()=>count?tAt(count-1):0,now:()=>clock,
    clear(){head=0;count=0;lastT=-1e9;},push,tick,sample};
}
export const rec=createBuffer();

/* ---------- Wiedergabe ---------- */
export const RP={on:false,done:false,t:0,t0:0,t1:0,age:0,who:-1,name:'',team:0,side:1,skipMine:false,n:0,cars:makeOut().cars,ball:makeOut().ball,bspd:0,bdx:0,bdz:1};
const tmp=makeOut();
export function replayPossible(){return rec.count()>=MIN_SAMPLES;}
/* Wiedergabe starten: who = Index des Schützen in der Autoliste (-1 = keiner), name = Anzeige, team = treffendes Team. false, wenn zu wenig aufgenommen wurde */
export function startPlayback({who=-1,name='',team=0,side=1}={}){
  if(!replayPossible())return false;
  const t1=rec.tmax(),t0=Math.max(rec.tmin(),t1-REPLAY_LEN);
  Object.assign(RP,{on:true,done:false,t:t0,t0,t1,age:0,who,name,team,side,skipMine:false});
  fill();return true;
}
export function stopPlayback(){RP.on=false;RP.done=false;RP.skipMine=false;RP.n=0;}
function fill(){
  const t=Math.min(RP.t,RP.t1);
  const o={n:0,cars:RP.cars,ball:RP.ball};rec.sample(t,o);RP.n=o.n;
  /* Ballrichtung/-tempo aus den letzten 0,2 s (Kamera, Spur) */
  rec.sample(Math.max(RP.t0,t-.2),tmp);const dt=Math.max(1e-3,t-Math.max(RP.t0,t-.2));
  const dx=RP.ball.px-tmp.ball.px,dz=RP.ball.pz-tmp.ball.pz,dy=RP.ball.py-tmp.ball.py,h=Math.hypot(dx,dz);
  RP.bspd=Math.hypot(dx,dy,dz)/dt;
  if(h>1e-3){RP.bdx=dx/h;RP.bdz=dz/h;}
}
/* einen Frame weiter (dt in echten Sekunden); RP.done ist wahr, sobald Ende + HOLD erreicht sind */
export function advance(dt){
  if(!RP.on)return;
  RP.age+=dt;RP.t=Math.min(RP.t1+HOLD,RP.t+dt);fill();
  if(RP.t>=RP.t1+HOLD-1e-9)RP.done=true;
}
export const progress=()=>RP.t1>RP.t0?Math.min(1,Math.max(0,(RP.t-RP.t0)/(RP.t1-RP.t0))):1;
export const replayLength=()=>RP.t1-RP.t0;

/* ---------- Kamera ----------
   Drei ruhige Einstellungen mit harten Schnitten dazwischen: 0 hinter dem Schützen (Blick auf den Ball), 1 von der Seite über dem Ball,
   2 Torkamera hinter der Torlinie. Kurze Clips (< 2 s) zeigen nur 0 und 2. camera.js glättet die Position innerhalb einer Einstellung. */
export function shotMode(){
  const p=progress(),L=replayLength();
  if(L<2)return p<.6?0:2;
  return p<.45?0:p<.78?1:2;
}
const fwdOf=(c,o)=>{o.x=2*(c.qx*c.qz+c.qw*c.qy);o.y=2*(c.qy*c.qz-c.qw*c.qx);o.z=1-2*(c.qx*c.qx+c.qy*c.qy);};
const _f={x:0,y:0,z:1};
export const makeShot=()=>({mode:0,px:0,py:5,pz:0,lx:0,ly:0,lz:0,fov:85,smooth:4});
export function shot(out=makeShot()){
  const b=RP.ball,mode=shotMode(),sg=b.pz>=0?1:-1;
  out.mode=mode;out.lx=b.px;out.ly=b.py;out.lz=b.pz;
  if(mode===0){
    const c=RP.who>=0&&RP.who<RP.n&&!(RP.cars[RP.who].flags&F_DEAD)?RP.cars[RP.who]:null;
    let fx,fz,ox,oy,oz;
    if(c){fwdOf(c,_f);fx=_f.x;fz=_f.z;ox=c.px;oy=c.py;oz=c.pz;}
    else{fx=RP.bdx;fz=RP.bdz;ox=b.px;oy=b.py;oz=b.pz;}
    const h=Math.hypot(fx,fz);if(h<1e-3){fx=0;fz=sg;}else{fx/=h;fz/=h;}
    const d=c?14:20;
    out.px=ox-fx*d;out.py=Math.max(3,oy+5.5);out.pz=oz-fz*d;out.fov=85;out.smooth=4;
  }else if(mode===1){
    const px=-RP.bdz*RP.side,pz=RP.bdx*RP.side;       /* quer zur Flugrichtung */
    out.px=b.px-RP.bdx*14+px*15;out.py=Math.max(5,b.py+8);out.pz=b.pz-RP.bdz*14+pz*15;out.fov=80;out.smooth=3;
  }else{
    out.px=0;out.py=GH*.45;out.pz=sg*(GZ1-4);out.fov=95;out.smooth=0;   /* fest im Tor, schaut zum Ball */
  }
  return out;
}
