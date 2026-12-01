// Test: Admin-Werkzeug (ohne Netz, fetch gemockt)
import assert from 'node:assert/strict';
import { checkSupabaseUrl, parseEnv, loadEnv, generatePassword, findProfileByName, helpText, run, buildTable } from '../tools/admin.mjs';

const KEY = 'sb_' + 'secret_FAKEKEY123456';
const env = { url: 'https://example.test', key: KEY };

// env-Parser
const e = parseEnv('# Kommentar\n\nA=1\nB="zwei x"\nC=\'drei\'\nexport D=vier\nKEY=a=b\n');
assert.deepEqual(e, { A: '1', B: 'zwei x', C: 'drei', D: 'vier', KEY: 'a=b' });

// fehlende Datei / fehlender Wert
assert.throws(() => loadEnv('/gibt/es/nicht/.env.local'), (err) => /fehlt/.test(err.message) && /\.env\.example/.test(err.message));
const fake = (t) => () => t;
assert.throws(() => loadEnv('x', fake('SUPABASE_URL=https://a.supabase.co\n')), /SUPABASE_SECRET_KEY/);
assert.throws(() => loadEnv('x', fake('SUPABASE_URL=https://a.supabase.co\nSUPABASE_SECRET_KEY=sb_' + 'secret_HIER_EINTRAGEN\n')), /Platzhalter/);
assert.throws(() => loadEnv('x', fake('SUPABASE_SECRET_KEY=abc\n')), /SUPABASE_URL/);
const ok = loadEnv('x', fake(`SUPABASE_URL=https://a.supabase.co/\nSUPABASE_SECRET_KEY=${KEY}\n`));
assert.equal(ok.url, 'https://a.supabase.co');
assert.equal(ok.key, KEY);
// Fehlermeldung nennt keinen Key
try { loadEnv('x', fake('SUPABASE_URL=https://a.supabase.co\nSUPABASE_SECRET_KEY=sb_' + 'secret_HIER_EINTRAGEN')); } catch (err) { assert.ok(!err.message.includes(KEY)); }

// SUPABASE_URL: nur https + *.supabase.co, vor jedem Request
for (const bad of ['http://a.supabase.co', 'https://evil.example', 'https://supabase.co.evil.example', 'https://a.supabase.co.evil.example', 'https://evil.example/.supabase.co', 'https://user:pw' + '@a.supabase.co', 'ftp://a.supabase.co', 'a.supabase.co']) {
  assert.throws(() => checkSupabaseUrl(bad), /SUPABASE_URL ist ungueltig/, bad);
  assert.throws(() => loadEnv('x', fake(['SUPABASE_URL=' + bad, 'SUPABASE_SECRET_KEY=' + KEY, ''].join('\n'))), (err) => /ungueltig/.test(err.message) && !err.message.includes(KEY), bad);
}
assert.equal(checkSupabaseUrl('https://abc123.supabase.co'), 'https://abc123.supabase.co');

// Passwortgenerator
const pws = new Set();
for (let i = 0; i < 50; i++) {
  const p = generatePassword();
  assert.equal(p.length, 16);
  assert.match(p, /^[A-HJ-NP-Za-km-z2-9]+$/);
  pws.add(p);
}
assert.equal(pws.size, 50);

// Namenssuche
const profiles = [{ id: '1', username: 'Anna_X' }, { id: '2', username: 'bob' }];
assert.equal(findProfileByName(profiles, 'anna_x').id, '1');
assert.equal(findProfileByName(profiles, 'BOB').id, '2');
assert.equal(findProfileByName(profiles, 'nobody'), null);
assert.equal(findProfileByName(profiles, ''), null);

// Hilfe
assert.match(helpText(), /liste/);
assert.match(helpText(), /loeschen/);
const lines = [];
assert.equal(await run([], { out: (s) => lines.push(s) }), 0);
assert.equal(await run(['quatsch'], { out: (s) => lines.push(s) }), 1);
assert.ok(lines.join('\n').includes('passwort NAME'));

// Mock-Server
function mockFetch(log, { reject401 = false } = {}) {
  return async (url, opts) => {
    log.push({ url, opts });
    const h = opts.headers;
    if (reject401 && h.Authorization) return new Response('unauthorized ' + KEY, { status: 401 });
    const u = new URL(url);
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
    if (u.pathname === '/rest/v1/profiles') return json(profiles);
    if (u.pathname === '/rest/v1/stats') return json([{ user_id: '1', games: 3, wins: 2, goals: 5, seconds_played: 4000 }]);
    if (u.pathname === '/auth/v1/admin/users' && opts.method === 'GET') {
      return json({ users: [
        { id: '1', created_at: '2026-01-01T10:00:00Z', last_sign_in_at: '2026-02-01T10:00:00Z', banned_until: null },
        { id: '2', created_at: '2026-01-02T10:00:00Z', banned_until: '2999-01-01T00:00:00Z' },
      ] });
    }
    if (u.pathname.startsWith('/auth/v1/admin/users/')) {
      if (u.pathname.endsWith('/9')) return new Response('fehler ' + KEY, { status: 500 });
      return json({ id: u.pathname.split('/').pop() });
    }
    return new Response('nope', { status: 404 });
  };
}

// liste
{
  const out = []; const log = [];
  assert.equal(await run(['liste'], { env, fetch: mockFetch(log), out: (s) => out.push(s) }), 0);
  const all = out.join('\n');
  assert.match(all, /Anna_X/);
  assert.match(all, /bob/);
  assert.match(all, /ja/);
  assert.ok(!all.includes(KEY));
  assert.ok(log.every((l) => l.opts.headers.apikey === KEY));
}

// passwort / sperren / entsperren / loeschen
{
  const out = []; const log = [];
  const f = mockFetch(log);
  await run(['passwort', 'ANNA_x'], { env, fetch: f, out: (s) => out.push(s), gen: () => 'TESTPASSWORT1234' });
  const put = log.find((l) => l.opts.method === 'PUT');
  assert.ok(put.url.endsWith('/auth/v1/admin/users/1'));
  assert.deepEqual(JSON.parse(put.opts.body), { password: 'TESTPASSWORT1234' });
  assert.match(out.join('\n'), /TESTPASSWORT1234/);

  log.length = 0;
  await run(['sperren', 'bob'], { env, fetch: f, out: (s) => out.push(s) });
  assert.deepEqual(JSON.parse(log.find((l) => l.opts.method === 'PUT').opts.body), { ban_duration: '876000h' });
  log.length = 0;
  await run(['entsperren', 'bob'], { env, fetch: f, out: (s) => out.push(s) });
  assert.deepEqual(JSON.parse(log.find((l) => l.opts.method === 'PUT').opts.body), { ban_duration: 'none' });

  // löschen: falsche Antwort -> nichts passiert
  log.length = 0;
  assert.equal(await run(['loeschen', 'bob'], { env, fetch: f, out: (s) => out.push(s), ask: async () => 'nein' }), 1);
  assert.ok(!log.some((l) => l.opts.method === 'DELETE'));
  assert.equal(await run(['loeschen', 'bob'], { env, fetch: f, out: (s) => out.push(s), ask: async () => 'BOB' }), 0);
  assert.ok(log.some((l) => l.opts.method === 'DELETE' && l.url.endsWith('/2')));

  // unbekannter Name, ungültiger Name
  await assert.rejects(run(['passwort', 'nobody'], { env, fetch: f, out: () => {} }), /Kein Konto/);
  await assert.rejects(run(['passwort', 'a b'], { env, fetch: f, out: () => {} }), /gültigen Namen/);
  assert.ok(!out.join('\n').includes(KEY));
}

// 401-Fallback: nur apikey
{
  const log = [];
  const out = [];
  await run(['liste'], { env, fetch: mockFetch(log, { reject401: true }), out: (s) => out.push(s) });
  assert.ok(log.some((l) => l.opts.headers.Authorization));
  assert.ok(log.some((l) => !l.opts.headers.Authorization));
}

// Fehlertext enthält den Key nicht
{
  const f = async () => new Response('boese ' + KEY, { status: 500 });
  try { await run(['liste'], { env, fetch: f, out: () => {} }); assert.fail('sollte werfen'); }
  catch (err) { assert.ok(!err.message.includes(KEY), 'Key im Fehlertext'); assert.match(err.message, /500/); }
}

// Tabelle
assert.match(buildTable([{ id: 'x', created_at: null }], [], []), /\(ohne Profil\)/);

console.log('admin.test.mjs ok');
