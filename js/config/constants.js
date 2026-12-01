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
export const GW=RL.GOAL_HALF_WIDTH*UU,GH=RL.GOAL_HEIGHT*UU,GD=(RL.GOAL_BACK_Y-RL.ARENA_HALF_Y)*UU,R=2.6;
export const GOALZ=RL.GOAL_SCORE_Y*UU,GM=RL.GOAL_CUT_MARGIN*UU;
export const GZ0=B-RT-GM,GZ1=B+GD,GZC=(GZ0+GZ1)/2,GHZ=(GZ1-GZ0)/2;
/* Tor-Innenraum gerundet: GRR = Rundungsradius, GRL = Länge hinter der Torlinie, auf der die Rundung von 0 auf GRR wächst (Näherung, siehe rl.js) */
export const GRR=RL.GOAL_ROUND*UU,GRL=RL.GOAL_ROUND_LEN*UU;
/* Auto (Rohwerte in rl.js, hier in Spiel-Einheiten). c.pos = Auto-Ursprung (Schwerpunkt, RocketSim "car position"): in Ruhe CARH über der Fahrfläche.
   Octane-Hitbox CAR_HB: Mittelpunkt der Box = c.pos + vorwärts·offF + hoch·offU, L = Länge (vorwärts, lokal +z), W = Breite (lokal x), H = Höhe (lokal +y).
   Koordinaten: RL x (vorne) -> lokal +z, RL z (hoch) -> lokal +y, RL y -> lokal x. Geschwindigkeiten uu/s × UU, Beschleunigungen uu/s² × UU. */
export const CARH=RL.CAR_SPAWN_REST_Z*UU;
export const CAR_HB={L:RL.CAR_HB_SIZE[0]*UU,W:RL.CAR_HB_SIZE[1]*UU,H:RL.CAR_HB_SIZE[2]*UU,offF:RL.CAR_HB_OFFSET[0]*UU,offU:RL.CAR_HB_OFFSET[2]*UU};
/* Räder (lokal): f = vorwärts, s = seitlich (+ = links, lokal +x), r = Radius, y = Mittelpunkt lokal (Unterkante liegt CARH unter dem Ursprung) */
export const CAR_WHEELS=RL.CAR_WHEELS.map(([f,s,r])=>({f:f*UU,s:s*UU,r:r*UU,y:-CARH+r*UU}));
/* Größter Abstand eines Hitbox-Eckpunkts oder Rads vom Ursprung: weiter weg kann das Auto keine Fläche berühren (Vorprüfung bei Luft-Kollision) */
export const CAR_REACH=Math.max(
  Math.hypot(CAR_HB.offF+CAR_HB.L/2,CAR_HB.W/2,CAR_HB.offU+CAR_HB.H/2),
  ...CAR_WHEELS.map(w=>Math.hypot(w.f,w.s,w.y)+w.r));
/* Rad-Strahlen (lokal): Anbindung f/s/y (y = über dem Ursprung), len = Strahllänge nach unten */
export const CAR_RAYS=RL.CAR_WHEEL_RAYS.map(([f,s,l])=>({f:f*UU,s:s*UU,y:RL.CAR_WHEEL_HARDPOINT_Z*UU,len:l*UU}));
/* Größte Entfernung (Ursprung über der Fläche), bis zu der ein Radstrahl die Fläche noch treffen kann (Anbindung + Strahllänge, grob nach oben abgeschätzt) */
export const CAR_RAY_REACH=Math.max(...CAR_RAYS.map(r=>Math.hypot(r.f,r.s,r.y)+r.len));
export const MAXSPD=RL.DRIVE_CURVE[RL.DRIVE_CURVE.length-1][0]*UU;        // Höchsttempo ohne Boost (1410 uu/s)
export const BOOSTSPD=RL.CAR_MAX_SPEED*UU,SUPER=RL.SUPERSONIC_START*UU;   // Höchsttempo (2300 uu/s), Supersonic ab 2200 uu/s
export const GRAV=RL.CAR_GRAVITY*UU,DT=1/120;
/* Ball (Rohwerte in rl.js, hier in Spiel-Einheiten): R = Kollisionsradius gegen Autos (91,25 uu), BALL_RA = gegen die Arena (93,15 uu = Ruhehöhe,
   so liegt ein ruhender Ball mit dem Mittelpunkt 93,15 uu über dem Boden). Geschwindigkeiten uu/s × UU, Beschleunigungen uu/s² × UU. */
export const BALL_RA=RL.BALL_REST_Z*UU,BGRAV=-RL.GRAVITY_Z*UU,BALL_MAX=RL.BALL_MAX_SPEED*UU,BALL_REST_SPD=RL.BALL_REST_SPEED*UU;
