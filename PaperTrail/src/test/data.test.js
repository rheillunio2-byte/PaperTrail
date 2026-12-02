import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toBibtex, parseBibtex, toCsv, CSV_COLUMNS, formatApa, formatMla, formatChicago, formatCitation, parseAuthor, shareLink, bibKey } from '../lib/export.js';
import { createLocalRepo } from '../lib/repo/local.js';
import { createCloudRepo, paperToRow, rowToPaper } from '../lib/repo/cloud.js';
import { createAuth, isConfigured } from '../lib/auth.js';
import { createManualPaper, validatePaperInput } from '../lib/papers.js';
import { ServiceError } from '../lib/errors.js';
import { jsonRes, memStorage } from '../testing/fixtures.js';

const P = (o = {}) => ({ ...createManualPaper(validatePaperInput({ title: 'Testing, with {braces} & symbols', authors: 'Ada Lovelace; Alan M. Turing', year: 2020, journal: 'J. Tests', doi: '10.1000/xyz', keywords: 'a, b' }).value, { id: '11111111-1111-4111-8111-111111111111' }), ...o });

// ---------- export ----------
test('BibTeX: export then import round-trips core fields', () => {
  const bib = toBibtex([P()]); assert.match(bib, /^@article\{lovelace2020testing,/); assert.match(bib, /author = \{Lovelace, Ada and Turing, Alan M\.\}/); assert.match(bib, /doi = \{10\.1000\/xyz\}/);
  const { entries, skipped } = parseBibtex(bib); assert.equal(skipped, 0); assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Testing, with braces & symbols'); assert.deepEqual(entries[0].authors, ['Ada Lovelace', 'Alan M. Turing']); assert.equal(entries[0].year, 2020); assert.equal(entries[0].doi, '10.1000/xyz'); assert.equal(entries[0].journal, 'J. Tests');
});
test('BibTeX: unique keys for colliding entries, @misc without journal, empty export', () => {
  const k = toBibtex([P({ id: 'a' }), P({ id: 'b' }), P({ journal: '' })]); const keys = [...k.matchAll(/@\w+\{([^,]+),/g)].map((m) => m[1]); assert.equal(new Set(keys).size, 3); assert.match(k, /@misc\{/); assert.equal(toBibtex([]), '');
  const used = new Set(); assert.notEqual(bibKey(P(), used), bibKey(P(), used));
});
test('BibTeX import: quotes, bare numbers, nested braces, malformed entries are skipped not crashed', () => {
  const src = `@comment{ignore me}\n@article{k1, title="A {Nested} Title", author="Doe, Jane and Roe, Rick", year=2019, journal={Nature}, doi={https://doi.org/10.1038/ABC}}\n@article{k2, author={No Title}}\n@book{k3, title={Book}, year={nope}}`;
  const { entries, skipped } = parseBibtex(src); assert.equal(entries.length, 2); assert.equal(skipped, 1); assert.equal(entries[0].title, 'A Nested Title'); assert.equal(entries[0].doi, '10.1038/abc'); assert.equal(entries[1].year, '');
  assert.deepEqual(parseBibtex('garbage'), { entries: [], skipped: 0 });
});
test('CSV: header, quoting, provenance columns and spreadsheet formula neutralisation', () => {
  const csv = toCsv([P({ title: '=HYPERLINK("x")', notes: 'line1\nline2, "quoted"', citationInfo: { source: 'openalex', retrievedAt: '2026-11-28' }, citations: 9 })]); const [head, ...rest] = csv.trim().split('\r\n');
  assert.equal(head, CSV_COLUMNS.join(',')); assert.match(csv, /'=HYPERLINK\(""x""\)/); assert.match(csv, /"line1\nline2, ""quoted"""/); assert.match(csv, /,9,openalex,2026-11-28,/); assert.ok(rest.length >= 1);
  assert.equal(toCsv([]), `${CSV_COLUMNS.join(',')}\r\n`);
});
test('citations: APA / MLA / Chicago from available metadata', () => {
  const p = P({ title: 'Peer learning online', authors: ['Maria Chen', 'Ravi Patel', 'Sam Lee'] });
  assert.equal(formatApa(p).text, 'Chen, M., Patel, R., & Lee, S. (2020). Peer learning online. J. Tests. https://doi.org/10.1000/xyz');
  assert.equal(formatMla(p).text, 'Chen, Maria, et al. “Peer learning online.” J. Tests, 2020, https://doi.org/10.1000/xyz.');
  assert.equal(formatChicago(p).text, 'Chen, Maria, Ravi Patel, and Sam Lee. 2020. “Peer learning online.” J. Tests. https://doi.org/10.1000/xyz'); assert.deepEqual(formatApa(p).missing, []);
  assert.equal(formatCitation(p, 'nope').text, formatApa(p).text);
});
test('citations: missing fields are reported and marked, never fabricated', () => {
  const p = P({ title: 'Bare', authors: [], year: null, journal: '', doi: '' }); for (const f of [formatApa, formatMla, formatChicago]) { const r = f(p); assert.deepEqual(r.missing, ['authors', 'year', 'journal / source']); assert.match(r.text, /\[missing\]/); assert.match(r.text, /n\.d\./); }
  assert.deepEqual(parseAuthor('Doe, Jane'), { family: 'Doe', given: 'Jane' }); assert.deepEqual(parseAuthor('Plato'), { given: '', family: 'Plato' });
});
test('share link: real DOI/URL only, never for sample records', () => {
  assert.equal(shareLink(P()), 'https://doi.org/10.1000/xyz'); assert.equal(shareLink(P({ doi: '', url: 'https://example.org/p' })), 'https://example.org/p'); assert.equal(shareLink(P({ doi: '', url: '' })), null); assert.equal(shareLink(P({ demo: true })), null);
});

// ---------- local persistence ----------
test('local repo: first run seeds editable sample records; CRUD persists across instances', async () => {
  const st = memStorage(); const a = createLocalRepo(st); const db = await a.load(); assert.equal(db.papers.length, 6); assert.ok(db.papers.every((p) => p.demo)); assert.equal(db.collections.length, 3);
  const mine = P({ id: 'm1' }); await a.savePaper(mine); await a.savePaper({ ...mine, title: 'Renamed', status: 'reading', notes: 'my note' });
  const b = createLocalRepo(st); const again = await b.load(); const got = again.papers.find((p) => p.id === 'm1'); assert.equal(got.title, 'Renamed'); assert.equal(got.status, 'reading'); assert.equal(got.notes, 'my note'); assert.equal(again.papers.filter((p) => p.id === 'm1').length, 1);
  await b.deletePapers(['m1', 'demo-2']); const del = await b.load(); assert.ok(!del.papers.some((p) => p.id === 'm1' || p.id === 'demo-2')); assert.ok(del.papers.every((p) => !(p.cites || []).includes('demo-2')), 'dangling manual citations are cleaned');
});
test('local repo: collections, directions, prefs, activity, removeDemo', async () => {
  const r = createLocalRepo(memStorage()); await r.load(); await r.saveCollection({ id: 'c1', name: 'Mine' }); await r.savePaper(P({ id: 'm', collectionIds: ['c1'] }));
  await r.saveDirection({ id: 'g1', a: 'A', b: 'B' }); await r.saveDirection({ id: 'g1', a: 'A', b: 'B' }); await r.savePrefs({ citationStyle: 'mla' }); await r.addActivity({ id: 1, text: 'x', at: 1 });
  let db = await r.load(); assert.equal(db.directions.length, 1); assert.equal(db.prefs.citationStyle, 'mla'); assert.equal(db.activity.length, 1);
  await r.deleteCollection('c1'); db = await r.load(); assert.deepEqual(db.papers.find((p) => p.id === 'm').collectionIds, []); await r.deleteDirection('g1'); await r.removeDemo(); db = await r.load(); assert.deepEqual(db.papers.map((p) => p.id), ['m']); assert.equal(db.collections.length, 0);
});
test('local repo: migrates v2 data (user papers, saved ids) and survives corrupt storage', async () => {
  const st = memStorage(); st.setItem('pt.userPapers', JSON.stringify([{ id: 1700000000000, title: 'Old paper', authors: ['Z'], year: 2020, topic: 'T', keywords: ['k'], cites: [1], abstract: '' }])); st.setItem('pt.saved', JSON.stringify([4, 1700000000000]));
  const db = await createLocalRepo(st).load(); const old = db.papers.find((p) => p.title === 'Old paper'); assert.equal(old.origin, 'manual'); assert.equal(old.saved, true); assert.deepEqual(old.cites, ['demo-1']); assert.equal(db.papers.find((p) => p.id === 'demo-4').saved, true); assert.equal(db.papers.find((p) => p.id === 'demo-1').saved, false);
  const bad = memStorage(); bad.setItem('pt.v3', '{not json'); assert.equal((await createLocalRepo(bad).load()).papers.length, 6);
});
test('local repo: storage failure is reported, not swallowed', async () => {
  const st = memStorage(); const r = createLocalRepo(st); await r.load(); st.setItem = () => { throw new Error('quota'); }; await assert.rejects(() => r.savePaper(P({ id: 'x' })), /Could not save/);
});

// ---------- auth ----------
const CFG = { url: 'https://proj.example.co', anonKey: 'anon-public-key' };
const sessionBody = (o = {}) => ({ access_token: 'AT1', refresh_token: 'RT1', expires_in: 3600, user: { id: 'u-1', email: 'a@b.co' }, ...o });
test('auth: configuration detection', () => { assert.equal(isConfigured(CFG), true); assert.equal(isConfigured({ url: '', anonKey: 'x' }), false); assert.equal(isConfigured({ url: 'proj', anonKey: 'x' }), false); });
test('auth: input is validated locally before any request', async () => {
  let n = 0; const a = createAuth(CFG, { fetchImpl: async () => { n++; return jsonRes({}); }, storage: memStorage() });
  await assert.rejects(() => a.signIn({ email: 'nope', password: 'longenough' }), (e) => e.code === 'bad_input'); await assert.rejects(() => a.signUp({ email: 'a@b.co', password: 'short' }), (e) => e.code === 'bad_input'); assert.equal(n, 0);
});
test('auth: sign in stores a session, sends the public anon key only, and sign out clears it', async () => {
  const st = memStorage(); const seen = []; const a = createAuth(CFG, { storage: st, fetchImpl: async (u, o) => { seen.push([u, o]); return jsonRes(sessionBody()); } });
  await a.signIn({ email: 'a@b.co', password: 'password123' }); assert.equal(a.session.user.id, 'u-1'); assert.match(seen[0][0], /\/auth\/v1\/token\?grant_type=password$/); assert.equal(seen[0][1].headers.apikey, 'anon-public-key');
  assert.ok(JSON.parse(st.getItem('pt.session')).access_token); await a.signOut(); assert.equal(a.session, null); assert.equal(st.getItem('pt.session'), null); assert.match(seen[1][0], /\/logout$/);
  assert.equal(createAuth(CFG, { storage: st, fetchImpl: async () => jsonRes({}) }).session, null);
});
test('auth: wrong password surfaces the service message; rate limiting is distinguished; network failure mapped', async () => {
  const bad = createAuth(CFG, { storage: memStorage(), fetchImpl: async () => jsonRes({ error_description: 'Invalid login credentials' }, 400) }); await assert.rejects(() => bad.signIn({ email: 'a@b.co', password: 'password123' }), /Invalid login credentials/); assert.equal(bad.session, null);
  const rl = createAuth(CFG, { storage: memStorage(), fetchImpl: async () => jsonRes({}, 429) }); await assert.rejects(() => rl.signIn({ email: 'a@b.co', password: 'password123' }), (e) => e.code === 'rate_limited');
  const off = createAuth(CFG, { storage: memStorage(), fetchImpl: async () => { throw new TypeError('x'); } }); await assert.rejects(() => off.signIn({ email: 'a@b.co', password: 'password123' }), (e) => e.code === 'network');
  const none = createAuth({}, { storage: memStorage() }); await assert.rejects(() => none.signIn({ email: 'a@b.co', password: 'password123' }), (e) => e.code === 'not_configured');
});
test('auth: signup with email confirmation does not create a session', async () => {
  const a = createAuth(CFG, { storage: memStorage(), fetchImpl: async () => jsonRes({ id: 'u', email: 'a@b.co' }) }); assert.deepEqual(await a.signUp({ email: 'a@b.co', password: 'password123' }), { signedIn: false, needsConfirmation: true }); assert.equal(a.session, null);
});
test('auth: token refreshes near expiry; failed refresh signs the user out', async () => {
  let t = 1_000_000; const calls = []; const st = memStorage(); const a = createAuth(CFG, { storage: st, now: () => t, fetchImpl: async (u, o) => { calls.push(u); return u.includes('refresh_token') ? jsonRes(sessionBody({ access_token: 'AT2', expires_in: 3600 })) : jsonRes(sessionBody({ expires_in: 100 })); } });
  await a.signIn({ email: 'a@b.co', password: 'password123' }); t += 50_000; assert.equal(await a.token(), 'AT2'); assert.ok(calls.some((c) => c.includes('refresh_token')));
  const b = createAuth(CFG, { storage: memStorage(), now: () => t, fetchImpl: async (u) => (u.includes('refresh') ? jsonRes({ msg: 'expired' }, 400) : jsonRes(sessionBody({ expires_in: 10 }))) }); await b.signIn({ email: 'a@b.co', password: 'password123' });
  await assert.rejects(() => b.token(), (e) => e.code === 'unauthorized'); assert.equal(b.session, null);
  await assert.rejects(() => createAuth(CFG, { storage: memStorage() }).token(), (e) => e.code === 'unauthorized');
});

// ---------- cloud repo + authorization behaviour ----------
const signedIn = async (fetchImpl) => { const a = createAuth(CFG, { storage: memStorage(), fetchImpl: async (u, o) => (u.includes('/auth/') ? jsonRes(sessionBody()) : fetchImpl(u, o)) }); await a.signIn({ email: 'a@b.co', password: 'password123' }); return a; };
test('cloud repo: requests carry the user bearer token + anon apikey and never a user_id', async () => {
  const reqs = []; const f = async (u, o) => { reqs.push([u, o]); return { ok: true, status: 204, json: async () => null }; }; const auth = await signedIn(f); const repo = createCloudRepo(CFG, auth, { fetchImpl: f });
  await repo.savePaper(P()); const [u, o] = reqs[0]; assert.match(u, /\/rest\/v1\/papers\?on_conflict=id$/); assert.equal(o.headers.Authorization, 'Bearer AT1'); assert.equal(o.headers.apikey, 'anon-public-key'); assert.ok(!('user_id' in JSON.parse(o.body)[0]), 'ownership comes from the database (auth.uid()), not from the client');
});
test('cloud repo: unauthenticated use is refused before any request; 401 signs out; 409 and 429 are mapped', async () => {
  let n = 0; const f = async () => { n++; return jsonRes({}, 200); }; const auth = createAuth(CFG, { storage: memStorage(), fetchImpl: f }); await assert.rejects(() => createCloudRepo(CFG, auth, { fetchImpl: f }).load(), (e) => e.code === 'unauthorized'); assert.equal(n, 0);
  for (const [status, code] of [[401, 'unauthorized'], [409, 'conflict'], [429, 'rate_limited'], [500, 'http']]) { const fx = async () => jsonRes({ message: 'x' }, status); const a2 = await signedIn(fx); await assert.rejects(() => createCloudRepo(CFG, a2, { fetchImpl: fx }).savePaper(P()), (e) => e.code === code); if (status === 401) assert.equal(a2.session, null); }
  const off = async () => { throw new TypeError('x'); }; const a3 = await signedIn(off); await assert.rejects(() => createCloudRepo(CFG, a3, { fetchImpl: off }).savePaper(P()), (e) => e.code === 'network' && /not saved/.test(e.message));
});
test('cloud repo: load merges collection links; mapping round-trips; demo-only ids are not uploaded as links', async () => {
  const row = paperToRow(P({ collectionIds: ['c1'], cites: ['not-a-uuid', '22222222-2222-4222-8222-222222222222'] })); assert.deepEqual(row.manual_cites, ['22222222-2222-4222-8222-222222222222']); assert.equal(row.doi, '10.1000/xyz'); assert.equal(paperToRow(P({ doi: '' })).doi, null);
  const back = rowToPaper(row, ['c1']); assert.equal(back.title, P().title); assert.deepEqual(back.collectionIds, ['c1']); assert.equal(back.demo, false);
  const data = { 'papers?': [row], 'paper_collections?': [{ paper_id: row.id, collection_id: 'c1' }], 'collections?': [{ id: 'c1', name: 'C', note: null }], 'directions?': [], 'activity?': [], 'preferences?': [] };
  const f = async (u) => jsonRes(data[Object.keys(data).find((k) => u.includes(`/rest/v1/${k}`))] ?? []); const auth = await signedIn(f); const db = await createCloudRepo(CFG, auth, { fetchImpl: f }).load();
  assert.deepEqual(db.papers[0].collectionIds, ['c1']); assert.equal(db.collections[0].name, 'C'); assert.deepEqual(db.prefs, { theme: 'system', citationStyle: 'apa' });
  const reqs = []; const g = async (u, o) => { reqs.push([u, o?.method]); return { ok: true, status: 204, json: async () => null }; }; const a4 = await signedIn(g); await createCloudRepo(CFG, a4, { fetchImpl: g }).savePaper(P({ collectionIds: ['demo-col-peer'] })); assert.ok(!reqs.some(([u]) => u.includes('paper_collections?on_conflict')));
});

// ---------- schema authorization lint (static; the SQL itself is NOT executed here) ----------
test('schema: every table enables RLS, has an owner policy on auth.uid(), anon is revoked', () => {
  const sql = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'); const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(tables.sort(), ['activity', 'collections', 'directions', 'matrices', 'paper_collections', 'papers', 'preferences']);
  for (const t of tables) { assert.match(sql, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `RLS on ${t}`); assert.match(sql, new RegExp(`revoke all on [^;]*public\\.${t}`), `anon revoked on ${t}`); const body = sql.slice(sql.indexOf(`public.${t} (`), sql.indexOf(');', sql.indexOf(`public.${t} (`))); assert.match(body, /user_id\s+uuid (not null|primary key) default auth\.uid\(\)/, `${t}.user_id`); }
  assert.match(sql, /using \(user_id = auth\.uid\(\)\) with check \(user_id = auth\.uid\(\)\)/); assert.doesNotMatch(sql, /to anon|using \(true\)/i);
});
test('secrets: no service-role key or committed .env in the source tree', () => {
  const walk = (d) => readdirSyncRec(d); const files = walk(new URL('../', import.meta.url).pathname); for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /service_role|eyJ[A-Za-z0-9_-]{20,}\./, f);
});
import { readdirSync, statSync } from 'node:fs';
function readdirSyncRec(d) { return readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? readdirSyncRec(p) : /\.(js|jsx|css)$/.test(p) && !p.includes('/test/') ? [p] : []; }); }

import { prepareForCloud } from '../lib/migrate.js';
test('migrate: drops sample records, assigns UUIDs, remaps links, skips papers the account already has', () => {
  const a = P({ id: 'legacy-1', title: 'Mine one', doi: '', collectionIds: ['c-local'], cites: ['legacy-2', 'demo-1'] }), b = P({ id: 'legacy-2', title: 'Mine two unique words here', doi: '10.1000/other' }), dup = P({ id: 'legacy-3', title: 'Already in cloud', doi: '10.1000/cloud' });
  const demo = { ...P({ id: 'demo-1' }), demo: true }; const cloud = [{ ...P({ id: '33333333-3333-4333-8333-333333333333', doi: '10.1000/cloud', title: 'Already in cloud' }) }];
  const r = prepareForCloud({ papers: [a, b, dup, demo], collections: [{ id: 'c-local', name: 'C' }, { id: 'demo-col', name: 'D', demo: true }] }, cloud);
  assert.equal(r.papers.length, 2); assert.ok(r.papers.every((p) => /^[0-9a-f-]{36}$/.test(p.id))); assert.equal(r.collections.length, 1); assert.equal(r.skipped.length, 1);
  const ra = r.papers.find((p) => p.title === 'Mine one'); assert.deepEqual(ra.cites, [r.papers.find((p) => p.title.startsWith('Mine two')).id]); assert.deepEqual(ra.collectionIds, [r.collections[0].id]);
});
