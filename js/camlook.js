/* Umsehen mit dem rechten Stick (reine Logik, ohne DOM/Three, testbar). Rein lokal: wirkt nur auf die Kamera, nie auf Physik oder c.input.
   Rocket League: rechter Stick dreht die Kamera horizontal um das Auto (voll nach hinten = Blick nach hinten), vertikal etwas hoch/runter;
   Tempo über "Camera Swivel Speed". Genaue RL-Werte dafür sind nicht bekannt: alles unten außer dem Swivel-Wert selbst ist Näherung. */
export const LOOK_PITCH_MAX=20*Math.PI/180;   // Näherung: max. Neigung hoch/runter
export const LOOK_RATE_PER_SWIVEL=1.5;        // Näherung: Nachführ-Rate (1/s) = swivel * 1,5 (Standard 4,7 -> ca. 7/s)
export const LOOK_ACTIVE=.05;                 // ab dieser Auslenkung (nach Totzone) gilt "schaut um" (Ball-Cam pausiert, Näherung nach RL-Verhalten)
const PI=Math.PI,TAU=PI*2;
export const wrapAngle=a=>{a=(a+PI)%TAU;if(a<0)a+=TAU;return a-PI;};
/* Ziel-Winkel aus Stick (x rechts, y runter, bereits mit Totzone). yaw: 0 = geradeaus, +rechts, ±PI = nach hinten; Betrag = Auslenkung (Näherung: Winkel der Stickrichtung * Länge).
   pitch: + = Kamera hebt sich (Stick hoch), nur im vorderen Halbkreis (Näherung). */
export function lookTarget(x,y,out={yaw:0,pitch:0}){
  const m=Math.min(1,Math.hypot(x,y));
  if(!(m>0)){out.yaw=0;out.pitch=0;return out;}
  const ang=Math.atan2(x,-y);
  out.yaw=ang*m;
  out.pitch=-y*LOOK_PITCH_MAX*Math.max(0,Math.cos(ang));
  return out;
}
export const lookRate=swivel=>Math.max(.5,(Number.isFinite(swivel)?swivel:4.7)*LOOK_RATE_PER_SWIVEL);
/* Ein Schritt: state {yaw,pitch} gleitet exponentiell zum Ziel (auch zurück zu 0 beim Loslassen), Yaw auf kürzestem Weg. */
export function lookStep(state,x,y,dt,swivel,tmp={yaw:0,pitch:0}){
  const t=lookTarget(x,y,tmp),k=1-Math.exp(-lookRate(swivel)*Math.max(0,dt));
  state.yaw=wrapAngle(state.yaw+wrapAngle(t.yaw-state.yaw)*k);
  state.pitch+=(t.pitch-state.pitch)*k;
  return state;
}
/* Kamera-Versatz anwenden: Punkt q (want oder look) um den Auto-Ursprung p drehen, um die Achse up (yaw), Neigung hebt/senkt über up. Verändert q. */
export function applyLook(q,p,up,state,V3tmp){
  const ox=q.x-p.x,oy=q.y-p.y,oz=q.z-p.z,c=Math.cos(state.yaw),s=-Math.sin(state.yaw); // Vorzeichen: Blick nach rechts = Kamera wandert auf die linke Autoseite (rechtshändiges Three: rechts = -x bei Blick +z)
  const d=ox*up.x+oy*up.y+oz*up.z;               // Anteil entlang up bleibt
  const hx=ox-d*up.x,hy=oy-d*up.y,hz=oz-d*up.z;  // waagerechter Anteil
  const kx=up.y*hz-up.z*hy,ky=up.z*hx-up.x*hz,kz=up.x*hy-up.y*hx; // up x h
  q.x=p.x+d*up.x+hx*c+kx*s;q.y=p.y+d*up.y+hy*c+ky*s;q.z=p.z+d*up.z+hz*c+kz*s;
  return q;
}
