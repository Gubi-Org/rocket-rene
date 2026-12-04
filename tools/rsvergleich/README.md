# rsvergleich: unsere Fahrphysik gegen RocketSim messen

Reines Messwerkzeug, kein Teil des Spiels. Dieselben Eingaben laufen durch `js/physics.js` (`updateCar`) und durch
[RocketSim](https://github.com/ZealanL/RocketSim) (MIT, vier Rad-Strahlen wie `btVehicleRL`); danach werden Position, Tempo und Lage verglichen.
Ergebnis und Einschätzung: `ERGEBNIS.md`.

## Voraussetzungen (Windows)

- Visual Studio Build Tools (MSVC, CMake, Ninja) unter `C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools` (Pfad steht in `build.cmd`)
- Node.js (für `vergleich.mjs`)
- Der RocketSim-Quelltext liegt **nicht** im Repo (steht in `.gitignore`). Einmalig holen (nur Quelltext, keine Spieldateien):

```
git clone --depth 1 https://github.com/ZealanL/RocketSim tools/rsvergleich/RocketSim
```

(Getestet mit Stand `c2baacb`.) RocketSim braucht hier keine Rocket-League-Meshes: Die Arena ist `GameMode::THE_VOID` (leer), Boden, Wand und Rampe baut `rs_main.cpp` selbst.

## Bauen

Aus dem Projektordner:

```
tools\rsvergleich\build.cmd
```

Das ruft `vcvars64.bat`, CMake und Ninja auf und erzeugt `tools\rsvergleich\build\bin\rs_main.exe` (rund 100 Dateien, dauert ein paar Minuten, danach nur noch Sekunden).
Ordner `build/` und `out/` stehen in `.gitignore`.

## Starten

```
node tools/rsvergleich/vergleich.mjs              # alle Szenarien
node tools/rsvergleich/vergleich.mjs flip_vor wand   # nur bestimmte (Namen stehen in vergleich.mjs, Liste S)
node tools/rsvergleich/vergleich.mjs --model=rs4     # neues Vier-Rad-Modell (js/vehicle.js), Dateien mit Endung -rs4
```

Ausgabe: Tabelle auf der Konsole, `out/tabelle.md`, je Szenario `out/<name>.szenario.txt` (Eingaben und Startzustand), `out/<name>.ours.csv` und `out/<name>.rs.csv`
(Zeitreihe je Tick: Position, Tempo, Vorwärts-/Oben-Vektor, Boost, Bodenkontakt; beide Seiten in unseren Achsen und uu).

Ein einzelnes Szenario ohne Node nur durch RocketSim: `tools\rsvergleich\build\bin\rs_main.exe out\flip_vor.szenario.txt` (Dateiformat im Kopf von `rs_main.cpp`).

## Was wird verglichen, was muss gleich sein

- 120 Hz auf beiden Seiten, Octane, Boost-Menge und Sprung-Zustand gleich (steht im Szenario).
- Konstanten: `vergleich.mjs` liest `RocketSim/src/RLConst.h` ein und prüft 28 Werte aus `js/config/rl.js` auf Gleichheit (Ausgabe "Konstanten ... 28 von 28 gleich").
- Geometrie: Boden eben (beide). Seitenwand bei x = 4096 uu mit Viertelkreis-Rampe, Radius 256 uu (wie `js/sdf.js`, Profil wird gegen `sdf()` geprüft); in RocketSim ein Dreiecksnetz mit 64 Facetten
  (Sehnenfehler unter 0,02 uu) plus Boden- und Wandebene. Keine Ecken, Decke, Tore, Pads, Ball, zweites Auto.
- Achsen: unser (x, y hoch, z) = RocketSim (x, z, y hoch); Nicken > 0 (Nase runter) = RocketSim Pitch < 0; Lenken zählt auch als Gieren. Die Umrechnung steckt nur in `rs_main.cpp`
  (Kopfkommentar); `vergleich.mjs` warnt, wenn der Startzustand beider Seiten nicht übereinstimmt.
- Gemessen wird gegen die gefederte Karosserie (`bodyPose`), weil RocketSim ebenfalls den gefederten Körper meldet.

## Eigene Szenarien

In `vergleich.mjs` ein `add({...})` anhängen: Startort, Gierwinkel, Tempo, Boost, Eingaben je Tick (`in: t => ({throttle, steer, pitch, roll, boost, slide, jump})`).
Eingaben in unserer Konvention (Nicken > 0 = Nase runter, `jump` = gehalten).

## Lizenz

RocketSim und Bullet stehen unter der MIT- bzw. zlib-Lizenz (jeweils im Quelltext-Ordner `RocketSim/`). Es werden nur Zahlen und Quelltext aus öffentlichen Repos benutzt, nichts aus Spieldateien von Rocket League.
