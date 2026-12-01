# Fremdbibliotheken und Schriften

Diese Fremdbestandteile liegen im Ordner `vendor/`.

| Name | Version | Lizenz | Datei | Lizenztext |
|---|---|---|---|---|
| Three.js (npm `three`) | r128 (0.128.0) | MIT | `vendor/three/three.module.js` | `vendor/three/LICENSE` |
| PeerJS | 1.5.5 | MIT | `vendor/peerjs/peerjs.min.js` | `vendor/peerjs/LICENSE` |
| Russo One (`@fontsource/russo-one` 5.3.0) | 5.3.0 | SIL OFL 1.1 | `vendor/fonts/russo-one-latin-400-normal.woff2` | `vendor/fonts/OFL-RussoOne.txt` |
| Exo 2 (`@fontsource/exo-2` 5.3.0) | 5.3.0 | SIL OFL 1.1 | `vendor/fonts/exo-2-latin-500-normal.woff2`, `exo-2-latin-700-normal.woff2`, `exo-2-latin-800-italic.woff2`, `exo-2-latin-900-italic.woff2` | `vendor/fonts/OFL-Exo2.txt` |
| Supabase JS (`@supabase/supabase-js`, mit auth-js, postgrest-js, realtime-js, storage-js, functions-js, phoenix, iceberg-js, tslib) | 2.120.0 | MIT (tslib: 0BSD) | `vendor/supabase/supabase.mjs` (mit esbuild zu einer ESM-Datei gebündelt, wird nur bei Bedarf geladen) | `vendor/supabase/LICENSE` |
| GoatCounter `count.js` (Besucherzähler-Skript, unverändert) | ohne Versionsnummer, Stand 2026-12-01 (Quelle: https://gc.zgo.at/count.js, SHA-256 `792b7abd26c1fb6ae62906833e09a301251e2641816e69e4f95aba518f3fe3f0`) | ISC | `vendor/goatcounter/count.js` (wird nur auf rocketrene.gubicraft.de geladen) | `vendor/goatcounter/LICENSE` |

Hinweis: Die Zählung selbst geht an GoatCounter (rocketrene.goatcounter.com). Der Online-Modus nutzt zusätzlich den öffentlichen PeerJS-Server sowie STUN-Server von Google, Cloudflare und Twilio. Die optionalen Spielerkonten nutzen den Dienst Supabase (siehe `datenschutz.html`).
