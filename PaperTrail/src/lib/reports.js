// Builders that turn app data into export documents (PDF block model) and spreadsheet sheets. Pure functions.
import { formatCitation, CITATION_STYLES } from './export.js';
import { authorLine } from './papers.js';
import { toTable } from './matrix.js';
import { ENTRY_TYPES, EXTRACTION_SECTIONS } from './workspace.js';

const SRC = { openalex: 'OpenAlex', crossref: 'Crossref' };
const day = (iso) => (iso ? iso.slice(0, 10) : '');
const origin = (p) => (p.source ? `${SRC[p.source.provider] || p.source.provider}, retrieved ${day(p.source.retrievedAt)}` : p.demo ? 'Sample record (not a real publication)' : 'Entered by the user (unverified)');

export function libraryDoc(papers, style = 'apa', { title = 'Research library' } = {}) {
  const sorted = [...papers].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));
  return { title, subtitle: `${papers.length} publication${papers.length === 1 ? '' : 's'} · citation style: ${CITATION_STYLES[style]?.[0] || style}`, blocks: [
    { type: 'note', text: 'Citations are generated from the stored metadata. Missing fields are marked [missing] rather than guessed. Italicise journal and book titles in your editor if your style requires it.' },
    { type: 'h1', text: 'References' },
    { type: 'bullets', items: sorted.map((p) => formatCitation(p, style).text) },
    { type: 'h1', text: 'Details' },
    { type: 'table', headers: ['Title', 'Year', 'Status', 'Citations (source, date)', 'Metadata source'], widths: [5, 1, 1.6, 2.6, 3], rows: sorted.map((p) => [p.title, p.year ?? '', p.status, p.citationInfo ? `${p.citations} (${SRC[p.citationInfo.source]}, ${day(p.citationInfo.retrievedAt)})` : 'not available', origin(p)]) }] };
}
export function citationsDoc(papers, style) { return { ...libraryDoc(papers, style, { title: 'Citation list' }), blocks: libraryDoc(papers, style).blocks.slice(0, 3) }; }

export function matrixDoc(matrix, papers, rows) {
  const t = toTable(matrix, papers, rows); const labels = t.headers.slice(3);
  // A wide matrix does not fit a portrait page as one table, so the PDF has an overview table plus one section per paper.
  return { title: matrix.name, subtitle: 'Literature review matrix', blocks: [
    { type: 'note', text: 'Cells marked [auto-detected] were found by keyword matching in abstracts and are not verified. Other cells are the reader\'s own entries. The spreadsheet export keeps the full grid.' },
    { type: 'h1', text: 'Overview' },
    { type: 'table', headers: ['Publication', 'Year', 'Authors'], widths: [5, 1, 3], rows: t.rows.map((r) => [r[0], r[1], r[2]]) },
    ...t.rows.flatMap((r) => [{ type: 'h2', text: `${r[0]} (${r[1] || 'n.d.'})` }, { type: 'meta', text: r[2] || 'Authors not available' }, { type: 'bullets', items: labels.map((l, i) => `${l}: ${r[3 + i] || 'not filled in'}`) }]) ] };
}
export const matrixSheets = (matrix, papers, rows) => { const t = toTable(matrix, papers, rows); return [{ name: 'Matrix', rows: [t.headers, ...t.rows], widths: t.headers.map((h, i) => (i === 0 ? 40 : h === 'Year' ? 8 : 34)) }]; };

export function librarySheets(papers, collections = []) {
  const cname = new Map(collections.map((c) => [c.id, c.name]));
  const head = ['Title', 'Authors', 'Year', 'Journal', 'Volume', 'Issue', 'Pages', 'Publisher', 'DOI', 'Open access', 'Topic', 'Keywords', 'Tags', 'Collections', 'Status', 'Favorite', 'Citations', 'Citation source', 'Citations retrieved', 'Metadata source', 'URL', 'Notes'];
  return [{ name: 'Library', widths: [46, 30, 8, 28, 8, 8, 12, 20, 26, 16, 20, 30, 18, 22, 12, 9, 10, 14, 18, 30, 30, 40],
    rows: [head, ...papers.map((p) => [p.title, (p.authors || []).join('; '), p.year ?? '', p.journal, p.volume || '', p.issue || '', p.pages || '', p.publisher, p.doi, p.openAccess ? (p.openAccess.isOa ? `open (${p.openAccess.status || 'status unknown'})` : 'closed') : '', p.topic, (p.keywords || []).join('; '), (p.tags || []).join('; '), (p.collectionIds || []).map((i) => cname.get(i)).filter(Boolean).join('; '), p.status, p.saved ? 'yes' : '', p.citationInfo ? p.citations : '', p.citationInfo?.source || '', day(p.citationInfo?.retrievedAt), origin(p), p.url, p.notes])] }];
}

export function notesDoc(p) {
  const ws = p.workspace; const b = [
    { type: 'meta', text: `${authorLine(p)}  ·  ${p.year ?? 'n.d.'}  ·  ${p.journal || 'Publication not specified'}${p.doi ? `  ·  DOI ${p.doi}` : ''}` },
    { type: 'meta', text: `Reading status: ${p.status}  ·  Progress: ${ws.progress}%  ·  Metadata: ${origin(p)}` }];
  for (const s of EXTRACTION_SECTIONS) { b.push({ type: 'h1', text: s.label }); for (const [k, label] of s.fields) { b.push({ type: 'h2', text: label }); b.push({ type: 'p', text: (ws.extraction[k] || '').trim() || 'Not filled in.' }); } }
  if (p.notes?.trim()) { b.push({ type: 'h1', text: 'Notes' }); b.push({ type: 'p', text: p.notes.trim() }); }
  if (ws.entries.length) { b.push({ type: 'h1', text: 'Highlights, quotations and annotations' }); b.push({ type: 'bullets', items: [...ws.entries].reverse().map((e) => `${ENTRY_TYPES[e.type]}${e.page ? ` (p. ${e.page})` : ''}: ${e.text}${e.comment ? ` — my comment: ${e.comment}` : ''}`) }); }
  b.push({ type: 'note', text: 'This document contains the reader\'s own notes. It is not verified source content.' });
  return { title: p.title, subtitle: 'Research notes', blocks: b };
}

/** Gap-exploration report. `gaps` from literature.findCorpusGaps, `analysis` from analyzeCorpus. */
export function gapReportDoc({ query, analysis, gaps }) {
  const b = [
    { type: 'note', text: 'Exploratory report. Every suggestion is a prompt for further literature verification. Missing results in a retrieved sample do not show that nothing has been published.' },
    { type: 'meta', text: `Query: “${query}”  ·  Retrieved ${analysis.retrievedAt ? day(analysis.retrievedAt) : 'n/a'}  ·  ${analysis.n} works analysed${analysis.total ? ` of ${analysis.total.toLocaleString()} matching` : ''}  ·  ${analysis.withAbstract} with abstracts` },
    { type: 'h1', text: 'Method and limitations' }, { type: 'bullets', items: analysis.notes },
    { type: 'h1', text: 'Landscape' }];
  const list = (label, rows) => { if (rows.length) { b.push({ type: 'h2', text: label }); b.push({ type: 'p', text: rows.map((r) => `${r.label} (${r.n})`).join(' · ') }); } };
  list('Frequently appearing topics', analysis.topics); list('Methods detected', analysis.methods); list('Populations detected', analysis.populations); list('Places detected', analysis.places);
  if (analysis.years.length) { b.push({ type: 'h2', text: 'Publications per year in the sample' }); b.push({ type: 'p', text: analysis.years.map((y) => `${y.year}: ${y.n}`).join(' · ') }); }
  if (analysis.limitations.length) { b.push({ type: 'h2', text: 'Limitations stated in abstracts' }); b.push({ type: 'bullets', items: analysis.limitations.map((l) => `“${l.sentence}” — ${l.title} (${l.year ?? 'n.d.'})`) }); }
  b.push({ type: 'h1', text: 'Potential research opportunities' });
  if (!gaps.length) b.push({ type: 'p', text: 'No combinations met the thresholds in this sample.' });
  gaps.forEach((g, i) => {
    b.push({ type: 'h2', text: `${i + 1}. ${g.title}` }); b.push({ type: 'meta', text: g.labels.join(' · ') }); b.push({ type: 'p', text: g.why });
    for (const side of g.supporting) { b.push({ type: 'p', text: `Supporting works for “${side.side}”:` }); b.push({ type: 'bullets', items: side.works.map((w) => `${w.title} (${w.year ?? 'n.d.'})${w.doi ? ` — doi:${w.doi}` : ''}${w.evidence ? `\n   Evidence from abstract: “${w.evidence}”` : ''}`) }); }
    if (g.questions.length) { b.push({ type: 'p', text: 'Possible research questions (templates):' }); b.push({ type: 'bullets', items: g.questions }); }
    b.push({ type: 'note', text: `Limitations: ${g.limitations.join(' ')}` });
  });
  return { title: `Research gap exploration: ${query}`, subtitle: 'Potential research opportunities from retrieved literature', blocks: b };
}
export const gapSheets = ({ analysis, gaps }) => [
  { name: 'Opportunities', widths: [34, 12, 60, 50, 60], rows: [['Combination', 'Co-occurrence', 'Why', 'Supporting works', 'Questions'], ...gaps.map((g) => [g.title, g.coOccurrence, g.why, g.supporting.flatMap((s) => s.works.map((w) => `${w.title} (${w.year ?? 'n.d.'})`)).join('; '), g.questions.join(' | ')])] },
  { name: 'Landscape', widths: [18, 40, 10], rows: [['Dimension', 'Label', 'Works'], ...['topics', 'methods', 'populations', 'places'].flatMap((k) => analysis[k].map((r) => [k, r.label, r.n]))] },
  { name: 'Years', widths: [10, 10], rows: [['Year', 'Works'], ...analysis.years.map((y) => [y.year, y.n])] }];
