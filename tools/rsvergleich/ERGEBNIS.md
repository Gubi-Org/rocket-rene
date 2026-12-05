# Ergebnis: unsere Fahrphysik gegen RocketSim

Gemessen mit `vergleich.mjs` (Bedienung: `README.md`). Alle Zahlen in uu (Rocket-League-Einheiten), Tempo uu/s, Winkel in Grad. Ein Octane ist rund 118 uu lang.
Stand der Messung: RocketSim `c2baacb`, unsere `js/physics.js` im Stand Version 0.9.3 (Commit 2c452f5).

## Was verglichen wurde

Ein einzelnes Auto (Octane, 120 Hz), gleiche Startzustände und gleiche Eingaben je Tick, einmal durch `updateCar` (Punkt-Modell mit Federung) und einmal durch RocketSim (Starrkörper mit vier Rad-Strahlen, `btVehicleRL`).
Verglichen wird je Tick die Position, der Tempo-Vektor und die Lage (Winkel zwischen den Lagen) der gefederten Karosserie.

- **Position max / Ende:** größter bzw. letzter Abstand der beiden Autos in 3D. **Ende in %:** letzter Abstand geteilt durch die gefahrene Strecke (RocketSim-Weg).
- **Tempo max / Ende:** Unterschied der Beträge |v|. **Drehung max / Ende:** Winkel zwischen den beiden Lagen (Vorwärts- und Oben-Vektor).
- **Einstufung** (meine Faustregel, kein Standard): "kaum spürbar" = größte Positionsabweichung höchstens 1,5 % des Wegs (mindestens 15 uu), Tempo-Vektor (95-%-Wert) höchstens 40 uu/s, Drehung (95-%-Wert) höchstens 4 Grad;
  "leicht spürbar" = 4 % (mindestens 40 uu), 120 uu/s, 12 Grad; sonst "merklich". Der 95-%-Wert blendet 1-2 Ticks Spitzen beim Aufsetzen aus.
- Die 0,5 Grad Drehung in allen Bodenfahrten sind keine Fahrabweichung, sondern die Ruhelage: RocketSims Auto steht wegen der verschiedenen Federlängen vorn/hinten minimal schräg, unseres exakt waagerecht.

## Ergebnis

| Szenario | Weg (uu) | Position max / Ende (uu) | Ende in % des Wegs | Tempo max / Ende (uu/s) | Drehung max / Ende (Grad) | Einstufung |
|---|---:|---:|---:|---:|---:|---|
| Beschleunigen ohne Boost (3 s Vollgas) | 3202 | 4.8 / 2.7 | 0.1 | 13 / 0 | 0.5 / 0.5 | kaum spürbar |
| Beschleunigen mit Boost (3 s) | 5330 | 10.4 / 10.4 | 0.2 | 13 / 0 | 0.5 / 0.5 | kaum spürbar |
| Bremsen aus 1800 uu/s (Gas rueckwaerts, 2 s) | 1602 | 14.9 / 9.3 | 0.6 | 29 / 4 | 0.6 / 0.6 | kaum spürbar |
| Ausrollen aus 1800 uu/s ohne Gas (2 s) | 2554 | 8.8 / 8.8 | 0.3 | 4 / 4 | 0.6 / 0.6 | kaum spürbar |
| Kurve rechts, volle Lenkung, 500 uu/s, Vollgas (3 s) | 3153 | 19.5 / 8.6 | 0.3 | 21 / 6 | 5.9 / 0.8 | leicht spürbar |
| Kurve rechts, volle Lenkung, 1200 uu/s, Vollgas (3 s) | 3708 | 117.1 / 15.5 | 0.4 | 10 / 6 | 8.5 / 7.9 | merklich |
| Kurve rechts, volle Lenkung, 2000 uu/s, Vollgas (3 s) | 4722 | 177.3 / 41.9 | 0.9 | 27 / 3 | 8.5 / 8.5 | merklich |
| Powerslide-Kurve rechts aus 1400 uu/s (2 s) | 1812 | 894.1 / 894.1 | 49.4 | 343 / 98 | 176.7 / 176.7 | merklich |
| Powerslide-Kurve rechts aus 1400 uu/s, nur 0,75 s (Anfangsphase) | 975 | 87.4 / 87.4 | 9.0 | 50 / 13 | 26.5 / 1.2 | merklich |
| Wandauffahrt: 1400 uu/s im Winkel 65 Grad auf die Seitenwand mit Rampe (2,2 s) | 2944 | 21.7 / 21.7 | 0.7 | 24 / 6 | 2.5 / 1.9 | leicht spürbar |
| Wandauffahrt: 1400 uu/s fast senkrecht (85 Grad) auf die Seitenwand (1,9 s) | 2537 | 27.4 / 27.4 | 1.1 | 56 / 17 | 2.1 / 0.8 | leicht spürbar |
| Landung: schraeg (20 Grad Nase runter, 10 Grad Roll) aus 400 uu Hoehe, 800 uu/s vorwaerts | 1252 | 50.2 / 50.2 | 4.0 | 159 / 116 | 7.4 / 1.5 | merklich |
| Landung: gerade aus 400 uu Hoehe, 800 uu/s vorwaerts | 1254 | 6.1 / 1.9 | 0.1 | 135 / 4 | 0.6 / 0.6 | kaum spürbar |
| Wavedash: Tippsprung aus 1000 uu/s, 0,1 s nach unten nicken, Vorwaerts-Flip kurz vor der Landung | 1370 | 21.0 / 7.5 | 0.5 | 112 / 52 | 29.0 / 18.2 | merklich |
| Sprung kurz (3 Ticks gehalten), steht | 147 | 5.6 / 1.1 | 0.7 | 144 / 0 | 1.0 / 0.5 | kaum spürbar |
| Sprung lang (0,2 s und laenger gehalten), steht | 263 | 7.1 / 7.1 | 2.7 | 6 / 5 | 1.1 / 1.1 | kaum spürbar |
| Flip vorwaerts aus 1000 uu/s (Sprung, nach 0,17 s Flip) | 1737 | 36.9 / 32.9 | 1.9 | 63 / 59 | 66.2 / 46.7 | merklich |
| Flip seitlich (rechts) aus 1000 uu/s | 1463 | 36.0 / 36.0 | 2.5 | 160 / 160 | 77.2 / 69.5 | merklich |
| Flip vorwaerts aus dem Stand | 586 | 17.8 / 17.8 | 3.0 | 143 / 132 | 65.4 / 45.8 | merklich |

Kurz in Worten:

- **Geradeausfahren, Boost, Bremsen, Ausrollen:** kaum spürbar (unter 1 % Abweichung; nach 3 s Vollgas mit Boost 10 uu bei 5330 uu Weg). Das passt zu "28 von 28 Konstanten gleich" und zur Herleitung der Werte aus RocketSim.
- **Sprung kurz und lang:** kaum spürbar (Höhe 91 gegen 89 uu und 236 gegen 232 uu; Spitzen im Tempo sind 1-2 Ticks beim Aufsetzen).
- **Wandauffahrt (65 und 85 Grad zur Wand, Rampe Viertelkreis 256 uu):** leicht spürbar. Beide Autos fahren gleich weit hoch (1111 uu gegen 1111 uu bzw. 994 gegen 968 uu), Position 22 bzw. 27 uu daneben.
- **Kurven:** Beim stationären Kreisen stimmen Gierrate (2,3 rad/s bei 2000 uu/s) und Weg gut überein (Endabstand 9 bis 42 uu). Merklich anders ist das **Eindrehen**: unser Auto dreht ab dem ersten Tick mit voller Gierrate ein,
  RocketSim baut die Drehung über etwa 0,1 bis 0,15 s auf. Folge: unser Auto liegt beim 2000-uu/s-Kreis dauerhaft rund 8,5 Grad "voraus" (bei 500 uu/s etwa 6 Grad), die Bahn wandert dabei bis zu 177 uu (1,5 Autolängen) daneben.
- **Powerslide:** merklich anders. In den ersten 0,75 s dreht unser Auto zunächst schneller (nach 0,17 s etwa 30 Grad gegen 16 Grad), bleibt aber später zurück: bei der 2-s-Kreisfahrt hat sich unser Auto um etwa 210 Grad gedreht,
  RocketSim um etwa 387 Grad (es dreht auch bei niedrigem Tempo weiter, unsere Gierrate fällt mit dem Tempo). Das ist die größte Abweichung der ganzen Messung.
- **Landung gerade:** kaum spürbar. **Landung schräg:** merklich (4 %, 50 uu; RocketSim behält mehr Tempo, Endtempo 577 gegen 461 uu/s).
- **Wavedash:** Tempogewinn fast gleich (beide von 1000 auf etwa 1450 bis 1470 uu/s); Lage danach bis 29 Grad verschieden.
- **Flips (vorwärts, seitlich, aus dem Stand):** merklich. Die Flip-Drehung läuft in RocketSim schneller ab (siehe unten); mitten im Flip liegen die Lagen bis zu 66 bis 77 Grad auseinander, am Ende des Messfensters (1,25 s) noch 46 bis 70 Grad.
  Ort und Tempo weichen dabei nur um 18 bis 37 uu ab, aber bei den Vorwärts-Flips fliegt RocketSim höher (Spitze 101 bis 103 gegen 87 bis 88 uu). Vermutlich schlägt das schneller drehende Auto mit der Nase auf den Boden und springt hoch (im Verlauf von `flip_steht` springt die Vertikalgeschwindigkeit von -15 auf +115 uu/s); nicht weiter untersucht.

## Woher die größten Abweichungen kommen

1. **Flip-Drehgeschwindigkeit (sicher):** In RocketSim wird die Winkelgeschwindigkeit erst nach dem Bullet-Schritt auf 5,5 rad/s begrenzt (`Car::_FinishPhysicsTick`), das Drehmoment (224 rad/s², 1,87 rad/s je Tick) wirkt aber im Schritt,
   und die Lage wird mit der noch unbegrenzten Geschwindigkeit weitergedreht. Wirksam dreht das Auto im Flip also mit etwa 7,4 bis 8,3 rad/s. Gemessen: 7,4 bis 8,3 rad/s (RocketSim) gegen 5,5 rad/s (unser Auto, wir begrenzen vor dem Drehen).
   Vermutlich gilt das in kleinerer Form auch für die Luftsteuerung (nicht gemessen). Angleichen ließe sich das voraussichtlich ohne Umbau, indem die Lage in `airTorque` mit der Winkelgeschwindigkeit vor der Begrenzung gedreht wird (nicht ausprobiert).
2. **Eindrehen am Boden (sicher gemessen, Ursache vermutet):** unser Modell setzt die Gierrate sofort auf `v · Krümmung(v)`. In RocketSim entsteht die Drehung aus den Rad-Seitenkräften und baut sich auf. Ein Tiefpass erster Ordnung (Zeitkonstante grob 0,05 bis 0,1 s)
   würde das voraussichtlich weitgehend abbilden (nicht ausprobiert).
3. **Powerslide bei niedrigem Tempo (Messung sicher, Ursache vermutet):** unsere Gierrate ist an das Vorwärtstempo gekoppelt; RocketSim dreht auch bei kleinem Tempo mit dem Lenkwinkel weiter. Nicht untersucht, ob es an der Lenkwinkel-Kurve oder an der Seitenreibung liegt.
4. **Aufsetzen (Landung, Flip-Bodenkontakt):** unterschiedlicher Rückprall und unterschiedliche Rutschreibung zwischen Federung/Punkt-Modell und Starrkörper-Kontakt.

## Einschätzung: lohnt sich der Umbau auf vier einzeln berechnete Räder?

**Meine Empfehlung: nein, nicht jetzt.** Gründe:

- Wo es zählt (geradeaus, Boost, Bremsen, Sprünge, Wandfahrt) liegt das Punkt-Modell schon bei 0,1 bis 1,1 % bzw. wenigen uu. Das liegt daran, dass die RocketSim-Konstanten übernommen wurden und die Formeln dieselben Kräfte beschreiben.
- Die gefundenen Abweichungen (Flip-Drehrate, Eindreh-Verzögerung, Powerslide-Gierrate) haben jeweils eine **gezielte** Ursache und lassen sich im bestehenden Modell einzeln nachstellen. Schätzung (nicht erprobt): je 0,5 bis 1 Personentag für einen KI-Umsetzer
  einschließlich Tests, zusammen 2 bis 3 Tage. Mit `vergleich.mjs` ist die Wirkung jeweils sofort messbar.
- Ein echter Vier-Rad-Umbau (Rad-Strahlen gegen das Abstandsfeld, Reibungsimpulse je Rad wie `btVehicleRL`, Starrkörper-Integration mit Massenträgheit, Kontaktauflösung gegen die Arena) betrifft den Kern von `physics.js`
  und die Aufteilung "am Boden = starre Basis-Pose plus Federung" (`onSurf`, `sprH/sprP/sprR`, `bodyPose`). **Geschätzt 5 bis 8 Personentage Umsetzung plus 3 bis 5 Tage Testen/Abstimmen**, also etwa 8 bis 13 Tage.
  Das ist eine grobe Schätzung ohne Probelauf, die Unsicherheit liegt bei Faktor 1,5 bis 2.
- Erwartbarer Gewinn: vermutlich Flip-/Aufsetz-/Powerslide-Verhalten und Kantenfälle näher an RocketSim. Aber auch dann bleiben Unterschiede, weil wir nicht das echte Arena-Netz haben, sondern eine eigene Rundung.

Risiken eines Umbaus:

- **Online-Vorhersage:** `CAR_SIM_FIELDS` und der Host-Zustand würden wachsen (Radkontakte, Handbremswert, Federn je Rad). Alte Vorhersage-/Reconciliation-Tests (`prediction.test.mjs`, `online.test.mjs`) und das Netzformat müssen mitziehen.
  Ein Starrkörper-Modell reagiert empfindlicher auf kleine Zustandsunterschiede; Abweichungen zwischen Host und Client könnten sichtbar werden. Determinismus bleibt machbar (reines JS, feste Schrittweite), muss aber neu geprüft werden.
- **Bots:** Die Bot-KI und ihre Vorhersage (`botpredict`, Kurvenradius-Annahmen) sind auf das bisherige Lenkverhalten abgestimmt; mit Eindreh-Verzögerung und anderem Rutschen müssten Lenkregler und Schwellen neu abgestimmt werden.
- **Tests:** Viele Tests (`auto.test.mjs`, `handling.test.mjs`, `kante.test.mjs`, `federung.test.mjs`) prüfen die Formeln des Punkt-Modells analytisch und müssten neu geschrieben werden.
- **Rechenzeit:** 4 Strahlen je Auto und Tick gegen das Abstandsfeld. Nicht gemessen; vermutlich vertretbar, aber auf dem iPad (60 FPS) vorher prüfen.

Falls doch gewünscht, wäre ein vernünftiger Zwischenschritt: erst die drei gezielten Korrekturen, dann `vergleich.mjs` erneut laufen lassen. Bleibt danach noch eine spürbare Lücke, ist der Umbau besser begründet.

## Einschränkungen dieser Messung

- Nur ein Auto allein: kein Ball, keine Pads, kein Auto-Auto-Kontakt, keine Tore, Ecken oder Decke. Nur Boden und eine gerade Seitenwand mit Viertelkreis-Rampe (unser Profil, nicht das echte Rocket-League-Profil: die echte Rampe ist nicht kreisförmig).
- RocketSim läuft in `THE_VOID` mit selbst gebauter Geometrie (Dreiecksnetz 64 Facetten; Kantenglättung wie im RocketSim-Normalbetrieb). Reibung und Rückprall der Wand sind die Arena-Werte aus RocketSim.
- RocketSim rechnet in float32, wir in float64; bei chaotischen Fällen (Powerslide-Kreis, Landung) wachsen kleine Unterschiede.
- Eingaben: Lenken zählt als Gieren; Powerslide in der Luft und Air Roll sind nicht gemessen. Die Vorzeichen von Nicken/Lenken sind über den Startzustand (Lage stimmt in Tick 0) und die Flip-Richtung bestätigt, Air Roll ist nur durch die Landungs-Startlage mitgeprüft.
- Szenario-Dauer 0,75 bis 3 s. Der Messzeitpunkt "Ende" ist daher bei kurzen Vorgängen (Aufsetzen) stark vom Takt der Landung abhängig; deshalb gibt es zusätzlich das Maximum.
- Die Einstufungs-Schwellen sind eine Faustregel von mir. Ob 8 Grad Eindrehversatz im Spiel spürbar sind, muss jemand fahren und beurteilen.
- Das Gefühl (Eingabe-Latenz, Kamera) wird mit diesem Werkzeug nicht erfasst.

## Nach den Korrekturen (Version 0.9.4)
Komplette Tabelle: `node tools/rsvergleich/vergleich.mjs`. Drehung = Lagefehler zu RocketSim (max), Gier = Gesamtgierwinkel unser/RocketSim.

| Szenario | vorher | nachher |
|---|---|---|
| Powerslide 2 s | Gier −210/−387°, Lage 177°, Position 894 uu | Gier −381/−387°, Lage 6,2°, Position 22 uu |
| Kurve 1200 uu/s | Lage 8,5°, Position 117 uu | Lage 3,9°, Position 35 uu |
| Kurve 2000 uu/s | Lage 8,5°, Position 177 uu | Lage 6,2°, Position 78 uu |
| Flip vor / seitlich / Stand | Lage 66 / 77 / 65° | 6,4 / 6,8 / 10,6° |
| Dachlandung 300 uu (Rückprall) | 1 uu/s (RS 15) | 45 uu/s (RS 15) |
| Wavedash | Lage 28,6° | 45,8° (schlechter, s. u.) |
| Landung schräg | Lage 7,3° | 7,3° (unverändert) |

Ursachen und Nachbau:
- Rückprall: Bullet-Restitution 0,3 nur bei Annäherung > 10 uu/s, pro Tick ein neuer Kontaktpunkt → bei uns Restitution nur im ersten Berührtick, verteilt auf die tiefsten Punkte (eigene Näherung, Rückprall noch 2–3× größer als RS). Pfostenecke: `groundSide` schiebt das fahrende Auto aus Seitenflächen (>45°, >3 uu) – Näherung am Punkt-Fahrmodell.
- Kurven/Powerslide: Gierrate ist ein Zustand aus Rad-Seitenimpulsen zweier Achsen (Faktoren aus RS hergeleitet, Lenkwinkel mit einem Tick Verzögerung). Rest: stationäre Gierrate ~1–1,5 % unter RS (Ursache unbekannt); Haftung/Gas ohne Tick Verzögerung, Achsen zusammengefasst, Auto als waagerecht für m_eff angenommen.
- Flip: Lage dreht mit unbegrenzter Winkelgeschwindigkeit im Tick, Begrenzung 5,5 rad/s erst danach (RS `_FinishPhysicsTick`).
- Wavedash: RS bremst die Flip-Drehung, solange 1–2 Räder Bodenkontakt haben (Feder-/Reibimpulse am Radpunkt, btVehicleRL.cpp:300/392); unser Punktmodell dreht dort frei. Vorher passte der Wavedash nur, weil der Flip zu langsam drehte. Offen, nicht bewiesen.

## Vier-Rad-Modell (rs4), Phase 1 (2026-12-04)
Neues Fahrmodell `js/vehicle.js` hinter `H.MODEL` (`'alt'` Standard | `'rs4'`, Browser `?model=rs4`): Das Auto ist immer ein Starrkörper (pos, vel, q, ang; Masse 180, Box-Trägheit) auf vier Radstrahlen (Sphere-Tracing gegen `sdf`),
Federn und Dämpfer, Rad-Reibung als Impulse am Kontaktpunkt, Reihenfolge und Formeln wie `btVehicleRL.cpp` / `Car.cpp` (Stand `c2baacb`). Die Hitbox gegen die Arena nutzt weiter `worldContact` aus `physics.js` (Näherung, siehe unten).
Messung: `node tools/rsvergleich/vergleich.mjs` (alt) und `... --model=rs4` (Ausgabedateien `out/*.ours-rs4.csv`, `out/tabelle-rs4.md`). Stand der Messung: gleiche Einstufungs-Schwellen wie oben; Ausgangswerte alt = `basis/tabelle-alt-7fdb4cd.md`
(unverändert reproduziert). Neu in `vergleich.mjs`: Argument `--model=`, Szenarien "Kurve 2000 uu/s mit Boost" und "Rampenkante seitlich" (Auto rutscht mit 800 uu/s im Winkel 45 Grad zur Blickrichtung diagonal über die Kante Boden -> Wand); Wavedash war schon da.

Zusammenfassung (51 Szenarien): alt 20 kaum / 18 leicht / 13 merklich, rs4 36 kaum / 8 leicht / 7 merklich. **Kein Szenario ist mit rs4 schlechter eingestuft als mit alt.**

| Szenario | alt: Position max (uu) | alt: Drehung max (Grad) | alt: Einstufung | rs4: Position max (uu) | rs4: Drehung max (Grad) | rs4: Einstufung |
|---|---:|---:|---|---:|---:|---|
| Beschleunigen ohne Boost (3 s Vollgas) | 4.8 | 0.5 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Beschleunigen mit Boost (3 s) | 10.4 | 0.5 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Bremsen aus 1800 uu/s (Gas rueckwaerts, 2 s) | 14.9 | 0.6 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Ausrollen aus 1800 uu/s ohne Gas (2 s) | 8.8 | 0.6 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 500 uu/s, Vollgas (3 s) | 21.5 | 2.3 | leicht spürbar | 0.3 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 1200 uu/s, Vollgas (3 s) | 35.0 | 3.9 | leicht spürbar | 0.4 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 2000 uu/s, Vollgas (3 s) | 78.1 | 6.2 | merklich | 1.0 | 0.0 | kaum spürbar |
| Powerslide-Kurve rechts aus 1400 uu/s (2 s) | 22.4 | 6.2 | leicht spürbar | 1.5 | 0.2 | kaum spürbar |
| Powerslide-Kurve rechts aus 1400 uu/s, nur 0,75 s (Anfangsphase) | 3.4 | 0.9 | kaum spürbar | 0.3 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 300 uu/s, Vollgas (3 s) | 18.2 | 1.8 | kaum spürbar | 0.3 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 900 uu/s, Vollgas (3 s) | 28.7 | 3.3 | leicht spürbar | 0.3 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 1700 uu/s, Vollgas (3 s) | 52.8 | 5.0 | leicht spürbar | 0.6 | 0.0 | kaum spürbar |
| Kurve rechts, 0.5 Lenkung, 1200 uu/s, Vollgas (3 s) | 64.7 | 2.5 | leicht spürbar | 0.3 | 0.0 | kaum spürbar |
| Kurve rechts, 0.3 Lenkung, 1200 uu/s, Vollgas (3 s) | 45.4 | 1.5 | kaum spürbar | 0.3 | 0.0 | kaum spürbar |
| Lenkwechsel: 1 s rechts, dann 1,5 s links, 1200 uu/s, Vollgas | 29.8 | 1.3 | kaum spürbar | 0.4 | 0.0 | kaum spürbar |
| Lenkwechsel: 0,5 s rechts, dann 1,5 s links, 500 uu/s, Vollgas | 15.7 | 1.5 | kaum spürbar | 0.3 | 0.0 | kaum spürbar |
| Powerslide rechts aus 1400 uu/s ohne Gas (1 s) | 5.0 | 1.1 | kaum spürbar | 0.5 | 0.0 | kaum spürbar |
| Powerslide rechts aus 1400 uu/s ohne Gas (3 s) | 13.7 | 1.6 | kaum spürbar | 1.7 | 0.2 | kaum spürbar |
| Powerslide rechts aus 1400 uu/s mit Boost (1 s) | 6.1 | 1.8 | kaum spürbar | 0.5 | 0.1 | kaum spürbar |
| Powerslide rechts aus 1400 uu/s mit Boost (3 s) | 84.9 | 5.1 | leicht spürbar | 2.3 | 0.3 | kaum spürbar |
| Powerslide rechts, halbe Lenkung, aus 1400 uu/s, Vollgas (2 s) | 16.9 | 4.3 | kaum spürbar | 1.5 | 0.1 | kaum spürbar |
| Kurve rechts, volle Lenkung, 1400 uu/s mit Boost (3 s) | 177.3 | 7.3 | merklich | 0.9 | 0.0 | kaum spürbar |
| Kurve rechts, volle Lenkung, 2000 uu/s mit Boost (3 s) | 180.2 | 7.9 | merklich | 1.2 | 0.1 | kaum spürbar |
| Rückwärts-Kurve rechts, volle Lenkung, -600 uu/s, Gas rückwärts (2 s) | 5.5 | 0.8 | kaum spürbar | 0.6 | 0.1 | kaum spürbar |
| Wandauffahrt: 1400 uu/s im Winkel 65 Grad auf die Seitenwand mit Rampe (2,2 s) | 16.0 | 2.5 | leicht spürbar | 1.0 | 0.1 | kaum spürbar |
| Wandauffahrt: 1400 uu/s fast senkrecht (85 Grad) auf die Seitenwand (1,9 s) | 27.2 | 2.1 | leicht spürbar | 1.1 | 0.3 | kaum spürbar |
| Rampenkante: Auto rutscht seitlich (45 Grad zur Blickrichtung) mit 800 uu/s diagonal ueber die Kante Boden -> Wand (2 s) | 6.8 | 0.6 | kaum spürbar | 0.1 | 0.0 | kaum spürbar |
| Landung: schraeg (20 Grad Nase runter, 10 Grad Roll) aus 400 uu Hoehe, 800 uu/s vorwaerts | 50.1 | 7.3 | merklich | 0.0 | 0.0 | kaum spürbar |
| Landung: gerade aus 400 uu Hoehe, 800 uu/s vorwaerts | 6.1 | 0.6 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Wavedash: Tippsprung aus 1000 uu/s, 0,1 s nach unten nicken, Vorwaerts-Flip kurz vor der Landung | 26.8 | 45.8 | merklich | 10.5 | 15.1 | merklich |
| Sprung kurz (3 Ticks gehalten), steht | 5.6 | 1.0 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Sprung lang (0,2 s und laenger gehalten), steht | 7.1 | 1.1 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Flip vorwaerts aus 1000 uu/s (Sprung, nach 0,17 s Flip) | 35.8 | 6.4 | leicht spürbar | 16.2 | 3.8 | leicht spürbar |
| Flip seitlich (rechts) aus 1000 uu/s | 30.1 | 6.8 | merklich | 4.9 | 3.0 | kaum spürbar |
| Flip vorwaerts aus dem Stand | 28.2 | 10.6 | leicht spürbar | 18.3 | 6.2 | leicht spürbar |
| Flip diagonal (vor + rechts) aus 1000 uu/s | 30.0 | 3.9 | leicht spürbar | 17.7 | 2.1 | kaum spürbar |
| Flip rueckwaerts aus 1000 uu/s | 26.5 | 8.5 | leicht spürbar | 5.2 | 4.4 | leicht spürbar |
| Flip vorwaerts aus 1500 uu/s | 36.4 | 6.4 | leicht spürbar | 16.7 | 3.9 | leicht spürbar |
| Flip vorwaerts aus 2300 uu/s | 15.4 | 4.6 | leicht spürbar | 21.0 | 2.1 | kaum spürbar |
| Air Roll voll (rechts) 1 s in der Luft aus 1500 uu Hoehe | 0.0 | 0.0 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Nicken voll (Nase runter) 1 s in der Luft aus 1500 uu Hoehe | 0.0 | 0.0 | kaum spürbar | 0.0 | 0.0 | kaum spürbar |
| Dachlandung: flach (Roll 180 Grad) aus 150 uu Hoehe, Fall ohne Eingaben (2 s) | 16.2 | 4.6 | leicht spürbar | 16.2 | 4.6 | leicht spürbar |
| Dachlandung: flach (Roll 180 Grad) aus 300 uu Hoehe, Fall ohne Eingaben (2 s) | 18.8 | 9.9 | leicht spürbar | 18.9 | 9.8 | leicht spürbar |
| Dachlandung: flach (Roll 180 Grad) aus 600 uu Hoehe, Fall ohne Eingaben (2 s) | 46.8 | 5.7 | merklich | 46.8 | 5.7 | merklich |
| Dachlandung: schraeg (Roll 165, Nase 10 Grad runter) aus 300 uu Hoehe (2 s) | 19.8 | 18.2 | merklich | 21.0 | 18.4 | merklich |
| Dachlandung: flach aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s) | 7.6 | 11.7 | leicht spürbar | 7.6 | 11.7 | leicht spürbar |
| Seitenlandung: Roll 90 Grad aus 300 uu Hoehe (2 s) | 29.8 | 66.6 | merklich | 21.5 | 58.0 | merklich |
| Seitenlandung: Roll 90 Grad aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s) | 84.6 | 54.5 | merklich | 28.7 | 36.2 | merklich |
| Nasenlandung: Nase 80 Grad nach unten aus 300 uu Hoehe (2 s) | 51.6 | 31.1 | merklich | 49.6 | 29.5 | merklich |
| Nasenlandung: Nase 60 Grad nach unten aus 300 uu Hoehe mit 800 uu/s vorwaerts (2 s) | 49.7 | 5.2 | merklich | 28.4 | 5.0 | leicht spürbar |
| Wandkontakt: Seite 90 Grad zur Wand, 600 uu/s gegen die Wand in 500 uu Hoehe, Fall (2 s) | 102.0 | 128.4 | merklich | 100.2 | 40.2 | merklich |

Ursachen und Reste:
- **Boden, Wand, Kurven, Powerslide, Sprünge, Landungen auf den Rädern:** rs4 liegt bei 0 bis 2 uu Abweichung (RocketSim rechnet in float32, wir in float64; mehr Unterschied ist nicht zu erwarten). Alle früheren Fahr-Reste (Eindrehen, stationäre Gierrate −1 %, Kurve mit Boost 177 uu, Landung schräg 50 uu, Wandauffahrt 16-27 uu, Sprung-Spitzen) sind weg, weil sie Folgen des Punkt-Modells waren.
  Entscheidend waren die genauen Details aus dem Quelltext: Reibungsimpulse mit Gas/Haftung/Lenkwinkel vom VORtick (`updateVehicleFirst` vor `_UpdateWheels`), `m_eff` je Rad aus dem echten Kontaktpunkt (mit Höhe), Angriff der Reibung in der Fahrzeugebene,
  Rollreibung `113,74/3`, Antrieb/4 je Rad mit Antriebskurve /4 bei < 3 Rädern, `m_extraPushback` (bleibt in RS bis zum nächsten Strahl ohne Treffer stehen, bewusst so nachgebaut), Flip-Drehmoment auch bei 1-2 Rädern.
- **Flips (Position 5-21 uu, Lage ≤ 6 Grad):** gut, aber nicht exakt. Bei Vorwärts-Flips schlägt die Nase mitten im Flip auf den Boden (Hitbox gegen Boden); der Stoß fällt bei uns etwas anders aus (Kontakt-Näherung, s. u.).
- **Wavedash (Lage 15 Grad, Position 10 uu, vorher 46 Grad / 27 uu):** der Radkontakt bremst die Flip-Drehung jetzt wie in RS (1-2 Räder + Flip-Drehmoment). Rest: Aufsetzen der Hitbox-Nase im Moment des Landens, siehe unten.
- **Hitbox gegen Boden/Wand (Dach-, Seiten-, Nasenlandung, Wandkontakt in der Luft; weiterhin "merklich" bei Dach 600 uu, Dach schräg, Seite, Nase 80 Grad, Wand-Fall):** unverändert die Näherung `worldContact` (Sequential Impulses, Restitution nur im ersten Berührtick, Rückprall 2-3x zu groß, Ruhelage 0,6 uu höher, RS "zittert" mit ±10 uu/s und rutscht mit ~25 uu/s).
  Neu für rs4: Räder zählen nicht als Körper, Kontakt schon unter 2 uu Abstand (Bullet-Kontaktabstand, Annäherung bis gap/dt erlaubt). Das verbesserte Seitenlandung (Lage 67 -> 58 Grad, mit Tempo 85 -> 29 uu), Wand-Fall (Lage 128 -> 40 Grad) und Nase 60 Grad (50 -> 28 uu).
  Ursache der Reste: Bullet legt Box-gegen-Dreiecksnetz-Kontakte als einzelne, über mehrere Ticks gesammelte Punkte mit Aufwärmen der Impulse (Warmstart) an und löst Reibung als zwei Pyramiden-Richtungen; unser Solver nimmt alle tiefen Ecken gleichzeitig mit Reibungskreis. Das exakt nachzubauen war nicht Teil von Phase 1.
- **Nicht gemessen / bewusst offen:** Strahlen nur gegen die Arena (kein Flip-Reset am Ball, nicht auf Ball/Auto fahren), Ball-Auto, Auto-Auto und Bots/Netz/Darstellung laufen noch mit den alten Annahmen (Phase 2/3). Rechenzeit rs4 ~3,6 µs je Auto und Tick (alt ~1,3 µs).

## Auto-Kontakte (rs4, Phase 2, 2026-12-05)
Neu in `js/carbox.js` / `js/physics.js` / `js/vehicle.js` (nur Modell rs4, das alte Modell ist unverändert):
- **Ball gegen Auto:** der Gegenimpuls aus `carBall` wirkt voll auf `vel` und `ang` (Box-Trägheit inkl. Gieren), am Boden und in der Luft (Bullet-Starrkörper). Der Ball-Extra-Impuls (`_OnHit`) bleibt.
- **Auto gegen Auto:** zwei Box-Starrkörper, Masse 180/180, Trägheit der Box. Kontaktpunkte per SAT mit Flächen-Clipping (bis 8 Punkte) bzw. ein Punkt bei Kante-Kante (wie `btBoxBoxDetector`). Löser wie Bullet: Normalimpulse mit Akkumulation (10 Durchgänge, erst alle Normal-, dann alle Reibungsimpulse), Restitution 0,1 nur über 0,2 BT/s Annäherung, Reibung 0,09 (`CARCAR_COLLISION_FRICTION`, neu in `rl.js`), **eine** Reibungsrichtung je Punkt wie Bullet ohne `SOLVER_USE_2_FRICTION_DIRECTIONS` (Richtung = tangentiale Relativgeschwindigkeit am Punkt vor dem Lösen, sonst `btPlaneSpace1`). Bump/Demo: gleiche Bedingungen wie `_BtCallback_OnCarCarCollision` (Front-Kontakt an irgendeinem Punkt > 64,5 uu, schneller auf das Opfer zu, Pause 0,25 s, Schub nach dem Stoß mit dem Tempo davor), `still` (Online-Vorhersage) unverändert.
- **Radstrahlen gegen andere Autos:** Strahl gegen orientierte Box, nächster Treffer aller Körper zählt. Wie beim Ball: Normale = Boxfläche, kein `m_extraPushback`, kein Weltkontakt (Sticky nur bei Arena), Federgeschwindigkeit nur vom eigenen Chassis, Seitenreibung mit Relativgeschwindigkeit zum anderen Auto und dessen Masse/Trägheit im Nenner (`resolveSingleBilateral`); alle Impulse (Feder, Reibung) wirken nur auf das eigene Chassis (`btVehicleRL.cpp`: `m_chassisBody->applyImpulse`), das getroffene Auto bekommt nichts. Bodenkontakt zählt ab 3 Radstrahlen auch auf einem Auto.

Messung (`node tools/rsvergleich/vergleich.mjs --model=rs4 rempler_frontal rempler_mittig rempler_seitlich rempler_fahrend rempler_gleiten auf_auto auf_auto_versetzt`; `rs_main.cpp` kann jetzt ein zweites Auto `car2 ...`, Team Orange, ohne Eingaben; jede Zeile gibt es für Auto 1 und `_b` = Auto 2):

| Szenario | Auto 1: Position max (uu) / Drehrate (uns/RS rad/s) / Einstufung | Auto 2: Position max (uu) / Drehrate (uns/RS) / Einstufung |
|---|---|---|
| Rempler frontal, 30 uu versetzt, 1000 uu/s | 2,9 / 2,4 / 3,0 / kaum spürbar | 48,9 / 2,4 / 3,0 / merklich |
| Rempler frontal mittig | 2,0 / 0,1 / 0,3 / kaum | 12,4 / 0,7 / 0,8 / kaum |
| Rempler seitlich (T-Stoß) | 1,8 / 0,3 / 0,5 / kaum | 15,1 / 2,1 / 2,2 / leicht |
| Rempler Heck (1400 auf 600 uu/s) | 0,3 / 0,3 / 0,5 / kaum | 10,1 / 2,4 / 2,6 / kaum |
| Rempler schräg 40 Grad in die Flanke | 3,0 / 1,9 / 2,3 / kaum | 59,9 / 2,5 / 3,1 / merklich |
| Auto fällt auf das Dach eines anderen Autos | 0,1 / – / kaum | 0,0 / – / kaum |
| ... schräg (Nase 15 Grad) auf das Dach | 0,5 / 3,9 / 4,0 / kaum | 0,0 / – / kaum |

Die 51 früheren Szenarien sind unverändert (36 kaum / 8 leicht / 7 merklich); mit den neuen: 47 kaum / 9 leicht / 9 merklich.
- **Auf dem Auto stehen/fahren:** Landung auf einem Auto stimmt auf 0,1-0,5 uu mit RS (die Feder trägt, die Hitbox berührt nicht).
- **Rempler:** Auto 1 (Angreifer) passt gut. Beim Opfer dreht RS stärker (Gier z. B. 13 statt 8 Grad, Position bis 60 uu nach 2 s). Erste Ursache gefunden: In Bullet läuft pro Schritt `Kontakte lösen -> Lage integrieren -> Fahrzeug-Impulse (updateActions)`, bei uns `Fahrzeug-Impulse -> Lage integrieren -> Kontakte lösen`; die Radreibung dämpft die Drehung nach dem Stoß bei uns also schon, bevor sie in die Lage eingeht (RS: erst danach), und die Antwort erscheint bei uns einen Tick früher in der Geschwindigkeit (Tempo-Spitze 900 uu/s für 1 Tick). Ein exakter Nachbau bräuchte einen geteilten Schritt (erst Strahlen/Impulse und Kräfte aller Autos, dann Kontakte, dann Integration) und ist nicht umgesetzt. Ohne eigene Reibungsrichtung wie in Bullet (Reibung als Coulomb-Kreis) wäre es deutlich schlechter gewesen (Gier 5 statt 8 Grad).
- Ohne Messung gegen RS: Ball gegen Auto am Boden mit Gieren (nur Test `autokontakt.test.mjs`, RS-Szenario mit bewegtem Ball fehlt in `rs_main.cpp`).
