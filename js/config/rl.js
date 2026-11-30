/* Rocket-League-Rohwerte in uu (Unreal Units, 1 uu ≈ 1 cm). Nur Zahlen aus öffentlichen Quellen, nichts aus Spieldateien.
   Quellen:
   · RocketSim RLConst.h und Quelltexte, MIT-Lizenz (github.com/ZealanL/RocketSim) – "RS"
   · RLBot-Wiki "Useful game values" (wiki.rlbot.org) – "RLB"
   · rlgym Cheatsheet "game_values" (rlgym.org) – "RLG"
   Koordinaten wie in RS/RLBot: x = Breite, y = Feldlänge, z = Höhe. Im Spiel: RL x -> x, RL y -> z, RL z -> y.
   Blau steht bei negativem y (bei uns -z) und greift nach +y an.
   constants.js rechnet alles mit UU in Spiel-Einheiten um. */

/* ---------- Ball (RS RLConst.h, Ball.cpp, Arena.cpp, btManifoldResult.cpp) ---------- */
export const BALL_RADIUS=91.25;            // RS BALL_COLLISION_RADIUS_SOCCAR; RLB (Kollision mit Autos und Sicht)
export const BALL_REST_Z=93.15;            // RS BALL_REST_Z: Mittelpunkt eines ruhenden Balls über dem Boden (Mesh-Margin); wir nehmen es als Kollisionsradius gegen die Arena
export const BALL_MASS=30;                 // RS BALL_MASS_BT (= 180/6); RLG BALL_MASS
export const CAR_MASS=180;                 // RS CAR_MASS_BT
export const GRAVITY_Z=-650;               // uu/s², RS GRAVITY_Z; RLG
export const BALL_DRAG=0.03;               // RS BALL_DRAG: Bullet setDamping(0.03, 0) -> v *= (1-0.03)^dt, Winkeldämpfung 0 (kein Magnus-Effekt)
export const BALL_FRICTION=0.35;           // RS BALL_FRICTION; Combine mit statischer Arena = min(a,b) (btManifoldResult)
export const BALL_RESTITUTION=0.6;         // RS BALL_RESTITUTION; Combine mit Arena = max(a,b)
export const ARENA_FRICTION=0.6;           // RS ARENA_COLLISION_BASE_FRICTION
export const ARENA_RESTITUTION=0.3;        // RS ARENA_COLLISION_BASE_RESTITUTION
export const BALL_MAX_SPEED=6000;          // uu/s, RS BALL_MAX_SPEED
export const BALL_MAX_ANG_SPEED=6;         // rad/s, RS BALL_MAX_ANG_SPEED
export const BALL_REST_SPEED=10;           // uu/s: Aufprall langsamer als das prallt nicht ab (Bullet m_restitutionVelocityThreshold 0,2 BT × 50 uu); verhindert Zittern in Ruhe
export const CARBALL_FRICTION=2.0;         // RS CARBALL_COLLISION_FRICTION (Ball.cpp _OnHit überschreibt)
export const CARBALL_RESTITUTION=0.0;      // RS CARBALL_COLLISION_RESTITUTION
/* Extra-Impuls bei Auto-Ball-Kontakt (RS Ball.cpp _OnHit): dv = hitDir * relSpeed * Kurve(relSpeed), höchstens alle 2 Ticks pro Auto */
export const BALL_HIT_Z_SCALE=0.35;        // RS BALL_CAR_EXTRA_IMPULSE_Z_SCALE (Höhen-Anteil der Richtung)
export const BALL_HIT_FWD_SCALE=0.65;      // RS BALL_CAR_EXTRA_IMPULSE_FORWARD_SCALE (Vorwärts-Anteil)
export const BALL_HIT_MAX_REL_SPEED=4600;  // RS BALL_CAR_EXTRA_IMPULSE_MAXDELTAVEL_UU
export const BALL_HIT_CURVE=[[0,0.65],[500,0.65],[2300,0.55],[4600,0.30]]; // RS BALL_CAR_EXTRA_IMPULSE_FACTOR_CURVE: [Relativtempo uu/s, Faktor], linear
export const BALL_HIT_MIN_TICKS=2;         // RS: neuer Impuls erst bei tick > letzterTick + 1 (bei 120 Ticks/s)

/* ---------- Auto (Platz für Teil C) ---------- */
export const CAR_SPAWN_REST_Z=17;          // RS CAR_SPAWN_REST_Z (Auto steht am Boden)
export const CAR_RESPAWN_Z=36;             // RS CAR_RESPAWN_Z
export const BOOST_SPAWN=100/3;            // RS BOOST_SPAWN_AMOUNT (33,33)
export const DEMO_RESPAWN_TIME=3.0;        // RS DEMO_RESPAWN_TIME (s)

/* ---------- Arena (Soccar) ---------- */
export const ARENA_HALF_X=4096;            // Seitenwände, RS ARENA_EXTENT_X; RLG SIDE_WALL_X
export const ARENA_HALF_Y=5120;            // Rückwände/Torlinie, RS ARENA_EXTENT_Y; RLG BACK_WALL_Y
export const ARENA_HEIGHT=2048;            // Decke, RS ARENA_HEIGHT (ältere Quellen: 2044)
export const RAMP_HEIGHT=256;              // Rampe Boden->Wand und Wand->Decke, RLG RAMP_HEIGHT; RLB "ca. 256, nicht kreisförmig"
export const CORNER_CATHETUS=1152;         // Eckschräge (45°), Katheten, RLG CORNER_CATHETUS_LENGTH; RLB (Schräge 1629,174 lang)
/* Die Eckebene schneidet die Achsen bei x+y = HALF_X + HALF_Y - CATHETUS = 8064 (RLB); Wandlängen 7936 / 5888 passen dazu */

/* ---------- Tore ---------- */
export const GOAL_HALF_WIDTH=892.755;      // Mitte bis Pfosten, RLG GOAL_CENTER_TO_POST; RLB
export const GOAL_HEIGHT=642.775;          // RLG GOAL_HEIGHT; RLB
export const GOAL_BACK_Y=6000;             // hinterste Netzwand, RLG BACK_NET_Y; RLB (Tiefe 880)
export const GOAL_SCORE_Y=5124.25;         // Tor zählt, wenn der Ball-Mittelpunkt weiter ist, RS SOCCAR_GOAL_SCORE_BASE_THRESHOLD_Y

/* ---------- Eigene Näherungen (die echten Kollisionsformen sind nicht öffentlich) ---------- */
export const CORNER_ROUND=300;             // Rundung der Kanten zwischen Seitenwand / 45°-Schräge / Rückwand (gewählt 200–400, muss >= RAMP_HEIGHT sein)
export const GOAL_CUT_MARGIN=50;           // Tor-Aussparung beginnt so viel vor dem Rampenbeginn der Rückwand

/* ---------- Boost-Pads (RS RLConst) ---------- */
export const PAD_BIG={amount:100,cooldown:10,radius:208,z:73};   // BOOST_AMOUNT_BIG, COOLDOWN_BIG, CYL_RAD_BIG, LOCS_BIG z
export const PAD_SMALL={amount:12,cooldown:4,radius:144,z:70};   // BOOST_AMOUNT_SMALL, COOLDOWN_SMALL, CYL_RAD_SMALL, LOCS_SMALL z
export const PAD_CYL_HEIGHT=95;            // CYL_HEIGHT: Aufnahme, wenn |Auto-z - Pad-z| < 95 (RS BoostPad _CheckCollide; RLB nennt 165/168)
/* [x, y] in uu (RLConst LOCS_BIG_SOCCAR / LOCS_SMALL_SOCCAR) */
export const PADS_BIG=[[-3584,0],[3584,0],[-3072,4096],[3072,4096],[-3072,-4096],[3072,-4096]];
export const PADS_SMALL=[
  [0,-4240],[-1792,-4184],[1792,-4184],[-940,-3308],[940,-3308],[0,-2816],[-3584,-2484],[3584,-2484],
  [-1788,-2300],[1788,-2300],[-2048,-1036],[0,-1024],[2048,-1036],[-1024,0],[1024,0],
  [-2048,1036],[0,1024],[2048,1036],[-1788,2300],[1788,2300],[-3584,2484],[3584,2484],
  [0,2816],[-940,3308],[940,3308],[-1792,4184],[1792,4184],[0,4240]];

/* ---------- Anstoß und Respawn (RS CAR_SPAWN_LOCATIONS_SOCCAR, CAR_RESPAWN_LOCATIONS_SOCCAR) ---------- */
/* Blau, [x, y, Yaw in Grad]; Yaw 0 = nach +x, 90 = nach +y (Richtung Gegner). Orange: Punktspiegelung (x,y)->(-x,-y), Yaw + 180 (RS ResetToRandomKickoff) */
export const KICKOFF_BLUE=[[-2048,-2560,45],[2048,-2560,135],[-256,-3840,90],[256,-3840,90],[0,-4608,90]];
/* Respawn nach Demo (Blau, Yaw 90); Orange gespiegelt */
export const RESPAWN_BLUE=[[-2304,-4608,90],[-2688,-4608,90],[2304,-4608,90],[2688,-4608,90]];
