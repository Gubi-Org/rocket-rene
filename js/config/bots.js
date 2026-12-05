/* Bot-Einstellungen: Schwierigkeitsstufen und gemeinsame Zahlen der KI (js/bot.js, js/bot/*.js).
   Die internen Stufen-IDs bleiben leicht / normal / profi (der Fortschritt hängt daran); angezeigt wird Leicht / Mittel / Schwer (DIFF_LABELS).
   Schwer ist im Spiel die KI Nexto (js/nexto); die geskriptete Stufe „profi“ ist ihre Ausweichlösung, solange Nexto lädt oder fehlt.
   Die Stufen unterscheiden sich NUR in Reaktionszeit, Treffsicherheit, Boost-Nutzung, Flip-/Luft-Häufigkeit und Vorausschau.
   Kein Extra-Tempo, keine Extra-Physik: alle Bots fahren mit denselben Autowerten wie Menschen (nur das Gas wird von schwächeren Stufen weniger genutzt). */
export const DIFF_LABELS={leicht:'Leicht',normal:'Mittel',profi:'Schwer'};

export const LEVELS={
  leicht:{
    react:.18,      // Sekunden zwischen zwei Entscheidungen (ältere Ziele = langsamere Reaktion)
    horizon:1.5,    // Länge der Ballvorhersage, die der Bot nutzt (s, höchstens 4)
    aimErr:.12,     // Zielfehler: Winkel (rad) um die Schussrichtung, alle ~0,6 s neu gewürfelt
    timeErr:.08,    // Fehler beim Schätzen der Ankunftszeit (Anteil)
    boost:.35,      // Wahrscheinlichkeit, Boost überhaupt einzusetzen
    flip:.25,       // Wahrscheinlichkeit, einen Flip in den Ball zu machen
    aerial:0,       // Luftschüsse (0 = nie)
    halfflip:0,     // Halbflip zum Umdrehen
    wall:0,         // Wandfahren zum Ball
    shadow:.4,      // Güte der Verteidigung (Abstand zur Ideallinie wächst)
    thr:.9,         // höchstes Gas
    pad:.5,         // wie aktiv der Bot Boost-Pads sucht
    speedFlip:0,    // Flips zum Beschleunigen auf freier Strecke
    koFlip:.08,     // Anstoß: Flip so viele Sekunden vor dem Ballkontakt (zu spät = schwacher Stoß; .30 ist der gemessen beste Wert)
  },
  normal:{
    react:.12,horizon:3,aimErr:.06,timeErr:.10,boost:.8,flip:.8,aerial:0,halfflip:.6,wall:.6,shadow:.8,thr:1,pad:.8,speedFlip:.5,koFlip:.30,
  },
  profi:{
    react:.05,horizon:4,aimErr:.015,timeErr:.03,boost:1,flip:1,aerial:1,halfflip:1,wall:1,shadow:1,thr:1,pad:1,speedFlip:1,koFlip:.30,
  },
};
/* Alte Bezeichnung (SK) bleibt für Code, der sie importiert */
export const SK=LEVELS;

/* ---- gemeinsame Zahlen (Spiel-Einheiten; 1 uu = 0,0285 Einheiten) ---- */
export const T={
  predDt:1/60,        // Schrittweite der Ballvorhersage
  predN:240,          // Schritte (= 4 s)
  predEvery:.1,       // Ballvorhersage höchstens alle 0,1 s neu (für alle Bots gemeinsam)
  roleEvery:.25,      // Rollenvergabe
  groundReach:4.9,    // Ball bis zu dieser Höhe (Mittelpunkt) trifft man am Boden
  jumpReach:9,        // bis zu dieser Höhe trifft man mit Sprung
  aerialMin:7,        // ab dieser Höhe lohnt ein Luftschuss
  aerialMax:46,       // höher erreicht man den Ball nicht
  turnTime:.3,        // Sekunden Umweg pro Radiant Kurve (Ankunftszeit)
  boostLow:40,        // darunter sucht ein Bot aktiv Boost
  boostOk:75,         // darüber ist er zufrieden
};
