// Paper data model: creation, validation, duplicate detection, filtering and sorting. Pure functions only.
import { normalizeDoi, isValidDoi } from './doi.js';

export const STATUSES = [['none', 'Not set'], ['to-read', 'To read'], ['reading', 'Currently reading'], ['completed', 'Completed'], ['important', 'Important'], ['archived', 'Archived']];
export const STATUS_IDS = STATUSES.map(([id]) => id);
export const COLORS = ['sage', 'clay', 'blue', 'gold', 'lavender'];
export const ORIGINS = { demo: 'Sample record', manual: 'Entered by you', openalex: 'OpenAlex', crossref: 'Crossref' };

const LIMITS = { title: 500, person: 200, authors: 100, journal: 300, abstract: 8000, keyword: 80, keywords: 30, tag: 40, tags: 30, notes: 20000, topic: 120, biblio: 40 };
// eslint-disable-next-line no-control-regex
const strip = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').trim();
export const splitList = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[,;\n]/)).map(strip).filter(Boolean);
const uniq = (arr) => { const seen = new Set(); return arr.filter((x) => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
export const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function colorForTopic(topic) {
  let h = 0; for (const c of topic || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** Validate + sanitise user-entered form values. Returns {ok, errors, value}. */
export function validatePaperInput(f, { now = new Date() } = {}) {
  const errors = {};
  const title = strip(f.title);
  if (!title) errors.title = 'Please enter a paper title.';
  else if (title.length > LIMITS.title) errors.title = `Title must be ${LIMITS.title} characters or fewer.`;
  const yearRaw = f.year === '' || f.year == null ? null : Number(f.year);
  if (yearRaw !== null && (!Number.isInteger(yearRaw) || yearRaw < 1400 || yearRaw > now.getFullYear() + 1)) errors.year = 'Enter a valid publication year, or leave it blank.';
  const doiRaw = strip(f.doi);
  if (doiRaw && !isValidDoi(doiRaw)) errors.doi = 'That DOI is not valid. It should look like 10.1234/abcd.';
  const authors = uniq(splitList(f.authors)).map((a) => a.slice(0, LIMITS.person)).slice(0, LIMITS.authors);
  const keywords = uniq(splitList(f.keywords)).map((k) => k.slice(0, LIMITS.keyword)).slice(0, LIMITS.keywords);
  const tags = uniq(splitList(f.tags)).map((k) => k.slice(0, LIMITS.tag)).slice(0, LIMITS.tags);
  const url = strip(f.url) ? safeUrl(strip(f.url)) : '';
  if (strip(f.url) && !url) errors.url = 'Links must start with http:// or https://.';
  return {
    ok: Object.keys(errors).length === 0, errors,
    value: { title, authors, year: yearRaw, volume: strip(f.volume).slice(0, LIMITS.biblio), issue: strip(f.issue).slice(0, LIMITS.biblio), pages: strip(f.pages).slice(0, LIMITS.biblio), journal: strip(f.journal).slice(0, LIMITS.journal), publisher: strip(f.publisher).slice(0, LIMITS.journal), doi: doiRaw ? normalizeDoi(doiRaw) : '', topic: strip(f.topic).slice(0, LIMITS.topic), keywords, tags, url, abstract: strip(f.abstract).slice(0, LIMITS.abstract), notes: String(f.notes ?? '').slice(0, LIMITS.notes) },
  };
}

export const emptyWorkspace = () => ({ progress: 0, extraction: {}, entries: [] });
const base = () => ({ publicationDate: '', authorParts: [], notes: '', tags: [], status: 'none', saved: false, collectionIds: [], cites: [], workspace: emptyWorkspace(), volume: '', issue: '', pages: '', openAccess: null, type: '', field: '', authorDetails: [], language: '', relatedIds: [], addedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });

export function createManualPaper(value, { id = newId() } = {}) {
  const topic = value.topic || 'Uncategorised';
  return {
    ...base(), id, origin: 'manual', demo: false, title: value.title, authors: value.authors, year: value.year, journal: value.journal, publisher: value.publisher || '', doi: value.doi || '', abstract: value.abstract || '',
    keywords: value.keywords.length ? value.keywords : [topic], topic, color: colorForTopic(topic), url: value.url || '', volume: value.volume || '', issue: value.issue || '', pages: value.pages || '', citations: 0, citationInfo: null,
    references: { dois: [], openalexIds: [], source: null }, externalIds: { openalex: null }, source: null, notes: value.notes || '', tags: value.tags || [], cites: value.cites || [],
  };
}

/** Build a library paper from normalised provider metadata (see metadata/normalize.js). Nothing is invented. */
export function createPaperFromMetadata(meta, { id = newId() } = {}) {
  const topic = meta.topic || meta.keywords?.[0] || 'Uncategorised';
  return {
    ...base(), id, origin: meta.source.provider, demo: false, title: meta.title, authors: meta.authors || [], year: meta.year ?? null, journal: meta.journal || '', publisher: meta.publisher || '', doi: meta.doi || '',
    abstract: meta.abstract || '', keywords: meta.keywords?.length ? meta.keywords : [topic], topic, color: colorForTopic(topic), url: safeUrl(meta.url || ''),
    citations: meta.citations?.count ?? 0, citationInfo: meta.citations ? { source: meta.citations.source, retrievedAt: meta.citations.retrievedAt } : null,
    references: meta.references || { dois: [], openalexIds: [], source: null },
    externalIds: { openalex: meta.source.provider === 'openalex' ? meta.source.id : null }, source: { ...meta.source },
    publicationDate: meta.publicationDate || '', authorParts: meta.authorParts || [],
    volume: meta.biblio?.volume || '', issue: meta.biblio?.issue || '', pages: meta.biblio?.pages || '', openAccess: meta.openAccess || null, type: meta.type || '', field: meta.field || '', authorDetails: meta.authorDetails || [], language: meta.language || '', relatedIds: meta.relatedIds || [],
  };
}

/** Apply validated edits. Provider-sourced fields keep their `source`; the edit is recorded in `editedFields`. */
export function applyEdit(paper, value) {
  const editedFields = new Set(paper.editedFields || []);
  if (paper.origin === 'openalex' || paper.origin === 'crossref') for (const k of ['title', 'authors', 'year', 'journal', 'publisher', 'doi', 'abstract', 'keywords', 'topic', 'volume', 'issue', 'pages']) if (JSON.stringify(paper[k]) !== JSON.stringify(value[k])) editedFields.add(k);
  const topic = value.topic || paper.topic || 'Uncategorised';
  // Provider-derived details that would no longer match an edited value are dropped rather than left inconsistent.
  const authorsChanged = JSON.stringify(paper.authors) !== JSON.stringify(value.authors);
  const yearChanged = (paper.year ?? null) !== (value.year ?? null);
  return { ...paper, ...value, authorParts: authorsChanged ? [] : paper.authorParts || [], publicationDate: yearChanged ? '' : paper.publicationDate || '', topic, color: value.topic && value.topic !== paper.topic ? colorForTopic(topic) : paper.color, keywords: value.keywords.length ? value.keywords : [topic], editedFields: [...editedFields], updatedAt: new Date().toISOString() };
}

const normTitle = (t) => (t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const surname = (a) => normTitle((a || '').split(/\s+/).pop() || '');
const tokens = (t) => new Set(normTitle(t).split(' ').filter((w) => w.length > 2));
export function titleSimilarity(a, b) {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach((w) => { if (B.has(w)) inter++; });
  return inter / (A.size + B.size - inter);
}

/** Returns [{paper, reason}] for existing papers that look like `candidate`. Strong matches first. Demo records are never matched by DOI. */
export function findDuplicates(candidate, papers) {
  const out = []; const d = normalizeDoi(candidate.doi || ''); const oa = candidate.externalIds?.openalex || (candidate.source?.provider === 'openalex' ? candidate.source.id : null);
  for (const p of papers) {
    if (p.id === candidate.id) continue;
    if (d && !p.demo && normalizeDoi(p.doi || '') === d) { out.push({ paper: p, reason: 'Same DOI', strength: 3 }); continue; }
    if (oa && p.externalIds?.openalex === oa) { out.push({ paper: p, reason: 'Same OpenAlex record', strength: 3 }); continue; }
    const sim = titleSimilarity(candidate.title, p.title);
    const yearOk = !candidate.year || !p.year || Math.abs(candidate.year - p.year) <= 1;
    if (sim >= 0.9 && yearOk) out.push({ paper: p, reason: 'Near-identical title', strength: 2 });
    else if (sim >= 0.7 && yearOk && candidate.authors?.[0] && p.authors?.[0] && surname(candidate.authors[0]) === surname(p.authors[0])) out.push({ paper: p, reason: 'Similar title, same first author', strength: 1 });
  }
  return out.sort((a, b) => b.strength - a.strength);
}

export const authorLine = (p) => (Array.isArray(p.authors) ? p.authors.join(', ') : p.authors) || 'Unknown authors';

export const SORTS = {
  added: ['Recently added', (a, b) => (b.addedAt || '').localeCompare(a.addedAt || '')],
  newest: ['Year, newest first', (a, b) => (b.year ?? -1) - (a.year ?? -1)],
  oldest: ['Year, oldest first', (a, b) => (a.year ?? 1e9) - (b.year ?? 1e9)],
  cited: ['Most cited', (a, b) => (b.citations || 0) - (a.citations || 0)],
  title: ['Title, A to Z', (a, b) => a.title.localeCompare(b.title)],
};

export const defaultFilters = { query: '', sort: 'added', year: 'all', topic: 'all', keyword: 'all', tag: 'all', status: 'all', collection: null, savedOnly: false, origin: 'all', showArchived: false };

export function filterPapers(papers, f = defaultFilters) {
  const flt = { ...defaultFilters, ...f };
  const q = flt.query.trim().toLowerCase();
  const hay = (p) => `${p.title} ${authorLine(p)} ${p.topic} ${p.journal} ${(p.keywords || []).join(' ')} ${(p.tags || []).join(' ')} ${p.doi}`.toLowerCase();
  const out = papers.filter((p) => (!q || q.split(/\s+/).every((w) => hay(p).includes(w)))
    && (flt.year === 'all' || String(p.year) === String(flt.year))
    && (flt.topic === 'all' || p.topic === flt.topic)
    && (flt.keyword === 'all' || (p.keywords || []).includes(flt.keyword))
    && (flt.tag === 'all' || (p.tags || []).includes(flt.tag))
    && (flt.status === 'all' ? (flt.showArchived || p.status !== 'archived') : p.status === flt.status)
    && (!flt.collection || (p.collectionIds || []).includes(flt.collection))
    && (!flt.savedOnly || p.saved)
    && (flt.origin === 'all' || p.origin === flt.origin));
  return [...out].sort((SORTS[flt.sort] || SORTS.added)[1]);
}

/** Fill defaults on records created by older versions so every consumer can rely on the current shape. */
export function withDefaults(p) {
  const b = base();
  const ws = p.workspace && typeof p.workspace === 'object' ? p.workspace : {};
  return { ...b, ...p, workspace: { progress: Number.isFinite(ws.progress) ? ws.progress : 0, extraction: ws.extraction && typeof ws.extraction === 'object' ? ws.extraction : {}, entries: Array.isArray(ws.entries) ? ws.entries : [] },
    status: STATUS_IDS.includes(p.status) ? p.status : 'none', authors: Array.isArray(p.authors) ? p.authors : [], keywords: Array.isArray(p.keywords) ? p.keywords : [], tags: Array.isArray(p.tags) ? p.tags : [], collectionIds: Array.isArray(p.collectionIds) ? p.collectionIds : [], cites: Array.isArray(p.cites) ? p.cites : [] };
}

const norm = (d) => normalizeDoi(d || '');
/**
 * A HARD duplicate: a different record that has the same (non-sample) DOI or the same OpenAlex id. Used to block saves.
 * Returns {paper, reason} or null. Records that merely look similar (title/author) are handled by findDuplicates as warnings.
 */
export function findConflict(candidate, papers) {
  const d = norm(candidate.doi); const oa = candidate.externalIds?.openalex || null;
  for (const p of papers) {
    if (p.id === candidate.id || p.demo) continue;
    if (d && norm(p.doi) === d) return { paper: p, reason: 'same DOI' };
    if (oa && p.externalIds?.openalex === oa) return { paper: p, reason: 'same OpenAlex record' };
  }
  return null;
}
/** True when saving `next` over `prev` changes what identifies the paper (so uniqueness must be re-checked). */
export const identityChanged = (prev, next) => !prev || norm(prev.doi) !== norm(next.doi) || (prev.externalIds?.openalex || null) !== (next.externalIds?.openalex || null);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2022-03-14" → "14 March 2022", "2022-03" → "March 2022", "2022" → "2022". Falls back to the year, never invents precision. */
export function formatPubDate(date, year = null) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date || '');
  if (!m) return year ? String(year) : '';
  const [, y, mo, d] = m; if (!mo) return y; const name = MONTHS[Number(mo) - 1]; if (!name) return y;
  return d ? `${Number(d)} ${name} ${y}` : `${name} ${y}`;
}
