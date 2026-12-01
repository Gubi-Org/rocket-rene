/* ---------- Fahrer-Animationen (Emotes) ----------
   Pro Auto gibt es einen Emote-Zustand c.emote={name,t,k}:
   name = Animation, t = Restzeit in Sekunden, k = weiches Ein-/Ausblenden (0..1).
   Jede Animation füllt nur die Zielpose; ein- und ausgeblendet wird in updEmote.
   Armwerte: [Drehung nach vorn (x), Drehung zur Seite (z)], Arm 0 = links, Arm 1 = rechts.
   Grundpose: beide Arme nach vorn am Lenkrad. */
const GRUND=-1.15;
export const PHONE_REST=-1.8; /* Handy-Neigung relativ zum Arm in Ruhe (Raúl, siehe carmodel.js) */
const pose=()=>({arm:[[GRUND,0],[GRUND,0]],hx:0,hy:0,hz:0,hdy:0});

export const EMOTES={
  /* das bisherige Arme-Zucken, unverändert */
  schulterzucken:(t,o)=>{const w=Math.sin(t*14)*.18;o.arm[0]=[-.3,-(1.3+w)];o.arm[1]=[-.3,1.3+w];o.hz=Math.sin(t*7)*.12;o.hdy=-.12;},
  /* beide Arme hoch, leicht wackelnd */
  'arme-hoch':(t,o)=>{const w=Math.sin(t*16)*.15;o.arm[0]=[-.15,-(2.75+w)];o.arm[1]=[-.15,2.75-w];o.hx=-.3;o.hdy=.04;},
  /* rechte Hand an die Stirn, Kopf sinkt */
  facepalm:(t,o)=>{o.arm[1]=[-2.4,-.6];o.hx=.4;o.hdy=-.08;o.hy=Math.sin(t*6)*.06;},
  /* Kopf schüttelt hin und her, Arme leicht seitlich */
  kopfschuetteln:(t,o)=>{o.hy=Math.sin(t*11)*.55;o.arm[0]=[-.9,-.25];o.arm[1]=[-.9,.25];},
  /* rechter Arm hoch und winkt */
  winken:(t,o)=>{o.arm[1]=[-.2,2.3+Math.sin(t*13)*.35];o.hz=.12;},
  /* Arme wechselnd hoch, Kopf wippt */
  tanzen:(t,o)=>{for(let i=0;i<2;i++){const s=i?1:-1;o.arm[i]=[-.3,s*(1.9+Math.sin(t*9+i*Math.PI)*.8)];}o.hz=Math.sin(t*9)*.15;o.hdy=Math.abs(Math.sin(t*9))*.08;}
};
export const EMOTE_NAMEN=Object.keys(EMOTES);

export const neuerEmote=()=>({name:null,t:0,k:0});
/* Animation auf einem Auto starten (unbekannter Name oder leer: nichts passiert) */
export const isEmote=name=>typeof name==='string'&&Object.hasOwn(EMOTES,name)&&typeof EMOTES[name]==='function';
export function playEmote(c,name,dauer=2){if(!isEmote(name)||!c.emote)return;c.emote.name=name;c.emote.t=dauer;}

/* Pro Frame: Zustand weiterschalten und die Pose auf Arme und Kopf der Figur anwenden */
const o=pose();
export function updEmote(c,per,dt,clock){
  const e=c.emote;e.t-=dt;e.k+=((e.t>0?1:0)-e.k)*Math.min(1,dt*10);
  if((e.t<=0&&e.k<.01)||(e.name&&!isEmote(e.name))){e.k=0;e.name=null;}
  const k=e.name?e.k:0;
  o.arm[0][0]=o.arm[1][0]=GRUND;o.arm[0][1]=o.arm[1][1]=0;o.hx=o.hy=o.hz=o.hdy=0;
  if(k>0&&isEmote(e.name))EMOTES[e.name](clock,o);
  per.arms.forEach((a,i)=>{a.rotation.x=GRUND+(o.arm[i][0]-GRUND)*k;a.rotation.z=o.arm[i][1]*k;});
  /* Handy (nur Raúl): in Ruhe zeigt der Bildschirm zum Fahrer; je höher der rechte Arm, desto mehr dreht es sich
     in Armrichtung und zeigt die Rückseite (Kamera-Block) nach hinten, also beim Jubel "Handy hochhalten" */
  if(per.phone){const up=Math.max(0,Math.min(1,per.arms[1].rotation.z/1.5));per.phone.rotation.x=PHONE_REST*(1-up);per.phone.rotation.y=Math.PI*(1-up);}
  per.headG.rotation.y=per.lookY+o.hy*k;per.headG.rotation.z=o.hz*k;per.headG.rotation.x=o.hx*k;per.headG.position.y=1.48+o.hdy*k;
}
