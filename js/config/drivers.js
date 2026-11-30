/* ======================================================================
   FAHRER (die Person im Auto). Autos stehen in skins.js, beides ist frei kombinierbar.

   So trägst du einen Fahrer ein: ein Block in DRIVERS, die Reihenfolge hier ist
   die Reihenfolge in der Garage. Die id nur mit ASCII-Buchstaben (kein é, ú), sie
   steckt im Speicherstand und im Export-Code. Der Name darf Akzente haben.

   Erlaubte Werte
   - farbe:        Namens- und Chatfarbe, z. B. '#9fd0ff'
   - look.haut:    Hautfarbe, Zahl wie 0xe6b592
   - look.haare:   Haarfarbe (auch die Augenbrauen)
   - look.frisur:  'kurz' | 'locken' | 'stachelig' | 'seitenscheitel' | 'glatze' | 'lang'
   - look.oberteil:      Farbe des Oberteils
   - look.oberteilArt:   'hoodie' | 'tshirt' | 'jacke'
   - look.kordeln:       true/false, weiße Kordeln (nur beim Hoodie sichtbar)
   - look.groesse:       Größe der Figur, 1 = normal, 0.82 = klein, 1.15 = groß
   - look.accessoire:    'zigarette' | 'cap' | 'brille' | 'sonnenbrille' | 'kopfhoerer' | 'keins'
   - look.akzent:        optionale Zweitfarbe (Cap, Reißverschluss, Kopfhörer, Brille)
   - quickChats:   genau 4 Einträge (Taste 1-4, Steuerkreuz, Touch-Menü).
                   {text:'...', anim:'name'}  anim ist optional.
   - jubel / frust: {anim:'name', spruch:'...'}  spruch ist ein Text oder eine Liste
                   mit mehreren Texten (es wird zufällig einer genommen). spruch darf fehlen.
                   jubel = eigenes Tor, Sieg. frust = Gegentor, Niederlage, demoliert.

   Erlaubte Animationen (Namen siehe js/emotes.js)
   'schulterzucken' | 'arme-hoch' | 'facepalm' | 'kopfschuetteln' | 'winken' | 'tanzen'
   ====================================================================== */
export const DRIVERS=[
  { id:'rene', name:'René', farbe:'#9fd0ff',
    look:{ haut:0xe6b592, haare:0x2a1a10, frisur:'locken', oberteil:0x17171b, oberteilArt:'hoodie', kordeln:true, groesse:0.82, accessoire:'zigarette' },
    quickChats:[
      {text:'Keine Ahnung.', anim:'schulterzucken'},
      {text:'Hab meine Sachen vergessen.'},
      {text:'Kurz Pause, bin gleich wieder da.'},
      {text:'Was für ein Save!'}
    ],
    jubel:{anim:'arme-hoch', spruch:'Sauber, das war Absicht.'},
    frust:{anim:'schulterzucken', spruch:'Keine Ahnung.'} },

  /* Platzhalter-Look: weißer Hoodie, brauner Seitenscheitel, Brille */
  { id:'julius', name:'Julius', farbe:'#ffb36b',
    look:{ haut:0xe9bb98, haare:0x6b4a2b, frisur:'seitenscheitel', oberteil:0xf0f0f0, oberteilArt:'hoodie', kordeln:false, groesse:1.0, accessoire:'brille', akzent:0x222831 },
    quickChats:[
      {text:'Berechnet.'},
      {text:'Gutes Spiel!', anim:'winken'},
      {text:'Ich hol mir kurz einen Kaffee.'},
      {text:'Nicht schlecht.'}
    ],
    jubel:{anim:'winken', spruch:['Berechnet.','Was für ein Schuss!','Zu einfach.']},
    frust:{anim:'facepalm', spruch:['Schöner Schuss!','Glück gehabt.','Nochmal!','Okay, okay.']} },

  /* Platzhalter-Look: rote Jacke, blonde Stachelhaare, Sonnenbrille, etwas größer */
  { id:'tristan', name:'Tristan', farbe:'#ff9a8a',
    look:{ haut:0xe9bb98, haare:0xd9a441, frisur:'stachelig', oberteil:0xc0392b, oberteilArt:'jacke', kordeln:false, groesse:1.08, accessoire:'sonnenbrille', akzent:0xf2f2f2 },
    quickChats:[
      {text:'Das war knapp!', anim:'kopfschuetteln'},
      {text:'Alles unter Kontrolle.'},
      {text:'Wer hat den Ball bestellt?'},
      {text:'Gleich geht es richtig los!', anim:'arme-hoch'}
    ],
    jubel:{anim:'tanzen', spruch:'Das gibt Applaus!'},
    frust:{anim:'kopfschuetteln', spruch:'Der Ball hat gewackelt.'} },

  /* Platzhalter-Look: gelbes T-Shirt, lange rotbraune Haare, Kopfhörer, etwas kleiner */
  { id:'ben', name:'Ben', farbe:'#ffd75e',
    look:{ haut:0xe9bb98, haare:0x8a3a1a, frisur:'lang', oberteil:0xf2c230, oberteilArt:'tshirt', kordeln:false, groesse:0.95, accessoire:'kopfhoerer', akzent:0x2b2f3a },
    quickChats:[
      {text:'Ich bin schon da!'},
      {text:'Moment, die Kopfhörer sitzen schief.', anim:'kopfschuetteln'},
      {text:'Passt schon.', anim:'schulterzucken'},
      {text:'Guter Ball!'}
    ],
    jubel:{anim:'arme-hoch', spruch:'Und das mit Musik im Ohr!'},
    frust:{anim:'facepalm', spruch:'Das war nicht der Beat.'} },

  /* Platzhalter-Look: türkiser Hoodie, Glatze mit roter Cap, groß */
  { id:'raul', name:'Raúl', farbe:'#7fe3d6',
    look:{ haut:0xe9bb98, haare:0x1a1a1a, frisur:'glatze', oberteil:0x1aa6a6, oberteilArt:'hoodie', kordeln:false, groesse:1.15, accessoire:'cap', akzent:0xd7263d },
    quickChats:[
      {text:'Vamos!', anim:'arme-hoch'},
      {text:'Ganz ruhig bleiben.'},
      {text:'Das hab ich so geplant.', anim:'winken'},
      {text:'Nächstes Mal klappt es.'}
    ],
    jubel:{anim:'winken', spruch:'Vamos!'},
    frust:{anim:'kopfschuetteln', spruch:'Ay, nicht schon wieder.'} }
];
export const driverById=id=>DRIVERS.find(d=>d.id===id)||DRIVERS[0];
export const isDriverId=id=>DRIVERS.some(d=>d.id===id);
/* spruch kann ein Text oder eine Liste sein */
export const spruchVon=s=>Array.isArray(s)?s[Math.floor(Math.random()*s.length)]:(s||'');
