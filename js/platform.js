/* Alles, was den Browser direkt braucht (Touch-Erkennung, Schriften) */
export const IS_TOUCH=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;

/* Schriften, die auf Canvas-Texturen gezeichnet werden (Namensschilder, Banner, "LEER") */
const CANVAS_FONTS=['italic 900 66px "Exo 2"','italic 400 112px "Russo One"','900 italic 80px "Exo 2"'];

/* Wartet, bis die benutzten Schriften geladen sind. Scheitert das (oder dauert zu lange), geht es trotzdem weiter. */
export async function loadFonts(){
  try{
    if(!document.fonts||!document.fonts.load)return;
    const wait=new Promise(r=>setTimeout(r,4000));
    await Promise.race([Promise.all(CANVAS_FONTS.map(f=>document.fonts.load(f))).then(()=>document.fonts.ready),wait]);
  }catch(e){}
}
