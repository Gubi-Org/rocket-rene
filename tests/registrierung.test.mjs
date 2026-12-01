// Test: Registrierung am Spiel vorbei (Trigger handle_new_user) - JS-Spiegel der SQL-Regeln, statischer Abgleich SQL/Migration, Übersetzung. Kein Netz.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translateError, MSG } from '../js/account/names.js';
import { PSEUDO_MAIL_DOMAIN, PRIVACY_VERSION } from '../js/config/supabase.js';

const read = (f) => readFileSync(new URL('../supabase/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sql = read('schema.sql'), mig = read('migration-konto.sql');
const fnOf = (c) => { const m = c.match(/create or replace function public\.handle_new_user\(\)[\s\S]*?\n\$\$;/); assert.ok(m, 'handle_new_user fehlt'); return m[0]; };
const fS = fnOf(sql), fM = fnOf(mig);
const norm = (x) => x.replace(/\s+/g, ' ').trim();

/* ---- Spiegel der Trigger-Logik (gleiche Regeln und Reihenfolge wie in SQL) ---- */
const ALLOWED = ['username', 'privacy_ack', 'privacy_ack_version', 'sub', 'email', 'email_verified', 'phone_verified'];
const MAX_BYTES = 1024, VER_MIN = 1, VER_MAX = 1000, MAIL = '@' + PSEUDO_MAIL_DOMAIN;
/* gibt null (angelegt) oder die Fehlermeldung zurück; taken = Menge schon vergebener Namen (klein) */
function trigger(email, meta, taken = new Set()) {
  if (meta == null) meta = {};
  if (typeof meta !== 'object' || Array.isArray(meta) || new TextEncoder().encode(JSON.stringify(meta)).length > MAX_BYTES
      || Object.keys(meta).some((k) => !ALLOWED.includes(k))) return 'metadata_invalid';
  if (typeof meta.username !== 'string') return 'username_invalid';
  const u = meta.username;
  if (u.length < 3 || u.length > 16 || !/^[A-Za-z0-9_-]+$/.test(u)) return 'username_invalid';
  if (email !== u.toLowerCase() + MAIL) return 'email_mismatch';
  if (meta.privacy_ack !== true) return 'privacy_ack_missing';
  const v = meta.privacy_ack_version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < VER_MIN || v > VER_MAX) return 'metadata_invalid';
  if (taken.has(u.toLowerCase())) return 'username_taken';
  return null;
}
const ok = { username: 'Ben', privacy_ack: true, privacy_ack_version: 1 };
const mail = 'ben' + MAIL;
const cases = [
  [mail, ok, null, 'gültig'],
  [mail, { ...ok, sub: 'x', email: mail, email_verified: false, phone_verified: false }, null, 'GoTrue-Schlüssel erlaubt'],
  [mail, { ...ok, privacy_ack_version: PRIVACY_VERSION }, null, 'aktuelle Version'],
  [mail, { ...ok, privacy_ack_version: 1000 }, null, 'Version 1000'],
  [mail, { ...ok, privacy_ack_version: 0 }, 'metadata_invalid', 'Version 0'],
  [mail, { ...ok, privacy_ack_version: 1001 }, 'metadata_invalid', 'Version 1001'],
  [mail, { ...ok, privacy_ack_version: 1.5 }, 'metadata_invalid', 'Version Kommazahl'],
  [mail, { ...ok, privacy_ack_version: '1' }, 'metadata_invalid', 'Version als Text'],
  [mail, { username: 'Ben', privacy_ack: true }, 'metadata_invalid', 'Version fehlt'],
  [mail, { ...ok, role: 'admin' }, 'metadata_invalid', 'fremder Schlüssel'],
  [mail, { ...ok, privacy_ack_at: '2026-01-01' }, 'metadata_invalid', 'Client-Zeitpunkt nicht erlaubt'],
  [mail, { ...ok, sub: 'x'.repeat(1100) }, 'metadata_invalid', 'zu groß'],
  [mail, [], 'metadata_invalid', 'Array'],
  [mail, 'text', 'metadata_invalid', 'kein Objekt'],
  [mail, { ...ok, username: 5 }, 'username_invalid', 'Name kein Text'],
  [mail, { ...ok, username: 'Be' }, 'username_invalid', 'Name kurz'],
  [mail, { ...ok, username: 'x'.repeat(17) }, 'username_invalid', 'Name lang'],
  [mail, { ...ok, username: 'Be n' }, 'username_invalid', 'Leerzeichen'],
  [mail, { privacy_ack: true, privacy_ack_version: 1 }, 'username_invalid', 'Name fehlt'],
  ['andere' + MAIL, ok, 'email_mismatch', 'E-Mail passt nicht zum Namen'],
  ['ben' + '@example.com', ok, 'email_mismatch', 'fremde Domain'],
  ['Ben' + MAIL, ok, 'email_mismatch', 'E-Mail nicht klein'],
  [null, ok, 'email_mismatch', 'ohne E-Mail'],
  [mail, { ...ok, privacy_ack: 'true' }, 'privacy_ack_missing', 'ack als Text'],
  [mail, { ...ok, privacy_ack: 1 }, 'privacy_ack_missing', 'ack als Zahl'],
  [mail, { ...ok, privacy_ack: false }, 'privacy_ack_missing', 'ack false'],
  [mail, { username: 'Ben', privacy_ack_version: 1 }, 'privacy_ack_missing', 'ack fehlt'],
];
for (const [e, m, want, name] of cases) assert.equal(trigger(e, m), want, name);
assert.equal(trigger(mail, ok, new Set(['ben'])), 'username_taken');
assert.equal(trigger(mail, { ...ok, username: 'BEN' }, new Set(['ben'])), 'username_taken', 'Groß/Klein');
assert.equal(trigger(mail, { ...ok, username: 'BEN' }), null, 'Name groß, Mail klein ist gültig');

/* ---- statisch: SQL und Migration enthalten dieselben Regeln ---- */
assert.equal(norm(fS), norm(fM), 'Funktionsrumpf in schema.sql und migration-konto.sql gleich');
for (const [name, f] of [['schema', fS], ['migration', fM]]) {
  for (const msg of ['metadata_invalid', 'username_invalid', 'email_mismatch', 'privacy_ack_missing', 'username_taken'])
    assert.ok(f.includes(`raise exception '${msg}'`), `${name}: ${msg}`);
  assert.ok(f.includes(`pg_column_size(meta) > ${MAX_BYTES}`), name + ': Größengrenze');
  assert.ok(f.includes(`ver not between ${VER_MIN} and ${VER_MAX}`), name + ': Versionsbereich');
  const list = f.match(/array\[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual([...list].sort(), [...ALLOWED].sort(), name + ': erlaubte Schlüssel');
  assert.ok(f.includes(`lower(uname) || '${MAIL}'`), name + ': Pseudo-Mail-Domain');
  assert.ok(f.includes("jsonb_typeof(meta -> 'username') is distinct from 'string'"), name + ': Name ist Text');
  assert.ok(f.includes("(meta -> 'privacy_ack') is distinct from 'true'::jsonb"), name + ': ack JSON-true');
  assert.ok(f.includes("jsonb_typeof(meta -> 'privacy_ack_version') is distinct from 'number'"), name + ': Version Zahl');
  assert.ok(f.includes('privacy_ack_at, privacy_ack_version') && f.includes('now(), ver'), name + ': Zeitpunkt aus now()');
  assert.ok(/security definer\s+set search_path = public, pg_temp/.test(f), name);
  const order = ['metadata_invalid', 'username_invalid', 'email_mismatch', 'privacy_ack_missing', 'username_taken'].map((m) => f.indexOf(`raise exception '${m}'`));
  assert.deepEqual([...order].sort((a, b) => a - b), order, name + ': Reihenfolge der Prüfungen');
}
/* Spalten: in Schema und Migration, mehrfach ausführbar; Clients bekommen nur Lesen */
for (const [name, c] of [['schema', sql], ['migration', mig]]) {
  assert.ok(c.includes('alter table public.profiles add column if not exists privacy_ack_at timestamptz;'), name);
  assert.ok(c.includes('alter table public.profiles add column if not exists privacy_ack_version integer;'), name);
}
assert.ok(/privacy_ack_at\s+timestamptz,\s*privacy_ack_version integer/.test(sql), 'Spalten in create table');
const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
assert.ok(!/grant[^;]*\b(insert|update|delete|all)\b[^;]*on public\.profiles[^;]*\bauthenticated\b/i.test(code), 'profiles: keine Schreibrechte für authenticated');
assert.ok(!/policy[^;]*on public\.profiles\s+for\s+(insert|update|delete|all)/i.test(code), 'profiles: keine Schreib-Policy');
assert.match(code, /grant select on public\.profiles to authenticated;/);
assert.ok(/8\) Registrierung am Spiel vorbei/.test(sql), 'Prüfliste ergänzt');
/* Client schickt keinen Zeitpunkt */
for (const f of ['auth.js', 'ui.js', 'account.js', 'sync.js', 'index.js']) {
  const s = readFileSync(new URL('../js/account/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/privacy_ack_at/.test(s), f + ': kein privacy_ack_at im Client');
}

/* ---- Übersetzung ---- */
const T = (m, x = {}) => translateError({ message: m, ...x });
for (const m of ['email_mismatch', 'metadata_invalid', 'ERROR: email_mismatch (P0001)', 'Database error saving new user: metadata_invalid']) {
  const r = T(m); assert.equal(r.code, 'invalid', m);
  assert.equal(r.text, 'Das Konto konnte nicht angelegt werden. Bitte lade die Seite neu und versuch es noch einmal.');
}
assert.equal(T('privacy_ack_missing').text, 'Bitte bestätige zuerst die Datenschutzhinweise.');
assert.equal(T('username_taken').code, 'taken'); assert.equal(T('username_taken').text, 'Name vergeben');
assert.equal(T('username_invalid').code, 'other');
assert.ok(!T('metadata_invalid password=geheim123').text.includes('geheim123'), 'Originaltext nie in der Meldung');
for (const k of Object.keys(MSG)) assert.ok(!/geheim123/.test(MSG[k]), k);
console.log('registrierung.test ok');
