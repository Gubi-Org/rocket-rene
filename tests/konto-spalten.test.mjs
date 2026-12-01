// Test: Jede Spalte, die der Client in progress/stats/profiles schreibt, ist in schema.sql für authenticated erlaubt. Kein Netz.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAuth } from '../js/account/auth.js';

const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
/* GRANT-Spalten für authenticated parsen: "grant select, update (a, b) on public.T to authenticated" */
const allowed = {};
for (const m of sql.matchAll(/grant\s+([^;]*?)\s+on public\.(\w+)\s+to\s+([^;]*?);/gi)) {
  if (!/\bauthenticated\b/.test(m[3])) continue;
  const t = m[2], priv = m[1];
  allowed[t] = allowed[t] || { insert: new Set(), update: new Set() };
  for (const p of priv.matchAll(/\b(insert|update)\s*\(([^)]*)\)/gi))
    for (const c of p[2].split(',')) allowed[t][p[1].toLowerCase()].add(c.trim());
  const rest = priv.replace(/\b(insert|update)\s*\([^)]*\)/gi, '');
  assert.ok(!/\b(insert|update|delete|all|truncate)\b/i.test(rest), t + ': keine Tabellenrechte zum Schreiben');
}
assert.deepEqual([...allowed.progress.update], ['data']);
assert.deepEqual([...allowed.stats.update].sort(), ['games', 'goals', 'seconds_played', 'wins']);
assert.equal(allowed.profiles.update.size + allowed.profiles.insert.size, 0);

/* Fake-Client schreibt die übergebenen Objekte mit */
const writes = [];
const user = { id: 'u1', email: 'ben@x', user_metadata: { username: 'Ben' } };
const client = {
  rpc: async () => ({ data: true, error: null }),
  auth: { signUp: async () => ({ data: { user, session: { user } }, error: null }), getSession: async () => ({ data: { session: { user } }, error: null }), signOut: async () => ({ error: null }), onAuthStateChange() {} },
  from(tbl) {
    const q = { select() { return q; }, eq() { return q; }, update(v) { writes.push({ op: 'update', tbl, v }); return q; }, insert(v) { writes.push({ op: 'insert', tbl, v }); return q; },
      then(res, rej) { return Promise.resolve({ data: null, error: null }).then(res, rej); } };
    return q;
  }
};
const auth = createAuth({ load: async () => ({ createClient: () => client }), storage: { getItem: () => null, setItem() {}, removeItem() {} } });
await auth.signUp('Ben', '12345678', { privacy_ack: true, privacy_ack_version: 1 }, 'tok');
await auth.saveProgress({ v: 1, counters: { goals: 3 } }, { games: 1, wins: 1, goals: 3, seconds_played: 60, updated_at: 'x', evil: 1 });
await auth.saveProgress({ v: 1 }, undefined);
assert.ok(writes.length >= 4, 'Schreibzugriffe erfasst');
for (const w of writes) {
  assert.ok(allowed[w.tbl], 'Tabelle ohne Rechte: ' + w.tbl);
  for (const col of Object.keys(w.v)) assert.ok(allowed[w.tbl][w.op].has(col), `${w.op} ${w.tbl}.${col} ist nicht per GRANT erlaubt`);
}
const st = writes.find((w) => w.tbl === 'stats').v;
assert.deepEqual(Object.keys(st).sort(), ['games', 'goals', 'seconds_played', 'wins'], 'stats: genau die vier Spalten');
assert.ok(!('updated_at' in writes.find((w) => w.tbl === 'progress').v), 'progress ohne updated_at');
for (const f of ['auth.js', 'sync.js', 'account.js']) assert.ok(!/updated_at/.test(readFileSync(new URL('../js/account/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), f + ': kein updated_at im Client');
console.log('konto-spalten.test ok');
