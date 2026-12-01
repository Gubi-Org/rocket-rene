/* ---------- Konto: Namen, Passwort, Fehlertexte (reine Logik, ohne DOM und ohne Netz) ----------
   Anmeldung läuft über Supabase Auth mit einer Pseudo-E-Mail: name(klein) + '@' + PSEUDO_MAIL_DOMAIN.
   Das Passwort wird hier nie gespeichert, geloggt oder in Meldungen wiederholt: translateError() liefert nur feste Texte. */
import {PSEUDO_MAIL_DOMAIN} from '../config/supabase.js';

export const NAME_MIN=3,NAME_MAX=16,PASS_MIN=8,PASS_MAX=72;
export const NAME_RULE='3 bis 16 Zeichen: Buchstaben (ohne Umlaute), Ziffern, _ und -.';
export const PASS_RULE='Mindestens 8 Zeichen.';
const NAME_RE=/^[A-Za-z0-9_-]+$/;

/* Name prüfen: null = gültig, sonst eine verständliche Meldung */
export function nameError(name){
  const n=String(name==null?'':name);
  if(!n.length)return 'Bitte einen Namen eintragen.';
  if(n.length<NAME_MIN)return 'Der Name ist zu kurz (mindestens '+NAME_MIN+' Zeichen).';
  if(n.length>NAME_MAX)return 'Der Name ist zu lang (höchstens '+NAME_MAX+' Zeichen).';
  if(!NAME_RE.test(n))return 'Im Namen sind nur Buchstaben a–z, Ziffern, _ und - erlaubt (keine Umlaute, keine Leerzeichen).';
  return null;
}
/* Registrieren nur mit Haken bei den Datenschutzhinweisen (Anmelden braucht ihn nicht) */
export const registerBlocked=(mode,ack)=>mode==='reg'&&ack!==true;
export const nameValid=n=>nameError(n)===null;
/* Passwort prüfen: null = gültig */
export function passwordError(pw){
  const p=String(pw==null?'':pw);
  if(!p.length)return 'Bitte ein Passwort eintragen.';
  if(p.length<PASS_MIN)return 'Das Passwort ist zu kurz (mindestens '+PASS_MIN+' Zeichen).';
  if(p.length>PASS_MAX)return 'Das Passwort ist zu lang (höchstens '+PASS_MAX+' Zeichen).';
  return null;
}
/* Pseudo-E-Mail: immer Kleinbuchstaben, damit Groß/Klein den Namen nicht doppelt belegt */
export const pseudoMail=name=>String(name).toLowerCase()+'@'+PSEUDO_MAIL_DOMAIN;
/* Anzeigename: gewählte Schreibweise aus den Metadaten, sonst der Teil vor dem @ der Pseudo-E-Mail */
export function displayName(user){
  if(!user)return '';
  const m=user.user_metadata&&user.user_metadata.username;
  if(typeof m==='string'&&nameValid(m))return m;
  const e=typeof user.email==='string'?user.email.split('@')[0]:'';
  return nameValid(e)?e:'';
}

/* Fehler aus Supabase (oder Netz) in verständliches Deutsch. Gibt {code,text} zurück; text ist immer ein fester Text
   (nie die Originalmeldung), damit nichts Unerwartetes und kein Passwort angezeigt wird. */
export const MSG={
  taken:'Name vergeben',
  invalid:'Das Konto konnte nicht angelegt werden. Bitte lade die Seite neu und versuch es noch einmal.',
  create:'Das Konto konnte nicht angelegt werden. Ist der Name schon vergeben? Hast du die Datenschutzhinweise bestätigt?',
  privacy:'Bitte bestätige zuerst die Datenschutzhinweise.',
  oldpw:'Altes Passwort stimmt nicht.',
  delpw:'Das Passwort stimmt nicht.',
  same:'Das neue Passwort muss anders sein als das alte.',
  reauth:'Bitte melde dich neu an und versuche es dann nochmal.',
  confirm:'Bitte bestätige zuerst, dass du das Konto löschen willst.',
  login:'Name oder Passwort stimmt nicht.',
  weak:'Das Passwort ist zu kurz (mindestens '+PASS_MIN+' Zeichen).',
  offline:'Server nicht erreichbar – du spielst lokal weiter.',
  rate:'Zu viele Versuche. Bitte warte ein paar Minuten und versuche es dann nochmal.',
  banned:'Dieses Konto ist gesperrt.',
  captchawait:'Die Sicherheitsprüfung läuft noch. Bitte warte einen Moment.',
  captchafail:'Die Sicherheitsprüfung hat nicht geklappt. Bitte versuch es noch einmal.',
  captchaload:'Die Sicherheitsprüfung von Cloudflare konnte nicht geladen werden. Ohne Konto kannst du ganz normal spielen.',
  name:NAME_RULE,
  other:'Das hat nicht geklappt. Bitte versuche es später nochmal – du kannst lokal weiterspielen.'
};
export function translateError(err){
  const msg=String(err&&err.message!=null?err.message:err||'').toLowerCase();
  const status=Number(err&&(err.status||err.statusCode))||0;
  const code=String(err&&(err.code||err.error_code)||'').toLowerCase();
  const has=s=>msg.includes(s)||code.includes(s);
  let k='other';
  if(has('captcha'))k='captchafail'; /* z. B. error_code captcha_failed, "captcha verification process failed", "captcha protection: request disallowed" */
  else if(has('privacy_ack_missing'))k='privacy';
  else if(has('email_mismatch')||has('metadata_invalid'))k='invalid';
  else if(has('username_taken')||has('user_already_exists')||has('already registered')||has('already been registered'))k='taken';
  else if(has('database error saving new user')||has('unexpected_failure')&&status===500&&has('database'))k='create';
  else if(has('same_password')||has('should be different'))k='same';
  else if(has('reauthentication')||has('reauthenticate'))k='reauth';
  else if(has('banned')||code==='user_banned')k='banned';
  else if(status===429||has('rate limit')||has('over_request_rate_limit')||has('over_email_send_rate_limit')||has('too many'))k='rate';
  else if(has('invalid login credentials')||has('invalid_credentials')||has('invalid_grant'))k='login';
  else if(has('weak_password')||has('password should be at least')||has('password is too short')||has('weak password'))k='weak';
  else if(err&&(err.name==='TimeoutError'||err.name==='AbortError'||err.name==='AuthRetryableFetchError'||err.name==='TypeError'||err.isNetwork||err.name==='AuthUnknownError'&&!status)||has('failed to fetch')||has('networkerror')||has('network request failed')||has('load failed')||has('timeout')||has('timed out')||has('fetch')||has('offline')||has('retryable')||status===0&&!code&&(has('network'))||status>=502&&status<=504)k='offline';
  return{code:k,text:MSG[k]};
}
/* Fehler, den die Oberfläche anzeigt: Error mit .code (taken|create|invalid|privacy|oldpw|delpw|same|reauth|confirm|login|weak|offline|rate|banned|captchawait|captchafail|captchaload|name|other) und deutschem .message */
export function accountError(code,text){const e=new Error(text||MSG[code]||MSG.other);e.name='AccountError';e.code=code;return e;}
export function toAccountError(err){if(err&&err.name==='AccountError')return err;const t=translateError(err);return accountError(t.code,t.text);}
