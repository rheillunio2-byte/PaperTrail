import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDoi, isValidDoi, doiUrl } from '../lib/doi.js';
import { fromOpenAlex, fromCrossref, abstractFromInvertedIndex, stripJats } from '../lib/metadata/normalize.js';
import { createMetadataService } from '../lib/metadata/service.js';
import { createOpenAlex } from '../lib/metadata/openalex.js';
import { createCrossref } from '../lib/metadata/crossref.js';
import { ServiceError } from '../lib/errors.js';
import { oaWork, crItem, jsonRes } from '../testing/fixtures.js';

test('DOI: normalisation strips prefixes and lower-cases', () => {
  assert.equal(normalizeDoi('https://doi.org/10.1000/ABC.1'), '10.1000/abc.1');
  assert.equal(normalizeDoi('doi: 10.1000/xyz'), '10.1000/xyz');
  assert.equal(normalizeDoi('  http://dx.doi.org/10.1000/xyz.  '), '10.1000/xyz');
  assert.equal(normalizeDoi(null), '');
});
test('DOI: validation accepts well-formed and rejects malformed', () => {
  for (const ok of ['10.1000/xyz', 'https://doi.org/10.12345/a-b_c', '10.1080/10508406.2024.1182']) assert.equal(isValidDoi(ok), true, ok);
  for (const bad of ['', 'abc', '10.1/short', '11.1000/xyz', '10.1000/', '10.1000/has space', undefined, 42]) assert.equal(isValidDoi(bad), false, String(bad));
  assert.equal(doiUrl('10.1000/xyz'), 'https://doi.org/10.1000/xyz'); assert.equal(doiUrl('nope'), null);
});
test('abstract reconstruction from OpenAlex inverted index preserves word order', () => {
  assert.equal(abstractFromInvertedIndex({ b: [1], a: [0], c: [2, 3] }), 'a b c c');
  assert.equal(abstractFromInvertedIndex(null), '');
});
test('JATS stripping removes tags and decodes entities', () => assert.equal(stripJats('<jats:p>Plain <jats:italic>abstract</jats:italic> &amp; more.</jats:p>'), 'Plain abstract & more.'));

test('OpenAlex normalisation maps fields, records source and retrieval date', () => {
  const m = fromOpenAlex(oaWork(), '2026-11-28T00:00:00Z');
  assert.equal(m.title, 'Fixture paper one'); assert.deepEqual(m.authors, ['Ada Example', 'Ben Sample']); assert.equal(m.doi, '10.9999/fixture.one');
  assert.equal(m.abstract, 'Testing is fun and useful'); assert.equal(m.journal, 'Journal of Fixtures'); assert.equal(m.publisher, 'Fixture Press');
  assert.deepEqual(m.citations, { count: 42, source: 'openalex', retrievedAt: '2026-11-28T00:00:00Z' });
  assert.deepEqual(m.source, { provider: 'openalex', id: 'W1001', retrievedAt: '2026-11-28T00:00:00Z' });
  assert.deepEqual(m.references.openalexIds, ['W2002', 'W3003']); assert.ok(m.keywords.includes('Testing'));
});
test('OpenAlex normalisation never invents missing data', () => {
  const m = fromOpenAlex({ id: 'https://openalex.org/W9', title: 'Bare record' });
  assert.equal(m.year, null); assert.equal(m.doi, ''); assert.equal(m.abstract, ''); assert.deepEqual(m.authors, []); assert.equal(m.citations, null); assert.equal(m.journal, '');
  assert.equal(fromOpenAlex({ id: 'x' }), null); assert.equal(fromOpenAlex(null), null);
});
test('Crossref normalisation handles names, JATS, year and only keeps valid reference DOIs', () => {
  const m = fromCrossref(crItem(), '2026-11-28T00:00:00Z');
  assert.deepEqual(m.authors, ['Cleo Tester', 'The Fixture Consortium']); assert.equal(m.year, 2021); assert.equal(m.abstract, 'Plain abstract & more.');
  assert.deepEqual(m.references.dois, ['10.9999/fixture.one']); assert.equal(m.citations.source, 'crossref'); assert.equal(m.source.provider, 'crossref');
  assert.equal(fromCrossref({ DOI: '10.1/x' }), null);
});

test('service: keyword search returns normalised, paginated results with provider + date', async () => {
  const calls = []; const fetchImpl = async (url) => { calls.push(url); return jsonRes({ meta: { count: 123 }, results: [oaWork()] }); };
  const svc = createMetadataService({ fetchImpl, mailto: 'me@example.org' });
  const r = await svc.search({ text: 'peer learning', page: 3, perPage: 10 });
  assert.equal(r.provider, 'openalex'); assert.equal(r.total, 123); assert.equal(r.page, 3); assert.equal(r.results.length, 1); assert.ok(r.retrievedAt);
  const u = new URL(calls[0]); assert.equal(u.searchParams.get('search'), 'peer learning'); assert.equal(u.searchParams.get('page'), '3'); assert.equal(u.searchParams.get('per-page'), '10'); assert.equal(u.searchParams.get('mailto'), 'me@example.org');
});
test('service: author search uses the author filter', async () => {
  let url; const svc = createMetadataService({ fetchImpl: async (u) => { url = new URL(u); return jsonRes({ meta: { count: 0 }, results: [] }); } });
  await svc.search({ text: 'Ada Example', mode: 'author' });
  assert.match(url.searchParams.get('filter'), /^raw_author_name\.search:Ada Example$/); assert.equal(url.searchParams.get('search'), null);
});
test('service: Crossref pagination converts page to offset', async () => {
  let url; const cr = createCrossref({ fetchImpl: async (u) => { url = new URL(u); return jsonRes({ message: { 'total-results': 50, items: [crItem()] } }); } });
  const r = await cr.search({ query: 'x', page: 3, perPage: 20 }); assert.equal(url.searchParams.get('offset'), '40'); assert.equal(url.searchParams.get('rows'), '20'); assert.equal(r.total, 50);
});
test('service: falls back to Crossref when OpenAlex fails and reports the warning', async () => {
  const fetchImpl = async (u) => (u.includes('openalex') ? jsonRes({}, 500) : jsonRes({ message: { 'total-results': 1, items: [crItem()] } }));
  const r = await createMetadataService({ fetchImpl }).search({ text: 'testing' });
  assert.equal(r.provider, 'crossref'); assert.equal(r.warnings.length, 1); assert.match(r.warnings[0], /openalex/i);
});
test('service: all providers down -> ServiceError (network), never a fake result', async () => {
  const svc = createMetadataService({ fetchImpl: async () => { throw new TypeError('offline'); } });
  await assert.rejects(() => svc.search({ text: 'testing' }), (e) => e instanceof ServiceError && e.code === 'network');
});
test('service: short queries and invalid DOIs are rejected before any request', async () => {
  let n = 0; const svc = createMetadataService({ fetchImpl: async () => { n++; return jsonRes({}); } });
  await assert.rejects(() => svc.search({ text: 'a' }), (e) => e.code === 'bad_input');
  await assert.rejects(() => svc.lookupDoi('not-a-doi'), (e) => e.code === 'bad_input'); assert.equal(n, 0);
});
test('service: DOI lookup, 404 from all providers -> not_found, 429 -> reported', async () => {
  const ok = createMetadataService({ fetchImpl: async () => jsonRes(oaWork()) }); const r = await ok.lookupDoi('https://doi.org/10.9999/fixture.one'); assert.equal(r.paper.doi, '10.9999/fixture.one');
  const nf = createMetadataService({ fetchImpl: async () => jsonRes({}, 404) }); await assert.rejects(() => nf.lookupDoi('10.9999/none'), (e) => e.code === 'not_found');
  const rl = createMetadataService({ fetchImpl: async () => jsonRes({}, 429), sleep: async () => {} }); await assert.rejects(() => rl.lookupDoi('10.9999/none'), (e) => e.code === 'network' && /rate limiting/.test(e.message));
});
test('service: a DOI typed into search resolves through DOI lookup', async () => {
  const svc = createMetadataService({ fetchImpl: async () => jsonRes(oaWork()) }); const r = await svc.search({ text: '10.9999/fixture.one' }); assert.equal(r.total, 1); assert.equal(r.results[0].title, 'Fixture paper one');
});
test('service: timeouts surface as ServiceError(timeout)', async () => {
  const slow = (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted'))));
  const oa = createOpenAlex({ fetchImpl: slow }); const { getJson } = await import('../lib/metadata/http.js');
  await assert.rejects(() => getJson('https://x', { provider: 'T', fetchImpl: slow, timeoutMs: 20 }), (e) => e.code === 'timeout'); assert.ok(oa);
});
test('service: citedBy requires an OpenAlex id and explains why', async () => {
  const svc = createMetadataService({ fetchImpl: async () => jsonRes({ meta: { count: 0 }, results: [] }) });
  await assert.rejects(() => svc.citedBy({ source: { provider: 'crossref' } }), (e) => e.code === 'bad_input' && /OpenAlex/.test(e.message));
  let url; const s2 = createMetadataService({ fetchImpl: async (u) => { url = new URL(u); return jsonRes({ meta: { count: 1 }, results: [oaWork()] }); } });
  const r = await s2.citedBy({ externalIds: { openalex: 'W1001' } }); assert.equal(url.searchParams.get('filter'), 'cites:W1001'); assert.equal(r.results.length, 1);
});
test('service: references returns an honest note when no reference list exists', async () => {
  const svc = createMetadataService({ fetchImpl: async () => jsonRes({}) }); const r = await svc.references({ references: { openalexIds: [] } }); assert.equal(r.results.length, 0); assert.match(r.note, /No reference list/);
});
