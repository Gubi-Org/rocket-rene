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
