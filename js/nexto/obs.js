/* Nexto: Beobachtung aufbauen (Nachbau von NextoObsBuilder in rlbot-support/Nexto/nexto_obs.py, Necto/Nexto, CC BY-NC-SA 4.0).
   Eingabe ist unser Spielzustand, umgerechnet in Rocket-League-Einheiten und -Achsen:
     Einheiten: Spiel-Einheiten / UU = uu; Achsen: RL x = unser x, RL y = unser z (Feldlänge, Blau verteidigt -y), RL z = unser y (hoch).
     RL ist linkshändig, unser System rechtshändig; der Tausch y<->z rechnet beides ineinander um, ohne etwas zu spiegeln ("rechts" bleibt rechts). Ort, Tempo und Richtungen
     werden einfach getauscht. Die Winkelgeschwindigkeit ist ein Drehvektor (Kreuzprodukt-Formel in beiden Systemen gleich), der Tausch kehrt ihn um: ω_RL = -(ω.x, ω.z, ω.y).
   Aufbau (n Einträge à 24 Zahlen, "kv"): erst das eigene Auto, dann Mitspieler, dann Gegner, dann der Ball, dann die 34 Boost-Pads;
   dazu die Anfrage "q" (32 Zahlen: eigene Zeile absolut + vorherige Aktion).
   Spalten: 0 ich, 1 Mitspieler, 2 Gegner, 3 Ball, 4 Pad | 5-7 Ort | 8-10 Tempo | 11-13 vorn | 14-16 oben | 17-19 Drehtempo | 20 Boost | 21 zerstört/Pad aktiv | 22 am Boden | 23 hat Flip.
   Orange wird gespiegelt (x,y -> -x,-y bei Ort, Tempo, Richtungen, Drehtempo), dann normiert (Ort/Tempo / 2300, Drehtempo / 5,5), dann alles relativ zum eigenen Auto
   (Ort minus eigener Ort, x/y-Anteile um den Gierwinkel des eigenen Autos gedreht). */
import {UU} from '../config/constants.js';
import {DOUBLEJUMP_MAX_DELAY} from '../config/rl.js';

/* Die 34 Pads in der Reihenfolge von RLGym/RLBot (x, y, z in uu) */
export const BOOST_LOCATIONS=[
  [0,-4240,70],[-1792,-4184,70],[1792,-4184,70],[-3072,-4096,73],[3072,-4096,73],[-940,-3308,70],[940,-3308,70],[0,-2816,70],
  [-3584,-2484,70],[3584,-2484,70],[-1788,-2300,70],[1788,-2300,70],[-2048,-1036,70],[0,-1024,70],[2048,-1036,70],[-3584,0,73],
  [-1024,0,70],[1024,0,70],[3584,0,73],[-2048,1036,70],[0,1024,70],[2048,1036,70],[-1788,2300,70],[1788,2300,70],
  [-3584,2484,70],[3584,2484,70],[0,2816,70],[-940,3310,70],[940,3308,70],[-3072,4096,73],[3072,4096,73],[-1792,4184,70],
  [1792,4184,70],[0,4240,70]];
export const NPADS=34,KVW=24,QW=32;
const POS_N=1/2300,ANG_N=1/5.5;

/* Zuordnung RLGym-Pad-Nr. -> Index in unserer pads-Liste (nach Lage, nächstes Pad); wird neu gebaut, wenn sich pads ändert */
let padKey=null,padMap=null;
export function padIndexMap(pads){
  const key=pads.length+':'+(pads[0]?pads[0].x:0);
  if(padMap&&padKey===key)return padMap;
  padKey=key;padMap=new Int16Array(NPADS).fill(-1);
  for(let k=0;k<NPADS;k++){
    const bx=BOOST_LOCATIONS[k][0]*UU,bz=BOOST_LOCATIONS[k][1]*UU;let best=-1,bd=Infinity;
    for(let i=0;i<pads.length;i++){const d=Math.hypot(pads[i].x-bx,pads[i].z-bz);if(d<bd){bd=d;best=i;}}
    if(bd<150*UU)padMap[k]=best; // nur wenn wirklich in der Nähe (Pad-Abstand mind. 700 uu)
  }
  return padMap;
}

/* Hat das Auto noch einen Flip? Am Boden ja; in der Luft solange canFlip und das Doppelsprung-Fenster nicht abgelaufen ist */
export function hasFlip(c){return c.onSurf||(c.canFlip&&c.airT<DOUBLEJUMP_MAX_DELAY)?1:0;}

/* Arbeitspuffer: wiederverwendet. kv hat Platz für cap Einträge */
export function makeObsBuffer(maxEntities=48){
  return {q:new Float32Array(QW),kv:new Float32Array(maxEntities*KVW),n:0,cap:maxEntities};
}

/* Eine Zeile (Auto) in RL-Einheiten schreiben: Orange spiegeln (s=-1), normieren. Rückgabe in kv ab o */
function carRow(kv,o,c,sgn,flags){
  const x=c.q.x,y=c.q.y,z=c.q.z,w=c.q.w;
  /* vorn = Auto-lokal +z, oben = lokal +y, in Welt; danach unsere (x,y,z) -> RL (x,z,y) */
  const fx=2*(x*z+w*y),fy=2*(y*z-w*x),fz=1-2*(x*x+y*y);
  const ux=2*(x*y-w*z),uy=1-2*(x*x+z*z),uz=2*(y*z+w*x);
  kv[o]=flags[0];kv[o+1]=flags[1];kv[o+2]=flags[2];kv[o+3]=0;kv[o+4]=0;
  kv[o+5]=sgn*c.pos.x/UU*POS_N;kv[o+6]=sgn*c.pos.z/UU*POS_N;kv[o+7]=c.pos.y/UU*POS_N;
  kv[o+8]=sgn*c.vel.x/UU*POS_N;kv[o+9]=sgn*c.vel.z/UU*POS_N;kv[o+10]=c.vel.y/UU*POS_N;
  kv[o+11]=sgn*fx;kv[o+12]=sgn*fz;kv[o+13]=fy;
  kv[o+14]=sgn*ux;kv[o+15]=sgn*uz;kv[o+16]=uy;
  /* ω_RL = -(ωx, ωz, ωy) */
  kv[o+17]=sgn*-c.ang.x*ANG_N;kv[o+18]=sgn*-c.ang.z*ANG_N;kv[o+19]=-c.ang.y*ANG_N;
  kv[o+20]=Math.max(0,Math.min(100,c.boost))/100;
  kv[o+21]=c.dead>0?1:0;kv[o+22]=c.onSurf?1:0;kv[o+23]=hasFlip(c);
}

/* Beobachtung für Auto me bauen. cars = alle Autos, ball = Ball, pads = Pad-Liste (pad.t > 0: gerade genommen), prev = vorherige Aktion (8 Werte, RL-Vorzeichen).
   Ergebnis in buf: buf.q (32), buf.kv (n x 24), buf.n. Gibt buf zurück. */
export function buildObs(buf,me,cars,ball,pads,prev){
  const sgn=me.team===1?-1:1;
  let n=0;
  if(cars.length+1+NPADS>buf.cap){buf.cap=cars.length+1+NPADS+8;buf.kv=new Float32Array(buf.cap*KVW);}
  const kv=buf.kv;
  /* Reihenfolge wie bot.py: ich, Mitspieler, Gegner. Die eigene Zeile zählt wie im Original auch als "Mitspieler" (Spalte 1). */
  carRow(kv,0,me,sgn,[1,1,0]);n=1;
  for(const c of cars)if(c!==me&&c.team===me.team)carRow(kv,(n++)*KVW,c,sgn,[0,1,0]);
  for(const c of cars)if(c.team!==me.team)carRow(kv,(n++)*KVW,c,sgn,[0,0,1]);
  /* Ball */
  let o=(n++)*KVW;
  kv.fill(0,o,o+KVW);kv[o+3]=1;
  kv[o+5]=sgn*ball.pos.x/UU*POS_N;kv[o+6]=sgn*ball.pos.z/UU*POS_N;kv[o+7]=ball.pos.y/UU*POS_N;
  kv[o+8]=sgn*ball.vel.x/UU*POS_N;kv[o+9]=sgn*ball.vel.z/UU*POS_N;kv[o+10]=ball.vel.y/UU*POS_N;
  kv[o+17]=sgn*-ball.angVel.x*ANG_N;kv[o+18]=sgn*-ball.angVel.z*ANG_N;kv[o+19]=-ball.angVel.y*ANG_N;
  /* Pads: Zeile 20 = Boost-Menge (klein 0,12, groß 1), Spalte 21 = Pad aktiv (1) / gerade genommen (0) */
  const pm=padIndexMap(pads);
  for(let k=0;k<NPADS;k++){
    o=(n++)*KVW;kv.fill(0,o,o+KVW);
    const L=BOOST_LOCATIONS[k];
    kv[o+4]=1;kv[o+5]=sgn*L[0]*POS_N;kv[o+6]=sgn*L[1]*POS_N;kv[o+7]=L[2]*POS_N;
    kv[o+20]=0.12+0.88*(L[2]>72?1:0);
    const p=pm[k]>=0?pads[pm[k]]:null;kv[o+21]=!p||p.t<=0?1:0;
  }
  /* Anfrage q = eigene Zeile (absolut, vor dem Relativ-Machen) + vorherige Aktion */
  const q=buf.q;
  for(let i=0;i<24;i++)q[i]=kv[i];
  for(let i=0;i<8;i++)q[24+i]=prev[i];
  /* Relativ zum eigenen Auto: Ort minus eigener Ort, x/y-Paare um theta = atan2(vorn.x, vorn.y) gedreht */
  const th=Math.atan2(q[11],q[12]),ct=Math.cos(th),st=Math.sin(th);
  const px=q[5],py=q[6],pz=q[7];
  for(let r=0;r<n;r++){
    const b=r*KVW;
    kv[b+5]-=px;kv[b+6]-=py;kv[b+7]-=pz;
    for(let a=5;a<=17;a+=3){
      const xs=kv[b+a],ys=kv[b+a+1];
      kv[b+a]=ct*xs-st*ys;kv[b+a+1]=st*xs+ct*ys;
    }
  }
  buf.n=n;
  return buf;
}
