// Unified academic-metadata service. The UI talks to this, never to a specific provider.
// OpenAlex is preferred (abstracts, topics, reference ids); Crossref is the fallback / DOI authority.
import { createOpenAlex } from './openalex.js';
import { createCrossref } from './crossref.js';
import { ServiceError } from '../errors.js';
import { isValidDoi, normalizeDoi } from '../doi.js';

export function createMetadataService({ providers, fetchImpl, mailto } = {}) {
  const list = providers || [createOpenAlex({ fetchImpl, mailto }), createCrossref({ fetchImpl, mailto })];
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
    /** mode: 'keyword' | 'author'. Returns {results,total,page,perPage,provider,retrievedAt,warnings}. */
    async search({ text, mode = 'keyword', page = 1, perPage = 20, provider, signal } = {}) {
      const t = (text || '').trim();
      if (t.length < 2) throw new ServiceError('Enter at least two characters to search.', { code: 'bad_input' });
      if (isValidDoi(t)) { const r = await this.lookupDoi(t, { provider, signal }); return { results: [r.paper], total: 1, page: 1, perPage, provider: r.paper.source.provider, retrievedAt: r.paper.source.retrievedAt, warnings: r.warnings }; }
      return firstOk(provider, (p) => p.search({ query: mode === 'author' ? '' : t, author: mode === 'author' ? t : '', page, perPage, signal }));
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
    async references(paper, opts = {}) {
      const oa = list.find((p) => p.id === 'openalex');
      const ids = paper?.references?.openalexIds || [];
      if (!ids.length) return { results: [], note: 'No reference list is available from the provider for this paper.' };
      if (!oa) throw new ServiceError('OpenAlex is not configured.', { code: 'not_configured' });
      return { results: await oa.byIds(ids.slice(0, 100), opts), note: ids.length > 100 ? `Showing the first 100 of ${ids.length} references.` : '' };
    },
  };
}
