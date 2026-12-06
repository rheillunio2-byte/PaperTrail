// OpenAlex client (https://docs.openalex.org). Public API, no secret required; `mailto` joins the "polite pool".
import { getJson } from './http.js';
import { fromOpenAlex } from './normalize.js';
import { normalizeDoi } from '../doi.js';

const BASE = 'https://api.openalex.org';
const SELECT = 'id,doi,title,display_name,publication_year,authorships,primary_location,abstract_inverted_index,cited_by_count,keywords,primary_topic,topics,referenced_works,related_works,type,open_access,biblio,language';

/** OpenAlex "fields" (top level of its topic hierarchy). Ids per the OpenAlex taxonomy. */
export const FIELDS = { 11: 'Agricultural and Biological Sciences', 12: 'Arts and Humanities', 13: 'Biochemistry, Genetics and Molecular Biology', 14: 'Business, Management and Accounting', 15: 'Chemical Engineering', 16: 'Chemistry', 17: 'Computer Science', 18: 'Decision Sciences', 19: 'Earth and Planetary Sciences', 20: 'Economics, Econometrics and Finance', 21: 'Energy', 22: 'Engineering', 23: 'Environmental Science', 24: 'Immunology and Microbiology', 25: 'Materials Science', 26: 'Mathematics', 27: 'Medicine', 28: 'Neuroscience', 29: 'Nursing', 30: 'Pharmacology, Toxicology and Pharmaceutics', 31: 'Physics and Astronomy', 32: 'Psychology', 33: 'Social Sciences', 34: 'Veterinary', 35: 'Dentistry', 36: 'Health Professions' };
const SORTS = { relevance: 'relevance_score:desc', newest: 'publication_date:desc', oldest: 'publication_date:asc', cited: 'cited_by_count:desc' };
const TYPES = { article: 'article', review: 'review', preprint: 'preprint', book: 'book', chapter: 'book-chapter', dissertation: 'dissertation' };

/** Build the `filter` parameter. Exported for tests. */
export function buildFilter({ title, author, yearFrom, yearTo, type, openAccess, minCitations, field, journal } = {}) {
  const f = [];
  if (title) f.push(`title.search:${String(title).replace(/[,|]/g, ' ')}`);
  if (author) f.push(`raw_author_name.search:${String(author).replace(/[,|]/g, ' ')}`);
  if (yearFrom && yearTo) f.push(`publication_year:${yearFrom}-${yearTo}`); else if (yearFrom) f.push(`publication_year:>${Number(yearFrom) - 1}`); else if (yearTo) f.push(`publication_year:<${Number(yearTo) + 1}`);
  if (type && TYPES[type]) f.push(`type:${TYPES[type]}`);
  if (openAccess === true) f.push('is_oa:true');
  if (Number.isFinite(minCitations) && minCitations > 0) f.push(`cited_by_count:>${Math.floor(minCitations) - 1}`);
  if (field && FIELDS[field]) f.push(`primary_topic.field.id:${field}`);
  if (journal) f.push(`primary_location.source.display_name.search:${String(journal).replace(/[,|]/g, ' ')}`);
  return f.join(',');
}

export function createOpenAlex({ fetchImpl, mailto, now = () => new Date().toISOString(), sleep, retry } = {}) {
  const cache = new Map();
  const q = (params) => { const u = new URLSearchParams(params); if (mailto) u.set('mailto', mailto); return u.toString(); };
  const get = (path, params, opts) => getJson(`${BASE}${path}?${q(params)}`, { provider: 'OpenAlex', fetchImpl, sleep, retry, cache, ...opts });
  const list = (data, page, perPage) => { const at = now(); return { provider: 'openalex', results: (data.results || []).map((w) => fromOpenAlex(w, at)).filter(Boolean), total: data.meta?.count ?? 0, page, perPage, retrievedAt: at }; };
  return {
    id: 'openalex',
    supports: { title: true, author: true, year: true, type: true, openAccess: true, minCitations: true, field: true, journal: true },
    async search({ query, filters = {}, sort = 'relevance', page = 1, perPage = 20, signal }) {
      const params = { select: SELECT, page, 'per-page': perPage };
      const filter = buildFilter(filters); if (filter) params.filter = filter;
      if (query) params.search = query;
      if (query && SORTS[sort]) params.sort = SORTS[sort]; else if (!query && sort !== 'relevance' && SORTS[sort]) params.sort = SORTS[sort];
      return list(await get('/works', params, { signal }), page, perPage);
    },
    async byDoi(doi, { signal } = {}) { return fromOpenAlex(await get(`/works/https://doi.org/${normalizeDoi(doi)}`, { select: SELECT }, { signal }), now()); },
    /** Works that cite `openalexId` (incoming citations). */
    async citedBy(openalexId, { page = 1, perPage = 25, signal } = {}) { return list(await get('/works', { filter: `cites:${openalexId}`, select: SELECT, sort: 'cited_by_count:desc', page, 'per-page': perPage }, { signal }), page, perPage); },
    /** Resolve OpenAlex ids (e.g. a paper's referenced_works) to records, 50 per request. */
    async byIds(ids, { signal } = {}) {
      const out = [];
      for (let i = 0; i < ids.length; i += 50) {
        const data = await get('/works', { filter: `openalex:${ids.slice(i, i + 50).join('|')}`, select: SELECT, 'per-page': 50 }, { signal });
        const at = now(); out.push(...(data.results || []).map((w) => fromOpenAlex(w, at)).filter(Boolean));
      }
      return out;
    },
    /** Aggregate counts over ALL matches (not just one page). group: publication_year | topics.id | primary_topic.field.id | open_access.is_oa | type */
    async groupBy({ query, filters = {}, group = 'publication_year', signal }) {
      const params = { group_by: group }; const filter = buildFilter(filters); if (filter) params.filter = filter; if (query) params.search = query;
      const data = await get('/works', params, { signal });
      return { provider: 'openalex', retrievedAt: now(), total: data.meta?.count ?? 0, groups: (data.group_by || []).map((g) => ({ key: g.key, label: g.key_display_name, count: g.count })) };
    },
  };
}
