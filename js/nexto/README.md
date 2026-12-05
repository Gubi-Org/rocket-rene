# Nexto in Rocket René (Stufe „Schwer“)

Nexto ist ein per Reinforcement Learning trainierter Rocket-League-Bot (etwa Grand-Champion-Niveau) von den
Necto/Nexto-Entwicklern (Rolv-Arild u. a., https://github.com/Rolv-Arild/Necto). Hier ist er nach JavaScript
übertragen: ohne Bibliothek, ohne Netz-Server, die Rechnung läuft im Browser.

**Lizenz:** dieser Ordner steht unter CC BY-NC-SA 4.0 (nur nicht kommerziell, Namensnennung, gleiche Bedingungen), siehe `LICENSE`.
Der Rest des Spiels steht unter MIT.

## Dateien

| Datei | Inhalt |
|---|---|
| `nexto.js` | Einstieg: `nextoLoad()`, `nextoLoadFrom(buf)`, `nextoReady()`, `nextoBot(c, dt)`; Takt (alle 8 Physik-Ticks, 15 Entscheidungen/s), Anstoß-Folge, Zustand je Auto in `c.nexto` |
| `net.js` | Netz (Perceiver mit Attention, 2 Blöcke, 128 Breite) in reinem JS, `parseWeights`, `makeNet` |
| `obs.js` | Beobachtung wie im Original (RL-Einheiten und -Achsen, Orange gespiegelt, relativ zum eigenen Auto, 34 Pads in RLGym-Reihenfolge) |
| `actions.js` | Aktionstabelle (90 Aktionen), Auswahl (argmax / Stichprobe), Übersetzung nach `c.input` |
| `nexto-weights.bin` | Gewichte, float32, ca. 1,8 MB |

## Verhalten

- Entscheidet 15-mal pro Sekunde (Tick-Skip 8 bei 120 Hz), dazwischen hält er die Aktion.
- Wählt immer die beste Aktion (argmax). Nur beim Anstoß wird aus der Verteilung gezogen, und der Anstoß-Nehmer auf der
  Diagonale fährt die feste Speedflip-Folge des Originals (für die andere Diagonale gespiegelt). Einstellungen: `OPT` in `nexto.js`.
- Bots laufen online nur auf dem Host; der Zufall beim Anstoß ist deshalb unkritisch.

## Gewichte neu erzeugen

```
python -I tools/nexto/convert.py <nexto-model.pt> js/nexto/nexto-weights.bin
```

Das Werkzeug braucht nur die Python-Standardbibliothek (zipfile, pickle) und führt nichts aus dem Modell aus.
`tools/nexto/referenz.py` ist ein unabhängiger Python-Nachbau (Beobachtung und Netz) für `tests/nexto.test.mjs`.
