// Crossref REST client (https://api.crossref.org). Public; `mailto` joins the polite pool.
import { getJson } from './http.js';
import { fromCrossref } from './normalize.js';
import { normalizeDoi } from '../doi.js';

const BASE = 'https://api.crossref.org';
const SELECT = 'DOI,title,author,issued,published,container-title,publisher,abstract,is-referenced-by-count,reference,subject,type,URL';

export function createCrossref({ fetchImpl, mailto, now = () => new Date().toISOString() } = {}) {
  const q = (params) => { const u = new URLSearchParams(params); if (mailto) u.set('mailto', mailto); return u.toString(); };
  const get = (path, params, opts) => getJson(`${BASE}${path}?${q(params)}`, { provider: 'Crossref', fetchImpl, ...opts });
  return {
    id: 'crossref',
    async search({ query, author, page = 1, perPage = 20, signal }) {
      const params = { select: SELECT, rows: perPage, offset: (page - 1) * perPage };
      if (query) params['query.bibliographic'] = query;
      if (author) params['query.author'] = author;
      const data = await get('/works', params, { signal });
      const at = now(); const m = data.message || {};
      return { provider: 'crossref', results: (m.items || []).map((it) => fromCrossref(it, at)).filter(Boolean), total: m['total-results'] ?? 0, page, perPage, retrievedAt: at };
    },
    async byDoi(doi, { signal } = {}) {
      const data = await get(`/works/${encodeURIComponent(normalizeDoi(doi))}`, {}, { signal });
      return fromCrossref(data.message, now());
    },
  };
}
