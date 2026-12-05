/* ---------- Online-Einstellungen ----------
   Der Server (PeerJS-Cloud) vermittelt nur den Verbindungsaufbau; die Spieldaten laufen direkt zwischen den Browsern (WebRTC). */
import {GAME_VERSION} from './version.js';
export const NET={
  /* Eigener PeerJS-Server (optional). Leer = öffentlicher PeerJS-Cloud-Server (0.peerjs.com), ohne Garantie. */
  server:null, /* z. B. {host:'peer.example.org',port:443,path:'/',secure:true} */
  /* ICE: mehrere öffentliche STUN-Server (Adresse im Internet herausfinden). Der TURN-Relay-Server von PeerJS ist der Standard von PeerJS 1.5.5
     (Zugangsdaten stehen öffentlich in der Bibliothek). Wer einen eigenen TURN-Server hat (hilft bei strengen Schul-WLANs), trägt ihn unten ein:
     {urls:'turn:mein.server:3478',username:'...',credential:'...'} */
  iceServers:[
    {urls:'stun:stun.l.google.com:19302'},
    {urls:'stun:stun1.l.google.com:19302'},
    {urls:'stun:stun2.l.google.com:19302'},
    {urls:'stun:stun.cloudflare.com:3478'},
    {urls:'stun:global.stun.twilio.com:3478'},
    {urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478'],username:'peerjs',credential:'peerjsp'}
  ],
  peerScript:'vendor/peerjs/peerjs.min.js?v='+GAME_VERSION, /* relativ zur Seite (GitHub Pages); ?v= gegen alten Cache */
  connectTimeout:10,   /* s: Verbindung zum Host aufbauen (inkl. Server) */
  hostOpenTimeout:10,  /* s: Verbindung zum PeerJS-Server beim Raum erstellen */
  codeTries:6,         /* Raumcode-Kollisionen: so oft neu würfeln */
  snapRate:30,         /* Snapshots pro Sekunde (Host -> Clients) */
  /* ---- Eingaben (Client -> Host): eine nummerierte Eingabe pro Physik-Tick (1/120 s), pro Frame gebündelt ---- */
  inputRedundancy:32,  /* so viele der letzten (noch nicht bestätigten) Eingaben stecken in jeder Nachricht: bis ca. 0,27 s Paketverlust am Stück schaden nichts */
  inputBuffer:3,       /* Host: Jitter-Puffer je Client in Ticks. Erst wenn so viele Eingaben da sind, wird verbraucht (1 Tick = 8,3 ms zusätzliche Verzögerung auf dem Host) */
  inputMaxQueue:8,     /* Host: mehr als so viele wartende Eingaben = der Client ist voraus (Jitter-Stau): die ältesten werden übersprungen (Sprünge bleiben erhalten) */
  inputQueueCap:256,   /* Host: absolute Obergrenze der Warteschlange je Client (Schutz, z. B. wenn der Host-Tab pausiert) */
  inputMaxGap:60,      /* Host: fehlen mehr als so viele Ticks am Stück (Paketverlust > 0,5 s), wird neu synchronisiert statt aufgefüllt */
  inputNeutralAfter:.5,/* s ohne Eingabe: Auto bekommt neutrale Eingaben */
  /* Lebenszeichen laufen über einen Timer (setInterval), NICHT über requestAnimationFrame: Ein Tab im Hintergrund oder ein verdecktes Fenster
     pausiert rAF, Timer laufen dort aber weiter (gedrosselt auf ca. 1 pro Sekunde). Jede empfangene Nachricht zählt als Lebenszeichen. */
  tickEvery:.5,        /* s: Takt von Ping/Keepalive und Timeout-Prüfung (Hintergrund-Tabs drosseln auf ~1 s, das reicht) */
  silenceTimeoutLobby:30, /* s ohne jede Nachricht in der Lobby: Verbindung gilt als weg (großzügig: Tab wechseln, Link teilen) */
  silenceTimeoutGame:12,  /* s ohne jede Nachricht im Spiel (Hintergrund-Timer ~1 s, dazu Netz-Ruckler) */
  pingEvery:1,         /* s: Ping des Clients = Keepalive + Latenzmessung; der Host antwortet mit pong */
  snapStaleAfter:1.5,  /* s ohne Snapshot im Spiel (bei lebender Verbindung): Client zeigt "Host pausiert" */
  /* ---- Rate-Limit je Verbindung (Host, Token-Bucket: rate = Nachrichten/s im Dauerbetrieb, burst = Vorrat) ----
     Zu viele Nachrichten werden stillschweigend verworfen (kein Kick). Normale Senderaten des Clients: input = 1 Nachricht pro Frame (60-144/s,
     bei 240-Hz-Monitoren bis 240/s), ping = 1/s, chat/rematch/profile/team/ready nur auf Knopfdruck. Nach einem Lag kommen gestaute Pakete gebündelt an
     (bis ca. 2 s = ca. 500 Nachrichten), das fängt der Burst ab. */
  rateLimit:{
    input:{rate:300,burst:600},  /* input und alle übrigen Spiel-Nachrichten (chat, rematch ...) */
    ping:{rate:5,burst:20},      /* ping (normal 1/s) */
    lobby:{rate:5,burst:10}      /* profile, team, ready: nur auf Klick */
  },
  chatCooldown:1.2,    /* s je Spieler (Host prüft) */

  /* ---- Client-Vorhersage (Prediction) für das EIGENE Auto und den BALL ----
     Der Client rechnet sein Auto mit derselben Physik (updateCar) und seinen Eingaben sofort selbst voraus, dazu den Ball samt Auto-Ball-Kontakt
     (updateBall + carBall, ohne Ereignisse). Bei jedem Snapshot übernimmt er den Host-Zustand von Auto und Ball (gleicher Host-Tick) und wiederholt alle
     noch nicht bestätigten Eingaben (Replay). Der Host bleibt maßgeblich.
     Fremde Autos in der Nähe (otherRange) werden mitgerechnet (inkl. Auto-Auto-Stoß, Schalter others), ihre Eingabe wird aus den Snapshots geschätzt; Boost-Pads und Demos nicht, das korrigiert der Host-Snapshot. */
  prediction:true,     /* false = Vorhersage aus (altes Verhalten: eigenes Auto wie alle anderen interpoliert, mit Ping + ca. 100 ms Verzögerung). Zum Abschalten bei Problemen */
  predict:{
    maxPending:60,     /* Ticks ohne Bestätigung (0,5 s), danach keine Vorhersage mehr (Verbindung hängt): das Auto zeigt dann den interpolierten Host-Stand */
    smoothDist:1.5,    /* Spiel-Einheiten (1 Auto ca. 3,4 lang): kleinere Abweichungen werden unmerklich ausgeglichen (Zeit: smoothTime) */
    snapDist:5,        /* größere Abweichungen (Demo, Respawn, Anstoß, Rempler) setzen das Auto sofort an den Host-Stand */
    smoothAngle:10,    /* Grad: kleinere Drehabweichungen werden weich ausgeglichen */
    snapAngle:45,      /* Grad: größere Drehabweichungen werden sofort gesetzt */
    smoothTime:.07,    /* s Zeitkonstante des Ausgleichs kleiner Fehler (nach ca. 3x = 0,2 s sind 95 % weg) */
    fastTime:.03,      /* s Zeitkonstante für mittlere Fehler (zwischen smooth- und snap-Grenze): nach ca. 0,1 s weg */
    ball:true,         /* false = nur das Auto vorhersagen, der Ball bleibt interpoliert (altes Verhalten) */
    ballSmoothDist:1,  /* Spiel-Einheiten (Ball-Radius ca. 2,6): kleinere Abweichungen des vorhergesagten Balls werden unmerklich ausgeglichen (Zeit: ballSmoothTime) */
    ballSnapDist:8,    /* größere Abweichungen (Tor, Anstoß, Treffer eines anderen Autos) setzen den Ball sofort an den Host-Stand */
    ballSmoothTime:.08,/* s Zeitkonstante des Ausgleichs kleiner Ball-Fehler */
    ballFastTime:.04,  /* s Zeitkonstante für mittlere Ball-Fehler (zwischen ballSmoothDist und ballSnapDist): nach ca. 0,12 s weg, ohne Ruckeln */
    others:true,       /* false = fremde Autos nicht vorhersagen (bleiben interpoliert, Rempler kommen verspätet) */
    otherRange:30,     /* Spiel-Einheiten: nur fremde Autos näher als das am eigenen Auto oder am Ball werden mitgerechnet; gezeigt voll bis 60 % davon, dahinter weich zurück zum interpolierten Stand */
    otherMaxGap:.3,    /* s: größerer Abstand zweier Snapshots = keine Drehgeschwindigkeit/Gas aus der Änderung ableiten */
    otherSmoothDist:1.5,/* Einheiten: kleinere Abweichungen fremder Autos werden mit otherSmoothTime ausgeglichen, größere mit otherFastTime */
    otherSnapDist:6,   /* größere Abweichungen (Respawn, Demo, Anstoß) setzen das fremde Auto sofort an den Host-Stand */
    otherSmoothTime:.08,
    otherFastTime:.04
  }
};
