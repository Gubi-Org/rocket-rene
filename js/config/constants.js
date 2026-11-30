import {H as HND} from './handling.js';
/* Arena: abgerundete Box. A/B = halbe Breite/Länge, RC = Eckenradius, RT = Rampenradius Boden->Wand */
export const A=60,B=82,H=34,RC=24,RT=8,GW=14,GH=10,GD=11,R=2.6,CARH=.75;
export const GZ0=B-RT-1.5,GZ1=B+GD,GZC=(GZ0+GZ1)/2,GHZ=(GZ1-GZ0)/2;
export const HX=1.2,HY=.62,HZ=2.15,MAXSPD=HND.MAXSPD,BOOSTSPD=56,SUPER=HND.SUPER,GRAV=32,BGRAV=24,FLIP=.6,DT=1/120;
