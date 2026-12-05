/* Freischalten: need:[Zähler, Wert]. Optional alt:[Zähler, Wert] = zweite Möglichkeit, es reicht eine von beiden
   (z. B. Breitbau: 25 Siege ODER 2 Siege auf Schwer). Zähler: goals, wins, touches, demos, proWins, onlineMatches.
   req ist der Text in der Garage. Demos zählen gegen jeden Gegner. */
export const SKINS=[
  {id:'standard',name:'René-Mobil',desc:'Das blaue Auto, mit dem alles anfing.',need:null},
  {id:'rucksack',name:'Leerer Rucksack',desc:'Schulsachen hat René eh nie dabei. Also passt er selbst rein.',need:['wins',1],req:'Gewinne 1 Spiel'},
  {id:'kippe',name:'Die Kippe',desc:'Eine fahrende Zigarette mit glühender Spitze. Raucht beim Fahren.',need:['goals',5],req:'Schieße insgesamt 5 Tore'},
  {id:'bobby',name:'Bobbycar',desc:'Klein, rot und flink. Passt perfekt zu René.',need:['touches',60],req:'Sammle 60 Ballkontakte'},
  {id:'feuerzeug',name:'Feuerzeug',desc:'Mit echter Flamme oben drauf. Fürs Zerlegen von Gegnern.',need:['demos',3],req:'Zerlege Gegner insgesamt 3-mal'},
  {id:'goldkippe',name:'Goldene Kippe',desc:'Die Kippe in Gold. Nur für echte Profis.',need:['proWins',1],req:'Gewinne ein Spiel gegen Sigma-Bots auf Schwer'},
  {id:'rollstuhl',name:'Rollstuhl-Mobil',desc:'Zwei große Räder zum Anschieben, zwei kleine vorn, bequemer Sitz. René rollt entspannt zum Tor.',need:['wins',10],req:'Gewinne 10 Spiele'},
  {id:'laptop',name:'Laptop-Mobil',desc:'Ein aufgeklappter Laptop auf Rädern, der Bildschirm leuchtet. Akku ist voll, versprochen.',need:['touches',100],req:'Sammle 100 Ballkontakte'},
  {id:'uhr',name:'Billig-Uhr',desc:'Eine riesige Digitaluhr mit Armband. Zeigt die Zeit ungefähr richtig an.',need:['goals',15],req:'Schieße insgesamt 15 Tore'},
  {id:'rakete',name:'Rrrrrakete',desc:'Eine Rakete mit Flammen am Heck. Rrrrrichtig schnell aussehen kostet nichts.',need:['demos',5],req:'Zerlege Gegner insgesamt 5-mal'},
  {id:'ungarn',name:'Ungarn-Auto',desc:'Rot, Weiß, Grün in Streifen. Fährt unter ungarischer Flagge.',need:['onlineMatches',10],req:'Spiele 10 Online-Spiele'},
  {id:'breitbau',name:'Breitbau',desc:'Extra breit, extra große Reifen. Die Hitbox bleibt normal, die Optik nicht.',need:['wins',25],alt:['proWins',2],req:'Gewinne 25 Spiele oder 2 auf Schwer'},
  {id:'buerostuhl',name:'Bürostuhl',desc:'Drehstuhl mit Sternfuß und Rollen. Perfekt für lange Sitzungen und kurze Wege.',need:['onlineMatches',10],req:'Spiele 10 Online-Spiele'}
];

/* Prüft need/alt gegen einen Zählerstand p (z. B. prog). Reine Funktion, auch für den Speicher-Code. */
export const skinFrei=(s,p)=>!s.need||p[s.need[0]]>=s.need[1]||(!!s.alt&&p[s.alt[0]]>=s.alt[1]);
/* Fortschritt für den Balken: der beste der beiden Wege {cur,max,frac} */
export function needFortschritt(s,p){
  const w=[s.need,s.alt].filter(Boolean).map(([k,max])=>{const cur=Math.min(Math.max(0,Number(p[k])||0),max);return{cur,max,frac:cur/max};});
  if(!w.length)return{cur:1,max:1,frac:1};
  return w.reduce((a,b)=>b.frac>a.frac?b:a);
}
