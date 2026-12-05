/* Nexto: Aktionstabelle, Auswahl der Aktion und Übersetzung in c.input.
   Tabelle und Auswahl entsprechen rlbot-support/Nexto/agent.py (Necto/Nexto, CC BY-NC-SA 4.0, siehe LICENSE). */

/* Aktionstabelle (90 Zeilen), Spalten: [throttle, steer, pitch, yaw, roll, jump, boost, handbrake] – genau in der Reihenfolge des Originals.
   Rocket-League-Vorzeichen: pitch -1 = Nase runter (Vorwärts-Flip), +1 = Nase hoch; yaw/steer +1 = rechts; roll +1 = nach rechts rollen. */
export function makeLookup(){
  const a=[];
  /* Boden */
  for(const throttle of [-1,0,1])for(const steer of [-1,0,1])for(const boost of [0,1])for(const handbrake of [0,1]){
    if(boost===1&&throttle!==1)continue;
    a.push([throttle||boost,steer,0,steer,0,0,boost,handbrake]);
  }
  /* Luft */
  for(const pitch of [-1,0,1])for(const yaw of [-1,0,1])for(const roll of [-1,0,1])for(const jump of [0,1])for(const boost of [0,1]){
    if(jump===1&&yaw!==0)continue;            // beim Seitwärts-Flip reicht roll
    if(pitch===0&&roll===0&&jump===0)continue; // doppelt zum Boden
    const handbrake=jump===1&&(pitch!==0||yaw!==0||roll!==0)?1:0; // Powerslide für mögliche Wavedashes
    a.push([boost,yaw,pitch,yaw,roll,jump,boost,handbrake]);
  }
  return a;
}
export const LOOKUP=makeLookup();

/* Aktion wählen. beta wie im Original: 1 = bester Wert (argmax), 0 = zufällig gleichverteilt, -1 = schlechtester,
   dazwischen Stichprobe aus softmax(logits · log3((1+beta)/(1-beta))); beta = 0,5 ergibt die unveränderten Logits (Temperatur 1). rand() liefert [0,1). */
export function pickAction(logits,beta=1,rand=Math.random){
  const n=logits.length;
  if(beta>=1){let b=0;for(let i=1;i<n;i++)if(logits[i]>logits[b])b=i;return b;}
  if(beta<=-1){let b=0;for(let i=1;i<n;i++)if(logits[i]<logits[b])b=i;return b;}
  if(beta===0)return Math.min(n-1,Math.floor(rand()*n));
  const k=Math.log((beta+1)/(1-beta))/Math.log(3);
  let mx=-Infinity;
  for(let i=0;i<n;i++){const v=logits[i]*k;if(v>mx)mx=v;}
  let sum=0;const p=pickAction._p||(pickAction._p=new Float64Array(n));
  for(let i=0;i<n;i++){const e=Math.exp(logits[i]*k-mx);p[i]=e;sum+=e;}
  let r=rand()*sum;
  for(let i=0;i<n;i++){r-=p[i];if(r<=0)return i;}
  return n-1;
}

/* Aktion (8 Werte, Rocket-League-Vorzeichen) in c.input übersetzen.
   Rocket League rechnet linkshändig (x vorn, y rechts, z oben); unser Tausch RL y -> z, RL z -> y macht daraus unser rechtshändiges System, ohne etwas zu spiegeln:
   "rechts" bleibt rechts. Links/Rechts-Eingaben behalten also ihr Vorzeichen; nur das Nicken ist bei uns umgekehrt:
   · steer: am Boden die Lenkung, in der Luft das Gieren (yaw) – in der Tabelle sind beide gleich; nur die feste Anstoß-Folge setzt yaw allein.  +1 = rechts
   · roll: Air Roll läuft bei uns über input.roll.  +1 = nach rechts rollen
   · pitch: unser +1 = Nase runter (Vorwärts-Flip), RL -1 = Nase runter, also pitch_unser = -pitch_RL
   · slide = Handbremse (am Boden Powerslide; in der Luft unterdrückt es nur das Gieren, das bei Flips ohnehin 0 ist)
   · Sprung: jumpHeld = Taste gehalten; jumpPressed = steigende Flanke (edge, nur im Entscheidungs-Frame gesetzt), wird von step() verbraucht */
export function applyAction(c,act,edge){
  const inp=c.input;
  inp.throttle=act[0];
  inp.steer=c.onSurf?act[1]:act[3];
  inp.pitch=-act[2]||0;
  inp.roll=act[4];
  inp.boost=act[6]>0;
  inp.slide=act[7]>0;
  inp.jumpHeld=act[5]>0;
  if(edge)inp.jumpPressed=true;
}
