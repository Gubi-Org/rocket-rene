/* ---------- Garage als Menüseite ----------
   Fahrer, Auto (Skin) und Name – alles hier, nicht mehr in der Lobby. Die Bühne zeigt die Auswahl groß (stage.js, Ansicht 'garage').
   Änderungen gehen wie bisher an prog/saveProg; ist man in einer Lobby, meldet lobby.js sie über onProfile() an die Quelle (setProfile).
   Beim Durchblättern wird ein freigeschaltetes Auto sofort gewählt; ein gesperrtes zeigt Bedingung und Fortschritt und wird nur angesehen. */
import {$} from '../util.js';
import {prog,saveProg,unlocked,needProgress} from '../progress.js';
import {SKINS} from '../config/skins.js';
import {DRIVERS,driverById} from '../config/drivers.js';
import {sfx} from '../audio.js';
import {cleanName} from './logic.js';

export const NAME_KEY='rocketRene.name';
export const storedName=()=>{try{return cleanName(localStorage.getItem(NAME_KEY)||'');}catch(e){return '';}};

let idx=0,cb={onProfile(){},onPreview(){}},bound=false;

/* Angesehenes Auto (auch gesperrt) für die Bühne */
export const previewSkin=()=>(SKINS[idx]||SKINS[0]).id;

export function initGarage(callbacks){
  cb=Object.assign(cb,callbacks);
  if(bound)return;bound=true;
  const dr=n=>{const i=Math.max(0,DRIVERS.findIndex(d=>d.id===prog.driver));prog.driver=DRIVERS[(i+n+DRIVERS.length)%DRIVERS.length].id;prog.selT=Date.now();saveProg();sfx.pad();cb.onProfile();renderGarage();};
  const sk=n=>{idx=(idx+n+SKINS.length)%SKINS.length;const s=SKINS[idx];if(unlocked(s)&&prog.skin!==s.id){prog.skin=s.id;prog.selT=Date.now();saveProg();cb.onProfile();}sfx.pad();renderGarage();cb.onPreview();};
  $('#gaDPrev').onclick=()=>dr(-1);$('#gaDNext').onclick=()=>dr(1);
  $('#gaSPrev').onclick=()=>sk(-1);$('#gaSNext').onclick=()=>sk(1);
  /* Name: nach kurzer Pause oder bei Enter/Verlassen speichern */
  const nm=$('#gaName');let nt=0;
  const apply=()=>{clearTimeout(nt);const v=cleanName(nm.value);try{localStorage.setItem(NAME_KEY,v);}catch(e){}cb.onProfile();};
  nm.addEventListener('input',()=>{clearTimeout(nt);nt=setTimeout(apply,350);});
  nm.addEventListener('change',apply);
  nm.addEventListener('keydown',e=>{if(e.key==='Enter'){apply();nm.blur();}});
  $('#gaProg').onclick=()=>cb.onExport&&cb.onExport();
}

/* Beim Öffnen der Seite: das gewählte Auto ansehen, Name eintragen */
export function enterGarage(){
  idx=Math.max(0,SKINS.findIndex(s=>s.id===prog.skin));
  const nm=$('#gaName');if(nm&&document.activeElement!==nm)nm.value=storedName();
  renderGarage();
}

export function renderGarage(){
  const d=driverById(prog.driver),s=SKINS[idx]||SKINS[0],ok=unlocked(s),sel=prog.skin===s.id;
  const dn=$('#gaDName');dn.textContent=d.name;dn.style.color=d.farbe;
  $('#gaName').placeholder=d.name;
  $('#gaSName').textContent=s.name;
  const st=$('#gaSState'),bar=$('#gaBar');
  if(ok){st.textContent=sel?'Ausgewählt':'Freigeschaltet';st.className='ok';bar.style.width='100%';}
  else{const n=needProgress(s);st.textContent='Gesperrt';st.className='lock';bar.style.width=(n.max?Math.min(100,n.cur/n.max*100):0)+'%';}
  /* Beschreibung bzw. Bedingung mit Fortschritt */
  $('#gaDesc').textContent=ok?s.desc:(s.req+' ('+needProgress(s).cur+' / '+needProgress(s).max+')');
  $('#gaDots').innerHTML=SKINS.map((k,i)=>`<span class="${i===idx?'cur':unlocked(k)?'':'lk'}"></span>`).join('');
}
