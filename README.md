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

## Lokal starten

Im Projektordner einen einfachen Server starten:

```
python -m http.server 8000
```

Dann http://localhost:8000 im Browser öffnen.

Hinweis: Ein Doppelklick auf `index.html` geht nicht, weil das Spiel ES-Module nutzt.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Fremdbibliotheken und Schriften siehe [THIRD-PARTY.md](THIRD-PARTY.md).
