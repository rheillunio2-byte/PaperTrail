import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalRepo } from '../lib/repo/local.js';
import { cleanText, httpUrl, fromOpenAlex, fromCrossref, stripJats } from '../lib/metadata/normalize.js';
import { splitName, authorPartsOf, isOrganisation } from '../lib/names.js';
import { formatApa, formatMla, formatChicago, formatIeee, toBibtex, toCsv, CSV_COLUMNS } from '../lib/export.js';
import { createManualPaper, createPaperFromMetadata, validatePaperInput, applyEdit, findConflict, identityChanged, formatPubDate } from '../lib/papers.js';
import { getJson, retryAfterMs } from '../lib/metadata/http.js';
import { createOpenAlex, buildFilter } from '../lib/metadata/openalex.js';
import { createCrossref } from '../lib/metadata/crossref.js';
import { createMetadataService } from '../lib/metadata/service.js';
import { ServiceError } from '../lib/errors.js';
import { oaWork, crItem, jsonRes, memStorage } from '../testing/fixtures.js';

const P = (o = {}) => ({ ...createManualPaper(validatePaperInput({ title: 'Paper', authors: 'Ada Lovelace; Alan Turing', year: 2020, journal: 'J. Tests', doi: '' }).value, { id: o.id || 'p1' }), ...o });

// ---------- P2: an unreadable library is never silently overwritten ----------
test('recovery: corrupt stored library is preserved under a recovery key before a fresh start, and the user is told', async () => {
  const st = memStorage(); const garbage = '{"version":3,"papers":[{"title":"My irreplaceable paper"'; st.setItem('pt.v3', garbage);
  const repo = createLocalRepo(st); const db = await repo.load();
  const keys = [...st._m.keys()].filter((k) => k.startsWith('pt.v3.recovered.')); assert.equal(keys.length, 1); assert.equal(st.getItem(keys[0]), garbage, 'the original bytes are kept untouched');
  assert.equal(db.notices.length, 1); assert.match(db.notices[0], /could not be read.*corrupt.*untouched copy/s); assert.equal(db.papers.length, 6, 'a fresh library (samples) is started');
  assert.deepEqual((await repo.load()).notices, [], 'the notice is shown once');
});
test('recovery: data from a newer app version is kept, not overwritten; valid data is untouched; missing data starts clean without a notice', async () => {
  const st = memStorage(); const future = JSON.stringify({ version: 9, papers: [{ title: 'from the future' }] }); st.setItem('pt.v3', future);
  const db = await createLocalRepo(st).load(); assert.match(db.notices[0], /newer version/); assert.ok([...st._m.entries()].some(([k, v]) => k.includes('recovered') && v === future));
  const ok = memStorage(); const r = createLocalRepo(ok); await r.load(); await r.savePaper(P({ id: 'mine', title: 'Mine' })); const again = await createLocalRepo(ok).load(); assert.deepEqual(again.notices, []); assert.ok(again.papers.some((p) => p.id === 'mine')); assert.equal([...ok._m.keys()].filter((k) => k.includes('recovered')).length, 0);
  assert.deepEqual((await createLocalRepo(memStorage()).load()).notices, []);
});
test('recovery: if the backup cannot be written, the original is NOT replaced', async () => {
  const st = memStorage(); st.setItem('pt.v3', '{broken'); const set = st.setItem; st.setItem = (k, v) => { if (k.includes('recovered')) throw new Error('quota'); return set(k, v); };
  await assert.rejects(() => createLocalRepo(st).load(), /could not be backed up/); assert.equal(st.getItem('pt.v3'), '{broken');
});

// ---------- P3: metadata accuracy ----------
test('text cleaning: markup and entities removed from provider strings; literal comparisons and encoded tags survive safely', () => {
  assert.equal(cleanText('Effects of <i>Lactobacillus</i> on H<sub>2</sub>O &amp; pH &lt; 7'), 'Effects of Lactobacillus on H2O & pH < 7');
  assert.equal(cleanText('Significance at p < 0.05 and n > 30'), 'Significance at p < 0.05 and n > 30');
  assert.equal(cleanText('&lt;script&gt;alert(1)&lt;/script&gt;'), '<script>alert(1)</script>', 'encoded markup becomes inert literal text, never real markup');
  assert.equal(cleanText('Caf&#233; &#x4E2D; &nbsp;x &bogus; &#99999999;'), 'Café 中 x &bogus; &#99999999;'); assert.equal(cleanText(null), ''); assert.equal(stripJats('<jats:p>A &amp; <jats:italic>B</jats:italic></jats:p>'), 'A & B');
  const m = fromOpenAlex(oaWork({ title: 'A <i>study</i> of &amp; things', display_name: 'x', authorships: [{ author: { display_name: 'Ada &amp; <b>Example</b>' } }] })); assert.equal(m.title, 'A study of & things'); assert.equal(m.authors[0], 'Ada & Example');
  assert.equal(fromCrossref(crItem({ title: ['Caf&#233; <mml:math>x</mml:math> study'], 'container-title': ['J. &amp; Co'] })).title, 'Café x study'); assert.equal(fromCrossref(crItem({ 'container-title': ['J. &amp; Co'] })).journal, 'J. & Co');
});
test('URLs from providers are http(s) only, in every place they are used', () => {
  assert.equal(httpUrl('javascript:alert(1)'), ''); assert.equal(httpUrl('data:text/html,x'), ''); assert.equal(httpUrl('not a url'), ''); assert.equal(httpUrl('https://example.org/a b'), 'https://example.org/a%20b');
  const m = fromOpenAlex(oaWork({ open_access: { is_oa: true, oa_status: 'gold', oa_url: 'javascript:alert(1)' }, primary_location: { landing_page_url: 'javascript:alert(2)', source: {} } }));
  assert.equal(m.openAccess.url, ''); assert.equal(m.url, 'https://doi.org/10.9999/fixture.one', 'falls back to the DOI link, never the unsafe value');
  assert.equal(fromCrossref(crItem({ URL: 'ftp://x/y' })).url, 'https://doi.org/10.9999/crossref.two');
});
test('publication dates keep their real precision and never invent a month or day', () => {
  assert.equal(fromOpenAlex(oaWork({ publication_date: '2022-03-14' })).publicationDate, '2022-03-14'); assert.equal(fromOpenAlex(oaWork({ publication_date: undefined })).publicationDate, '2022'); assert.equal(fromOpenAlex({ id: 'https://openalex.org/W1', title: 'x' }).publicationDate, '');
  const dp = (parts) => fromCrossref(crItem({ issued: { 'date-parts': [parts] } })).publicationDate; assert.equal(dp([2021, 5, 9]), '2021-05-09'); assert.equal(dp([2021, 5]), '2021-05'); assert.equal(dp([2021]), '2021'); assert.equal(dp([2021, 13, 40]), '2021'); assert.equal(dp([null]), '');
  assert.equal(formatPubDate('2022-03-14', 2022), '14 March 2022'); assert.equal(formatPubDate('2022-03'), 'March 2022'); assert.equal(formatPubDate('2022'), '2022'); assert.equal(formatPubDate('', 2020), '2020'); assert.equal(formatPubDate('garbage', 2020), '2020'); assert.equal(formatPubDate('2022-13-01', 2022), '2022');
});
test('name splitting: particles, suffixes, "Family, Given", organisations and mononyms', () => {
  assert.deepEqual(splitName('Ludwig van Beethoven'), { given: 'Ludwig', family: 'van Beethoven' }); assert.deepEqual(splitName('Maria de la Cruz'), { given: 'Maria', family: 'de la Cruz' });
  assert.deepEqual(splitName('Martin Luther King Jr.'), { given: 'Martin Luther', family: 'King', suffix: 'Jr.' }); assert.deepEqual(splitName('King, Martin Luther, Jr.'), { given: 'Martin Luther', family: 'King', suffix: 'Jr.' });
  assert.deepEqual(splitName('Doe, Jane'), { given: 'Jane', family: 'Doe' }); assert.deepEqual(splitName('Plato'), { given: '', family: 'Plato' }); assert.deepEqual(splitName('  '), { given: '', family: '' });
  assert.deepEqual(splitName('World Health Organization'), { given: '', family: 'World Health Organization', literal: true }); assert.equal(isOrganisation('Maria Santos'), false); assert.deepEqual(splitName('Anna Maria Van Der Berg'), { given: 'Anna Maria', family: 'Van Der Berg' });
});
test('citations: Crossref given/family are used exactly; heuristic is only a fallback; edits drop stale parts', () => {
  const meta = fromCrossref(crItem({ author: [{ given: 'Anna Maria', family: 'Smith Jones' }, { given: 'Jean', family: 'de la Fontaine' }, { name: 'The Fixture Consortium' }] }));
  const p = createPaperFromMetadata(meta, { id: 'c1' }); assert.deepEqual(authorPartsOf(p), [{ given: 'Anna Maria', family: 'Smith Jones' }, { given: 'Jean', family: 'de la Fontaine' }, { given: '', family: 'The Fixture Consortium', literal: true }]);
  assert.equal(formatApa(p).text, 'Smith Jones, A. M., de la Fontaine, J., & The Fixture Consortium. (2021). Fixture paper two. Crossref Fixture Review. https://doi.org/10.9999/crossref.two');
  assert.match(formatIeee(p).text, /^A\. M\. Smith Jones, J\. de la Fontaine, and The Fixture Consortium,/); assert.match(formatMla(p).text, /^Smith Jones, Anna Maria, et al\./);
  assert.match(toBibtex([p]), /author = \{Smith Jones, Anna Maria and de la Fontaine, Jean and \{The Fixture Consortium\}\}/);
  const stale = { ...p, authors: ['Someone Else', ...p.authors.slice(1)] }; assert.deepEqual(authorPartsOf(stale)[0], { given: 'Someone', family: 'Else' }, 'a mismatching stored part is ignored');
  const edited = applyEdit(p, { ...validatePaperInput({ title: p.title, authors: 'New Author', year: p.year, journal: p.journal, doi: p.doi }).value }); assert.deepEqual(edited.authorParts, []);
  const kept = applyEdit(p, { ...validatePaperInput({ title: 'Retitled', authors: p.authors.join('; '), year: p.year, journal: p.journal, doi: p.doi }).value }); assert.equal(kept.authorParts.length, 3);
  assert.match(formatApa(P({ authors: ['Martin Luther King Jr.'], title: 'T' })).text, /^King, M\. L\., Jr\. \(2020\)/); assert.match(formatChicago(P({ authors: ['Ludwig van Beethoven'] })).text, /^van Beethoven, Ludwig\./);
});
test('exports carry the real publication date (month in BibTeX, full date in CSV); date is dropped when the year is edited', () => {
  const p = createPaperFromMetadata(fromOpenAlex(oaWork({ publication_date: '2022-03-14' })), { id: 'd1' }); assert.match(toBibtex([p]), /year = \{2022\},\n  month = mar,/); assert.ok(CSV_COLUMNS.includes('publication_date')); assert.match(toCsv([p]), /,2022,2022-03-14,/);
  assert.doesNotMatch(toBibtex([{ ...p, publicationDate: '2022' }]), /month/); assert.doesNotMatch(toBibtex([{ ...p, year: 2021 }]), /month/, 'a date that disagrees with the year is not exported');
  const yr = applyEdit(p, { ...validatePaperInput({ title: p.title, authors: p.authors.join('; '), year: 2019, journal: p.journal, doi: p.doi }).value }); assert.equal(yr.publicationDate, '');
});

// ---------- P4: uniqueness ----------
test('conflict rule: same DOI (any casing/format) or OpenAlex id blocks; samples, same record and similar titles do not', () => {
  const a = P({ id: 'a', doi: '10.1000/abc', externalIds: { openalex: 'W1' } }); const lib = [a, { ...P({ id: 'd' }), demo: true, doi: '10.1/demo' }];
  assert.equal(findConflict({ id: 'n', doi: 'https://doi.org/10.1000/ABC' }, lib).reason, 'same DOI'); assert.equal(findConflict({ id: 'n', doi: '', externalIds: { openalex: 'W1' } }, lib).reason, 'same OpenAlex record');
  assert.equal(findConflict({ id: 'a', doi: '10.1000/abc' }, lib), null, 'a record never conflicts with itself'); assert.equal(findConflict({ id: 'n', doi: '10.1/demo' }, lib), null); assert.equal(findConflict({ id: 'n', title: 'Paper', doi: '' }, lib), null);
  assert.equal(identityChanged(a, { ...a, title: 'new' }), false); assert.equal(identityChanged(a, { ...a, doi: '10.1000/ABC' }), false); assert.equal(identityChanged(a, { ...a, doi: '10.1000/zzz' }), true); assert.equal(identityChanged(undefined, a), true);
});
test('local repository enforces uniqueness itself: duplicate DOI is rejected, nothing partial is written, legacy duplicates stay editable', async () => {
  const st = memStorage(); const r = createLocalRepo(st); await r.load();
  await r.savePaper(P({ id: 'a', doi: '10.1000/abc' }));
  await assert.rejects(() => r.savePaper(P({ id: 'b', doi: '10.1000/ABC', title: 'Other' })), (e) => e instanceof ServiceError && e.code === 'conflict' && /already in your library/.test(e.message));
  await assert.rejects(() => r.savePapers([P({ id: 'c', doi: '10.1000/new' }), P({ id: 'd', doi: '10.1000/new' })]), (e) => e.code === 'conflict'); assert.ok(!(await r.load()).papers.some((p) => p.id === 'c'), 'batch is atomic');
  await r.savePaper(P({ id: 'e', doi: '10.1000/e' })); await assert.rejects(() => r.savePaper(P({ id: 'e', doi: '10.1000/abc' })), (e) => e.code === 'conflict');
  const db = JSON.parse(st.getItem('pt.v3')); db.papers.push({ ...P({ id: 'legacy1', doi: '10.9/dup' }) }, { ...P({ id: 'legacy2', doi: '10.9/dup' }) }); st.setItem('pt.v3', JSON.stringify(db));
  await r.savePaper({ ...P({ id: 'legacy2', doi: '10.9/dup' }), status: 'reading' }); assert.equal((await r.load()).papers.find((p) => p.id === 'legacy2').status, 'reading');
  await r.deletePapers(['a']); await r.savePaper(P({ id: 'f', doi: '10.1000/abc' })); assert.ok((await r.load()).papers.some((p) => p.id === 'f'), 'a deleted paper can be re-added');
});

// ---------- P5: search reliability ----------
const res = (status, body = {}, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] }, json: async () => body });
test('http: retries 429/502/503/504 with Retry-After or exponential backoff (capped), then reports rate limiting', async () => {
  const waits = []; const seq = [res(429, {}, { 'retry-after': '2' }), res(503), res(200, { ok: 1 })]; let n = 0;
  assert.deepEqual(await getJson('https://x/a', { provider: 'T', fetchImpl: async () => seq[n++], sleep: async (ms) => { waits.push(ms); } }), { ok: 1 }); assert.deepEqual(waits, [2000, 1200]);
  const w2 = []; await assert.rejects(() => getJson('https://x/b', { provider: 'T', fetchImpl: async () => res(429, {}, { 'retry-after': '120' }), sleep: async (ms) => { w2.push(ms); } }), (e) => e.code === 'rate_limited' && /still limited after 2 retries/.test(e.message)); assert.deepEqual(w2, [4000, 4000], 'Retry-After is capped');
  assert.equal(retryAfterMs(res(429, {}, { 'retry-after': new Date(Date.now() + 3000).toUTCString() })) > 1000, true); assert.equal(retryAfterMs(res(429, {}, { 'retry-after': 'soon' })), undefined); assert.equal(retryAfterMs({}), undefined);
});
test('http: no retry for client errors, not-found, server 500, or network failure; cancelling during backoff stops immediately', async () => {
  for (const status of [400, 404, 500]) { let calls = 0; await assert.rejects(() => getJson('https://x/c', { provider: 'T', fetchImpl: async () => { calls++; return res(status); }, sleep: async () => {} })); assert.equal(calls, 1, `status ${status}`); }
  let calls = 0; await assert.rejects(() => getJson('https://x/d', { provider: 'T', fetchImpl: async () => { calls++; throw new TypeError('offline'); } }), (e) => e.code === 'network'); assert.equal(calls, 1);
  const ctrl = new AbortController(); let c2 = 0; const p = getJson('https://x/e', { provider: 'T', signal: ctrl.signal, fetchImpl: async () => { c2++; return res(429); } }); setTimeout(() => ctrl.abort(), 30);
  await assert.rejects(() => p, (e) => e.code === 'cancelled'); assert.equal(c2, 1);
});
test('http cache: identical requests are served from cache until the TTL, failures are never cached, caches are per service', async () => {
  let t = 1000; let calls = 0; const cache = new Map(); const f = async () => { calls++; return res(200, { n: calls }); }; const o = { provider: 'T', fetchImpl: f, cache, now: () => t, sleep: async () => {} };
  assert.deepEqual(await getJson('https://x/1', o), { n: 1 }); assert.deepEqual(await getJson('https://x/1', o), { n: 1 }); assert.equal(calls, 1); t += 301000; assert.deepEqual(await getJson('https://x/1', o), { n: 2 });
  let ok = false; const flaky = async () => (ok ? res(200, { fine: 1 }) : res(500)); const c2 = new Map(); await assert.rejects(() => getJson('https://x/2', { provider: 'T', fetchImpl: flaky, cache: c2 })); ok = true; assert.deepEqual(await getJson('https://x/2', { provider: 'T', fetchImpl: flaky, cache: c2 }), { fine: 1 });
  let calls2 = 0; const mk = () => createMetadataService({ fetchImpl: async () => { calls2++; return jsonRes({ meta: { count: 0 }, results: [] }); } }); const s1 = mk(); await s1.search({ text: 'same query' }); await s1.search({ text: 'same query' }); assert.equal(calls2, 1, 'repeat search hits the cache'); await mk().search({ text: 'same query' }); assert.equal(calls2, 2, 'another service instance has its own cache');
  for (let i = 0; i < 70; i++) await getJson(`https://x/many${i}`, { provider: 'T', fetchImpl: f, cache, now: () => t }); assert.ok(cache.size <= 60);
});
test('title-only search: precise title filter for OpenAlex and query.title for Crossref; DOI-looking text is not hijacked', async () => {
  assert.equal(buildFilter({ title: 'peer, feedback|x' }), 'title.search:peer  feedback x');
  let u; const oa = createMetadataService({ fetchImpl: async (x) => { u = new URL(x); return jsonRes({ meta: { count: 0 }, results: [] }); } }); await oa.search({ text: 'Peer feedback in networks', mode: 'title' });
  assert.equal(u.searchParams.get('filter'), 'title.search:Peer feedback in networks'); assert.equal(u.searchParams.get('search'), null);
  let cu; const cr = createCrossref({ fetchImpl: async (x) => { cu = new URL(x); return jsonRes({ message: { 'total-results': 0, items: [] } }); } }); await cr.search({ query: '', filters: { title: 'Peer feedback' } }); assert.equal(cu.searchParams.get('query.title'), 'Peer feedback'); assert.equal(cu.searchParams.get('query.bibliographic'), null);
  const ts = createMetadataService({ fetchImpl: async (x) => { u = new URL(x); return jsonRes({ meta: { count: 0 }, results: [] }); } }); await ts.search({ text: '10.1000/looks-like-a-doi', mode: 'title' }); assert.match(u.searchParams.get('filter'), /^title\.search:/);
  const oaX = createOpenAlex({ fetchImpl: async () => jsonRes({ meta: { count: 0 }, results: [] }) }); assert.equal(oaX.supports.title, true);
});

import { readFileSync, existsSync } from 'node:fs';
test('repo hygiene: .gitignore keeps .env files out of git (but not the example), and no stray files remain', () => {
  const root = new URL('../../', import.meta.url); const gi = readFileSync(new URL('.gitignore', root), 'utf8').split('\n').map((l) => l.trim());
  assert.ok(gi.includes('.env') && gi.includes('.env.*') && gi.includes('!.env.example') && gi.includes('node_modules'));
  assert.ok(existsSync(new URL('.env.example', root))); assert.ok(!existsSync(new URL('src/components/AddPaper.jsx', root)), 'dead component removed');
  assert.ok(!existsSync(new URL('../package-lock.json', root)), 'stray empty lockfile one level up removed');
});

import { parseBibtex, parseBibMonth } from '../lib/export.js';
test('BibTeX month: exported month is read back; macros, names and numbers parse; invalid or yearless months are ignored', () => {
  assert.deepEqual(['mar', 'March', '{Mar}', '3', '03', 'sept.'].map(parseBibMonth), [3, 3, 3, 3, 3, 9]); assert.deepEqual(['13', '0', 'foo', '', null, 'marvelous'].map(parseBibMonth), [null, null, null, null, null, null]);
  const p = createPaperFromMetadata(fromOpenAlex(oaWork({ publication_date: '2022-03-14' })), { id: 'm1' }); const back = parseBibtex(toBibtex([p])).entries[0]; assert.equal(back.publicationDate, '2022-03'); assert.equal(back.year, 2022);
  assert.equal(parseBibtex('@article{k, title={T}, month=jun}').entries[0].publicationDate, '', 'month without a year is not turned into a date');
  assert.equal(parseBibtex('@article{k, title={T}, year={2020}, month={13}}').entries[0].publicationDate, '');
});
