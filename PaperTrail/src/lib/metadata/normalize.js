// Normalises provider records into ONE shape. Missing fields stay empty (null / [] / ''), never invented.
import { normalizeDoi, isValidDoi } from '../doi.js';

// Provider strings may carry HTML/JATS/MathML markup and HTML entities (titles like "Effects of <i>X</i> &amp; Y"). Strip tags first,
// then decode entities (so an encoded "&lt;i&gt;" stays harmless literal text), then collapse whitespace.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { if (e[0] === '#') { const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; } return ENT[e.toLowerCase()] ?? m; });
export const cleanText = (s) => (typeof s === 'string' ? decode(s.replace(/<\/?[a-zA-Z][^>]*>/g, '')).replace(/\s+/g, ' ').trim() : '');
const clean = cleanText;
/** Only http(s) links are ever kept from a provider; anything else (javascript:, data:, malformed) becomes ''. */
export const httpUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const isoDate = (y, m, d) => { if (!Number.isInteger(y) || y < 1000 || y > 2200) return ''; if (!Number.isInteger(m) || m < 1 || m > 12) return String(y); const mm = String(m).padStart(2, '0'); if (!Number.isInteger(d) || d < 1 || d > 31) return `${y}-${mm}`; return `${y}-${mm}-${String(d).padStart(2, '0')}`; };

/** OpenAlex ships abstracts as {word: [positions]}. Rebuild the text in reading order. */
export function abstractFromInvertedIndex(idx) {
  if (!idx || typeof idx !== 'object') return '';
  const words = [];
  for (const [w, positions] of Object.entries(idx)) (positions || []).forEach((p) => { words[p] = w; });
  return clean(words.filter((w) => w !== undefined).join(' '));
}

/** Crossref abstracts are JATS XML fragments. Strip tags and decode the few entities that appear. */
export function stripJats(s) {
  if (!s) return '';
  return clean(String(s).replace(/<jats:title>.*?<\/jats:title>/gi, '').replace(/<[^>]+>/g, ' '));
}

const shortOpenAlexId = (id) => (typeof id === 'string' ? id.replace(/^https?:\/\/openalex\.org\//i, '') : null);

export function fromOpenAlex(w, retrievedAt = new Date().toISOString()) {
  if (!w || typeof w !== 'object') return null;
  const title = clean(w.title || w.display_name);
  if (!title) return null;
  const doi = normalizeDoi(w.doi || '');
  const oaId = shortOpenAlexId(w.id);
  const kw = [...(w.keywords || []).map((k) => k.display_name || k.keyword), ...(w.topics || []).slice(0, 3).map((t) => t.display_name)].map(clean).filter(Boolean);
  return {
    title,
    authors: (w.authorships || []).map((a) => clean(a?.author?.display_name)).filter(Boolean),
    year: Number.isInteger(w.publication_year) ? w.publication_year : null,
    publicationDate: /^\d{4}-\d{2}-\d{2}$/.test(w.publication_date || '') ? w.publication_date : Number.isInteger(w.publication_year) ? String(w.publication_year) : '',
    journal: clean(w.primary_location?.source?.display_name),
    publisher: clean(w.primary_location?.source?.host_organization_name),
    doi: isValidDoi(doi) ? doi : '',
    abstract: abstractFromInvertedIndex(w.abstract_inverted_index),
    keywords: [...new Set(kw)].slice(0, 12),
    topic: clean(w.primary_topic?.display_name) || '',
    type: clean(w.type),
    field: clean(w.primary_topic?.field?.display_name),
    language: clean(w.language),
    openAccess: w.open_access ? { isOa: !!w.open_access.is_oa, status: clean(w.open_access.oa_status), url: httpUrl(w.open_access.oa_url) } : null,
    authorDetails: (w.authorships || []).map((a) => ({ name: clean(a?.author?.display_name), affiliations: [...new Set((a?.institutions || []).map((i) => clean(i?.display_name)).filter(Boolean))] })).filter((a) => a.name),
    biblio: { volume: clean(w.biblio?.volume), issue: clean(w.biblio?.issue), pages: [clean(w.biblio?.first_page), clean(w.biblio?.last_page)].filter(Boolean).join('–') },
    relatedIds: (w.related_works || []).map(shortOpenAlexId).filter(Boolean),
    url: httpUrl(w.primary_location?.landing_page_url) || httpUrl(w.open_access?.oa_url) || (isValidDoi(doi) ? `https://doi.org/${doi}` : httpUrl(w.id)),
    citations: Number.isFinite(w.cited_by_count) ? { count: w.cited_by_count, source: 'openalex', retrievedAt } : null,
    references: { dois: [], openalexIds: (w.referenced_works || []).map(shortOpenAlexId).filter(Boolean), source: 'openalex' },
    source: { provider: 'openalex', id: oaId, retrievedAt },
  };
}

const crossrefParts = (it) => it?.issued?.['date-parts']?.[0] || it?.published?.['date-parts']?.[0] || it?.['published-print']?.['date-parts']?.[0] || it?.['published-online']?.['date-parts']?.[0] || [];
const crossrefYear = (it) => {
  const parts = it?.issued?.['date-parts']?.[0] || it?.published?.['date-parts']?.[0] || it?.['published-print']?.['date-parts']?.[0] || it?.['published-online']?.['date-parts']?.[0];
  return Number.isInteger(parts?.[0]) ? parts[0] : null;
};

export function fromCrossref(it, retrievedAt = new Date().toISOString()) {
  if (!it || typeof it !== 'object') return null;
  const title = clean(Array.isArray(it.title) ? it.title[0] : it.title);
  if (!title) return null;
  const doi = normalizeDoi(it.DOI || '');
  const refs = Array.isArray(it.reference) ? it.reference.map((r) => normalizeDoi(r?.DOI || '')).filter(isValidDoi) : [];
  return {
    title,
    authors: (it.author || []).map((a) => clean([a.given, a.family].filter(Boolean).join(' ') || a.name)).filter(Boolean),
    year: crossrefYear(it),
    publicationDate: isoDate(...crossrefParts(it)),
    authorParts: (it.author || []).map((a) => (a.family ? { given: clean(a.given), family: clean(a.family), display: clean([a.given, a.family].filter(Boolean).join(' ')) } : { given: '', family: clean(a.name), literal: true, display: clean(a.name) })).filter((a) => a.display),
    journal: clean(Array.isArray(it['container-title']) ? it['container-title'][0] : it['container-title']),
    publisher: clean(it.publisher),
    doi: isValidDoi(doi) ? doi : '',
    abstract: stripJats(it.abstract),
    keywords: (it.subject || []).map(clean).filter(Boolean).slice(0, 12),
    topic: '',
    type: clean(it.type),
    field: '',
    language: clean(it.language),
    openAccess: null, // Crossref does not state open-access status reliably; left unavailable rather than guessed
    authorDetails: (it.author || []).map((a) => ({ name: clean([a.given, a.family].filter(Boolean).join(' ') || a.name), affiliations: (a.affiliation || []).map((x) => clean(x?.name)).filter(Boolean) })).filter((a) => a.name),
    biblio: { volume: clean(it.volume), issue: clean(it.issue), pages: clean(it.page).replace(/-/g, '–') },
    relatedIds: [],
    url: httpUrl(it.URL) || (isValidDoi(doi) ? `https://doi.org/${doi}` : ''),
    citations: Number.isFinite(it['is-referenced-by-count']) ? { count: it['is-referenced-by-count'], source: 'crossref', retrievedAt } : null,
    references: { dois: [...new Set(refs)], openalexIds: [], source: 'crossref' },
    source: { provider: 'crossref', id: doi || null, retrievedAt },
  };
}
