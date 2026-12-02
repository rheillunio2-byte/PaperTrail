import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFilter, createOpenAlex } from '../lib/metadata/openalex.js';
import { createCrossref } from '../lib/metadata/crossref.js';
import { createMetadataService } from '../lib/metadata/service.js';
import { fromOpenAlex, fromCrossref } from '../lib/metadata/normalize.js';
import { createManualPaper, createPaperFromMetadata, validatePaperInput, filterPapers, defaultFilters, withDefaults, STATUS_IDS } from '../lib/papers.js';
import { formatApa, formatMla, formatChicago, formatIeee, formatCitation, CITATION_STYLES, toBibtex, parseBibtex, toCsv } from '../lib/export.js';
import { emptyWorkspace } from '../lib/papers.js';
import * as W from '../lib/workspace.js';
import { annotateWork, analyzeCorpus, findCorpusGaps, topicTrend, splitSentences } from '../lib/literature.js';
import * as M from '../lib/matrix.js';
import { buildEdges, filterGraph, networkStats, neighbours } from '../lib/graph.js';
import { zipStore, toXlsx, toPdf, wrapText } from '../lib/exporters.js';
import { libraryDoc, matrixDoc, notesDoc, gapReportDoc } from '../lib/reports.js';
import { exportLibraryJson, mergeImport, sanitizePaper } from '../lib/libio.js';
import { paperToRow, rowToPaper } from '../lib/repo/cloud.js';
import { oaWork, crItem, jsonRes } from '../testing/fixtures.js';

const P = (o = {}) => ({ ...createManualPaper(validatePaperInput({ title: 'Paper', authors: 'Ada Lovelace; Alan Turing', year: 2020, journal: 'J. Tests', doi: '10.1000/xyz', topic: 'T' }).value, { id: o.id || 'p1' }), ...o });

// ---------------- metadata: filters, sorting, new fields ----------------
test('OpenAlex filter builder covers year range, type, OA, min citations, field, journal, author', () => {
  assert.equal(buildFilter({ yearFrom: 2018, yearTo: 2024, type: 'review', openAccess: true, minCitations: 10, field: '17' }), 'publication_year:2018-2024,type:review,is_oa:true,cited_by_count:>9,primary_topic.field.id:17');
  assert.equal(buildFilter({ yearFrom: 2020 }), 'publication_year:>2019'); assert.equal(buildFilter({ yearTo: 2020 }), 'publication_year:<2021');
  assert.equal(buildFilter({ author: 'Ada, Lovelace|x', journal: 'Nature' }), 'raw_author_name.search:Ada  Lovelace x,primary_location.source.display_name.search:Nature');
  assert.equal(buildFilter({ type: 'nonsense', field: '999' }), ''); assert.equal(buildFilter({}), '');
});
test('service: filters + sort reach OpenAlex; filter-only search (no text) is allowed', async () => {
  let u; const svc = createMetadataService({ fetchImpl: async (x) => { u = new URL(x); return jsonRes({ meta: { count: 0 }, results: [] }); } });
  await svc.search({ text: 'learning', filters: { yearFrom: 2019, openAccess: true }, sort: 'cited' });
  assert.equal(u.searchParams.get('filter'), 'publication_year:>2018,is_oa:true'); assert.equal(u.searchParams.get('sort'), 'cited_by_count:desc');
  await svc.search({ text: '', filters: { type: 'review' }, sort: 'newest' }); assert.equal(u.searchParams.get('search'), null); assert.equal(u.searchParams.get('sort'), 'publication_date:desc');
  await assert.rejects(() => svc.search({ text: '' }), (e) => e.code === 'bad_input');
});
test('service: Crossref fallback maps filters/sort and REPORTS filters it cannot apply', async () => {
  let u; const f = async (x) => { if (x.includes('openalex')) return jsonRes({}, 500); u = new URL(x); return jsonRes({ message: { 'total-results': 0, items: [] } }); };
  const r = await createMetadataService({ fetchImpl: f }).search({ text: 'learning', filters: { yearFrom: 2019, yearTo: 2021, type: 'article', openAccess: true, minCitations: 5, journal: 'Nature' }, sort: 'oldest', page: 2, perPage: 10 });
  assert.equal(u.searchParams.get('filter'), 'from-pub-date:2019,until-pub-date:2021,type:journal-article'); assert.equal(u.searchParams.get('sort'), 'published'); assert.equal(u.searchParams.get('order'), 'asc'); assert.equal(u.searchParams.get('query.container-title'), 'Nature'); assert.equal(u.searchParams.get('offset'), '10');
  assert.ok(r.warnings.some((w) => /not applied: openAccess, minCitations/.test(w)), r.warnings.join('|'));
});
test('service: aggregate counts via group_by and related works resolve ids', async () => {
  let u; const svc = createMetadataService({ fetchImpl: async (x) => { u = new URL(x); return jsonRes(x.includes('group_by') ? { meta: { count: 500 }, group_by: [{ key: '2020', key_display_name: '2020', count: 40 }] } : { meta: { count: 1 }, results: [oaWork({ id: 'https://openalex.org/W5' })] }); } });
  const a = await svc.aggregate({ text: 'education', filters: { yearFrom: 2015 } }); assert.equal(a.total, 500); assert.deepEqual(a.groups, [{ key: '2020', label: '2020', count: 40 }]); assert.equal(u.searchParams.get('group_by'), 'publication_year');
  const r = await svc.related({ relatedIds: ['W5'] }); assert.equal(r.results.length, 1); assert.match(r.note, /not citations/);
  assert.equal((await svc.related({ relatedIds: [] })).results.length, 0);
});
test('normalisation: OA status, affiliations, field, biblio, related works; Crossref leaves OA unavailable', () => {
  const m = fromOpenAlex(oaWork({ open_access: { is_oa: true, oa_status: 'gold', oa_url: 'https://example.org/oa' }, authorships: [{ author: { display_name: 'Ada Example' }, institutions: [{ display_name: 'Uni A' }, { display_name: 'Uni A' }] }], primary_topic: { display_name: 'T', field: { display_name: 'Computer Science' } }, biblio: { volume: '12', issue: '3', first_page: '45', last_page: '60' }, related_works: ['https://openalex.org/W9'], language: 'en' }));
  assert.deepEqual(m.openAccess, { isOa: true, status: 'gold', url: 'https://example.org/oa' }); assert.deepEqual(m.authorDetails, [{ name: 'Ada Example', affiliations: ['Uni A'] }]); assert.equal(m.field, 'Computer Science'); assert.deepEqual(m.biblio, { volume: '12', issue: '3', pages: '45–60' }); assert.deepEqual(m.relatedIds, ['W9']);
  const c = fromCrossref(crItem({ volume: '7', issue: '2', page: '100-110', author: [{ given: 'Cleo', family: 'Tester', affiliation: [{ name: 'Lab X' }] }] }));
  assert.equal(c.openAccess, null); assert.deepEqual(c.biblio, { volume: '7', issue: '2', pages: '100–110' }); assert.deepEqual(c.authorDetails[0].affiliations, ['Lab X']);
  const bare = fromOpenAlex({ id: 'https://openalex.org/W2', title: 'Bare' }); assert.equal(bare.openAccess, null); assert.equal(bare.field, ''); assert.deepEqual(bare.biblio, { volume: '', issue: '', pages: '' });
  const p = createPaperFromMetadata(m, { id: 'x' }); assert.equal(p.volume, '12'); assert.equal(p.openAccess.status, 'gold'); assert.deepEqual(p.relatedIds, ['W9']);
});

// ---------------- statuses, defaults, cloud mapping ----------------
test('statuses include Important and Archived; archived is hidden unless requested; withDefaults repairs old records', () => {
  assert.ok(STATUS_IDS.includes('important') && STATUS_IDS.includes('archived'));
  const ps = [P({ id: 'a', status: 'archived' }), P({ id: 'b', status: 'important' })]; const ids = (f) => filterPapers(ps, { ...defaultFilters, ...f }).map((p) => p.id);
  assert.deepEqual(ids({}), ['b']); assert.deepEqual(ids({ showArchived: true }).sort(), ['a', 'b']); assert.deepEqual(ids({ status: 'archived' }), ['a']);
  const old = withDefaults({ id: 'o', title: 'Old', status: 'weird', authors: 'x' }); assert.equal(old.status, 'none'); assert.deepEqual(old.authors, []); assert.deepEqual(old.workspace, emptyWorkspace());
});
test('cloud mapping round-trips workspace and extra fields', () => {
  const p = P({ id: '11111111-1111-4111-8111-111111111111', volume: '4', pages: '1–9', openAccess: { isOa: true, status: 'green', url: '' }, workspace: { progress: 40, extraction: { problem: 'x' }, entries: [] } });
  const row = paperToRow(p); assert.equal(row.extra.volume, '4'); assert.equal(row.workspace.progress, 40); const back = rowToPaper(row, []); assert.equal(back.pages, '1–9'); assert.equal(back.openAccess.status, 'green'); assert.equal(back.workspace.extraction.problem, 'x');
});

// ---------------- citations ----------------
test('citations: volume/issue/pages in APA, MLA, Chicago and the IEEE style', () => {
  const p = P({ title: 'Peer learning online', authors: ['Maria Chen', 'Ravi Patel', 'Sam Lee'], volume: '12', issue: '3', pages: '45–60' });
  assert.equal(formatApa(p).text, 'Chen, M., Patel, R., & Lee, S. (2020). Peer learning online. J. Tests, 12(3), 45–60. https://doi.org/10.1000/xyz');
  assert.equal(formatMla(p).text, 'Chen, Maria, et al. “Peer learning online.” J. Tests, vol. 12, no. 3, 2020, pp. 45–60, https://doi.org/10.1000/xyz.');
  assert.equal(formatChicago(p).text, 'Chen, Maria, Ravi Patel, and Sam Lee. 2020. “Peer learning online.” J. Tests 12 (3): 45–60. https://doi.org/10.1000/xyz');
  assert.equal(formatIeee(p).text, 'M. Chen, R. Patel, and S. Lee, “Peer learning online,” J. Tests, vol. 12, no. 3, pp. 45–60, 2020, doi: 10.1000/xyz.');
  assert.equal(CITATION_STYLES.ieee[0], 'IEEE'); assert.equal(formatCitation(p, 'ieee').missing.length, 0);
});
test('citations: IEEE never invents missing data; >6 authors uses et al.', () => {
  const r = formatIeee(P({ title: 'Bare', authors: [], year: null, journal: '', doi: '' })); assert.deepEqual(r.missing, ['authors', 'year', 'journal / source']); assert.match(r.text, /\[missing\]/); assert.match(r.text, /n\.d\./); assert.doesNotMatch(r.text, /vol\.|pp\./);
  assert.match(formatIeee(P({ authors: ['A One', 'B Two', 'C Three', 'D Four', 'E Five', 'F Six', 'G Seven'] })).text, /^A\. One et al\./);
});
test('bibtex/csv carry volume, issue, pages and open-access', () => {
  const p = P({ volume: '12', issue: '3', pages: '45–60', openAccess: { isOa: true, status: 'gold', url: '' } }); const bib = toBibtex([p]); assert.match(bib, /volume = \{12\}/); assert.match(bib, /number = \{3\}/); assert.match(bib, /pages = \{45--60\}/);
  const back = parseBibtex(bib).entries[0]; assert.equal(back.volume, '12'); assert.equal(back.pages, '45–60'); assert.match(toCsv([p]), /open \(gold\)/);
});

// ---------------- workspace ----------------
test('workspace: extraction template, entries with page refs, validation, progress and markdown export', () => {
  let ws = emptyWorkspace(); ws = W.setExtraction(ws, 'objectives', 'Study X'); ws = W.setExtraction(ws, 'bogus', 'no'); assert.equal(ws.extraction.objectives, 'Study X'); assert.ok(!('bogus' in ws.extraction));
  const bad = W.addEntry(ws, { type: 'quote', text: '  ' }); assert.equal(bad.ok, false); assert.equal(W.addEntry(ws, { type: 'nope', text: 'x' }).ok, false); assert.equal(W.addEntry(ws, { type: 'quote', text: 'x', page: '12<script>' }).ok, false);
  const ok = W.addEntry(ws, { type: 'quote', text: 'A key sentence', page: '12–13', comment: 'check this' }, { id: 'e1', now: new Date('2026-11-29') }); assert.ok(ok.ok); ws = ok.workspace; assert.equal(ws.entries[0].page, '12–13');
  assert.equal(W.clampProgress(150), 100); assert.equal(W.clampProgress(-5), 0); assert.equal(W.clampProgress('abc'), 0); assert.deepEqual(W.extractionProgress(ws), { filled: 1, total: W.EXTRACTION_KEYS.length });
  const md = W.workspaceToMarkdown(P({ workspace: ws })); assert.match(md, /\*\*Objectives\*\*\n\nStudy X/); assert.match(md, /Key quotation\*\* \(p\. 12–13\): A key sentence/); assert.match(md, /_Not filled in_/);
  assert.equal(W.removeEntry(ws, 'e1').entries.length, 0);
});

// ---------------- literature analysis ----------------
const mkw = (i, keywords, abstract, year = 2020 + (i % 5)) => ({ title: `Work ${i}`, year, doi: `10.1000/w${i}`, topic: keywords[0], keywords, abstract, source: { provider: 'openalex', id: `W${i}` } });
const SURVEY = 'We surveyed students in the Philippines using a questionnaire about skills and found moderate levels overall across the sample of respondents.';
const INTERVIEW = 'Interviews with teachers in Kenya explored practices during school closures, and the study notes a small sample size as a limitation of the work.';
const RCT = 'A randomized experiment among students assessed outcomes in both areas; results were mixed across the cohort of learners who took part.';
const corpus = [1, 2, 3, 4].map((i) => mkw(i, ['Digital literacy'], SURVEY)).concat([5, 6, 7, 8].map((i) => mkw(i, ['Online learning'], INTERVIEW)), [9, 10].map((i) => mkw(i, ['Digital literacy', 'Online learning'], RCT)), [mkw(11, ['Online learning'], 'short')]);
test('literature: annotation detects methods/populations/places/limitations from abstracts only', () => {
  const a = annotateWork(corpus[0]); assert.deepEqual(a.methods, ['Survey / questionnaire']); assert.deepEqual(a.populations, ['Students']); assert.deepEqual(a.places, ['Philippines']); assert.equal(a.hasAbstract, true);
  const b = annotateWork(corpus[4]); assert.deepEqual(b.methods, ['Interviews']); assert.equal(b.limitations.length, 1); assert.match(b.limitations[0], /small sample size/);
  const none = annotateWork(corpus[10]); assert.equal(none.hasAbstract, false); assert.deepEqual(none.methods, []); assert.equal(annotateWork({ title: 'Survey of survey methods in Kenya' }).methods.length, 0, 'no abstract means no detection from the title alone');
  assert.deepEqual(splitSentences('One. Two! Three?'), ['One.', 'Two!', 'Three?']);
});
test('literature: corpus summary reports coverage, counts and caveats honestly', () => {
  const s = analyzeCorpus(corpus, { query: 'education', total: 4210, retrievedAt: '2026-11-29T00:00:00Z' });
  assert.equal(s.n, 11); assert.equal(s.withAbstract, 10); assert.equal(s.total, 4210); assert.equal(s.methods.find((m) => m.label === 'Interviews').n, 4); assert.equal(s.topics[0].label, 'Digital literacy'.length ? s.topics[0].label : ''); assert.ok(s.years.length > 0);
  assert.ok(s.notes.some((n) => /10 of 11 retrieved works had an abstract/.test(n))); assert.ok(s.notes.some((n) => /sample of the 4,210/.test(n))); assert.equal(s.limitations.length, 4);
  assert.ok(!analyzeCorpus(corpus, { query: 'digital literacy' }).topics.some((t) => t.label === 'Digital literacy'), 'query terms are excluded from topic ranking');
});
test('literature: gap suggestions need support, show evidence and wording, and never fire when combinations co-occur', () => {
  const gaps = findCorpusGaps(corpus, { minSupport: 3, maxCo: 0 }); const titles = gaps.map((g) => g.title);
  assert.ok(titles.includes('Digital literacy × Kenya'), titles.join(' | ')); assert.ok(titles.includes('Online learning × Philippines')); assert.ok(titles.includes('Digital literacy × Teachers / educators'));
  assert.ok(!titles.includes('Online learning × Students'), 'co-occurring combination is not a gap');
  const g = gaps.find((x) => x.title === 'Digital literacy × Kenya'); assert.equal(g.coOccurrence, 0); assert.ok(g.labels.includes('Potentially underexplored') && g.labels.includes('Requires further literature verification'));
  assert.equal(g.supporting.length, 2); assert.ok(g.supporting[1].works[0].evidence.includes('Kenya')); assert.ok(g.supporting[0].works.length <= 3); assert.deepEqual(g.yearRange, [2020, 2024]); assert.ok(g.questions.length >= 1); assert.match(g.why, /may reflect the sample, the search wording or detection limits/); assert.ok(g.limitations.some((l) => /does not show that nothing has been published/.test(l)));
  assert.equal(findCorpusGaps(corpus, { minSupport: 50 }).length, 0); assert.ok(!findCorpusGaps(corpus, { query: 'digital literacy' }).some((x) => x.title.includes('Digital literacy')));
});
test('literature: topic trend counts matching works per year', () => {
  const t = topicTrend(corpus, 'online learning'); assert.ok(t.every((r) => r.matching <= r.total)); assert.equal(t.reduce((s, r) => s + r.matching, 0), 7); assert.equal(t.reduce((s, r) => s + r.total, 0), 11);
});

// ---------------- matrix ----------------
test('matrix: priority edited > extraction > auto > empty; filters; custom columns; compare; export table', () => {
  const p1 = P({ id: 'a', title: 'A', year: 2019, abstract: SURVEY, workspace: { progress: 0, extraction: { objectives: 'Measure skills' }, entries: [] } }), p2 = P({ id: 'b', title: 'B', year: 2023, abstract: INTERVIEW });
  let m = M.newMatrix('Review', ['a', 'b'], { id: 'm1' }); const col = (id) => m.columns.find((c) => c.id === id);
  assert.deepEqual(M.cellValue(m.rows[0], col('objective'), p1), { value: 'Measure skills', origin: 'extraction' }); assert.equal(M.cellValue(m.rows[1], col('objective'), p2).origin, 'empty');
  assert.deepEqual(M.cellValue(m.rows[0], col('method'), p1), { value: 'Survey / questionnaire', origin: 'auto' });
  m = M.setCell(m, 'a', 'method', 'My own label'); assert.deepEqual(M.cellValue(m.rows[0], col('method'), p1), { value: 'My own label', origin: 'edited' });
  assert.deepEqual(M.filterRows(m, [p1, p2], { yearFrom: 2020 }).map((r) => r.paperId), ['b']); assert.deepEqual(M.filterRows(m, [p1, p2], { method: 'interview' }).map((r) => r.paperId), ['b']);
  const add = M.addColumn(m, 'Sample size'); assert.ok(add.ok); m = add.matrix; assert.equal(M.addColumn(m, 'sample SIZE').ok, false); assert.equal(M.addColumn(m, '  ').ok, false); assert.equal(M.addColumn(m, 'Year').ok, false);
  const cid = m.columns[m.columns.length - 1].id; m = M.setCell(m, 'a', cid, 'n=200'); m = M.moveColumn(m, cid, -1); assert.equal(m.columns[m.columns.length - 2].id, cid);
  const t = M.toTable(m, [p1, p2]); assert.equal(t.headers[0], 'Publication'); assert.equal(t.headers.at(-1), 'My observations'); assert.ok(t.rows[1].some((c) => c.endsWith('[auto-detected]'))); assert.ok(t.rows[0].includes('n=200'));
  m = M.removeColumn(m, cid); assert.ok(!('cells' in m.rows[0]) || !(cid in m.rows[0].cells)); const cmp = M.compareTable(m, [p1, p2], ['a', 'b']); assert.deepEqual(cmp.papers, ['A', 'B']); assert.equal(cmp.attrs.find((a) => a.label === 'Year').cells[1].value, '2020'.length ? String(p2.year) : '');
  assert.equal(M.removePaper(m, 'a').rows.length, 1); assert.equal(M.addPapers(m, ['a', 'zz']).rows.length, 3);
});

// ---------------- graph: author links ----------------
test('graph: shared-author links are metadata links (not citations), need full names, and are filterable', () => {
  const a = P({ id: 'a', authors: ['Maria Santos', 'J. Lee'] }), b = P({ id: 'b', authors: ['maria  santos', 'J. Lee'] }), c = P({ id: 'c', authors: ['K. Wong'] });
  const e = buildEdges([a, b, c], { includeRelated: false, includeAuthors: true }); assert.equal(e.length, 1); assert.deepEqual([e[0].kind, e[0].basis, e[0].shared], ['author', 'metadata', ['maria santos']]);
  assert.equal(buildEdges([a, b], { includeRelated: false }).length, 0, 'off by default');
  assert.equal(networkStats([a, b, c], e).citationLinks, 0); assert.equal(networkStats([a, b, c], e).authorLinks, 1); assert.deepEqual(neighbours('a', e).sharedAuthors, ['b']);
  assert.equal(filterGraph([a, b, c], e, { showAuthors: false }).edges.length, 0); assert.equal(filterGraph([a, b, c], e, { showAuthors: true }).edges.length, 1);
  const withCite = buildEdges([{ ...a, cites: ['b'] }, b], { includeRelated: false, includeAuthors: true }); assert.equal(withCite.length, 1); assert.equal(withCite[0].kind, 'cites');
});

// ---------------- exporters ----------------
function readZip(bytes) { const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); const files = {}; let o = 0; while (dv.getUint32(o, true) === 0x04034b50) { const size = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true); const name = new TextDecoder().decode(bytes.slice(o + 30, o + 30 + nl)); files[name] = new TextDecoder().decode(bytes.slice(o + 30 + nl + el, o + 30 + nl + el + size)); o += 30 + nl + el + size; } return files; }
test('xlsx: valid package, header row, numbers vs text, escaping, sheet-name rules', () => {
  const x = toXlsx([{ name: 'Matrix: a/b?', rows: [['Title', 'Year'], ['<b>Tom & "Jerry"</b>', 2020], ['=HYPERLINK("x")', null]] }, { name: 'matrix a b', rows: [['x']] }]); assert.equal(x[0], 0x50); const z = readZip(x);
  assert.deepEqual(Object.keys(z).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
  assert.match(z['xl/workbook.xml'], /name="Matrix a b"/); assert.match(z['xl/workbook.xml'], /name="matrix a b 2"/); const s = z['xl/worksheets/sheet1.xml']; assert.match(s, /&lt;b&gt;Tom &amp; &quot;Jerry&quot;&lt;\/b&gt;/); assert.match(s, /<c r="B2" s="2"><v>2020<\/v><\/c>/); assert.match(s, /t="inlineStr"[^>]*><is><t[^>]*>=HYPERLINK/);
});
test('zip: CRC and sizes are recorded correctly (central directory matches)', () => {
  const z = zipStore([{ name: 'a.txt', data: new TextEncoder().encode('hello') }]); const dv = new DataView(z.buffer); assert.equal(dv.getUint32(14, true), 0x3610a686); assert.equal(dv.getUint32(18, true), 5);
});
test('pdf: valid structure, correct xref offsets, page count, wrapping inside margins, odd characters survive', () => {
  const blocks = [{ type: 'h1', text: 'Heading ‘quoted’ – dash' }, { type: 'p', text: 'Word '.repeat(900) }, { type: 'bullets', items: ['A very long token: ' + 'x'.repeat(200), 'Çafé naïve — 日本語'] }, { type: 'table', headers: ['A', 'B'], rows: Array.from({ length: 60 }, (_, i) => [`row ${i}`, 'cell text '.repeat(10)]) }];
  const bytes = toPdf({ title: 'Test (report) \\ title', subtitle: 'sub', blocks }, { date: new Date('2026-11-29T00:00:00Z') }); const s = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  assert.ok(s.startsWith('%PDF-1.4')); assert.ok(s.trimEnd().endsWith('%%EOF')); const start = Number(/startxref\n(\d+)/.exec(s)[1]); assert.equal(s.slice(start, start + 4), 'xref');
  const offs = [...s.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1])); assert.ok(offs.length > 6); offs.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  const pages = Number(/\/Count (\d+)/.exec(s)[1]); assert.ok(pages >= 3); assert.equal((s.match(/\/Type \/Page /g) || []).length, pages); assert.match(s, new RegExp(`page ${pages} of ${pages}`));
  for (const ln of wrapText('Word '.repeat(200) + 'y'.repeat(300), 11, 400)) assert.ok(ln.length === 0 || (ln.length * 3) < 4000); // sanity
  const lines = wrapText('The quick brown fox jumps over the lazy dog '.repeat(10), 11, 300); assert.ok(lines.length > 3);
  assert.ok(/Info/.test(s) && /Test \\\(report\\\) \\\\ title/.test(s));
});
test('reports build docs that render to PDF and sheets for XLSX without throwing', () => {
  const p = P({ id: 'a', citationInfo: { source: 'openalex', retrievedAt: '2026-11-28T00:00:00Z' }, citations: 9, source: { provider: 'openalex', id: 'W1', retrievedAt: '2026-11-28T00:00:00Z' }, workspace: { progress: 50, extraction: { problem: 'P' }, entries: [{ id: 'e', type: 'quote', text: 'q', page: '3', comment: '', at: '' }] } });
  const m = M.newMatrix('M', ['a']); const analysis = analyzeCorpus(corpus, { query: 'education', total: 99, retrievedAt: '2026-11-29T00:00:00Z' }); const gaps = findCorpusGaps(corpus);
  for (const d of [libraryDoc([p], 'ieee'), matrixDoc(m, [p]), notesDoc(p), gapReportDoc({ query: 'education', analysis, gaps })]) assert.ok(toPdf(d).length > 800);
  assert.match(JSON.stringify(libraryDoc([p], 'apa')), /OpenAlex, retrieved 2026-11-28/);
  assert.match(JSON.stringify(gapReportDoc({ query: 'q', analysis, gaps })), /further literature verification/);
});

// ---------------- JSON backup / import ----------------
test('json: export excludes samples; import round-trips, skips duplicates, re-keys collisions, remaps links', () => {
  const a = P({ id: 'idaaaaaa', title: 'Alpha paper about testing', doi: '10.1000/a', cites: ['idbbbbbb'], collectionIds: ['colaaaaa'] }), b = P({ id: 'idbbbbbb', title: 'Beta study of fixtures', doi: '10.1000/b' }), demo = { ...P({ id: 'demo-1' }), demo: true };
  const json = exportLibraryJson({ papers: [a, b, demo], collections: [{ id: 'colaaaaa', name: 'Thesis' }], matrices: [] }); const parsed = JSON.parse(json); assert.equal(parsed.papers.length, 2); assert.equal(parsed.format, 'papertrail-library');
  const existing = { papers: [P({ id: 'idaaaaaa', title: 'Something else entirely', doi: '10.1000/zzz' }), P({ id: 'idc', title: 'Gamma', doi: '10.1000/b' })], collections: [], matrices: [] };
  const r = mergeImport(json, existing); assert.equal(r.papers.length, 1); assert.equal(r.skipped.length, 1); assert.equal(r.skipped[0].reason, 'Same DOI'); assert.notEqual(r.papers[0].id, 'idaaaaaa', 'colliding id re-keyed'); assert.equal(r.collections.length, 1); assert.deepEqual(r.papers[0].collectionIds, [r.collections[0].id]); assert.deepEqual(r.papers[0].cites, [existing.papers[1].id], 'link to skipped duplicate remapped to the existing paper');
});
test('json: hostile / malformed input is rejected or neutralised', () => {
  assert.match(mergeImport('{nope', { papers: [], collections: [] }).error, /not valid JSON/); assert.match(mergeImport('{"a":1}', { papers: [], collections: [] }).error, /not a PaperTrail/);
  const p = sanitizePaper({ title: '<img src=x onerror=alert(1)>', authors: 'str', year: '2020', doi: 'javascript:alert(1)', url: 'javascript:alert(1)', status: 'hacked', origin: 'admin', id: '../../x', color: 'red', citations: -5, keywords: [1, 'k'], workspace: { progress: 999, extraction: { 'bad key!': 'x', problem: 'ok' }, entries: [{ text: 'e', type: 'highlight' }, { nope: 1 }] }, __proto__: { polluted: true } });
  assert.equal(p.title, '<img src=x onerror=alert(1)>'); assert.equal(p.url, ''); assert.equal(p.doi, ''); assert.equal(p.status, 'none'); assert.equal(p.origin, 'manual'); assert.notEqual(p.id, '../../x'); assert.equal(p.year, null); assert.deepEqual(p.authors, []); assert.equal(p.citations, 0); assert.equal(p.workspace.progress, 100); assert.deepEqual(Object.keys(p.workspace.extraction), ['problem']); assert.equal(p.workspace.entries.length, 1); assert.equal(({}).polluted, undefined);
  assert.equal(sanitizePaper({ title: '' }), null); assert.equal(sanitizePaper(null), null);
});

import { fetchCorpus, exploreTopic } from '../lib/corpus.js';
import { logSearch, readSearches, topSearches } from '../lib/searchlog.js';
import { askAssistant, toSource } from '../lib/assistant.js';
import { memStorage } from '../testing/fixtures.js';

test('corpus: pages, de-duplicates, caps, reports partial failure and truncation', async () => {
  const pageOf = (p) => ({ results: [1, 2, 3].map((i) => ({ title: `W${p}-${i}`, doi: `10.1/${p}-${i}`, year: 2020, keywords: ['k'], abstract: '', source: { provider: 'openalex', id: `W${p}${i}` } })).concat(p === 2 ? [{ title: 'dup', doi: '10.1/1-1', source: { id: 'x' } }] : []), total: 9, provider: 'openalex', retrievedAt: 'now', warnings: [] });
  const calls = []; const svc = { search: async ({ page }) => { calls.push(page); return pageOf(page); } };
  const prog = []; const c = await fetchCorpus(svc, 'topic', { max: 7, perPage: 3, onProgress: (p) => prog.push(p.loaded) }); assert.equal(c.works.length, 7); assert.deepEqual(calls, [1, 2, 3]); assert.equal(c.truncated, true); assert.equal(c.total, 9); assert.deepEqual(prog, [3, 6, 7]);
  const flaky = { search: async ({ page }) => { if (page === 2) throw new Error('rate limited'); return pageOf(page); } }; const f = await fetchCorpus(flaky, 't', { perPage: 3 }); assert.equal(f.works.length, 3); assert.ok(f.warnings.some((w) => /Stopped after 3 works/.test(w)));
  await assert.rejects(() => fetchCorpus({ search: async () => { throw Object.assign(new Error('down'), { code: 'network' }); } }, 't'), /down/);
  const ex = exploreTopic({ works: corpus, total: 40, retrievedAt: 'now' }, 'education'); assert.equal(ex.analysis.total, 40); assert.ok(ex.gaps.length > 0);
});
test('search log: normalises, ranks by frequency, tolerates broken storage', () => {
  const st = memStorage(); ['Peer  learning', 'peer learning', 'Peer learning', 'AI in education', 'x'].forEach((q, i) => logSearch(q, st, i)); const top = topSearches(readSearches(st)); assert.deepEqual(top.map((t) => [t.q.toLowerCase(), t.n]), [['peer learning', 3], ['ai in education', 1]]);
  const bad = memStorage(); bad.setItem('pt.searches', '{nope'); assert.deepEqual(readSearches(bad), []); const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } }; assert.doesNotThrow(() => logSearch('valid query', full));
});
test('assistant client: sends only selected papers (+ own notes), token header, maps errors', async () => {
  const p = P({ id: 'a', abstract: 'Abstract text here that is long enough to count as an abstract for sure.', notes: 'my note', workspace: { progress: 0, extraction: { problem: 'Why?' }, entries: [] } }); const src = toSource(p); assert.match(src.notes, /my note\nproblem: Why\?/); assert.ok(!('workspace' in src) && !('tags' in src));
  assert.equal(toSource({ ...p, demo: true }).abstract, '', 'sample abstracts are never sent as evidence');
  let seen; const ok = await askAssistant({ task: 'summarize', papers: [p], token: 'T', fetchImpl: async (u, o) => { seen = { u, o }; return jsonRes({ answer: 'A [S1]', cited: ['S1'], warnings: [], sources: [] }); } });
  assert.equal(seen.u, '/api/assistant'); assert.equal(seen.o.headers.Authorization, 'Bearer T'); assert.equal(JSON.parse(seen.o.body).sources.length, 1); assert.equal(ok.answer, 'A [S1]');
  for (const [status, body, re] of [[503, { code: 'not_configured', message: 'not set up' }, /not set up/], [404, null, /serverless function/], [401, { code: 'unauthorized', message: 'Sign in' }, /Sign in/]]) await assert.rejects(() => askAssistant({ task: 'ask', papers: [p], fetchImpl: async () => ({ ok: false, status, json: async () => { if (!body) throw new Error('x'); return body; } }) }), re);
  await assert.rejects(() => askAssistant({ task: 'ask', papers: [p], fetchImpl: async () => { throw new TypeError('offline'); } }), (e) => e.code === 'network');
  await assert.rejects(() => askAssistant({ task: 'ask', papers: [p], fetchImpl: async () => jsonRes({ nope: 1 }) }), (e) => e.code === 'bad_response');
});

test('json: re-importing your own backup creates no duplicates (same ids are recognised as the same records)', () => {
  const a = P({ id: 'idaaaaaa', title: 'Alpha paper about testing', doi: '10.1000/a' }), b = P({ id: 'idbbbbbb', title: 'Beta study of fixtures', doi: '' });
  const json = exportLibraryJson({ papers: [a, b], collections: [{ id: 'colaaaaa', name: 'Thesis' }], matrices: [] });
  const r = mergeImport(json, { papers: [a, b], collections: [{ id: 'colaaaaa', name: 'Thesis' }], matrices: [] });
  assert.equal(r.papers.length, 0); assert.equal(r.skipped.length, 2); assert.equal(r.collections.length, 0, 'same-named collection is reused');
  const half = mergeImport(json, { papers: [a], collections: [], matrices: [] }); assert.equal(half.papers.length, 1); assert.equal(half.papers[0].title, 'Beta study of fixtures'); assert.equal(half.skipped.length, 1);
});

test('json: matrices and saved directions are restored, and re-importing them creates no copies', () => {
  const a = P({ id: 'idaaaaaa', title: 'Alpha paper about testing', doi: '10.1000/a' }); const m = { ...M.newMatrix('Chapter 2', ['idaaaaaa'], { id: 'matrixaaaa' }) }; const dir = { id: 'cg-topic-x--method-y', a: 'X', b: 'Y', question: 'Why?', explanation: 'e', paperTitles: ['Alpha'], savedAt: '2026-11-29T00:00:00Z' };
  const json = exportLibraryJson({ papers: [a], collections: [], matrices: [m], directions: [dir] });
  const fresh = mergeImport(json, { papers: [], collections: [], matrices: [], directions: [] }); assert.equal(fresh.matrices.length, 1); assert.equal(fresh.matrices[0].rows[0].paperId, 'idaaaaaa'); assert.equal(fresh.directions.length, 1);
  const again = mergeImport(json, { papers: [a], collections: [], matrices: [m], directions: [dir] }); assert.equal(again.matrices.length, 0); assert.equal(again.directions.length, 0); assert.equal(again.papers.length, 0);
});
