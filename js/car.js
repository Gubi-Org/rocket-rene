import * as THREE from '../vendor/three/three.module.js';
import {V} from './util.js';
import {neuerEmote} from './emotes.js';

/* Auto-Zustand (ohne Grafik; das Modell kommt aus carmodel.js und wird in c.model gesetzt; driver = Fahrer-id aus config/drivers.js) */
export function makeState(team,model,driver){return{team,model,driver,pos:V(),vel:V(),q:new THREE.Quaternion(),vq:new THREE.Quaternion(),n:V(0,1,0),jumpN:V(0,1,0),ang:V(),onSurf:true,stickCd:0,boost:33,jumpHold:0,airT:0,canFlip:false,flipT:0,flipAxis:V(),flipQ:new THREE.Quaternion(),noGrav:0,hitCd:0,fs:0,spin:0,squash:0,emote:neuerEmote(),dead:0,deathPos:V(),boosting:false,smokeT:0,
  input:{throttle:0,steer:0,pitch:0,roll:0,boost:false,slide:false,jumpHeld:false,jumpPressed:false},
  ai:{t:0,tgt:V(),boost:false,js:0,jt:0,stuck:0,rev:0,dodgeOk:true},touches:0,goals:0,demos:0};}
export const rene=makeState(0,null,'rene');
export const julius=makeState(1,null,'julius');
export const cars=[rene,julius];
