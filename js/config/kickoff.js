import {UU} from './constants.js';
import {KICKOFF_BLUE,RESPAWN_BLUE} from './rl.js';

/* Anstoß- und Respawn-Plätze in Spiel-Einheiten. RL (x, y, Yaw) -> Spiel (x, z, yaw): z = RL y, und yaw ist die Drehung um die Hochachse
   so, wie physics.place() sie erwartet (0 = Blick nach +z). RL-Yaw 90° (nach +y) -> 0, RL-Yaw 45° -> 45° usw. */
const spot=(x,y,yawDeg)=>({x:x*UU,z:y*UU,yaw:Math.PI/2-yawDeg*Math.PI/180});
/* Orange = Punktspiegelung: (x,z) -> (-x,-z), Blickrichtung um 180° gedreht (RocketSim ResetToRandomKickoff) */
const mirror=s=>({x:-s.x,z:-s.z,yaw:s.yaw+Math.PI});
export const KICK_BLUE=KICKOFF_BLUE.map(k=>spot(...k));
export const RESPAWN_SPOTS_BLUE=RESPAWN_BLUE.map(k=>spot(...k));
export const RESPAWN_SPOTS_ORANGE=RESPAWN_SPOTS_BLUE.map(mirror);

/* Anstoß-Plätze für proTeam Spieler je Team (1–3, bis 5 möglich): wie in RocketSim werden die 5 Plätze einmal zufällig gemischt
   und die ersten proTeam genommen; Spieler i beider Teams bekommt Platz i, Orange steht punktgespiegelt zu Blau.
   Rückgabe {blue:[{x,z,yaw}…], orange:[…]} (gleiche Reihenfolge: orange[i] ist das Spiegelbild von blue[i]). rand = Zufallsfunktion (Test: fest). */
export function kickoffSpots(proTeam,rand=Math.random){
  const n=Math.max(1,Math.min(KICK_BLUE.length,proTeam|0));
  const a=KICK_BLUE.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  const blue=a.slice(0,n);
  return {blue,orange:blue.map(mirror)};
}
