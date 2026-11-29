// OpenAlex client (https://docs.openalex.org). Public API, no secret required; `mailto` joins the "polite pool".
import { getJson } from './http.js';
import { fromOpenAlex } from './normalize.js';
import { normalizeDoi } from '../doi.js';

const BASE = 'https://api.openalex.org';
const SELECT = 'id,doi,title,display_name,publication_year,authorships,primary_location,abstract_inverted_index,cited_by_count,keywords,primary_topic,topics,referenced_works,type,open_access';

export function createOpenAlex({ fetchImpl, mailto, now = () => new Date().toISOString() } = {}) {
  const q = (params) => { const u = new URLSearchParams(params); if (mailto) u.set('mailto', mailto); return u.toString(); };
  const get = (path, params, opts) => getJson(`${BASE}${path}?${q(params)}`, { provider: 'OpenAlex', fetchImpl, ...opts });
  const list = (data, page, perPage) => { const at = now(); return { provider: 'openalex', results: (data.results || []).map((w) => fromOpenAlex(w, at)).filter(Boolean), total: data.meta?.count ?? 0, page, perPage, retrievedAt: at }; };
  return {
    id: 'openalex',
    async search({ query, author, page = 1, perPage = 20, signal }) {
      const params = { select: SELECT, page, 'per-page': perPage };
      if (author) params.filter = `raw_author_name.search:${author.replace(/[,|]/g, ' ')}`;
      if (query) params.search = query;
      return list(await get('/works', params, { signal }), page, perPage);
    },
    async byDoi(doi, { signal } = {}) {
      const d = normalizeDoi(doi);
      const w = await get(`/works/https://doi.org/${d}`, { select: SELECT }, { signal });
      return fromOpenAlex(w, now());
    },
    /** Works that cite `openalexId` (incoming citations). */
    async citedBy(openalexId, { page = 1, perPage = 25, signal } = {}) {
      return list(await get('/works', { filter: `cites:${openalexId}`, select: SELECT, sort: 'cited_by_count:desc', page, 'per-page': perPage }, { signal }), page, perPage);
    },
    /** Resolve OpenAlex ids (e.g. a paper's referenced_works) to records, 50 per request. */
    async byIds(ids, { signal } = {}) {
      const out = [];
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const data = await get('/works', { filter: `openalex:${chunk.join('|')}`, select: SELECT, 'per-page': 50 }, { signal });
        const at = now(); out.push(...(data.results || []).map((w) => fromOpenAlex(w, at)).filter(Boolean));
      }
      return out;
    },
  };
}
