import {UU} from './config/constants.js';
import {PAD_BIG,PAD_SMALL,PADS_BIG,PADS_SMALL} from './config/rl.js';

/* ---------- Boost-Pads (Daten; die Meshes baut world.js über orbFactory) ----------
   Positionen, Boost-Menge, Pause und Aufnahme-Zylinder aus rl.js (RocketSim RLConst): x, z in Spiel-Einheiten, y = Pad-Höhe, r = Aufnahme-Radius */
export const pads=[];
export function initPadData(orbFactory){
  pads.length=0;
  for(const [list,big] of [[PADS_BIG,true],[PADS_SMALL,false]]){
    const t=big?PAD_BIG:PAD_SMALL;
    for(const [px,py] of list){
      const x=px*UU,z=py*UU;
      const orb=orbFactory?orbFactory(x,z,big,t.radius*UU):null;
      pads.push({x,z,y:t.z*UU,big,r:t.radius*UU,amount:t.amount,cooldown:t.cooldown,t:0,orb});}
  }
}
