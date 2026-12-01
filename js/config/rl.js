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

/* ---------- Auto: Anstoß/Respawn-Zahlen ---------- */
export const CAR_SPAWN_REST_Z=17;          // RS CAR_SPAWN_REST_Z (Auto steht am Boden, Ursprung = Schwerpunkt 17 uu über der Fahrfläche)
export const CAR_RESPAWN_Z=36;             // RS CAR_RESPAWN_Z
export const BOOST_SPAWN=100/3;            // RS BOOST_SPAWN_AMOUNT (33,33)
export const DEMO_RESPAWN_TIME=3.0;        // RS DEMO_RESPAWN_TIME (s)

/* ---------- Auto: Hitbox Octane (RS CarConfig.cpp, HITBOX_SIZES / HITBOX_OFFSETS) ----------
   Größe = volle Kantenlängen (vorwärts × seitlich × hoch), Offset relativ zum Auto-Ursprung (Schwerpunkt). Dazu die Räder (RS CarConfig.cpp, Octane):
   Anbindung vorne (51,25; ±25,90) Radius 12,5, hinten (-33,75; ±29,50) Radius 15; Radstand 85 uu. */
export const CAR_HB_SIZE=[120.507,86.6994,38.6591];   // L (vorwärts) × W (seitlich) × H (hoch)
export const CAR_HB_OFFSET=[13.8757,0,20.755];        // vorwärts, seitlich, hoch
export const CAR_WHEELS=[[51.25,25.9,12.5],[51.25,-25.9,12.5],[-33.75,29.5,15],[-33.75,-29.5,15]]; // [vorwärts, seitlich, Radius]
export const CAR_WHEELBASE=85;             // RS: 51,25 + 33,75

/* ---------- Auto: Fahren (RS RLConst.h, Car.cpp, btVehicleRL.cpp; rl-werte.md) ---------- */
export const CAR_GRAVITY=650;              // uu/s² (RS GRAVITY_Z), gilt für Autos wie für den Ball
export const CAR_MAX_SPEED=2300;           // RS CAR_MAX_SPEED
export const SUPERSONIC_START=2200;        // RS SUPERSONIC_START_SPEED
export const SUPERSONIC_MAINTAIN_MIN=2100; // RS SUPERSONIC_MAINTAIN_MIN_SPEED
export const SUPERSONIC_MAINTAIN_TIME=1.0; // RS SUPERSONIC_MAINTAIN_MAX_TIME (s, im Fenster 2100–2200)
export const THROTTLE_ACCEL=1600;          // uu/s² bei v=0 (RS THROTTLE_TORQUE_AMOUNT = 180·400, durch Masse 180)
export const DRIVE_CURVE=[[0,1.0],[1400,0.1],[1410,0.0]];  // RS DRIVE_SPEED_TORQUE_FACTOR_CURVE (|Vorwärtstempo| -> Faktor)
export const BOOST_ACCEL_GROUND=2975/3;    // uu/s² (RS BOOST_ACCEL_GROUND)
export const BOOST_ACCEL_AIR=3175/3;       // uu/s² (RS BOOST_ACCEL_AIR, eigener Wert)
export const BOOST_USED_PER_SECOND=100/3;  // RS BOOST_USED_PER_SECOND
export const BOOST_MIN_TIME=0.1;           // s, RS BOOST_MIN_TIME
export const BRAKE_ACCEL=3500;             // uu/s², RS BRAKE_TORQUE_AMOUNT (nachgerechnet)
export const COASTING_BRAKE_FACTOR=0.15;   // RS COASTING_BRAKE_FACTOR -> Ausrollen 525 uu/s²
export const STOPPING_FORWARD_VEL=25;      // uu/s: darunter ohne Gas volle Bremse; Bremse gegen die Fahrtrichtung gilt darüber
export const THROTTLE_DEADZONE=0.001;      // RS THROTTLE_DEADZONE
export const THROTTLE_AIR_ACCEL=200/3;     // uu/s² (RS THROTTLE_AIR_ACCEL), symmetrisch vorwärts/rückwärts
/* Lenken: Krümmung kappa(v) in 1/uu, v in uu/s (RLBot-Wiki "Turning", gemessen im Spiel). Gierrate = v · kappa(v) · steer.
   Zeilen: [von v, bis v, a, b] mit kappa = a - b·v. Ab 2500 uu/s ist kappa 0 (liegt über dem Höchsttempo 2300). */
export const TURN_CURVATURE=[[0,500,0.006900,5.84e-6],[500,1000,0.005610,3.26e-6],[1000,1500,0.004300,1.95e-6],[1500,1750,0.003025,1.1e-6],[1750,2500,0.001800,4e-7]];
export const STEER_ANGLE_CURVE=[[0,0.53356],[500,0.31930],[1000,0.18203],[1500,0.10570],[1750,0.08507],[3000,0.03454]];  // RS STEER_ANGLE_FROM_SPEED_CURVE (rad)
export const POWERSLIDE_STEER_CURVE=[[0,0.39235],[2500,0.12610]];                                                        // RS POWERSLIDE_STEER_ANGLE_FROM_SPEED_CURVE
export const POWERSLIDE_RISE_RATE=5;       // 1/s, RS: Handbremsen-Wert steigt
export const POWERSLIDE_FALL_RATE=2;       // 1/s, fällt
export const LAT_FRICTION_CURVE=[[0,1.0],[1,0.2]];            // RS LAT_FRICTION_CURVE (Rutschanteil -> Seitenhaftung)
export const HANDBRAKE_LAT_FACTOR=0.1;                         // RS HANDBRAKE_LAT_FRICTION_FACTOR_CURVE (konstant)
export const HANDBRAKE_LONG_CURVE=[[0,0.5],[1,0.9]];          // RS HANDBRAKE_LONG_FRICTION_FACTOR_CURVE
export const NON_STICKY_CURVE=[[0,0.1],[0.7075,0.5],[1,1.0]]; // RS NON_STICKY_FRICTION_FACTOR_CURVE (Flächen-Normale hoch -> Faktor, ohne Gas)
export const STICKY_BASE=0.5;              // RS: Sticky-Kraft = (0,5 + (Gas oder |v|>25 ? 1-|n.hoch| : 0)) · 650 in die Fläche
/* Seitenhaftung der Räder, aus RocketSim hergeleitet (btVehicleRL.cpp calcFrictionImpulses/applyFrictionImpulses + btContactConstraint.cpp resolveSingleBilateral):
   je Rad Seitenimpuls = 0,2 (contactDamping) · m_eff · v_quer · Haftfaktor, angewandt mit (Masse/3) · dt; m_eff = 1/(1/m + (rz²/Ixx) + (rx²/Izz)) am Aufstandspunkt
   (Quer-Achse n=(0,1,0): r×n = (-rz, 0, rx)); Quader-Trägheit der Octane-Hitbox (RS Car.cpp _BulletSetup: calculateLocalInertia der Box). Summe über vier Räder
   -> Anteil der Quergeschwindigkeit, der pro 1/120-s-Tick abgebaut wird (bei Haftfaktor 1). Ergebnis ≈ 0,17 (≈ 22 /s). Nur die Translation; die Giranteile (Räder drehen das Auto)
   übernimmt die Lenkkurve in handling.js. */
export const BT_CONTACT_DAMPING=0.2;       // RS btContactConstraint.cpp resolveSingleBilateral
export const LAT_GRIP_PER_TICK=(()=>{
  const m=CAR_MASS,[L,W,Hh]=CAR_HB_SIZE,Ixx=m/12*(W*W+Hh*Hh),Izz=m/12*(L*L+W*W),rz=CAR_SPAWN_REST_Z;
  let sum=0;for(const [rx] of CAR_WHEELS)sum+=1/(1/m+rz*rz/Ixx+rx*rx/Izz);
  return BT_CONTACT_DAMPING*sum/3/120;     // (Masse/3 aus calcFrictionImpulses) / m · dt, dt = 1/120
})();
export const SLIP_MIN_SPEED=5;             // uu/s: Rutschanteil erst ab dieser Quergeschwindigkeit
/* ---------- Auto: Sprung / Flip (RS RLConst.h, Car.cpp) ---------- */
export const JUMP_IMMEDIATE=875/3;         // uu/s sofort beim Absprung (entlang Auto-Oben)
export const JUMP_ACCEL=4375/3;            // uu/s² solange gehalten (entlang Auto-Oben)
export const JUMP_MIN_TIME=0.025;          // s, läuft mindestens so lang (mit JUMP_PRE_MIN_ACCEL_SCALE)
export const JUMP_PRE_MIN_ACCEL_SCALE=0.62;
export const JUMP_MAX_TIME=0.2;            // s Halten
export const DOUBLEJUMP_MAX_DELAY=1.25;    // s, gezählt ab Ende des Haltens (RLB-J: 1,25–1,45 s ab Absprung)
export const FLIP_DEADZONE=0.5;            // RS CarConfig dodgeDeadzone: Summe |Eingaben| < Wert -> Doppelsprung
export const FLIP_INPUT_DEADZONE=0.1;      // RS: Einzelkomponente < 0,1 zählt 0
export const FLIP_INITIAL_VEL=500;         // uu/s (FLIP_INITIAL_VEL_SCALE)
export const FLIP_FORWARD_SCALE=1.0;       // FLIP_FORWARD_IMPULSE_MAX_SPEED_SCALE
export const FLIP_SIDE_SCALE=1.9;          // FLIP_SIDE_IMPULSE_MAX_SPEED_SCALE
export const FLIP_BACKWARD_SCALE=2.5;      // FLIP_BACKWARD_IMPULSE_MAX_SPEED_SCALE
export const FLIP_BACKWARD_SCALE_X=16/15;  // FLIP_BACKWARD_IMPULSE_SCALE_X
export const FLIP_BACKWARD_MIN_SPEED=100;  // uu/s: darunter zählt "rückwärts" nur nach der Stick-Richtung
export const FLIP_TORQUE_TIME=0.65;        // s Drehmoment-Dauer
export const FLIP_PITCHLOCK_EXTRA=0.3;     // s zusätzlich Pitch-Sperre nach dem Drehmoment (bis 0,95 s)
export const FLIP_TORQUE_X=260;            // rad/s² um die Längsachse (Roll)
export const FLIP_TORQUE_Y=224;            // rad/s² um die Querachse (Nick)
export const FLIP_Z_DAMP_120=0.35;         // Anteil pro 1/120 s, ab FLIP_Z_DAMP_START
export const FLIP_Z_DAMP_START=0.15;       // s
export const FLIP_Z_DAMP_END=0.21;         // s: davor immer, danach nur wenn das Auto fällt
/* ---------- Auto: Luftsteuerung (RS RLConst.h CAR_AIR_CONTROL_TORQUE / DAMPING / TORQUE_SCALE, Car.cpp _UpdateAirTorque) ---------- */
export const AIR_TORQUE=[130,95,400];      // Pitch, Yaw, Roll
export const AIR_DAMPING=[30,20,50];
export const AIR_TORQUE_SCALE=2*Math.PI/65536*1000;   // = 0,0958738 (rad/s² je Einheit)
export const CAR_MAX_ANG_SPEED=5.5;        // rad/s
/* ---------- Auto: Auto-Flip (Dach-Landung), Welt-Kontakt (RS RLConst.h, Car.cpp _UpdateAutoFlip) ---------- */
export const CAR_AUTOFLIP_IMPULSE=200;     // uu/s entgegen Auto-Oben (bei Dach-Lage also nach oben weg)
export const CAR_AUTOFLIP_TORQUE=50;       // rad/s² um die Längsachse, zählt auf die Winkelgeschwindigkeit (die dann auf 5,5 rad/s begrenzt wird)
export const CAR_AUTOFLIP_TIME=0.4;        // s bei Roll = π, sonst anteilig (0,4 · |Roll|/π)
export const CAR_AUTOFLIP_NORMZ_THRESH=Math.SQRT1_2;   // Kontakt-Normale: Boden muss flach genug sein (Z-Anteil > 0,707)
export const CAR_AUTOFLIP_ROLL_THRESH=2.8; // rad: nur bei fast umgedrehtem Auto
export const CARWORLD_FRICTION=0.3;        // RS CARWORLD_COLLISION_FRICTION (Auto-Hitbox gegen Arena)
export const CAR_AUTOROLL_FORCE=100;       // uu/s² in die Fläche, RS RLConst.h CAR_AUTOROLL_FORCE (Car.cpp _UpdateAutoRoll)
export const CAR_AUTOROLL_TORQUE=80;       // rad/s² (RS: · Trägheit), RS CAR_AUTOROLL_TORQUE
export const CARWORLD_RESTITUTION=0.3;     // RS CARWORLD_COLLISION_RESTITUTION
/* Rad-Strahlen (RS Car.cpp _BulletSetup, btVehicleRL.cpp rayCast): Anbindung vorn/hinten bei z = 20,755 über dem Ursprung; Strahllänge = Federweg-Ruhelänge + Radius - SUSPENSION_SUBTRACTION (0,05 BT = 2,5 uu; früher fälschlich 0,05 uu);
   Ruhelänge Octane vorn 38,755, hinten 37,055 (CarConfig.cpp FRONT/BACK_WHEEL_SUS_REST). Zählt, welche Räder Boden haben (isOnGround = mindestens 3). */
export const CAR_WHEEL_RAYS=[[51.25,25.9,38.755+12.5-2.5],[51.25,-25.9,38.755+12.5-2.5],[-33.75,29.5,37.055+15-2.5],[-33.75,-29.5,37.055+15-2.5]]; // [vorwärts, seitlich, Länge]
export const CAR_WHEEL_HARDPOINT_Z=20.755;
export const JUMP_RESET_TIME_PAD=0.025;      // s, RS JUMP_RESET_TIME_PAD: Bodenkontakt in den ersten JUMP_MIN_TIME + PAD (0,05 s) nach dem Absprung setzt den Sprung nicht zurück
/* Federung je Rad (RS btVehicleRL.cpp updateSuspension, CarConfig.cpp, RLConst.h): Kraft = max(0, Skala · (Federweg-Einfederung · 500 - Dämpfung · Einfedertempo)), in BT-Einheiten bei Masse 180
   (Federkonstante je Masse = Skala · 500 / 180 pro s²). Dämpfung 25 beim Einfedern, 40 beim Ausfedern. Skala vorn 35,75, hinten 54,265. Hub ±12 uu um die Ruhelänge. Summe der Skalen = 180 ->
   Hub-Eigenfrequenz sqrt(500) = 22,4 rad/s = 3,56 Hz, Dämpfungsgrad 25 / (2 · 22,4) = 0,56; Ruhe: 1,5 · 650 / 500 = 1,95 uu eingefedert (Gravitation + Sticky-Kraft). */
export const SUSP_SPRING=500;              // RS SUSPENSION_STIFFNESS (BT)
export const SUSP_DAMP_COMPRESS=25;        // RS SUSPENSION_DAMPING_COMPRESSION
export const SUSP_DAMP_REBOUND=40;         // RS SUSPENSION_DAMPING_RELAXATION
export const SUSP_SCALE_FRONT=35.75;       // RS FRONT_SUSPENSION_FORCE_SCALE
export const SUSP_SCALE_BACK=54.265;       // RS BACK_SUSPENSION_FORCE_SCALE
export const SUSP_TRAVEL=12;               // uu, RS MAX_SUSPENSION_TRAVEL
export const SUSP_RAY_SUBTRACT=2.5;        // uu, RS SUSPENSION_SUBTRACTION (0,05 BT): Strahl endet so viel früher -> darüber hebt das Rad ab

/* ---------- Auto: Rempler und Demo (RS Arena.cpp _BtCallback_OnCarCarCollision, RLConst BUMP_*) ---------- */
export const BUMP_COOLDOWN=0.25;           // s je Angreifer/Opfer-Paar
export const BUMP_MIN_FORWARD_DIST=64.5;   // uu: Kontaktpunkt am Angreifer weiter vorn als das (vom Ursprung aus)
export const BUMP_GROUND_CURVE=[[0,0.833],[1400,1100],[2200,1530]];   // uu/s Schub je Tempo zum anderen Auto, Opfer am Boden
export const BUMP_AIR_CURVE=[[0,0.833],[1400,1390],[2200,1945]];      // Opfer in der Luft
export const BUMP_UP_CURVE=[[0,0.333],[1400,278],[2200,417]];         // Hoch-Anteil
export const CARCAR_RESTITUTION=0.1;       // RS CARCAR_COLLISION_RESTITUTION (Reibung 0,09 wird nicht gebraucht)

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
/* Tor-Innenraum: in RL sind die Übergänge Boden/Seiten/Decke/Rückwand abgerundet, die Maße sind nicht öffentlich. Näherung:
   Rundung mit Radius GOAL_ROUND (gut 1,7 Ballradien, damit der Ball in der Ecke nicht klemmt; 0,6 × Wandrampe 256; kleiner als die halbe Torhöhe 321, bleibt also eine ebene Mitte).
   Direkt an der Toröffnung (Torlinie, Pfosten/Latte) ist der Raum eckig (Radius 0), die Rundung wächst auf der Länge GOAL_ROUND_LEN weich (smoothstep)
   auf den vollen Radius: so bleibt die Öffnung 892,755 × 642,775 komplett frei und es gibt keine Stufe. Danach gilt GOAL_ROUND bis zur Rückwand. */
export const GOAL_ROUND=160;
export const GOAL_ROUND_LEN=320;

/* ---------- Boost-Pads (RS RLConst) ---------- */
export const PAD_BIG={amount:100,cooldown:10,radius:208,z:73};   // BOOST_AMOUNT_BIG, COOLDOWN_BIG, CYL_RAD_BIG, LOCS_BIG z
export const PAD_SMALL={amount:12,cooldown:4,radius:144,z:70};   // BOOST_AMOUNT_SMALL, COOLDOWN_SMALL, CYL_RAD_SMALL, LOCS_SMALL z
/* Pad-Optik, Näherung (reine Grafik, ändert weder Aufnahme-Radius noch Hitbox oben): sichtbare Größen in uu. In RL sind die Pads deutlich kleiner als ihr Aufnahme-Zylinder:
   kleines Pad = flache kleine Scheibe auf einem Sockel, großes Pad = Sockel mit schwebender Kugel. base = Sockel-Radius, glow = Radius der Leuchtscheibe (klein) bzw. Kugel (groß), hover = Höhe der Kugelmitte. */
export const PAD_VIS_BIG={base:80,glow:45,hover:75};
export const PAD_VIS_SMALL={base:52,glow:30};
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
