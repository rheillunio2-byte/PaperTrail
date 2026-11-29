import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaperInput, createManualPaper, createPaperFromMetadata, applyEdit, findDuplicates, filterPapers, defaultFilters, SORTS } from '../lib/papers.js';
import { fromOpenAlex } from '../lib/metadata/normalize.js';
import { buildEdges, networkStats, filterGraph, neighbours, relatedTo } from '../lib/graph.js';
import { analyseGaps, themeCounts } from '../lib/gaps.js';
import { computeInsights } from '../lib/insights.js';
import { makeDemoPapers } from '../data/seed.js';
import { oaWork } from '../testing/fixtures.js';

const form = (o = {}) => ({ title: 'A study', authors: 'Ada Example, Ben Sample', year: '2022', journal: 'J', doi: '', topic: 'Testing', keywords: 'a, b', abstract: '', ...o });
const mk = (id, over = {}) => ({ ...createManualPaper(validatePaperInput(form({ title: `Paper ${id}`, ...over.form })).value, { id }), ...over.paper });

test('validation: accepts good input and sanitises it', () => {
  const r = validatePaperInput(form({ title: '  Hello\u0000  world ', authors: 'A, A, B', keywords: 'x, X, y', doi: 'https://doi.org/10.1000/ABC' }));
  assert.equal(r.ok, true); assert.equal(r.value.title, 'Hello world'); assert.deepEqual(r.value.authors, ['A', 'B']); assert.deepEqual(r.value.keywords, ['x', 'y']); assert.equal(r.value.doi, '10.1000/abc');
});
test('validation: rejects missing title, bad year, bad DOI, unsafe URL', () => {
  const r = validatePaperInput(form({ title: ' ', year: '1200', doi: 'oops', url: 'javascript:alert(1)' }), { now: new Date('2026-11-28') });
  assert.equal(r.ok, false); assert.ok(r.errors.title && r.errors.year && r.errors.doi && r.errors.url);
  assert.equal(validatePaperInput(form({ year: '2099' }), { now: new Date('2026-11-28') }).ok, false); assert.equal(validatePaperInput(form({ year: '' })).ok, true);
});
test('create / edit: manual papers are marked manual; edits keep provenance for provider papers', () => {
  const m = createManualPaper(validatePaperInput(form()).value, { id: 'm1' }); assert.equal(m.origin, 'manual'); assert.equal(m.source, null); assert.equal(m.citationInfo, null);
  const prov = createPaperFromMetadata(fromOpenAlex(oaWork(), '2026-11-28T00:00:00Z'), { id: 'o1' });
  assert.equal(prov.origin, 'openalex'); assert.equal(prov.externalIds.openalex, 'W1001'); assert.equal(prov.citationInfo.source, 'openalex'); assert.equal(prov.citations, 42);
  const edited = applyEdit(prov, { ...validatePaperInput({ ...form(), title: 'Corrected title', doi: prov.doi, authors: prov.authors.join(', '), journal: prov.journal, year: prov.year, keywords: prov.keywords.join(','), topic: prov.topic, abstract: prov.abstract, publisher: prov.publisher }).value });
  assert.deepEqual(edited.editedFields, ['title']); assert.equal(edited.source.provider, 'openalex'); assert.equal(edited.citations, 42);
});
test('provider import with missing fields stays empty, not invented', () => {
  const p = createPaperFromMetadata(fromOpenAlex({ id: 'https://openalex.org/W5', title: 'Bare' }), { id: 'b' });
  assert.equal(p.year, null); assert.equal(p.doi, ''); assert.equal(p.abstract, ''); assert.equal(p.citationInfo, null); assert.equal(p.citations, 0); assert.deepEqual(p.authors, []);
});
test('duplicates: DOI, OpenAlex id, near-identical title, and non-matches', () => {
  const a = mk('a', { paper: { doi: '10.1000/one', title: 'Peer feedback in networks', year: 2020, authors: ['Cleo Tester'], externalIds: { openalex: 'W7' } } });
  const lib = [a, mk('z', { paper: { title: 'Completely unrelated cooking paper', year: 2020 } })];
  assert.equal(findDuplicates({ id: 'n', doi: 'https://doi.org/10.1000/ONE', title: 'x' }, lib)[0].reason, 'Same DOI');
  assert.equal(findDuplicates({ id: 'n', title: 'y', externalIds: { openalex: 'W7' } }, lib)[0].reason, 'Same OpenAlex record');
  assert.equal(findDuplicates({ id: 'n', title: 'Peer Feedback in Networks!', year: 2021 }, lib)[0].reason, 'Near-identical title');
  assert.equal(findDuplicates({ id: 'n', title: 'Peer feedback in networks of schools', year: 2020, authors: ['C. Tester'] }, lib)[0].reason, 'Similar title, same first author');
  assert.equal(findDuplicates({ id: 'n', title: 'Peer feedback in networks', year: 1999 }, lib).length, 0);
  assert.equal(findDuplicates({ id: 'n', title: 'Something else entirely', doi: '10.1000/zzz' }, lib).length, 0);
});
test('duplicates: sample records are never matched by fake DOI', () => {
  const demo = { ...mk('d'), demo: true, doi: '10.1080/10508406.2024.1182' }; assert.equal(findDuplicates({ id: 'n', title: 'q', doi: '10.1080/10508406.2024.1182' }, [demo]).length, 0);
});
test('filter + sort: query, year, topic, keyword, tag, status, collection, saved, sort orders', () => {
  const ps = [mk('1', { paper: { title: 'Alpha peer', year: 2020, topic: 'T1', keywords: ['k1'], tags: ['x'], status: 'reading', saved: true, collectionIds: ['c1'], citations: 5, addedAt: '2026-01-01' } }),
    mk('2', { paper: { title: 'Beta cognition', year: 2024, topic: 'T2', keywords: ['k2'], tags: ['y'], status: 'completed', citations: 50, addedAt: '2026-03-01' } }), mk('3', { paper: { title: 'Gamma', year: null, addedAt: '2026-02-01', citations: 0 } })];
  const ids = (f) => filterPapers(ps, { ...defaultFilters, ...f }).map((p) => p.id);
  assert.deepEqual(ids({ query: 'peer' }), ['1']); assert.deepEqual(ids({ query: 'beta cognition' }), ['2']); assert.deepEqual(ids({ year: '2024' }), ['2']); assert.deepEqual(ids({ topic: 'T1' }), ['1']);
  assert.deepEqual(ids({ keyword: 'k2' }), ['2']); assert.deepEqual(ids({ tag: 'x' }), ['1']); assert.deepEqual(ids({ status: 'completed' }), ['2']); assert.deepEqual(ids({ collection: 'c1' }), ['1']); assert.deepEqual(ids({ savedOnly: true }), ['1']);
  assert.deepEqual(ids({ sort: 'added' }), ['2', '3', '1']); assert.deepEqual(ids({ sort: 'cited' }), ['2', '1', '3']); assert.deepEqual(ids({ sort: 'newest' }), ['2', '1', '3']); assert.deepEqual(ids({ sort: 'oldest' }), ['1', '2', '3']); assert.deepEqual(ids({ sort: 'title' }), ['1', '2', '3']);
  assert.ok(Object.keys(SORTS).length === 5);
});

// ---------- graph ----------
const oa = (id, w, refs = [], over = {}) => ({ ...mk(id), externalIds: { openalex: w }, references: { dois: [], openalexIds: refs, source: 'openalex' }, ...over });
test('graph: provider references create VERIFIED edges only between papers in the library', () => {
  const A = oa('A', 'W1', ['W2', 'W999']), B = oa('B', 'W2'); const edges = buildEdges([A, B], { includeRelated: false });
  assert.equal(edges.length, 1); assert.deepEqual([edges[0].from, edges[0].to, edges[0].basis, edges[0].source], ['A', 'B', 'verified', 'openalex']);
});
test('graph: Crossref DOI references verify edges; demo DOIs never verify', () => {
  const A = { ...mk('A'), references: { dois: ['10.1000/b', '10.1000/demo'], openalexIds: [], source: 'crossref' } }; const B = { ...mk('B'), doi: '10.1000/b' }; const D = { ...mk('D'), demo: true, doi: '10.1000/demo' };
  const e = buildEdges([A, B, D], { includeRelated: false }); assert.equal(e.length, 1); assert.equal(e[0].basis, 'verified');
});
test('graph: manual links are classified manual; verified wins when both exist; demo links are demo', () => {
  const A = oa('A', 'W1', ['W2'], { cites: ['B', 'C'] }), B = oa('B', 'W2'), C = oa('C', 'W3'); const e = buildEdges([A, B, C], { includeRelated: false });
  const ab = e.find((x) => x.to === 'B'), ac = e.find((x) => x.to === 'C'); assert.equal(ab.basis, 'verified'); assert.equal(ab.alsoManual, true); assert.equal(ac.basis, 'manual');
  const demo = makeDemoPapers(); const de = buildEdges(demo, { includeRelated: false }); assert.ok(de.length > 0 && de.every((x) => x.basis === 'demo'));
});
test('graph: citation COUNTS never create edges, keyword overlap is labelled related (not a citation)', () => {
  const A = mk('A', { paper: { citations: 500, keywords: ['k'] } }), B = mk('B', { paper: { citations: 500, keywords: ['k'] } }); const e = buildEdges([A, B]);
  assert.equal(e.filter((x) => x.kind === 'cites').length, 0); assert.equal(e.length, 1); assert.deepEqual([e[0].kind, e[0].basis], ['related', 'keyword']);
});
test('graph: self references and dangling manual ids are ignored', () => {
  const A = oa('A', 'W1', ['W1'], { cites: ['A', 'ghost'] }); assert.equal(buildEdges([A], { includeRelated: false }).length, 0);
});
test('graph: relatedTo, neighbours, stats and filtering', () => {
  const A = oa('A', 'W1', ['W2', 'W3']), B = oa('B', 'W2'), C = oa('C', 'W3', ['W2'], { paper: {}, topic: 'Other', year: 2010 }), D = mk('D'); const ps = [A, B, C, D]; const e = buildEdges(ps, { includeRelated: false });
  assert.deepEqual(neighbours('B', e).citedBy.sort(), ['A', 'C']); assert.deepEqual(neighbours('A', e).references.sort(), ['B', 'C']);
  assert.equal(relatedTo(B, ps, e).filter((r) => r.direction === 'in').length, 2);
  const s = networkStats(ps, e); assert.equal(s.citationLinks, 3); assert.equal(s.components, 2); assert.equal(s.isolated, 1); assert.deepEqual(s.byBasis, { verified: 3 }); assert.equal(s.mostCitedInCollection[0].id, 'B'); assert.ok(s.density > 0);
  const f = filterGraph(ps, e, { yearFrom: 2015, hideIsolated: true }); assert.ok(!f.papers.some((p) => p.id === 'C') && f.edges.every((x) => x.from !== 'C' && x.to !== 'C'));
  assert.equal(filterGraph(ps, e, { bases: new Set(['manual']) }).edges.length, 0);
});

// ---------- gaps ----------
test('gaps: finds pairs of well-supported themes that never co-occur and cites evidence', () => {
  const ps = [mk('1', { paper: { topic: 'Alpha', keywords: ['Alpha'] } }), mk('2', { paper: { topic: 'Alpha', keywords: ['Alpha'] } }), mk('3', { paper: { topic: 'Beta', keywords: ['Beta'] } }), mk('4', { paper: { topic: 'Beta', keywords: ['Beta'] } }), mk('5', { paper: { topic: 'Solo', keywords: ['Solo'] } })];
  const g = analyseGaps(ps, buildEdges(ps, { includeRelated: false })); assert.equal(g.length, 1);
  assert.equal(g[0].supportA, 2); assert.equal(g[0].papersA.length, 2); assert.equal(g[0].crossLinks, 0); assert.ok(g[0].labels.includes('Evidence requiring further literature review')); assert.match(g[0].explanation, /no paper in this collection carries both/);
  assert.ok(!JSON.stringify(g).includes('Solo'), 'themes below minimum support are ignored');
});
test('gaps: co-occurring themes are not reported; year + theme filters apply; sample-only flag', () => {
  const ps = [mk('1', { paper: { topic: 'A', keywords: ['A', 'B'], year: 2020 } }), mk('2', { paper: { topic: 'A', keywords: ['A', 'B'], year: 2020 } })]; assert.equal(analyseGaps(ps, []).length, 0);
  const demo = makeDemoPapers(); const e = buildEdges(demo); const all = analyseGaps(demo, e); assert.ok(all.length > 0 && all.every((x) => x.sampleOnly));
  const t = all[0].a; assert.ok(analyseGaps(demo, e, { theme: t }).every((x) => x.a === t || x.b === t)); assert.equal(analyseGaps(demo, e, { yearFrom: 2030 }).length, 0); assert.ok(themeCounts(demo).length > 0);
});
test('gaps: citation links between the groups are counted and lower the rank', () => {
  const base = [mk('1', { paper: { topic: 'A', keywords: ['A'] } }), mk('2', { paper: { topic: 'A', keywords: ['A'] } }), mk('3', { paper: { topic: 'B', keywords: ['B'] } }), mk('4', { paper: { topic: 'B', keywords: ['B'] } })];
  const linked = analyseGaps(base, [{ from: '1', to: '3', kind: 'cites', basis: 'manual' }]); assert.equal(linked[0].crossLinks, 1); assert.match(linked[0].explanation, /Only 1 citation link/);
});

// ---------- insights ----------
test('insights: statistics are computed from real data and external counts are kept separate', () => {
  const ps = [mk('1', { paper: { status: 'completed', saved: true, year: 2020, authors: ['X'], topic: 'T', citations: 10, citationInfo: { source: 'openalex', retrievedAt: 'd' }, addedAt: '2026-01-05T00:00:00Z' } }),
    mk('2', { paper: { status: 'reading', year: 2020, authors: ['X', 'Y'], topic: 'T', addedAt: '2026-01-20T00:00:00Z' } }), mk('3', { paper: { status: 'to-read', year: 2021, topic: 'U', addedAt: '2026-02-02T00:00:00Z' } })];
  const i = computeInsights(ps); assert.equal(i.total, 3); assert.equal(i.saved, 1); assert.deepEqual(i.byStatus, { 'to-read': 1, reading: 1, completed: 1, none: 0 });
  assert.deepEqual(i.years, [{ year: 2020, n: 2 }, { year: 2021, n: 1 }]); assert.deepEqual(i.topAuthors[0], { author: 'X', n: 2 }); assert.equal(i.topTopics[0].topic, 'T');
  assert.equal(i.externalCitations.papersWithCounts, 1); assert.equal(i.externalCitations.total, 10); assert.match(i.externalCitations.note, /2 paper/); assert.deepEqual(i.growth.map((g) => g.total), [2, 3]);
});
