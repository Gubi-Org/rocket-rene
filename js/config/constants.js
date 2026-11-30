import {H as HND} from './handling.js';
import * as RL from './rl.js';
/* Maßstab: 1 uu (Rocket-League-Einheit) = UU Spiel-Einheiten. Ballradius 91,25 uu = 2,6 Einheiten (1 Einheit ≈ 35,1 uu ≈ 35 cm).
   Koordinaten: RL x -> x, RL y (Feldlänge) -> z, RL z (hoch) -> y. Blau verteidigt -z. */
export const UU=2.6/RL.BALL_RADIUS;
/* Arena: A/B = halbe Breite/Länge, H = Höhe, RT = Rampe Boden->Wand und Wand->Decke, RC = Rundung der Kanten zwischen Wand und 45°-Schräge,
   DIAG = Eckebene (x+z = DIAG, schneidet die Achsen unter 45°). OX/OZ/OD = um RC verkleinertes Achteck (siehe sdf.js) */
export const A=RL.ARENA_HALF_X*UU,B=RL.ARENA_HALF_Y*UU,H=RL.ARENA_HEIGHT*UU,RT=RL.RAMP_HEIGHT*UU,RC=RL.CORNER_ROUND*UU;
export const DIAG=(RL.ARENA_HALF_X+RL.ARENA_HALF_Y-RL.CORNER_CATHETUS)*UU;
export const OX=A-RC,OZ=B-RC,OD=DIAG-RC*Math.SQRT2;
/* Tore: GW = halbe Breite, GH = Höhe, GD = Tiefe hinter der Torlinie, GOALZ = Ball-Mittelpunkt hinter dieser Linie zählt als Tor */
export const GW=RL.GOAL_HALF_WIDTH*UU,GH=RL.GOAL_HEIGHT*UU,GD=(RL.GOAL_BACK_Y-RL.ARENA_HALF_Y)*UU,R=2.6,CARH=.75;
export const GOALZ=RL.GOAL_SCORE_Y*UU,GM=RL.GOAL_CUT_MARGIN*UU;
export const GZ0=B-RT-GM,GZ1=B+GD,GZC=(GZ0+GZ1)/2,GHZ=(GZ1-GZ0)/2;
export const HX=1.2,HY=.62,HZ=2.15,MAXSPD=HND.MAXSPD,BOOSTSPD=56,SUPER=HND.SUPER,GRAV=32,FLIP=.6,DT=1/120;
/* Ball (Rohwerte in rl.js, hier in Spiel-Einheiten): R = Kollisionsradius gegen Autos (91,25 uu), BALL_RA = gegen die Arena (93,15 uu = Ruhehöhe,
   so liegt ein ruhender Ball mit dem Mittelpunkt 93,15 uu über dem Boden). Geschwindigkeiten uu/s × UU, Beschleunigungen uu/s² × UU. */
export const BALL_RA=RL.BALL_REST_Z*UU,BGRAV=-RL.GRAVITY_Z*UU,BALL_MAX=RL.BALL_MAX_SPEED*UU,BALL_REST_SPD=RL.BALL_REST_SPEED*UU;
