/* ---------- Konto: Dialog (Anmelden, Registrieren, Abmelden, Status) ----------
   Das Markup steht in index.html (#account); derselbe Dialog öffnet aus dem Hauptmenü (Balken "Konto") und aus dem Pausenmenü (ui.js openAccount).
   Texteingaben lösen keine Spieltasten aus (input.js/menunav.js ignorieren Eingabefelder). Das Konto ist freiwillig: "Ohne Konto spielen" schließt nur den Dialog.
   Dieses Modul lädt die Supabase-Bibliothek nicht; das passiert erst im Konto-Ablauf, wenn wirklich abgeschickt wird. */
import {$} from '../util.js';
import {account} from './index.js';
import {NAME_RULE,PASS_RULE,nameError,passwordError,MSG} from './names.js';
import {NAME_KEY,storedName} from '../lobby/garage.js';
import {updMenuLabel,toast,hooks,accountHook,closeAccount} from '../ui.js';

let mode='login',busy=false,bound=false,lastStatus='local';
export const SUGGEST_KEY='rocketRene.account.nameSug';
const STATUS={
  local:{tile:'Optional · Fortschritt speichern',stat:'Nur auf diesem Gerät'},
  syncing:{tile:'Gleiche ab …',stat:'Gleiche ab …'},
  in:{tile:'Angemeldet',stat:'Angemeldet · Fortschritt gespeichert'},
  offline:{tile:'Server nicht erreichbar',stat:'Server nicht erreichbar – du spielst lokal weiter'}
};
const setMsg=(t,k)=>{const e=$('#acMsg');if(!e)return;e.textContent=t||'';e.className='xmsg '+(k||'');};

/* Weitere Angaben, die bei der Registrierung als Metadaten mitgehen (Teil 3 ergänzt hier die Datenschutz-Bestätigung) */
export function registerExtras(){return {};}

/* Kontoname als Spielername vorschlagen: nur wenn der Spieler keinen eigenen Namen gesetzt hat (leer oder der frühere Vorschlag). Bleibt änderbar. */
export function suggestName(name){
  if(!name)return;
  let last='';try{last=localStorage.getItem(SUGGEST_KEY)||'';}catch(e){}
  const cur=storedName();
  if(cur&&cur!==last)return;
  try{localStorage.setItem(NAME_KEY,name);localStorage.setItem(SUGGEST_KEY,name);}catch(e){}
  const nm=$('#gaName');if(nm&&document.activeElement!==nm)nm.value=name;
  updMenuLabel();if(hooks.refresh)hooks.refresh();
}
export function render(s=account.state()){
  const st=STATUS[s.status]||STATUS.local;
  const tile=$('#tAccSub');if(tile)tile.textContent=s.signedIn&&s.name?(s.status==='in'?s.name:s.name+' · '+st.tile):(s.status==='offline'?st.tile:STATUS.local.tile);
  const inn=$('#acIn'),form=$('#acForm');if(!inn||!form)return;
  inn.classList.toggle('hidden',!s.signedIn);form.classList.toggle('hidden',!!s.signedIn);
  const close=$('#acClose');if(close)close.textContent=s.signedIn?'Schließen':'Ohne Konto spielen';
  if(s.signedIn){
    $('#acName').textContent=s.name||'';$('#acAv').textContent=(s.name||'?')[0].toUpperCase();
    $('#acStat').textContent=s.status==='offline'&&s.msg?s.msg:st.stat;
  }else if(s.status==='offline'&&!busy)setMsg(s.msg||MSG.offline,'err');
  if(s.signedIn&&s.status==='in')suggestName(s.name);
  if(s.status==='offline'&&lastStatus!=='offline')toast('Konto: Server nicht erreichbar – du spielst lokal weiter');
  lastStatus=s.status;
}
function setMode(m){
  mode=m;
  for(const b of document.querySelectorAll('#acMode button')){const on=b.dataset.v===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');}
  const reg=m==='reg';
  $('#acGo').textContent=reg?'Konto erstellen':'Anmelden';
  $('#acPass').autocomplete=reg?'new-password':'current-password';
  const r=$('#acRule');r.textContent='';
  if(reg){
    r.append('Name: '+NAME_RULE+' Passwort: '+PASS_RULE+' Dein bisheriger Fortschritt auf diesem Gerät wird ins Konto übernommen. Was gespeichert wird, steht in der ');
    const a=document.createElement('a');a.href='datenschutz.html';a.target='_blank';a.rel='noopener';a.className='acLink';a.textContent='Datenschutzerklärung';r.append(a,'.');
  }
  setMsg('');
}
async function submit(e){
  if(e)e.preventDefault();
  if(busy)return;
  const name=$('#acUser').value.trim(),pw=$('#acPass').value;
  const reg=mode==='reg';
  const ne=nameError(name);if(ne){setMsg(ne,'err');$('#acUser').focus();return;}
  const pe=reg?passwordError(pw):(pw?null:'Bitte ein Passwort eintragen.');if(pe){setMsg(pe,'err');$('#acPass').focus();return;}
  busy=true;const go=$('#acGo');go.disabled=true;go.classList.add('busy');setMsg(reg?'Konto wird erstellt …':'Anmeldung läuft …');
  try{
    if(reg)await account.register(name,pw,registerExtras());else await account.login(name,pw);
    $('#acPass').value='';$('#acUser').value='';setMsg('');
    toast(reg?'Konto erstellt':'Angemeldet');
  }catch(err){
    $('#acPass').value=''; /* Passwort nie stehen lassen */
    setMsg((err&&err.name==='AccountError'&&err.message)||MSG.other,'err');
  }finally{busy=false;go.disabled=false;go.classList.remove('busy');render();}
}
export function bindAccountUI(){
  if(bound)return;bound=true;
  for(const b of document.querySelectorAll('#acMode button'))b.onclick=()=>setMode(b.dataset.v);
  $('#acForm').addEventListener('submit',submit);
  $('#acOut').onclick=async()=>{await account.logout();toast('Abgemeldet – dein Fortschritt bleibt auf diesem Gerät');};
  $('#acClose').onclick=closeAccount;
  accountHook.onOpen=()=>{$('#acPass').value='';setMsg('');setMode(mode);render();};
  accountHook.onClose=()=>{$('#acPass').value='';};
  account.onChange(render);
  setMode('login');render();
}
