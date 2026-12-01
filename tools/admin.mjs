#!/usr/bin/env node
// Admin-Werkzeug fuer Spielerkonten (Supabase). Node >= 18, keine Abhaengigkeiten.
//
//   node tools/admin.mjs liste
//   node tools/admin.mjs passwort NAME
//   node tools/admin.mjs sperren NAME
//   node tools/admin.mjs entsperren NAME
//   node tools/admin.mjs loeschen NAME
//
// Zugangsdaten stehen in tools/.env.local (Vorlage: tools/.env.example, nie committen).
// Der Secret key wird nie ausgegeben. Er wird als `apikey` und `Authorization: Bearer`
// gesendet; antwortet das Gateway mit 401, wird automatisch nur mit `apikey`
// wiederholt (neue sb_secret-Keys sind keine JWTs). Falls es trotzdem 401 gibt:
// Key in Supabase -> Project Settings -> API Keys pruefen.

import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ENV_PATH = join(HERE, '.env.local');

// ---------- reine Hilfsfunktionen (testbar) ----------

/** Einfacher KEY=VALUE-Parser: Kommentare, Leerzeilen, "…" und '…'. */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, '').trim();
    let val = line.slice(eq + 1).trim();
    if (val.length >= 2 && (val[0] === '"' || val[0] === "'") && val.endsWith(val[0])) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const SETUP_HELP =
  'So richtest du es ein:\n' +
  '  1. tools/.env.example nach tools/.env.local kopieren\n' +
  '  2. In Supabase unter Project Settings -> API Keys den Secret key kopieren\n' +
  '     und in tools/.env.local bei SUPABASE_SECRET_KEY eintragen\n' +
  '  3. Die Datei tools/.env.local niemals committen oder weitergeben.';

/** Nur https mit einem Host auf .supabase.co: sonst ginge der Secret key an einen fremden Server. */
export function checkSupabaseUrl(url) {
  let u;
  try { u = new URL(url); } catch { u = null; }
  if (!u || u.protocol !== 'https:' || !u.hostname.endsWith('.supabase.co') || u.hostname === '.supabase.co' || u.username || u.password) {
    throw new Error('SUPABASE_URL ist ungueltig: erlaubt ist nur https://<projekt>.supabase.co. Es wurde nichts gesendet.');
  }
  return u.origin;
}

/** Liest die .env-Datei und liefert {url, key}; wirft sonst eine deutsche Fehlermeldung. */
export function loadEnv(path = ENV_PATH, read = readFileSync) {
  let text;
  try {
    text = read(path, 'utf8');
  } catch {
    throw new Error(`Die Datei ${path} fehlt.\n${SETUP_HELP}`);
  }
  const env = parseEnv(text);
  const url = (env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY || '';
  if (!url) throw new Error(`In ${path} fehlt SUPABASE_URL.\n${SETUP_HELP}`);
  checkSupabaseUrl(url);
  if (!key || key.includes('HIER_EINTRAGEN')) {
    throw new Error(`In ${path} fehlt SUPABASE_SECRET_KEY (noch der Platzhalter?).\n${SETUP_HELP}`);
  }
  return { url, key };
}

const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // ohne 0 O 1 l I

/** Zufallspasswort, gut lesbar (ohne verwechselbare Zeichen), ohne Modulo-Verzerrung. */
export function generatePassword(len = 16, bytes = randomBytes) {
  const limit = 256 - (256 % PW_CHARS.length);
  let out = '';
  while (out.length < len) {
    for (const b of bytes(len * 2)) {
      if (b < limit && out.length < len) out += PW_CHARS[b % PW_CHARS.length];
    }
  }
  return out;
}

export const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;

/** Sucht ein Profil ohne Beachtung der Gross-/Kleinschreibung. */
export function findProfileByName(profiles, name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  return profiles.find((p) => String(p.username).toLowerCase() === n) || null;
}

export function helpText() {
  return [
    'Rocket René – Konten verwalten',
    '',
    'Aufruf: node tools/admin.mjs <befehl> [name]',
    '',
    '  liste              alle Konten mit Statistik anzeigen',
    '  passwort NAME      neues Zufallspasswort setzen (wird einmal angezeigt)',
    '  sperren NAME       Konto sperren',
    '  entsperren NAME    Sperre aufheben',
    '  loeschen NAME      Konto samt Fortschritt und Statistik löschen (mit Rückfrage)',
    '',
    'Zugangsdaten: tools/.env.local (Vorlage tools/.env.example).',
  ].join('\n');
}

function fmtDate(s) {
  if (!s) return '-';
  const d = new Date(s);
  if (isNaN(d)) return '-';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtTime(sec) {
  const s = Number(sec) || 0;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
}

export function isBanned(u) {
  return !!u.banned_until && new Date(u.banned_until) > new Date();
}

/** Baut die Konsolentabelle aus Auth-Nutzern, Profilen und Statistiken. */
export function buildTable(users, profiles, stats) {
  const nameById = new Map(profiles.map((p) => [p.id, p.username]));
  const statById = new Map(stats.map((s) => [s.user_id, s]));
  const rows = users
    .map((u) => {
      const s = statById.get(u.id) || {};
      return [
        nameById.get(u.id) || '(ohne Profil)',
        fmtDate(u.created_at),
        fmtDate(u.last_sign_in_at),
        isBanned(u) ? 'ja' : 'nein',
        String(s.games ?? 0),
        String(s.wins ?? 0),
        String(s.goals ?? 0),
        fmtTime(s.seconds_played),
      ];
    })
    .sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
  const head = ['Name', 'Erstellt', 'Letzter Login', 'Gesperrt', 'Spiele', 'Siege', 'Tore', 'Spielzeit'];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  return [line(head), widths.map((w) => '-'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}

// ---------- Netzwerk ----------

function makeApi({ url, key }, fetchFn) {
  const redact = (t) => String(t).split(key).join('***');
  async function call(path, { method = 'GET', body } = {}) {
    const variants = [
      { apikey: key, Authorization: `Bearer ${key}` },
      { apikey: key }, // Fallback bei 401 (sb_secret-Key ist kein JWT)
    ];
    let res;
    for (const auth of variants) {
      const headers = { ...auth };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      res = await fetchFn(url + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status !== 401) break;
    }
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Anfrage ${method} ${path.split('?')[0]} fehlgeschlagen (HTTP ${res.status}): ${redact(text).slice(0, 300)}`);
    }
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }
  return { call };
}

async function pagedRest(api, table, select) {
  const all = [];
  for (let off = 0; ; off += 1000) {
    const rows = await api.call(`/rest/v1/${table}?select=${select}&order=${select.split(',')[0]}&limit=1000&offset=${off}`);
    all.push(...rows);
    if (rows.length < 1000) break;
  }
  return all;
}

async function allUsers(api) {
  const all = [];
  for (let page = 1; ; page++) {
    const r = await api.call(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const users = Array.isArray(r) ? r : r.users || [];
    all.push(...users);
    if (users.length < 200) break;
  }
  return all;
}

async function resolveUser(api, name) {
  if (!NAME_RE.test(String(name || ''))) {
    throw new Error('Bitte einen gültigen Namen angeben (3–16 Zeichen: Buchstaben, Ziffern, _ und -).');
  }
  const profiles = await pagedRest(api, 'profiles', 'id,username');
  const p = findProfileByName(profiles, name);
  if (!p) throw new Error(`Kein Konto mit dem Namen "${name}" gefunden.`);
  return p;
}

// ---------- Befehle ----------

/**
 * Führt einen Befehl aus. deps: {env, fetch, out, ask, gen} – für Tests ersetzbar.
 * Gibt den Exit-Code zurück.
 */
export async function run(argv, deps = {}) {
  const out = deps.out || ((s) => console.log(s));
  const [cmd, name] = argv;
  const known = ['liste', 'passwort', 'sperren', 'entsperren', 'loeschen'];
  if (!known.includes(cmd)) {
    out(helpText());
    return cmd ? 1 : 0;
  }
  const env = deps.env || loadEnv();
  const api = makeApi(env, deps.fetch || fetch);

  if (cmd === 'liste') {
    const [users, profiles, stats] = await Promise.all([
      allUsers(api),
      pagedRest(api, 'profiles', 'id,username'),
      pagedRest(api, 'stats', 'user_id,games,wins,goals,seconds_played'),
    ]);
    out(buildTable(users, profiles, stats));
    out(`\n${users.length} Konto/Konten.`);
    return 0;
  }

  const p = await resolveUser(api, name);
  const path = `/auth/v1/admin/users/${p.id}`;

  if (cmd === 'passwort') {
    const pw = (deps.gen || generatePassword)();
    await api.call(path, { method: 'PUT', body: { password: pw } });
    out(`Neues Passwort für ${p.username}: ${pw}`);
    out('Es wird nur jetzt angezeigt. Gib es dem Spieler weiter und lass ihn es ändern.');
  } else if (cmd === 'sperren') {
    await api.call(path, { method: 'PUT', body: { ban_duration: '876000h' } });
    out(`Konto ${p.username} ist gesperrt.`);
  } else if (cmd === 'entsperren') {
    await api.call(path, { method: 'PUT', body: { ban_duration: 'none' } });
    out(`Konto ${p.username} ist entsperrt.`);
  } else if (cmd === 'loeschen') {
    let answer;
    if (deps.ask) {
      answer = await deps.ask(`Konto ${p.username} wirklich löschen? Tippe den Namen zur Bestätigung: `);
    } else {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try { answer = await rl.question(`Konto ${p.username} wirklich löschen? Tippe den Namen zur Bestätigung: `); }
      finally { rl.close(); }
    }
    if (String(answer).trim().toLowerCase() !== p.username.toLowerCase()) {
      out('Abgebrochen, nichts gelöscht.');
      return 1;
    }
    await api.call(path, { method: 'DELETE' });
    out(`Konto ${p.username} wurde gelöscht (Fortschritt und Statistik ebenfalls).`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  run(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (e) => { console.error('Fehler: ' + (e && e.message ? e.message : e)); process.exitCode = 1; },
  );
}
