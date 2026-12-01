# Rocket René

3D-Autofußball im Browser, läuft auf PC, iPad und mit Controller.

## Spielen

https://rocketrene.gubicraft.de/ (auch: https://gubi-org.github.io/rocket-rene/)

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
| FPS-Anzeige an/aus | `F3` | – |
| Quick Chat · Pausenmenü · Ton | `1`-`4` · `Esc` oder `P` · `M` | `Start` |

**Pausenmenü** (`Esc`, `P`, `Start` oder der Knopf oben rechts auf Touch): Weiter, Einstellungen (dieselben wie im Hauptmenü, Änderungen gelten sofort), Spielstand sichern oder laden, Spiel verlassen (mit Rückfrage). Offline hält das Spiel an. Online läuft es weiter, dein Auto steht dabei still. Der Spielstand ist auch im Hauptmenü unter „Spielstand“ erreichbar.

**Touch (iPad):** Mit dem linken Daumen irgendwo links auflegen und ziehen. Nach oben, links oder rechts gibt Gas und lenkt, nach unten fährt René rückwärts. Ein Tipp springt, zweimal tippen ist Doppelsprung. Boost gedrückt halten, Drift halten. Am besten das iPad quer halten.

## Controller

Standard-Belegung wie Rocket League: **RT** Gas, **LT** Bremse/Rückwärts, **linker Stick** lenken und in der Luft neigen, **A** Sprung, **B** Boost, **X** Drift/Air Roll, **Y** Ball-Cam, **LB/RB** Air Roll links/rechts, **Start** Pause, **Steuerkreuz** Quick Chat.

Menüs: Steuerkreuz oder linker Stick bewegt den Fokus, **A** bestätigt, **B** geht zurück. In der Garage wechseln links/rechts das Auto, **LB/RB** den Fahrer, **X** wählt aus.

iPad (Bluetooth oder USB-C): Safari meldet den Controller erst nach dem Verbinden **und** einem ersten Tastendruck. Danach blendet das Spiel die Touch-Knöpfe aus; eine Berührung bringt sie zurück. Vibration gibt es nur, wenn Browser und Controller sie anbieten (auf dem iPad meist nicht). Sie lässt sich in den Einstellungen (`vibration`) ausschalten.

## Online spielen

Bis zu 6 Spieler, 1v1 bis 3v3, direkt zwischen den Browsern (WebRTC über PeerJS).

1. **Raum erstellen:** In der Lobby "Raum erstellen". Es erscheint ein 5-stelliger **Raumcode** (z. B. `K7M2Q`) und ein **Einladungslink** (`...#raum-K7M2Q`).
2. **Beitreten:** Die anderen öffnen den Link, oder sie geben den Code in der Lobby unter "Raum beitreten" ein.
3. **Aufstellung:** Der Host stellt Modus, Spielzeit und Schwierigkeit ein. Jedes Team kann mit **Bots aufgefüllt** werden (pro Team an/aus). Ohne Bots geht auch 2 gegen 1, wenn jedes Team mindestens einen Spieler hat.
4. **Während des Spiels:** Der Host rechnet das ganze Spiel, die anderen schicken ihre Eingaben und sehen den Spielstand des Hosts. Verlässt jemand das Spiel, übernimmt ein Bot (wenn das Team Bots haben darf) oder der Platz bleibt leer. Wer später beitritt, ersetzt einen Bot oder schaut zu. Bleibt ein Team ganz ohne Spieler, endet das Spiel.
5. **Nach dem Spiel:** Der Host startet "Nochmal" (gleiche Aufstellung) oder geht zurück in die Lobby. Alle anderen können "Nochmal" wünschen.

**Wichtig für den Host:** Der Host-Tab muss **offen und sichtbar** bleiben, solange gespielt wird. Der Host rechnet das ganze Spiel; ist sein Tab im Hintergrund, steht das Spiel (die Mitspieler sehen "Host pausiert"). Also: Link teilen, dann gleich zurück in den Tab. Die Verbindung selbst bricht dabei nicht ab (Lebenszeichen laufen über Timer, in der Lobby 30 s, im Spiel 12 s Toleranz). Ein **Mitspieler darf kurz den Tab wechseln**: sein Auto fährt dann neutral weiter, er fliegt nicht raus.

**Verbindung testen:** Auf der Online-Seite (und im Raum unter "Mehr") prüft der Knopf, ob der Verbindungsserver erreichbar ist und WebRTC (STUN/TURN) in deinem Netz klappt. Grün = bereit, Gelb = könnte Probleme geben, Rot = wahrscheinlich blockiert (dann Handy-Hotspot probieren).

**FPS-Anzeige:** Einstellungen, Grafik, oder `F3` (PC). Läuft auf allen Geräten; die automatische Qualität gibt es nur auf Touch.

Quick Chat (`1`-`4`) und Scoreboard (`Tab`) funktionieren online wie offline. Siege, Tore und Spiele zählen für den Fortschritt, dazu die "Online-Spiele" für Online-Skins.

**Technik:** Host-Spiel mit 120 Hz, Snapshots ca. 30 pro Sekunde. Das **eigene Auto wird vorhergesagt** (Client-Prediction): Dein Browser rechnet es mit derselben Physik sofort selbst, jede Eingabe hat eine Nummer und geht gebündelt an den Host. Der Host bleibt maßgeblich: Mit jedem Snapshot bekommt dein Browser den Host-Stand deines Autos samt der zuletzt verarbeiteten Eingabe, übernimmt ihn und rechnet die noch unbestätigten Eingaben erneut. Kleine Abweichungen werden unmerklich in ca. 0,1-0,2 s ausgeglichen, große (Demo, Anstoß, Rempler) sofort gesetzt. Ball und andere Autos werden **nicht** vorhergesagt, sondern mit etwa 100 ms Verzögerung interpoliert; Zusammenstöße und Boost-Pads entscheidet der Host. Mit `prediction:false` in `js/config/net.js` lässt sich die Vorhersage abschalten. Alle Adressen und Zeiten (auch Ping/Timeout) stehen ebenfalls dort.

**Bei Verbindungsproblemen:**
- Beide Seiten die gleiche Spielversion? Bei "Andere Spielversion" die Seite neu laden (`Strg+F5`, im Safari neu laden).
- Manche **Schul- und Firmen-WLANs blockieren WebRTC**. Dann hilft ein **Handy-Hotspot** (am besten bei allen) oder ein anderes WLAN.
- "Raum nicht gefunden": Code prüfen, der Host muss die Seite offen lassen (der Raum verschwindet, wenn der Host die Seite schließt).
- Verbindung hängt: Seite neu laden, neuen Raum erstellen.

**Hinweis:** Der Verbindungsaufbau läuft über den **öffentlichen PeerJS-Server** und öffentliche STUN/TURN-Server, ohne Garantie auf Verfügbarkeit. Wer einen eigenen Server oder TURN-Server hat, trägt ihn in `js/config/net.js` ein.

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

## Neue Version veröffentlichen

GitHub Pages cached Dateien einige Minuten. Damit ein Browser nach einem Update nicht alte und neue Module mischt (Spiel startet nicht), lädt `index.html` alle Skripte über eine **versionierte Import-Map** (`?v=<GAME_VERSION>`). Dafür:

1. `GAME_VERSION` in `js/config/version.js` erhöhen.
2. `node tools/importmap.mjs` ausführen (schreibt Import-Map und `?v=` in `index.html` und `vorschau.html` neu; nach neuen oder gelöschten JS-Dateien ebenfalls nötig).
3. Tests laufen lassen (`node tests/<name>.test.mjs`, darunter `importmap.test.mjs`).
4. Commit und Push.

Import-Maps brauchen Safari/iOS 16.4 oder neuer (Chrome 89+, Firefox 108+). Auf älteren iPads startet das Spiel nicht.

## Datenschutz

Auf der echten Seite (rocketrene.gubicraft.de) zählt der Zähler [GoatCounter](https://www.goatcounter.com) Besuche und ein paar Ereignisse (Spielstart offline, Online-Raum erstellt oder beigetreten, Spiel beendet). Er arbeitet ohne Cookies und ohne persönliche Daten: keine Namen, keine Raumcodes, keine IP-Adressen in der Auswertung. Lokal und in Vorschauen wird nichts gezählt, und das Spiel läuft auch, wenn der Zähler blockiert ist. Code und Host stehen in `js/config/stats.js`. Das Zählskript `count.js` liegt selbst gehostet unter `vendor/goatcounter/` (ISC-Lizenz), es wird nichts von fremden Servern nachgeladen.

**Konten (optional):** Wer möchte, legt mit Name und Passwort ein Konto an. Dann liegen Fortschritt (Zähler, Auto, Fahrer, Einstellungen) und eine kleine Statistik bei [Supabase](https://supabase.com); es gibt keine E-Mail-Adresse. Ohne Konto bleibt alles im lokalen Speicher des Browsers, und das Spiel läuft auch, wenn Supabase nicht erreichbar ist. Ohne gespeicherte Anmeldung wird Supabase gar nicht kontaktiert; die Bibliothek wird erst beim Anmelden oder Registrieren geladen. Der Publishable key in `js/config/supabase.js` ist für den Browser gedacht und öffentlich; ein Secret key gehört nie ins Repo. Beim Registrieren muss man die Datenschutzhinweise bestätigen (auch in der Datenbank geprüft). Passwort ändern und Konto löschen gehen direkt im Konto-Dialog; dabei bleibt der lokale Fortschritt im Browser erhalten. Zum Schutz vor Bots prüft [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/) beim Registrieren, Anmelden, Passwort-Ändern und Konto-Löschen; das Skript von Cloudflare wird erst geladen, wenn man eines dieser Formulare benutzt (nicht beim Start, nicht beim bloßen Öffnen des Konto-Dialogs, nicht bei gespeicherter Anmeldung). Der Site key in `js/config/captcha.js` ist öffentlich. **Einrichtung:** In Supabase unter Authentication > Bot and Abuse Protection CAPTCHA mit Turnstile einschalten; der Secret key gehört nur ins Supabase-Dashboard, nie ins Repo. Alles Weitere steht in `datenschutz.html`.

**Einrichtung der Datenbank:** `supabase/schema.sql` baut alles neu auf; für ein bestehendes Projekt einmal `supabase/migration-konto.sql` im SQL Editor ausführen (Konto selbst löschen, Datenschutz-Bestätigung im Trigger). Die Datenbank prüft bei der Registrierung selbst, dass die technische Adresse zum Namen passt, nur erwartete Angaben mitkommen und die Datenschutzhinweise bestätigt sind; den Zeitpunkt der Zustimmung setzt der Server. Danach die Prüf-Abfragen oben in `supabase/schema.sql` ausführen.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Fremdbibliotheken und Schriften siehe [THIRD-PARTY.md](THIRD-PARTY.md).

## Konten verwalten (Admin)

Für das Verwalten brauchst du Node 18 oder neuer und den Secret key des Projekts: `tools/.env.example` nach `tools/.env.local` kopieren und den Key (Project Settings, API Keys) eintragen. Die Datei steht in `.gitignore` und darf nie committet werden.

```
node tools/admin.mjs liste              # alle Konten mit Statistik
node tools/admin.mjs passwort NAME      # neues Zufallspasswort setzen
node tools/admin.mjs sperren NAME       # Konto sperren
node tools/admin.mjs entsperren NAME    # Sperre aufheben
node tools/admin.mjs loeschen NAME      # Konto löschen (mit Rückfrage)
```
