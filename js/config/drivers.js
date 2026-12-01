/* ======================================================================
   FAHRER (die Person im Auto). Autos stehen in skins.js, beides ist frei kombinierbar.

   So trägst du einen Fahrer ein: ein Block in DRIVERS, die Reihenfolge hier ist
   die Reihenfolge in der Garage. Die id nur mit ASCII-Buchstaben (kein é, ú), sie
   steckt im Speicherstand und im Export-Code. Der Name darf Akzente haben.

   Erlaubte Werte
   - farbe:        Namens- und Chatfarbe, z. B. '#9fd0ff'
   - look.kopf:    optional. 'mensch' (Standard, runder Kopf mit Augen und Haaren) | 'roboter' (kantiger Metallkopf
                   mit Antenne, ohne Haare; Sonnenbrille über look.accessoire:'sonnenbrille')
   - look.haut:    Hautfarbe, Zahl wie 0xe6b592 (beim Roboter die Metallfarbe der Hände)
   - look.statur:  'normal' (Standard) | 'breit' (breiterer Oberkörper, kräftigere Arme)
   - look.haare:   Haarfarbe (auch die Augenbrauen)
   - look.frisur:  'kurz' | 'locken' | 'stachelig' | 'seitenscheitel' | 'glatze' | 'lang'
                  | 'mittelscheitel' (Haare nach beiden Seiten gescheitelt)
                  | 'wuschel' (sehr unordentlich, abstehende Büschel)
                  | 'tolle' (wie wuschel, dazu eine Tolle: Haarvorsprung, der über der Stirn nach vorn und oben ragt)
                  | 'wellig' (flach anliegende, sanfte Wellen)
   - look.oberteil:      Farbe des Oberteils
   - look.oberteilArt:   'hoodie' | 'tshirt' | 'jacke' | 'hemd' (Kragen + Knopfleiste)
   - look.kordeln:       true/false, weiße Kordeln (nur beim Hoodie sichtbar)
   - look.groesse:       Größe der Figur, 1 = normal, 0.82 = klein, 1.15 = groß
   - look.accessoire:    ein Name oder eine Liste von Namen, z. B. ['brille-eckig','uhr']:
                         'zigarette' | 'cap' | 'brille' (rund) | 'brille-eckig' (viereckig, gut sichtbar)
                         | 'sonnenbrille' | 'kopfhoerer' | 'uhr' (billige Digitaluhr am linken Handgelenk)
                         | 'handy' (rotes Smartphone in der rechten Hand, wird beim Armheben gezeigt)
                         | 'laptop' (unter dem linken Arm) | 'keins'
   - look.joint:         true/false, dicker Joint im Mundwinkel mit leichtem Rauch. Eigener Schalter,
                         unabhängig vom Accessoire: zum Entfernen einfach auf false setzen (oder die Zeile löschen).
   - look.akzent:        optionale Zweitfarbe (Cap, Reißverschluss, Kopfhörer, Brille)
   - // TODO im Code = Wert wurde nicht angegeben, nur ein Platzhalter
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
    /* haut 0xe1ad8a = ein ganz kleines bisschen brauner als vorher (0xe6b592) */
    look:{ haut:0xe1ad8a, haare:0x2a1a10, frisur:'locken', oberteil:0x17171b, oberteilArt:'hoodie', kordeln:true, groesse:0.82, accessoire:'zigarette' },
    quickChats:[
      {text:'Keine Ahnung.', anim:'schulterzucken'},
      {text:'Hab meine Sachen vergessen.'},
      {text:'Kurz Raucherpause, bin gleich wieder da.'},
      {text:'Was für ein Save!'}
    ],
    jubel:{anim:'arme-hoch', spruch:'Sauber, das war Absicht.'},
    frust:{anim:'schulterzucken', spruch:['Keine Ahnung.','Das wars, Raucherpause.']} },

  /* Angegeben: weiße Haut, Brille, sehr wuselige blonde Haare mit Tolle über der Stirn, Laptop unter dem Arm, Joint, Größe normal */
  { id:'julius', name:'Julius', farbe:'#ffb36b',
    /* haut 0xf0d3bf = weiß/hell; haare 0xe3c068 = blond */
    look:{ haut:0xf0d3bf, haare:0xe0b064, frisur:'tolle',
      oberteil:0xf0f0f0, oberteilArt:'hoodie', kordeln:false, /* TODO: Oberteil nicht angegeben (Platzhalter: weißer Hoodie) */
      groesse:1.0, accessoire:['brille','laptop'], akzent:0x222831,
      joint:true /* dicker Joint im Mundwinkel mit leichtem Rauch; zum Entfernen auf false setzen */ },
    quickChats:[
      {text:'Chochochocho!'},
      {text:'Moment, Laptop ist leer.'},
      {text:'Kurz nachdenken.'},
      {text:'Gut gespielt.'}
    ],
    jubel:{anim:'tanzen', spruch:'Chochochocho!'},
    frust:{anim:'kopfschuetteln', spruch:'Kurz nachdenken.'} /* TODO: Frust-Spruch nicht angegeben (Platzhalter aus den Quick Chats) */ },

  /* Angegeben: helle Haut, viereckige Brille, Hemd, billige Digitaluhr, Mittelscheitel, braune Haare, Größe normal */
  { id:'tristan', name:'Tristan', farbe:'#ff9a8a',
    /* haut 0xf3d9c8 = "basic weiß" (hell); haare 0x5a3a22 = braun */
    look:{ haut:0xf3d9c8, haare:0x5a3a22, frisur:'mittelscheitel',
      oberteil:0x7f9fc4, oberteilArt:'hemd', kordeln:false, /* TODO: Hemd-Farbe nicht angegeben (Platzhalter: helles Blau) */
      groesse:1.0, accessoire:['brille-eckig','uhr'], akzent:0x111111 },
    quickChats:[
      {text:'Hemd sitzt, Ball sitzt.'},
      {text:'Das war knapp.'},
      {text:'Nice.'},
      {text:'Mein Fehler.'}
    ],
    jubel:{anim:'winken', spruch:'Nice.'}, /* TODO: Jubel-Spruch nicht angegeben (Platzhalter aus den Quick Chats) */
    frust:{anim:'facepalm', spruch:'Mein Fehler.'} /* TODO: Frust-Spruch nicht angegeben (Platzhalter aus den Quick Chats) */ },

  /* Angegeben: breite Statur, wellige (nicht stark lockige) braune Haare, weiße Haut, Größe normal */
  { id:'ben', name:'Ben', farbe:'#ffd75e',
    /* haut 0xefd0ba = weiß/hell; haare 0x6b4423 = braun */
    look:{ haut:0xefd0ba, haare:0x6b4423, frisur:'wellig', statur:'breit',
      oberteil:0xf2c230, oberteilArt:'tshirt', kordeln:false, /* TODO: Oberteil nicht angegeben (Platzhalter: gelbes T-Shirt) */
      groesse:1.0, accessoire:'keins' /* TODO: Accessoire nicht angegeben */ },
    quickChats:[
      {text:'Läuft.'},
      {text:'Das war knapp.'},
      {text:'Nochmal!'},
      {text:'Gute Verteidigung.'}
    ],
    jubel:{anim:'arme-hoch', spruch:'Läuft.'}, /* TODO: Jubel-Spruch nicht angegeben (Platzhalter aus den Quick Chats) */
    frust:{anim:'facepalm', spruch:'Nochmal!'} /* TODO: Frust-Spruch nicht angegeben (Platzhalter aus den Quick Chats) */ },

  /* Angegeben: olivfarbene bis leicht gebräunte Haut, schwarzer Mittelscheitel, rotes Smartphone, rollt die R's, sehr groß */
  { id:'raul', name:'Raúl', farbe:'#7fe3d6',
    /* haut 0xc29a6e = olivfarben bis leicht gebräunt; haare 0x111111 = schwarz */
    look:{ haut:0xc29a6e, haare:0x111111, frisur:'mittelscheitel',
      oberteil:0x1a1d24, oberteilArt:'hoodie', kordeln:false, /* TODO: Oberteil nicht angegeben (Platzhalter: dunkler Hoodie) */
      /* Größe so gewollt (sehr groß) */
      groesse:1.35, accessoire:'handy' },
    quickChats:[
      {text:'Rrrrrichtig gut!'},
      {text:'Rrrrrrrr, Torrrr!'},
      {text:'Was für ein Rrrrrettungsschuss!'},
      {text:'Rrrrrunde gehört mir.'}
    ],
    jubel:{anim:'arme-hoch', spruch:'Rrrrrichtig!'}, /* zeigt dabei das Handy hoch */
    frust:{anim:'schulterzucken'} /* TODO: Frust-Spruch nicht angegeben (bisher kein Spruch) */ },

  /* SIGMA-BOT: der Computer-Gegner (und Mitspieler). bot:true = wird von der KI gesteuert, aber auch als Fahrer wählbar.
     Name und Look sind hier frei änderbar. Gibt es mehrere Bots im Spiel, heißen sie "Sigma-Bot 1", "Sigma-Bot 2", ...
     Look: kantiger Roboterkopf aus Metall mit Antenne, dunkle Sonnenbrille als breiter Balken, keine Haare, dunkler Anzug. */
  { id:'sigma', name:'Sigma-Bot', farbe:'#9aa8ff', bot:true,
    look:{ kopf:'roboter', haut:0x8c96a8 /* Metall (Hände) */, haare:0x111111, frisur:'glatze',
      oberteil:0x1b2030 /* dunkler Anzug */, oberteilArt:'jacke', kordeln:false,
      groesse:1.0, accessoire:'sonnenbrille', akzent:0x45d9ff /* Reißverschluss/Antennenlicht */ },
    /* genau 4 Quick Chats: hier die Sprüche ändern */
    quickChats:[
      {text:'Berechnet.'},
      {text:'Sigma-Move.', anim:'arme-hoch'},
      {text:'Fehler im System.', anim:'kopfschuetteln'},
      {text:'Gut gespielt, Mensch.'}
    ],
    jubel:{anim:'arme-hoch', spruch:['Sigma-Move.','Berechnet.']},
    frust:{anim:'kopfschuetteln', spruch:['Fehler im System.','Neustart nötig.']} }
];
export const driverById=id=>DRIVERS.find(d=>d.id===id)||DRIVERS[0];
export const isDriverId=id=>DRIVERS.some(d=>d.id===id);
/* spruch kann ein Text oder eine Liste sein */
export const spruchVon=s=>Array.isArray(s)?s[Math.floor(Math.random()*s.length)]:(s||'');
