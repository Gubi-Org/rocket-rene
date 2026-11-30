import {A,B} from './config/constants.js';

/* ---------- Boost-Pads (Daten; die Meshes baut world.js über orbFactory) ---------- */
export const pads=[];
export function initPadData(orbFactory){
  const big=[[A-10,0],[-(A-10),0],[A-16,B-18],[-(A-16),B-18],[A-16,-(B-18)],[-(A-16),-(B-18)]];
  const small=[[0,-(B-18)],[0,B-18],[0,-34],[0,34],[-20,-52],[20,-52],[-20,52],[20,52],[-34,-20],[34,-20],[-34,20],[34,20],[-17,0],[17,0],[-38,-60],[38,-60],[-38,60],[38,60]];
  for(const [x,z,isBig] of [...big.map(p=>[...p,true]),...small.map(p=>[...p,false])]){
    const orb=orbFactory?orbFactory(x,z,isBig):null;
    pads.push({x,z,big:isBig,t:0,orb});}
}
