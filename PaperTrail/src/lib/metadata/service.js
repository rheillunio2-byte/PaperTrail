// Unified academic-metadata service. The UI talks to this, never to a specific provider.
// OpenAlex is preferred (abstracts, topics, reference ids); Crossref is the fallback / DOI authority.
import { createOpenAlex } from './openalex.js';
import { createCrossref } from './crossref.js';
import { ServiceError } from '../errors.js';
import { isValidDoi, normalizeDoi } from '../doi.js';

export function createMetadataService({ providers, fetchImpl, mailto, sleep, retry } = {}) {
  const list = providers || [createOpenAlex({ fetchImpl, mailto, sleep, retry }), createCrossref({ fetchImpl, mailto, sleep, retry })];
  const pick = (id) => (id ? list.filter((p) => p.id === id) : list);

  /** Try providers in order; fall back on failure and report which ones failed (never silently). */
  async function firstOk(ids, fn) {
    const warnings = []; let lastErr;
    for (const p of pick(ids)) {
      try { const r = await fn(p); return { ...r, warnings }; } catch (e) {
        if (e?.code === 'cancelled') throw e;
        lastErr = e; warnings.push(`${p.id}: ${e.message}`);
      }
    }
    throw lastErr || new ServiceError('No metadata provider is available.', { code: 'network' });
  }

  return {
    providers: list.map((p) => p.id),
    /** mode: 'keyword' | 'title' | 'author'. filters: {author, yearFrom, yearTo, type, openAccess, minCitations, field, journal}. sort: relevance|newest|oldest|cited.
     *  Returns {results,total,page,perPage,provider,retrievedAt,warnings}. Filters a provider cannot apply are reported in `warnings`, never silently dropped. */
    async search({ text, mode = 'keyword', filters = {}, sort = 'relevance', page = 1, perPage = 20, provider, signal } = {}) {
      const t = (text || '').trim();
      const f = { ...filters }; if (mode === 'author' && t) f.author = t; if (mode === 'title' && t) f.title = t;
      const hasFilter = Object.values(f).some((v) => v !== undefined && v !== '' && v !== null && v !== false);
      if (t.length < 2 && !hasFilter) throw new ServiceError('Enter at least two characters or choose a filter to search.', { code: 'bad_input' });
      if (t && mode === 'keyword' && isValidDoi(t)) { const r = await this.lookupDoi(t, { provider, signal }); return { results: [r.paper], total: 1, page: 1, perPage, provider: r.paper.source.provider, retrievedAt: r.paper.source.retrievedAt, warnings: r.warnings }; }
      const query = mode === 'author' || mode === 'title' ? '' : t;
      return firstOk(provider, async (p) => {
        const r = await p.search({ query, filters: f, sort, page, perPage, signal });
        const ignored = Object.entries(f).filter(([k, v]) => v !== undefined && v !== '' && v !== null && v !== false && p.supports && p.supports[k] === false).map(([k]) => k);
        return { ...r, ignoredFilters: ignored };
      }).then((r) => ({ ...r, warnings: [...r.warnings, ...(r.ignoredFilters?.length ? [`${r.provider} does not support these filters, so they were not applied: ${r.ignoredFilters.join(', ')}`] : [])] }));
    },
    /** Aggregate counts over all matches (OpenAlex only). */
    async aggregate({ text, filters = {}, group = 'publication_year', signal } = {}) {
      const oa = list.find((p) => p.groupBy); if (!oa) throw new ServiceError('Aggregate statistics need OpenAlex.', { code: 'not_configured' });
      return oa.groupBy({ query: (text || '').trim(), filters, group, signal });
    },
    async lookupDoi(doi, { provider, signal } = {}) {
      if (!isValidDoi(doi)) throw new ServiceError('That does not look like a valid DOI (expected 10.xxxx/...).', { code: 'bad_input' });
      const d = normalizeDoi(doi);
      let notFound = 0; const warnings = [];
      for (const p of pick(provider)) {
        try { const paper = await p.byDoi(d, { signal }); if (paper) return { paper, warnings }; } catch (e) {
          if (e?.code === 'cancelled') throw e;
          if (e?.code === 'not_found') notFound++; else warnings.push(`${p.id}: ${e.message}`);
        }
      }
      if (notFound === pick(provider).length) throw new ServiceError('No provider has a record for this DOI.', { code: 'not_found' });
      throw new ServiceError(`Lookup failed. ${warnings.join(' ')}`.trim(), { code: 'network' });
    },
    /** Incoming citations, OpenAlex only (Crossref exposes counts but not citing works). */
    async citedBy(paper, opts = {}) {
      const oa = list.find((p) => p.id === 'openalex');
      const id = paper?.externalIds?.openalex || (paper?.source?.provider === 'openalex' ? paper.source.id : null);
      if (!oa || !id) throw new ServiceError('Citing works need an OpenAlex ID. Import this paper from OpenAlex (or look it up by DOI) first.', { code: 'bad_input' });
      return oa.citedBy(id, opts);
    },
    /** Works OpenAlex lists as related to this paper (provider-computed similarity; NOT a citation relationship). */
    async related(paper, opts = {}) {
      const oa = list.find((p) => p.id === 'openalex'); const ids = paper?.relatedIds || paper?.extra?.relatedIds || [];
      if (!oa || !ids.length) return { results: [], note: 'No related-works list is available from the provider for this paper.' };
      return { results: await oa.byIds(ids.slice(0, 20), opts), note: 'Related works are chosen by OpenAlex using content similarity. They are not citations.' };
    },
    async references(paper, opts = {}) {
      const oa = list.find((p) => p.id === 'openalex');
      const ids = paper?.references?.openalexIds || [];
      if (!ids.length) return { results: [], note: 'No reference list is available from the provider for this paper.' };
      if (!oa) throw new ServiceError('OpenAlex is not configured.', { code: 'not_configured' });
      return { results: await oa.byIds(ids.slice(0, 100), opts), note: ids.length > 100 ? `Showing the first 100 of ${ids.length} references.` : '' };
    },
  };
}
