// Normalises provider records into ONE shape. Missing fields stay empty (null / [] / ''), never invented.
import { normalizeDoi, isValidDoi } from '../doi.js';

const clean = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');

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
  return clean(String(s).replace(/<jats:title>.*?<\/jats:title>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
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
    journal: clean(w.primary_location?.source?.display_name),
    publisher: clean(w.primary_location?.source?.host_organization_name),
    doi: isValidDoi(doi) ? doi : '',
    abstract: abstractFromInvertedIndex(w.abstract_inverted_index),
    keywords: [...new Set(kw)].slice(0, 12),
    topic: clean(w.primary_topic?.display_name) || '',
    type: clean(w.type),
    field: clean(w.primary_topic?.field?.display_name),
    language: clean(w.language),
    openAccess: w.open_access ? { isOa: !!w.open_access.is_oa, status: clean(w.open_access.oa_status), url: w.open_access.oa_url || '' } : null,
    authorDetails: (w.authorships || []).map((a) => ({ name: clean(a?.author?.display_name), affiliations: [...new Set((a?.institutions || []).map((i) => clean(i?.display_name)).filter(Boolean))] })).filter((a) => a.name),
    biblio: { volume: clean(w.biblio?.volume), issue: clean(w.biblio?.issue), pages: [clean(w.biblio?.first_page), clean(w.biblio?.last_page)].filter(Boolean).join('–') },
    relatedIds: (w.related_works || []).map(shortOpenAlexId).filter(Boolean),
    url: w.primary_location?.landing_page_url || w.open_access?.oa_url || (isValidDoi(doi) ? `https://doi.org/${doi}` : (w.id || '')),
    citations: Number.isFinite(w.cited_by_count) ? { count: w.cited_by_count, source: 'openalex', retrievedAt } : null,
    references: { dois: [], openalexIds: (w.referenced_works || []).map(shortOpenAlexId).filter(Boolean), source: 'openalex' },
    source: { provider: 'openalex', id: oaId, retrievedAt },
  };
}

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
    url: it.URL || (isValidDoi(doi) ? `https://doi.org/${doi}` : ''),
    citations: Number.isFinite(it['is-referenced-by-count']) ? { count: it['is-referenced-by-count'], source: 'crossref', retrievedAt } : null,
    references: { dois: [...new Set(refs)], openalexIds: [], source: 'crossref' },
    source: { provider: 'crossref', id: doi || null, retrievedAt },
  };
}
