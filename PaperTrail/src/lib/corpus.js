// Retrieve a bounded corpus of works for a topic through the unified metadata service, then analyse it.
import { analyzeCorpus, findCorpusGaps } from './literature.js';
import { workKey } from './literature.js';

export const CORPUS_MAX = 150;
/**
 * Pages through service.search, de-duplicates, and stops at `max` works. `onProgress({loaded, total})` is called after each page.
 * Returns {works, total, provider, retrievedAt, warnings, truncated}. Throws the service's ServiceError if the FIRST page fails;
 * later page failures return what was loaded plus a warning, so partial results are never presented as complete.
 */
export async function fetchCorpus(service, topic, { filters = {}, max = CORPUS_MAX, perPage = 50, signal, onProgress } = {}) {
  const works = []; const seen = new Set(); let total = null, provider = null, retrievedAt = null; const warnings = [];
  for (let page = 1; works.length < max; page++) {
    let r;
    try { r = await service.search({ text: topic, filters, sort: 'relevance', page, perPage, signal }); }
    catch (e) { if (page === 1 || e?.code === 'cancelled') throw e; warnings.push(`Stopped after ${works.length} works because a later page failed: ${e.message}`); break; }
    total = r.total; provider = provider || r.provider; retrievedAt = retrievedAt || r.retrievedAt; warnings.push(...(page === 1 ? r.warnings || [] : []));
    for (const w of r.results) { const k = workKey(w); if (!seen.has(k) && works.length < max) { seen.add(k); works.push(w); } }
    onProgress?.({ loaded: works.length, total });
    if (!r.results.length || works.length >= total) break;
  }
  return { works, total, provider, retrievedAt, warnings, truncated: total != null && works.length < total };
}
export function exploreTopic(corpus, topic, opts = {}) {
  const analysis = analyzeCorpus(corpus.works, { query: topic, retrievedAt: corpus.retrievedAt, total: corpus.total });
  return { analysis, gaps: findCorpusGaps(corpus.works, { query: topic, ...opts }) };
}
