/* Gemeinsame Hilfsvektoren (wie im Original: ein Satz für alle Rechenschritte) */
import * as THREE from '../vendor/three/three.module.js';
import {V} from './util.js';
export const tq=new THREE.Quaternion(),tq2=new THREE.Quaternion(),tv=V(),tv2=V(),tv3=V(),tA=V(),tB=V(),tC=V(),tD=V(),tN=V();
export const fwd=(c,out)=>out.set(0,0,1).applyQuaternion(c.q);
export const upOf=(c,out)=>out.set(0,1,0).applyQuaternion(c.q);
