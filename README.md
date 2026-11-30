# Rocket René

3D-Autofußball im Browser, läuft auf PC, iPad und mit Controller.

## Spielen

https://gubi-org.github.io/rocket-rene/

## Steuerung

| Aktion | Tastatur + Maus | Controller |
|---|---|---|
| Gas / Rückwärts | `W` `S` | `RT` `LT` |
| Lenken, in der Luft neigen | `A` `D` `W` `S` | Linker Stick |
| Springen (2x = Doppelsprung) | Rechtsklick oder `J` | `A` |
| Flip: 2x springen + Richtung | `J` + `W`/`A`/`S`/`D` | `A` + Stick |
| Boost (halten) | Linksklick oder `K` | `B` |
| Drift / Air Roll | `Shift` | `X` |
| Air Roll links / rechts | `Q` `E` | `LB` `RB` |
| Ball-Cam an/aus | Leertaste | `Y` |
| Quick Chat · Pause · Ton | `1`-`4` · `Esc` · `M` | `Start` |

**Touch (iPad):** Mit dem linken Daumen irgendwo links auflegen und ziehen. Nach oben, links oder rechts gibt Gas und lenkt, nach unten fährt René rückwärts. Ein Tipp springt, zweimal tippen ist Doppelsprung. Boost gedrückt halten, Drift halten. Am besten das iPad quer halten.

## Controller

Standard-Belegung wie Rocket League: **RT** Gas, **LT** Bremse/Rückwärts, **linker Stick** lenken und in der Luft neigen, **A** Sprung, **B** Boost, **X** Drift/Air Roll, **Y** Ball-Cam, **LB/RB** Air Roll links/rechts, **Start** Pause, **Steuerkreuz** Quick Chat.

Menüs: Steuerkreuz oder linker Stick bewegt den Fokus, **A** bestätigt, **B** geht zurück. In der Garage wechseln links/rechts das Auto, **LB/RB** den Fahrer, **X** wählt aus.

iPad (Bluetooth oder USB-C): Safari meldet den Controller erst nach dem Verbinden **und** einem ersten Tastendruck. Danach blendet das Spiel die Touch-Knöpfe aus; eine Berührung bringt sie zurück. Vibration gibt es nur, wenn Browser und Controller sie anbieten (auf dem iPad meist nicht). Sie lässt sich in den Einstellungen (`vibration`) ausschalten.

## Maßstab

Ball, Arena und Boost-Pads stehen im Größenverhältnis von Rocket League. Es gibt einen Umrechnungsfaktor `UU = 2,6 / 91,25` (in `js/config/constants.js`): Der Ballradius von 91,25 Unreal Units (uu) ist 2,6 Spiel-Einheiten, also ist 1 Spiel-Einheit = 91,25 / 2,6 ≈ 35,1 uu ≈ 35 cm. Alle Rohwerte in uu stehen in `js/config/rl.js`, die Spielwerte werden daraus abgeleitet.

Quellen (nur öffentliche Zahlen, nichts aus Spieldateien): RocketSim `RLConst.h` (MIT-Lizenz), RLBot-Wiki "Useful game values", rlgym "game values". Das betrifft Arena (4096 / 5120 / 2048 uu), Tore, Boost-Pads (6 große, 28 kleine), Anstoß- und Respawn-Plätze.

Eine Näherung: Die echten Kollisionsformen der Arena sind nicht öffentlich. Die Ecken sind 45°-Schrägen mit 1152 uu Katheten, die Rampen am Boden und an der Decke haben 256 uu Höhe und sind Viertelkreise, und die Kanten zwischen Wand und Schräge sind mit 300 uu gerundet. Das ist ein eigener Entwurf, kein Abbild der echten Maße.

## Lokal starten

Im Projektordner einen einfachen Server starten:

```
python -m http.server 8000
```

Dann http://localhost:8000 im Browser öffnen.

Hinweis: Ein Doppelklick auf `index.html` geht nicht, weil das Spiel ES-Module nutzt.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Fremdbibliotheken und Schriften siehe [THIRD-PARTY.md](THIRD-PARTY.md).
