/* ---------- Online-Einstellungen ----------
   Der Server (PeerJS-Cloud) vermittelt nur den Verbindungsaufbau; die Spieldaten laufen direkt zwischen den Browsern (WebRTC). */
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
  peerScript:'vendor/peerjs/peerjs.min.js', /* relativ zur Seite (GitHub Pages) */
  connectTimeout:10,   /* s: Verbindung zum Host aufbauen (inkl. Server) */
  hostOpenTimeout:10,  /* s: Verbindung zum PeerJS-Server beim Raum erstellen */
  codeTries:6,         /* Raumcode-Kollisionen: so oft neu würfeln */
  snapRate:30,         /* Snapshots pro Sekunde (Host -> Clients) */
  inputRate:60,        /* Eingaben pro Sekunde (Client -> Host), höchstens */
  inputNeutralAfter:.5,/* s ohne Eingabe: Auto bekommt neutrale Eingaben */
  silenceTimeout:5,    /* s ohne jede Nachricht: Verbindung gilt als weg */
  pingEvery:1,         /* s */
  chatCooldown:1.2     /* s je Spieler (Host prüft) */
};
