// Test: supabase/schema.sql und supabase/migration-konto.sql (textbasiert, ohne Netz)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../supabase/' + f, import.meta.url), 'utf8');
const strip = (sql) => sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const code = strip(read('schema.sql'));
const mig = strip(read('migration-konto.sql'));
const norm = (x) => x.replace(/\s+/g, ' ').trim();
const fn = (c, name) => {
  const m = c.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`));
  assert.ok(m, 'Funktion fehlt: ' + name);
  return m[0];
};

for (const t of ['profiles', 'progress', 'stats']) {
  assert.match(code, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `RLS ${t}`);
  assert.match(code, new RegExp(`create table if not exists public\\.${t}\\b`), `if not exists ${t}`);
  assert.match(code, new RegExp(`revoke all on public\\.${t}\\s+from anon, authenticated`), `revoke ${t}`);
  assert.match(code, new RegExp(`grant all on public\\.${t}\\s+to service_role`), `service_role ${t}`);
}

// kein Tabellenzugriff fuer anon, keine insert/delete-Policy
assert.ok(!/create policy[^;]*\banon\b/i.test(code), 'Policy fuer anon');
assert.ok(!/for\s+(insert|delete|all)\b/i.test(code), 'insert/delete/all-Policy');
assert.ok(!/grant[^;]*\bon public\.(profiles|progress|stats)\s+to[^;]*\banon\b/i.test(code), 'grant an anon');
assert.match(code, /grant select on public\.profiles to authenticated/);
assert.match(code, /grant select, update \(data\) on public\.progress to authenticated/);
assert.match(code, /grant select, update \(games, wins, goals, seconds_played\) on public\.stats to authenticated/);

// anon darf nur username_available ausfuehren
for (const [name, c] of [['schema', code], ['migration', mig]]) {
  for (const m of c.matchAll(/grant\s+execute on function ([\w.]+)\([^)]*\)\s+to ([^;]+);/gi)) {
    if (/\banon\b/.test(m[2])) assert.equal(m[1], 'public.username_available', `${name}: anon-Execute auf ${m[1]}`);
  }
}
assert.match(code, /grant\s+execute on function public\.username_available\(text\) to anon, authenticated/);

// Policies mit (select auth.uid())
const policies = code.match(/create policy[\s\S]*?;/g) || [];
assert.equal(policies.length, 5);
assert.ok(policies.every((p) => p.includes('(select auth.uid())')));

// delete_own_account
for (const [name, c] of [['schema', code], ['migration', mig]]) {
  const f = fn(c, 'delete_own_account');
  assert.match(f, /security definer/, name + ': security definer');
  assert.match(f, /set search_path = ''/, name + ': search_path');
  assert.match(f, /auth\.uid\(\) is null/, name + ': uid-Pruefung');
  assert.match(f, /raise exception/, name + ': Abbruch');
  assert.match(f, /delete from auth\.users where id = auth\.uid\(\);/, name + ': loescht nur eigenes Konto');
  assert.equal((f.match(/delete from/g) || []).length, 1);
  assert.match(c, /revoke execute on function public\.delete_own_account\(\) from public, anon/, name + ': revoke');
  assert.match(c, /grant\s+execute on function public\.delete_own_account\(\) to authenticated/, name + ': grant');
  assert.ok(!/grant[^;]*delete_own_account[^;]*\banon\b/i.test(c), name + ': anon-Grant');
}

// handle_new_user
for (const [name, c] of [['schema', code], ['migration', mig]]) {
  const f = fn(c, 'handle_new_user');
  assert.match(f, /security definer\s+set search_path = public, pg_temp/, name);
  assert.match(f, /username_invalid/);
  assert.match(f, /username_taken/);
  assert.match(f, /meta -> 'privacy_ack'\) is distinct from 'true'::jsonb/, name + ': privacy_ack jsonb true');
  assert.match(f, /raise exception 'privacy_ack_missing'/);
  assert.ok(!/->>\s*'privacy_ack'/.test(f), name + ': kein Text-Vergleich');
  assert.match(c, /revoke execute on function public\.handle_new_user\(\) from public, anon, authenticated/, name);
  assert.match(c, /drop trigger if exists on_auth_user_created on auth\.users/, name);
  assert.match(c, /create trigger on_auth_user_created\s+after insert on auth\.users/, name);
}

// beide Dateien: gleiche Funktionsdefinitionen
for (const n of ['handle_new_user', 'delete_own_account']) {
  assert.equal(norm(fn(code, n)), norm(fn(mig, n)), 'Funktionsrumpf unterschiedlich: ' + n);
}

// Migration: idempotent
assert.ok(/create or replace function/.test(mig));
assert.ok(!/create\s+(?!or replace|trigger)\w+/i.test(mig), 'Migration: create ohne or replace');
assert.ok(!/\bdrop\s+(table|function|column)\b/i.test(mig), 'Migration droppt Daten');

// cascade, Index, Constraints
assert.equal((code.match(/on delete cascade/g) || []).length, 3);
assert.match(code, /create unique index if not exists \w+\s+on public\.profiles \(lower\(username\)\)/);
assert.match(code, /pg_column_size\(data\) < 32768/);

// Schema: idempotent
for (const m of code.matchAll(/create\s+(?!or replace|unique index if not exists|table if not exists|policy|trigger)(\w+)/gi)) {
  assert.fail('nicht idempotent: create ' + m[1]);
}
for (const m of code.matchAll(/create policy (\w+) on (public\.\w+)/g)) {
  assert.ok(code.includes(`drop policy if exists ${m[1]} on ${m[2]}`), 'drop policy ' + m[1]);
}
for (const m of code.matchAll(/create trigger (\w+)/g)) {
  assert.ok(new RegExp(`drop trigger if exists ${m[1]}\\b`).test(code), 'drop trigger ' + m[1]);
}

console.log('schema.test.mjs ok');

// Phase 2: Standard-Rechte gesperrt, Grenzen fuer progress/stats, beide Dateien mehrfach ausfuehrbar
for (const [name, c] of [['schema', code], ['migration', mig]]) {
  assert.match(c, /alter default privileges in schema public revoke all on tables\s+from anon, authenticated;/, name);
  assert.match(c, /alter default privileges in schema public revoke all on sequences from anon, authenticated;/, name);
  assert.match(c, /alter default privileges in schema public revoke all on functions from public, anon, authenticated;/, name);
  assert.ok(!/for role supabase_admin/.test(c), name + ': kein for role supabase_admin');
  const i = c.indexOf('revoke execute on all functions in schema public from public, anon, authenticated;');
  assert.ok(i > 0, name + ': revoke all functions');
  const g1 = c.indexOf('grant execute on function public.username_available(text) to anon, authenticated, service_role;');
  const g2 = c.indexOf('grant execute on function public.delete_own_account() to authenticated, service_role;');
  assert.ok(g1 > i && g2 > i, name + ': Grants erst nach dem Sperren');
  assert.match(c, /drop constraint if exists progress_data_object;\s*alter table public\.progress add constraint progress_data_object check \(jsonb_typeof\(data\) = 'object'\);/, name);
  for (const [col, max] of [['games', 10000000], ['wins', 10000000], ['goals', 10000000], ['seconds_played', 2000000000]]) {
    assert.match(c, new RegExp(String.raw`drop constraint if exists stats_${col}_max;\s*alter table public\.stats add constraint stats_${col}_max check \(${col} <= ${max}\);`), name + ': ' + col);
  }
}
console.log('schema phase 2 ok');
