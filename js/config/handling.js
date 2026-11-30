/* Fahrgefühl: alle Werte, die das Verhalten der Autos bestimmen, an einer Stelle.
   Einheiten: Tempo in m/s (Spielmaß), Beschleunigung in m/s², Zeiten in s.
   Maßstab zu Rocket League (RL): uu/s (bzw. uu/s²) × 0,02435 (2300 uu/s ↔ BOOSTSPD 56).
   Zu jedem Wert steht: Bedeutung · alter Wert · RL-Bezug. Zurückstellen = alten Wert eintragen. */
export const H={
  /* ---- Gas, Bremse, Rückwärts ---- */
  /* Höchsttempo ohne Boost · alt 32 · RL 1410 uu/s ≈ 34,3 */
  MAXSPD:34,
  /* Beschleunigung aus dem Stand · alt 38 bis Tempo 14, danach 24 · RL ≈ 1600 uu/s² ≈ 39 (hier etwas höher, damit Anfahren nicht träger wird) */
  ACCEL0:48,
  /* Wie stark die Beschleunigung mit dem Tempo abnimmt (0 = gar nicht, 1 = bei MAXSPD null) · alt: harter Knick bei 14 und Kappung bei Höchsttempo · RL: fällt linear */
  ACCEL_FALL:.9,
  /* Bremsen (Gas gegen die Fahrtrichtung) · alt 60 · RL 3500 uu/s² ≈ 85 */
  BRAKE:90,
  /* Ausrollen ohne Gas · alt 6 · RL 525 uu/s² ≈ 13 */
  COAST:14,
  /* Rückwärts: Beschleunigung · alt 26 (unverändert) */
  REV_ACCEL:26,
  /* Rückwärts-Höchsttempo · alt 18 · RL 1410 uu/s (gleich wie vorwärts), hier bewusst etwas darunter */
  REV_MAX:26,

  /* ---- Lenken ---- */
  /* Lenkrate (rad/s) im Stand · alt 2,9 */
  STEER_BASE:2.9,
  /* Wie viel die Lenkrate bei Boost-Tempo abnimmt · alt 1,6 (→ 1,3 rad/s) · neu 0,9 (→ 2,0 rad/s, wie RL bei hohem Tempo) */
  STEER_LOSS:.9,
  /* Powerslide: Lenkrate × · alt 1,5 (unverändert) */
  SLIDE_STEER:1.5,
  /* Seitenhaftung normal / im Powerslide (je kleiner, desto rutschiger) · alt 13 / 1,4 (unverändert) */
  GRIP:13,GRIP_SLIDE:1.4,
  /* Auto fällt von der Wand, wenn Tempo darunter UND kein Gas · alt: nur Tempo < 10 · RL: an der Wand bleibt man, solange man Gas gibt */
  WALL_FALL_IDLE_SPD:10,
  /* Auto fällt von der Wand, auch mit Gas, wenn Tempo darunter · alt (mit Gas) 10 */
  WALL_FALL_MIN_SPD:3,
  /* Gas-Schwelle, ab der es als „Gas gegeben“ zählt (Betrag) · neu */
  WALL_THROTTLE:.1,

  /* ---- Sprung ---- */
  /* Startimpuls beim Absprung · alt 11,5 · neu 8,5: kurzer Tap springt niedrig (RL: 292 uu/s ≈ 7,1 + Halten) */
  JUMP_IMPULSE:8.5,
  /* Zusatzkraft solange die Sprungtaste gehalten wird · alt 26 · neu 44 (Spec: 40; 44 hält die Maximalhöhe wie vorher, siehe tests/handling.test.mjs) */
  JUMP_HOLD_ACC:44,
  /* Maximale Haltezeit · alt 0,2 (unverändert) · RL 0,2 */
  JUMP_HOLD_T:.2,

  /* ---- Flip / Doppelsprung ---- */
  /* Fenster nach dem Absprung, in dem ein Flip möglich ist · alt 1,45 (unverändert) · RL 1,25 + 0,2 Halten */
  FLIP_WINDOW:1.45,
  /* Totzone: Flip nur wenn |lenken| + |nicken| ≥ Wert, sonst Doppelsprung nach oben · alt: Länge des Stick-Vektors > 0,35 · RL 0,5 */
  FLIP_DEADZONE:.5,
  /* Flip-Grundimpuls · alt 15 (alle Richtungen) */
  FLIP_IMPULSE:15,
  /* Tempoabhängiger Zuschlag des Flip-Impulses (Faktor = 1 + Wert × Tempo/BOOSTSPD) · alt 0 · RL bei Höchsttempo: seitlich ×1,9, rückwärts ×2,5; vorwärts bleibt ×1 */
  FLIP_SIDE_GAIN:.9,
  FLIP_BACK_GAIN:1.5,
  /* Doppelsprung ohne Richtung: Impuls nach oben · alt 10 (unverändert) */
  DOUBLEJUMP_IMPULSE:10,
  /* Senkrechtes Tempo wird beim Flip-Start auf diesen Anteil gesetzt (nur wenn nach oben) · alt 0,15 plus 0,28 s ohne Schwerkraft (0,7 gibt gleiche Flughöhe und ca. -13 % Flugweite beim Halte-Flip) · neu: Schwerkraft bleibt an (RL) */
  FLIP_VY_KEEP:.7,
  /* Zeit ohne Schwerkraft nach Flip-Start · alt 0,28 · neu 0 (RL: Schwerkraft bleibt an) */
  FLIP_NOGRAV:0,
  /* RL-Dämpfung des senkrechten Tempos: zwischen FLIP_DAMP_FROM und FLIP_DAMP_TO Sekunden nach Flip-Start wird vel.y pro 1/120 s mit FLIP_DAMP_FACTOR multipliziert · alt: gab es nicht · RL 0,15–0,21 s, ×0,65 */
  FLIP_DAMP_FROM:.15,FLIP_DAMP_TO:.21,FLIP_DAMP_FACTOR:.65,
  /* Flip-Cancel / Half-Flip: Stick (nicken) gegen die Flip-Nickrichtung über diesem Betrag stoppt die Drehung · neu */
  FLIP_CANCEL_PITCH:.5,

  /* ---- Rest ---- */
  /* Ab diesem Tempo wird gedemolt (Supersonic) · alt 50 · RL 2200 uu/s ≈ 53,6 (Konstante SUPER in constants.js) */
  SUPER:53.5,
  /* Sekunden bis zum Respawn nach einer Demo · alt 2,5 · RL 3,0 */
  DEMO_RESPAWN:3,
  /* Höchsttempo des Balls · alt 75 · RL 6000 uu/s ≈ 146 (hier 90, damit Schüsse kontrollierbar bleiben) */
  BALL_MAX:90,
};
