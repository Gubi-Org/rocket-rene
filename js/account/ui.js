/* ---------- Konto: Dialog (Anmelden, Registrieren, Abmelden, Status) ----------
   Das Markup steht in index.html (#account); derselbe Dialog öffnet aus dem Hauptmenü (Balken "Konto") und aus dem Pausenmenü (ui.js openAccount).
   Texteingaben lösen keine Spieltasten aus (input.js/menunav.js ignorieren Eingabefelder). Das Konto ist freiwillig: "Ohne Konto spielen" schließt nur den Dialog.
   Dieses Modul lädt die Supabase-Bibliothek nicht; das passiert erst im Konto-Ablauf, wenn wirklich abgeschickt wird.
   Cloudflare Turnstile (Sicherheitsprüfung) wird ebenfalls erst geladen, wenn ein Formular benutzt wird: beim ersten Fokus in einem Eingabefeld von
   Anmelden/Registrieren, beim Öffnen von "Passwort ändern" oder "Konto löschen". Nur das Öffnen des Konto-Dialogs lädt nichts.
   Die Absenden-Knöpfe bleiben gesperrt, bis ein Token da ist; nach jedem Versuch wird das Widget zurückgesetzt (ein Token gilt nur einmal). */
import {$} from '../util.js';
import {account,uiHooks} from './index.js';
import {summaryText} from '../spielstand.js';
import {captcha} from './captcha.js';
import {NAME_RULE,PASS_RULE,nameError,passwordError,registerBlocked,MSG} from './names.js';
import {PRIVACY_VERSION} from '../config/supabase.js';
import {NAME_KEY,storedName} from '../lobby/garage.js';
import {updMenuLabel,toast,hooks,accountHook,closeAccount,showNotice} from '../ui.js';

let mode='login',busy=false,bound=false,lastStatus='local';
export const SUGGEST_KEY='rocketRene.account.nameSug';
const STATUS={
  local:{tile:'Optional · Fortschritt speichern',stat:'Nur auf diesem Gerät'},
  syncing:{tile:'Gleiche ab …',stat:'Gleiche ab …'},
  in:{tile:'Angemeldet',stat:'Angemeldet · Fortschritt gespeichert'},
  offline:{tile:'Server nicht erreichbar',stat:'Server nicht erreichbar – du spielst lokal weiter'}
};
const setMsg=(t,k)=>{const e=$('#acMsg');if(!e)return;e.textContent=t||'';e.className='xmsg '+(k||'');};

/* Weitere Angaben, die bei der Registrierung als Metadaten mitgehen (Datenschutz-Bestätigung; den Zeitpunkt setzt die Datenbank) */
export function registerExtras(){return {privacy_ack:true,privacy_ack_version:PRIVACY_VERSION};}
const acked=()=>{const c=$('#acAck');return !!c&&c.checked;};
/* Sicherheitsprüfung (Turnstile): ein Widget je Formular; p = Präfix der Element-IDs */
const CAP={main:{p:'ac',go:'#acGo'},pw:{p:'acPw',go:'#acPwGo'},del:{p:'acDel',go:'#acDelGo'}};
for(const k in CAP)Object.assign(CAP[k],{w:null,arming:false,failed:false,err:false});
const capReady=k=>!!(CAP[k].w&&CAP[k].w.ready());
const capToken=k=>CAP[k].w?CAP[k].w.getToken():'';
function capNote(k,t,cls){const e=$('#'+CAP[k].p+'CapNote');if(!e)return;e.textContent=t||'';e.className='acCapNote '+(cls||'');}
/* Hinweis und Knopf des Formulars zum Stand der Prüfung passend setzen */
function capSync(k){
  const c=CAP[k];
  if(c.failed)capNote(k,MSG.captchaload,'err');
  else if(c.err&&!capReady(k))capNote(k,MSG.captchafail,'err');
  else if(capReady(k)||!c.arming&&!c.w)capNote(k,'');
  else capNote(k,'Sicherheitsprüfung läuft …');
  updBtn(k);
}
function updBtn(k){
  if(busy)return;
  const go=$(CAP[k].go);if(!go)return;
  go.disabled=!capReady(k)||(k==='main'&&registerBlocked(mode,acked()));
}
/* Skript und Widget erst jetzt laden (idempotent); schlägt es fehl, kommt beim nächsten Fokus ein neuer Versuch */
async function arm(k){
  const c=CAP[k];
  if(c.w||c.arming)return;
  c.arming=true;c.failed=false;
  const wrap=$('#'+c.p+'Cap');if(wrap)wrap.classList.remove('hidden');
  capSync(k);
  try{
    c.w=await captcha.mount($('#'+c.p+'CapBox'),kind=>{if(kind==='error')c.err=true;else if(kind==='token')c.err=false;capSync(k);});
  }catch(e){c.failed=true;}
  finally{c.arming=false;capSync(k);}
}
/* Nach jedem Versuch (Erfolg oder Fehler): Token ist verbraucht, neues holen */
function capReset(k){const c=CAP[k];c.err=false;if(c.w)c.w.reset();else capSync(k);}
/* Registrieren-Knopf gesperrt, solange der Haken fehlt (Anmelden nie); alle Knöpfe, solange kein Token da ist */
function updGo(){updBtn('main');}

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
    r.append('Name: '+NAME_RULE+' Passwort: '+PASS_RULE+' Hast du auf diesem Gerät schon ohne Konto gespielt, fragen wir, ob dieser Fortschritt ins Konto soll. Das geht nur einmal pro Konto.');
  }
  $('#acRegBox').classList.toggle('hidden',!reg);
  $('#acAck').checked=false;updGo();
  setMsg('');
}
async function submit(e){
  if(e)e.preventDefault();
  if(busy)return;
  const name=$('#acUser').value.trim(),pw=$('#acPass').value;
  const reg=mode==='reg';
  if(registerBlocked(mode,acked())){setMsg(MSG.privacy,'err');return;}
  const tok=capToken('main');
  if(!tok){arm('main');setMsg(CAP.main.failed?MSG.captchaload:MSG.captchawait,'err');return;}
  const ne=nameError(name);if(ne){setMsg(ne,'err');$('#acUser').focus();return;}
  const pe=reg?passwordError(pw):(pw?null:'Bitte ein Passwort eintragen.');if(pe){setMsg(pe,'err');$('#acPass').focus();return;}
  busy=true;const go=$('#acGo');go.disabled=true;go.classList.add('busy');setMsg(reg?'Konto wird erstellt …':'Anmeldung läuft …');
  try{
    if(reg)await account.register(name,pw,registerExtras(),tok);else await account.login(name,pw,tok);
    $('#acPass').value='';$('#acUser').value='';setMsg('');
    toast(reg?'Konto erstellt':'Angemeldet');
  }catch(err){
    $('#acPass').value=''; /* Passwort nie stehen lassen */
    setMsg((err&&err.name==='AccountError'&&err.message)||MSG.other,'err');
  }finally{busy=false;go.classList.remove('busy');capReset('main');updGo();render();}
}
/* Angemeldet: Hauptansicht, Passwort ändern oder Konto löschen */
function showSub(which){
  for(const [id,k] of [['acMain','main'],['acPwForm','pw'],['acDelForm','del']])$('#'+id).classList.toggle('hidden',which!==k);
  for(const id of ['acWho','acInSub'])$('#'+id).classList.toggle('hidden',which!=='main');
  for(const id of ['acOld','acNew','acDelPw'])$('#'+id).value='';
  for(const id of ['acPwMsg','acDelMsg']){const e=$('#'+id);e.textContent='';e.className='xmsg';}
  const f=$(which==='pw'?'#acPwBack':which==='del'?'#acDelBack':'#acPwOpen');if(f&&f.getClientRects().length)try{f.focus();}catch(e){}
  if(which==='pw'||which==='del')arm(which);
}
const subMsg=(id,t,k)=>{const e=$(id);e.textContent=t||'';e.className='xmsg '+(k||'');};
const errText=err=>(err&&err.name==='AccountError'&&err.message)||MSG.other;
async function submitPw(e){
  e.preventDefault();if(busy)return;
  const o=$('#acOld').value,n=$('#acNew').value;
  if(!o){subMsg('#acPwMsg','Bitte das alte Passwort eintragen.','err');return;}
  const tok=capToken('pw');if(!tok){arm('pw');subMsg('#acPwMsg',CAP.pw.failed?MSG.captchaload:MSG.captchawait,'err');return;}
  const pe=passwordError(n);if(pe){subMsg('#acPwMsg',pe,'err');$('#acNew').focus();return;}
  busy=true;$('#acPwGo').disabled=true;subMsg('#acPwMsg','Wird gespeichert …');
  try{await account.changePassword(o,n,tok);showSub('main');toast('Passwort geändert');}
  catch(err){$('#acOld').value='';$('#acNew').value='';subMsg('#acPwMsg',errText(err),'err');}
  finally{busy=false;capReset('pw');updBtn('pw');}
}
function submitDel(e){
  e.preventDefault();if(busy)return;
  const pw=$('#acDelPw').value;
  if(!pw){subMsg('#acDelMsg','Bitte dein Passwort eintragen.','err');return;}
  if(!capToken('del')){arm('del');subMsg('#acDelMsg',CAP.del.failed?MSG.captchaload:MSG.captchawait,'err');return;}
  /* Rückfrage: die sichere Antwort (Abbrechen) steht vorn */
  showNotice({title:'Konto wirklich löschen?',text:'Dein Konto und dein gespeicherter Fortschritt werden unwiderruflich gelöscht. Das lässt sich nicht rückgängig machen.',
    buttons:[{label:'Abbrechen'},{label:'Ja, Konto löschen',action:()=>doDelete(pw)}]});
}
async function doDelete(pw){
  const tok=capToken('del'); /* erst nach der Rückfrage lesen: ein inzwischen abgelaufenes Token wird nicht benutzt */
  if(!tok){subMsg('#acDelMsg',MSG.captchawait,'err');return;}
  busy=true;$('#acDelGo').disabled=true;subMsg('#acDelMsg','Konto wird gelöscht …');
  try{await account.deleteAccount(pw,true,tok);showSub('main');setMsg('');toast('Dein Konto wurde gelöscht. Der Fortschritt auf diesem Gerät ist zurückgesetzt.');refreshGame();closeAccount();}
  catch(err){$('#acDelPw').value='';subMsg('#acDelMsg',errText(err),'err');}
  finally{busy=false;capReset('del');updBtn('del');}
}
/* Nach Zurücksetzen oder Wechsel des Fortschritts: Menü-Anzeigen auffrischen */
function refreshGame(){updMenuLabel();if(hooks.refresh)hooks.refresh();}
/* Ja/Nein-Frage als Hinweis-Dialog (Promise<bool>); der erste Knopf ist der Hauptknopf. noIsMain: "Nein" steht vorn (sichere Antwort), sonst "Ja". Esc = nein. */
function askBool({title,text,yes,no,noIsMain}){
  return new Promise(res=>{
    let done=false;const fin=v=>{if(done)return;done=true;res(v);refreshGame();};
    const Y={label:yes,action:()=>fin(true)},N={label:no,action:()=>fin(false)};
    showNotice({title,text,buttons:noIsMain?[N,Y]:[Y,N],onDismiss:()=>fin(false)});
  });
}
export function bindAccountUI(){
  if(bound)return;bound=true;
  for(const b of document.querySelectorAll('#acMode button'))b.onclick=()=>setMode(b.dataset.v);
  $('#acForm').addEventListener('submit',submit);
  $('#acAck').addEventListener('change',updGo);
  /* Sicherheitsprüfung erst starten, wenn jemand ein Feld des Anmelden-/Registrieren-Formulars benutzt */
  $('#acForm').addEventListener('focusin',e=>{if(e.target&&e.target.matches&&e.target.matches('input'))arm('main');});
  $('#acOut').onclick=async()=>{
    if(busy)return;busy=true;
    try{if(await account.logout()){refreshGame();toast('Abgemeldet – dein Fortschritt bleibt in deinem Konto');}}
    finally{busy=false;}
  };
  /* Rückfragen aus dem Konto-Ablauf (js/account/index.js uiHooks): Promise<bool>; Esc/B zählt als "nein" bzw. Abbrechen */
  uiHooks.confirmAdopt=loc=>askBool({title:'Fortschritt übernehmen?',
    text:'Fortschritt von diesem Gerät ins Konto übernehmen? Das geht nur einmal pro Konto.\n\n'+summaryText(loc),yes:'Übernehmen',no:'Nicht übernehmen',noIsMain:false});
  uiHooks.confirmLoseProgress=()=>askBool({title:'Trotzdem abmelden?',
    text:'Dein letzter Fortschritt konnte nicht gespeichert werden. Trotzdem abmelden? Er geht dann verloren.',yes:'Trotzdem abmelden',no:'Abbrechen',noIsMain:true});
  uiHooks.notifyUsed=()=>showNotice({title:'Fortschritt nicht übernommen',
    text:'In dieses Konto wurde schon einmal Fortschritt übernommen. Der Fortschritt von diesem Gerät ohne Konto wird deshalb nicht übernommen, es gilt der Stand aus deinem Konto.',buttons:[{label:'OK'}],onDismiss:refreshGame});
  $('#acClose').onclick=closeAccount;
  $('#acPwOpen').onclick=()=>showSub('pw');$('#acDelOpen').onclick=()=>showSub('del');
  $('#acPwBack').onclick=()=>showSub('main');$('#acDelBack').onclick=()=>showSub('main');
  $('#acPwForm').addEventListener('submit',submitPw);$('#acDelForm').addEventListener('submit',submitDel);
  accountHook.onOpen=()=>{showSub('main');$('#acPass').value='';setMsg('');setMode(mode);render();};
  accountHook.onClose=()=>{for(const id of ['acPass','acOld','acNew','acDelPw'])$('#'+id).value='';};
  account.onChange(render);
  setMode('login');render();
}
