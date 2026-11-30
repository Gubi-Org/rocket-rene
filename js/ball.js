import * as THREE from '../vendor/three/three.module.js';
import {V} from './util.js';
import {BALL_RA} from './config/constants.js';

/* Ball-Zustand (das Mesh wird in world.js gesetzt). angVel = Winkelgeschwindigkeit (rad/s, Weltachsen), q = daraus in updateBall
   integrierte Drehlage (nur für die Grafik; die Physik braucht sie nicht). Ruhehöhe BALL_RA = 93,15 uu */
export const ball={pos:V(0,BALL_RA,0),vel:V(),angVel:V(),q:new THREE.Quaternion(),mesh:null};
