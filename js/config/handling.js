import {UU} from './constants.js';
import * as RL from './rl.js';
/* Fahrgefühl: alle Werte, die das Verhalten der Autos bestimmen, an einer Stelle.
   Maßstab: 1 uu (Rocket-League-Einheit) = UU Spiel-Einheiten. Tempo in Spiel-Einheiten/s = uu/s × UU, Beschleunigung = uu/s² × UU, Zeiten in s, Winkel in rad.
   Zu jedem Wert steht: RL-Wert in uu · Quelle (RS = RocketSim RLConst.h/Car.cpp, MIT-Lizenz; RLB = RLBot-Wiki; Rohwerte in rl.js). Eigene Näherungen sind als solche markiert.
   Die Fahrwerte sind unverändert die von RocketSim; zum Zurückstellen die Rohwerte in rl.js ändern. */
const sc=pts=>pts.map(([x,y])=>[x*UU,y]);
const sc2=pts=>pts.map(([x,y])=>[x*UU,y*UU]);   // Tempo-Kurven: x und y sind uu/s
/* Lineare Kurve, außerhalb der Stützpunkte auf die Randwerte geklemmt (wie RocketSim LinearPieceCurve) */
export function curve(pts,x){
  if(x<=pts[0][0])return pts[0][1];
  for(let i=1;i<pts.length;i++)if(x<=pts[i][0]){const t=(x-pts[i-1][0])/(pts[i][0]-pts[i-1][0]);return pts[i-1][1]+t*(pts[i][1]-pts[i-1][1]);}
  return pts[pts.length-1][1];
}
/* Federung aus den RS-Rohwerten: Rad i = {f,s} lokale Lage (vorwärts, seitlich), k = Federkonstante je Masse (1/s²), cd = Dämpfungsfaktor je Masse (Skala/Masse), x0 = Ruhe-Einfederung. */
function suspension(){
  const wheels=RL.CAR_WHEEL_RAYS.map(([f,s],i)=>{const sc=i<2?RL.SUSP_SCALE_FRONT:RL.SUSP_SCALE_BACK;return{f:f*UU,s:s*UU,k:sc*RL.SUSP_SPRING/RL.CAR_MASS,cd:sc/RL.CAR_MASS,x0:0};});
  const kF=wheels[0].k,kR=wheels[2].k,fF=wheels[0].f,fR=-wheels[2].f,L0=(1+RL.STICKY_BASE)*RL.CAR_GRAVITY*UU;
  /* Ruhelage: Summe der Federkräfte = Last und Nickmoment 0 (2·kF·xF·fF = 2·kR·xR·fR) */
  const xF=L0/(2*kF+2*kR*kF*fF/(kR*fR)),xR=kF*xF*fF/(kR*fR);
  wheels.forEach((w,i)=>{w.x0=i<2?xF:xR;});
  return{wheels,dc:RL.SUSP_DAMP_COMPRESS,dr:RL.SUSP_DAMP_REBOUND,xmax:RL.SUSP_TRAVEL*UU,lift:(RL.SUSP_TRAVEL-RL.SUSP_RAY_SUBTRACT)*UU,load0:L0};
}
/* Fahrmodell: 'alt' = Punkt am Boden mit starrer Basis-Pose (physics.js updateCar), 'rs4' = Starrkörper auf vier Radstrahlen wie RocketSim btVehicleRL (vehicle.js).
   Im Browser ist 'rs4' Standard (ab 0.9.5, auch online), Notlösung per URL ?model=alt. Node/Tests: location fehlt, bleibt 'alt' (Tests dürfen H.MODEL setzen).
   Online müssen Host und Client dasselbe Modell rechnen: client.js schickt es im hello mit, host.js/room.js lehnen ein anderes ab. */
const urlModel=typeof location!=='undefined'&&location&&typeof location.search==='string'?new URLSearchParams(location.search).get('model'):null;
export const MODEL=urlModel==='alt'||urlModel==='rs4'?urlModel:(typeof location!=='undefined'&&location?'rs4':'alt');
export const H={
  MODEL,
  /* ---- Gas, Bremse, Boost ---- */
  /* Beschleunigung bei v=0 · 1600 uu/s² · RS THROTTLE_TORQUE_AMOUNT/Masse; wirkt mit DRIVE */
  ACCEL:RL.THROTTLE_ACCEL*UU,
  /* Antriebskurve: Tempo (Spiel-Einheiten/s) -> Faktor · RS DRIVE_SPEED_TORQUE_FACTOR_CURVE: 1,0 bei 0, 0,1 bei 1400, 0 ab 1410 uu/s */
  DRIVE:sc(RL.DRIVE_CURVE),
  /* Bremsen (Gas gegen die Fahrtrichtung, Tempo über STOP_SPD) · 3500 uu/s² */
  BRAKE:RL.BRAKE_ACCEL*UU,
  /* Ausrollen ohne Gas: Anteil der Bremse · 0,15 -> 525 uu/s²; unter STOP_SPD volle Bremse */
  COAST_FACTOR:RL.COASTING_BRAKE_FACTOR,
  /* Tempo, unter dem ohne Gas voll gebremst wird und über dem Gas gegen die Fahrtrichtung bremst · 25 uu/s */
  STOP_SPD:RL.STOPPING_FORWARD_VEL*UU,
  /* Gas-Totzone (Betrag) · 0,001 · RS THROTTLE_DEADZONE */
  THR_DEADZONE:RL.THROTTLE_DEADZONE,
  /* Boost-Beschleunigung Boden / Luft · 991,67 / 1058,33 uu/s² */
  BOOST_GROUND:RL.BOOST_ACCEL_GROUND*UU,BOOST_AIR:RL.BOOST_ACCEL_AIR*UU,
  /* Boost-Verbrauch je Sekunde (von 100) · 33,33 · und Mindest-Boostzeit nach dem Start · 0,1 s */
  BOOST_USE:RL.BOOST_USED_PER_SECOND,BOOST_MIN_T:RL.BOOST_MIN_TIME,
  /* Höchsttempo ohne Boost (Antrieb endet) · 1410 uu/s; mit Boost · 2300; Supersonic ab · 2200, hält bis 2100 für höchstens 1 s */
  MAXSPD:RL.DRIVE_CURVE[RL.DRIVE_CURVE.length-1][0]*UU,MAX_SPEED:RL.CAR_MAX_SPEED*UU,
  SUPER:RL.SUPERSONIC_START*UU,SUPER_KEEP:RL.SUPERSONIC_MAINTAIN_MIN*UU,SUPER_KEEP_T:RL.SUPERSONIC_MAINTAIN_TIME,
  /* Luft-Gas (Auto-Vorwärtsrichtung) · 66,67 uu/s² */
  AIR_THROTTLE:RL.THROTTLE_AIR_ACCEL*UU,

  /* ---- Lenken und Haftung (Boden) ---- */
  /* Lenk-Kurven: Lenkwinkel / Powerslide-Lenkwinkel nach Tempo (RS STEER_ANGLE_FROM_SPEED_CURVE, POWERSLIDE_...) und Radstand 85 uu */
  STEER_ANGLE:sc(RL.STEER_ANGLE_CURVE),SLIDE_ANGLE:sc(RL.POWERSLIDE_STEER_CURVE),WHEELBASE:RL.CAR_WHEELBASE,
  /* Powerslide-Taste: Handbremsen-Wert steigt mit 5/s, fällt mit 2/s (RS) */
  HB_RISE:RL.POWERSLIDE_RISE_RATE,HB_FALL:RL.POWERSLIDE_FALL_RATE,
  /* Seitenhaftung (Haftfaktor je Achse): RS LAT_FRICTION_CURVE (Rutschanteil -> Faktor), im Powerslide × 0,1 (RS HANDBRAKE_LAT_FRICTION_FACTOR), Längs × HB_LONG.
     Die Rad-Seitenimpulse selbst (Relaxation, Gieren) stehen unten bei AX (Zwei-Achsen-Modell). */
  LAT:RL.LAT_FRICTION_CURVE,HB_LAT:RL.HANDBRAKE_LAT_FACTOR,HB_LONG:RL.HANDBRAKE_LONG_CURVE,SLIP_MIN:RL.SLIP_MIN_SPEED*UU,
  /* Haftung ohne Gas nach Flächen-Normale hoch (Boden 1, Wand 0): RS NON_STICKY_FRICTION_FACTOR_CURVE */
  NON_STICKY:RL.NON_STICKY_CURVE,
  /* Sticky-Kraft in die Fläche: (STICKY_BASE + (Gas oder |v| > STOP_SPD ? 1-|n.hoch| : 0)) · Gravitation · RS _UpdateWheels.
     Ohne Gas und Tempo nutzt das Auto an Flächen mit n.hoch unter NON_STICKY_HOLD keinen Halt mehr (Haftfaktor < 0,5): es fällt ab */
  STICKY_BASE:RL.STICKY_BASE,NON_STICKY_HOLD:.7075,


  /* ---- Sprung ---- */
  /* Sofort-Impuls · 291,67 uu/s · Halte-Beschleunigung solange gehalten · 1458,33 uu/s² · Mindest-/Höchsthaltezeit 0,025 / 0,2 s · in der Mindestzeit ×0,62 */
  JUMP_IMPULSE:RL.JUMP_IMMEDIATE*UU,JUMP_HOLD_ACC:RL.JUMP_ACCEL*UU,JUMP_MIN_T:RL.JUMP_MIN_TIME,JUMP_HOLD_T:RL.JUMP_MAX_TIME,JUMP_PRE_SCALE:RL.JUMP_PRE_MIN_ACCEL_SCALE,
  /* Doppelsprung-Impuls · 291,67 uu/s */
  DOUBLEJUMP_IMPULSE:RL.JUMP_IMMEDIATE*UU,
  /* Fenster für Doppelsprung/Flip: 1,25 s ab Ende des Haltens */
  FLIP_WINDOW:RL.DOUBLEJUMP_MAX_DELAY,

  /* ---- Flip ---- */
  /* Totzone: Flip nur wenn |lenken+roll| + |nicken| ≥ 0,5, sonst Doppelsprung; Einzelkomponenten unter 0,1 zählen 0 (RS) */
  FLIP_DEADZONE:RL.FLIP_DEADZONE,FLIP_COMP_DEAD:RL.FLIP_INPUT_DEADZONE,
  /* Impuls 500 uu/s; Faktoren bei Höchsttempo (Tempoanteil = |Vorwärtstempo|/2300): vorwärts 1,0 / seitlich 1,9 / rückwärts 2,5 (rückwärts zusätzlich ×16/15) */
  FLIP_IMPULSE:RL.FLIP_INITIAL_VEL*UU,FLIP_FWD:RL.FLIP_FORWARD_SCALE,FLIP_SIDE:RL.FLIP_SIDE_SCALE,FLIP_BACK:RL.FLIP_BACKWARD_SCALE,FLIP_BACK_X:RL.FLIP_BACKWARD_SCALE_X,
  FLIP_BACK_MIN_SPD:RL.FLIP_BACKWARD_MIN_SPEED*UU,
  /* Drehmoment (rad/s²): Nick 224 (um die Querachse), Roll 260; Dauer 0,65 s; Pitch-Sperre der Luftsteuerung bis 0,95 s */
  FLIP_TORQUE_PITCH:RL.FLIP_TORQUE_Y,FLIP_TORQUE_ROLL:RL.FLIP_TORQUE_X,FLIP_TORQUE_T:RL.FLIP_TORQUE_TIME,FLIP_PITCHLOCK_T:RL.FLIP_TORQUE_TIME+RL.FLIP_PITCHLOCK_EXTRA,
  /* Senkrechtes Tempo wird ab 0,15 s (bis 0,65 s; nach 0,21 s nur beim Fallen) pro 1/120 s um 35 % gedämpft */
  FLIP_DAMP_FROM:RL.FLIP_Z_DAMP_START,FLIP_DAMP_UNTIL_FALL:RL.FLIP_Z_DAMP_END,FLIP_DAMP_FACTOR:1-RL.FLIP_Z_DAMP_120,

  /* ---- Luftsteuerung ---- */
  /* Drehmoment Pitch/Yaw/Roll 130/95/400, Dämpfung 30/20/50, Skalierung 0,0958738 (-> 12,46 / 9,11 / 38,34 rad/s²), Höchst-Winkeltempo 5,5 rad/s */
  AIR_TORQUE:RL.AIR_TORQUE,AIR_DAMPING:RL.AIR_DAMPING,AIR_SCALE:RL.AIR_TORQUE_SCALE,MAX_ANG:RL.CAR_MAX_ANG_SPEED,

  /* ---- Dach/Seite/Körperkontakt ---- */
  /* Hitbox gegen Arena ist ein Starrkörper-Kontakt (physics.js worldContact): Reibung CARWORLD_FRICTION 0,3, Trägheit der Box, keine Winkeldämpfung, Luftsteuerung voll.
     Aufprall der Karosserie: RS setzt Restitution 0,3 (RLConst CARWORLD_COLLISION_RESTITUTION, Arena.cpp _BulletContactAddedCallback -> _BtCallback_OnCarWorldCollision; rl.js CARWORLD_RESTITUTION). Bullet wendet sie je Kontaktpunkt an,
     nur bei Annäherung über 0,2 BT/s = 10 uu/s (BALL_REST_SPD), und legt je Tick nur einen neuen Punkt an (Box gegen Fläche: die tiefste Ecke); darum prallt ein flach fallendes Auto in RS kaum zurück (Dach-Fall 150-600 uu: Rückprall 13-20 uu/s,
     Hub 2,6-5,3 uu). physics.js worldContact bildet das nach (Restitution nur im ersten Berührtick, auf die tiefsten Punkte verteilt, danach ohne; EIGENE Näherung); Messung gegen RS: tools/rsvergleich, Szenarien dach*, seite*, nase*. */
  BODY_E:RL.CARWORLD_RESTITUTION,
  /* AutoRoll (RS CAR_AUTOROLL_FORCE/TORQUE): mit Gas und 1-3 Radstrahlen oder Körperkontakt Kraft in die Fläche (100 uu/s²) und Drehung zu den Rädern (80 rad/s²) */
  AUTOROLL_FORCE:RL.CAR_AUTOROLL_FORCE*UU,AUTOROLL_TORQUE:RL.CAR_AUTOROLL_TORQUE,
  /* Boden = mindestens 3 Radstrahlen treffen (RS isOnGround), keine Schräglagen-Abkürzung: mit 1-2 Rädern/Karosserie bleibt das Auto in der Luft-Logik (kein Bodensprung, Flip/Doppelsprung bleibt) und kippt als Starrkörper selbst auf die Räder */
  GROUND_WHEELS:3,
  /* Bodenkontakt in den ersten JUMP_MIN_TIME + JUMP_RESET_TIME_PAD (0,05 s) nach dem Absprung zählt nicht als Landung (RS _UpdateJump) */
  JUMP_RESET_T:RL.JUMP_MIN_TIME+RL.JUMP_RESET_TIME_PAD,

  /* ---- Federung (RS btVehicleRL.cpp, Werte in rl.js): je Rad Feder und Dämpfer entlang der Flächen-Normale, Starrkörper-Trägheit der Hitbox (IX Nick, IZ Roll).
     Hier nur Spiel-Einheiten; die Ruhelage je Rad (x0) folgt aus Gewicht + Sticky-Kraft (Summe 1,5 · Gravitation), so dass das Auto in Ruhe genau CARH über der Fläche steht (Einfederung 0 = Ruhe). */
  SUSP:suspension(),

  /* ---- Rempler und Demo ---- */
  BUMP_COOLDOWN:RL.BUMP_COOLDOWN,BUMP_FRONT:RL.BUMP_MIN_FORWARD_DIST*UU,
  BUMP_GROUND:sc2(RL.BUMP_GROUND_CURVE),BUMP_AIR:sc2(RL.BUMP_AIR_CURVE),BUMP_UP:sc2(RL.BUMP_UP_CURVE),
  CARCAR_E:RL.CARCAR_RESTITUTION,
  /* Sekunden bis zum Respawn nach einer Demo · 3,0 */
  DEMO_RESPAWN:RL.DEMO_RESPAWN_TIME,
};
/* Lenkwinkel (rad, Betrag bei Vollausschlag) der Vorderräder: RS Car.cpp _UpdateWheels, Kurve nach |Vorwärtstempo|, Powerslide-Wert hb mischt zur Powerslide-Kurve.
   sp = |Vorwärtstempo| in Spiel-Einheiten/s. */
export function steerAngle(sp,hb){
  const d0=curve(H.STEER_ANGLE,sp);
  return hb>0?d0+(curve(H.SLIDE_ANGLE,sp)-d0)*hb:d0;
}
/* Stationäre Gierrate (rad/s) bei Vollausschlag ohne Schlupf = v · tan(Lenkwinkel) / Radstand (kinematisches Einspurmodell; das ist der Endzustand des Zwei-Achsen-Modells in physics.js).
   Nur noch für Bots (Lenkregler, Vorhersage); die Physik selbst rechnet die Gierrate als Zustand. */
export function steerYawRate(sp,hb){return sp/UU*Math.tan(steerAngle(sp,hb))/H.WHEELBASE;}

/* ---- Zwei-Achsen-Modell der Rad-Impulse (RS btVehicleRL.cpp calcFrictionImpulses/applyFrictionImpulses, btContactConstraint.cpp resolveSingleBilateral) ----
   RocketSim lenkt nicht über eine Gierrate: jedes Rad bekommt je Tick einen Seitenimpuls  J = 0,2 (contactDamping) · m_eff · v_quer · Haftfaktor · (Masse/3) · dt  entlang seiner Achse,
   angesetzt in der Bodenebene am Radort (ohne Höhe), dadurch Giermoment r×J / Izz; Motor und Bremse wirken entlang der Rad-Vorwärtsrichtung (vorn um den Lenkwinkel gedreht).
   m_eff = 1 / (1/m + (r×n)ᵀ I⁻¹ (r×n)) am Aufstandspunkt (Höhe CAR_SPAWN_REST_Z über dem Schwerpunkt), I = Quader der Octane-Hitbox (RS Car.cpp _BulletSetup calculateLocalInertia).
   Hier je ACHSE (zwei Räder zusammen, Radabstand quer gemittelt) statt je Rad. Längen und Tempi in Spiel-Einheiten.
   a / b = Abstand Vorder- / Hinterachse vom Schwerpunkt (51,25 / 33,75 uu), YAW_PER_V = m/Izz (1/Länge²): Giertempo-Änderung = YAW_PER_V · Hebelarm · Geschwindigkeits-Änderung am Radort.
   rate = contactDamping/3 je Sekunde: Geschwindigkeits-Änderung des Schwerpunkts je Achse = rate · m_eff(Achse) · Haftfaktor · v_quer · dt (bei dt=1/120 vorn 0,071, hinten 0,100 je Haftfaktor 1). */
export const AX=(()=>{
  const m=RL.CAR_MASS,[L,W,Hh]=RL.CAR_HB_SIZE,h=RL.CAR_SPAWN_REST_Z;
  const Ix=m/12*(W*W+Hh*Hh),Iy=m/12*(L*L+Hh*Hh),Iz=m/12*(L*L+W*W);
  const [aF,sF]=RL.CAR_WHEELS[0],[aR,sR]=[-RL.CAR_WHEELS[2][0],RL.CAR_WHEELS[2][1]];
  /* m_eff eines Rads am Ort (rx, ry) für Achsrichtung n = (-sin d, cos d): r×n = (h·cos d, h·sin d, rx·cos d + ry·sin d) (Betrag der Komponenten, Rad am Boden) */
  const meff=(rx,ry,d)=>{const c=Math.cos(d),s=Math.sin(d),arm=rx*c+ry*s;return 1/(1/m+h*h*c*c/Ix+h*h*s*s/Iy+arm*arm/Iz);};
  const rate=RL.BT_CONTACT_DAMPING/3;
  return{
    a:aF*UU,b:aR*UU,YAW_PER_V:m/Iz/(UU*UU),
    /* Rate je Sekunde der Vorderachse (zwei Räder, Lenkwinkel d) und der Hinterachse */
    rateF:d=>rate*(meff(aF,sF,d)+meff(aF,-sF,d)),
    rateR:rate*(meff(-aR,sR,0)+meff(-aR,-sR,0)),
  };
})();
