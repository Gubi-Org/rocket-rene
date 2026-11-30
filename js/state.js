/* Gemeinsamer veränderlicher Spielzustand (Module können exportierte let-Variablen nicht von außen setzen) */
import {CAM} from './config/camera.js';
export const G={state:'menu',prevState:'play',diff:'normal',matchLen:180,timeLeft:180,overtime:false,score:[0,0],goalT:0,cdT:0,lastCd:4,timeScale:1,kickoff:false,ballActive:true,ballCam:CAM.ballCam,shakeA:0,bnT:0,countT:0,camSnap:true,hintT:0,chatCd:0,menuT:0,gIdx:0,unlockedBefore:[],respawns:[0,0],lastBy:[null,null],roleT:0,slots:null,localPid:'local',cfg:null,inMenuCars:true};
