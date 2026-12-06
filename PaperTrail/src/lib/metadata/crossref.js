// Crossref REST client (https://api.crossref.org). Public; `mailto` joins the polite pool.
import { getJson } from './http.js';
import { fromCrossref } from './normalize.js';
import { normalizeDoi } from '../doi.js';

const BASE = 'https://api.crossref.org';
const SELECT = 'DOI,title,author,issued,published,container-title,publisher,abstract,is-referenced-by-count,reference,subject,type,URL,volume,issue,page,language';
const SORTS = { relevance: ['relevance', 'desc'], newest: ['published', 'desc'], oldest: ['published', 'asc'], cited: ['is-referenced-by-count', 'desc'] };
const TYPES = { article: 'journal-article', review: 'journal-article', book: 'book', chapter: 'book-chapter', dissertation: 'dissertation', preprint: 'posted-content' };

export function createCrossref({ fetchImpl, mailto, now = () => new Date().toISOString(), sleep, retry } = {}) {
  const cache = new Map();
  const q = (params) => { const u = new URLSearchParams(params); if (mailto) u.set('mailto', mailto); return u.toString(); };
  const get = (path, params, opts) => getJson(`${BASE}${path}?${q(params)}`, { provider: 'Crossref', fetchImpl, sleep, retry, cache, ...opts });
  return {
    id: 'crossref',
    // Crossref cannot filter by open access, minimum citations or field; callers are told these were not applied.
    supports: { title: true, author: true, year: true, type: true, openAccess: false, minCitations: false, field: false, journal: true },
    async search({ query, filters = {}, sort = 'relevance', page = 1, perPage = 20, signal }) {
      const params = { select: SELECT, rows: perPage, offset: (page - 1) * perPage };
      if (query) params['query.bibliographic'] = query;
      if (filters.title) params['query.title'] = filters.title;
      if (filters.author) params['query.author'] = filters.author;
      if (filters.journal) params['query.container-title'] = filters.journal;
      const f = [];
      if (filters.yearFrom) f.push(`from-pub-date:${filters.yearFrom}`); if (filters.yearTo) f.push(`until-pub-date:${filters.yearTo}`);
      if (filters.type && TYPES[filters.type]) f.push(`type:${TYPES[filters.type]}`);
      if (f.length) params.filter = f.join(',');
      const [sk, order] = SORTS[sort] || SORTS.relevance; if (sort !== 'relevance' || query) { params.sort = sk; params.order = order; }
      const data = await get('/works', params, { signal });
      const at = now(); const m = data.message || {};
      return { provider: 'crossref', results: (m.items || []).map((it) => fromCrossref(it, at)).filter(Boolean), total: m['total-results'] ?? 0, page, perPage, retrievedAt: at };
    },
    async byDoi(doi, { signal } = {}) { const data = await get(`/works/${encodeURIComponent(normalizeDoi(doi))}`, {}, { signal }); return fromCrossref(data.message, now()); },
  };
}
