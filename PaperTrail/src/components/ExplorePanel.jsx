import React, { useState } from 'react';
import { Download, Check } from 'lucide-react';
import { Spinner, ErrorNotice } from './ui.jsx';
import { userMessage } from '../lib/errors.js';
import { findDuplicates, authorLine } from '../lib/papers.js';
import { isValidDoi } from '../lib/doi.js';

/** Live exploration of a paper's reference list and citing works (OpenAlex). Results are NOT added to the library until reviewed. */
export default function ExplorePanel({ paper, papers, service, onReview }) {
  const [state, setState] = useState({ kind: null, loading: false, error: '', results: [], note: '', total: null, page: 1 });
  const known = (m) => findDuplicates({ ...m, id: 'x', externalIds: { openalex: m.source?.id } }, papers).some((d) => d.strength >= 3);

  // Resolve an OpenAlex identity: stored one, or (for manual/Crossref papers with a valid DOI) a transient lookup. Nothing is written.
  async function identity() {
    if (paper.externalIds?.openalex) return paper;
    if (paper.doi && isValidDoi(paper.doi)) { const { paper: meta } = await service.lookupDoi(paper.doi, { provider: 'openalex' }); return { ...paper, externalIds: { openalex: meta.source.id }, references: meta.references }; }
    throw Object.assign(new Error('This paper needs a valid DOI (or to be imported from OpenAlex) before connected works can be explored.'), { code: 'bad_input', name: 'ServiceError' });
  }
  async function run(kind, page = 1) {
    setState((s) => ({ ...s, kind, loading: true, error: '', page }));
    try {
      const p = await identity();
      if (kind === 'refs') { const r = await service.references(p); setState({ kind, loading: false, error: '', results: r.results, note: r.note, total: r.results.length, page: 1 }); }
      else { const r = await service.citedBy(p, { page, perPage: 15 }); setState((s) => ({ kind, loading: false, error: '', results: page > 1 ? [...s.results, ...r.results] : r.results, note: '', total: r.total, page })); }
    } catch (e) { setState((s) => ({ ...s, loading: false, error: e.code === 'bad_input' ? e.message : userMessage(e) })); }
  }
  if (paper.demo) return <p className="muted small">Sample records are not real publications, so there is nothing to look up.</p>;
  const { kind, loading, error, results, note, total, page } = state;
  return (
    <div className="explore">
      <div className="explore-actions">
        <button type="button" className={`btn btn-sm ${kind === 'refs' ? 'btn-soft' : 'btn-ghost'}`} onClick={() => run('refs')} disabled={loading}>Works this paper references</button>
        <button type="button" className={`btn btn-sm ${kind === 'cited' ? 'btn-soft' : 'btn-ghost'}`} onClick={() => run('cited')} disabled={loading}>Works citing this paper</button>
      </div>
      <p className="muted small">Fetched live from OpenAlex when you ask. Crossref reference lists are used only to link papers already in your library.</p>
      {loading && <p className="small"><Spinner /> Loading…</p>}
      {error && <ErrorNotice onRetry={() => run(kind, page)}>{error}</ErrorNotice>}
      {kind && !loading && !error && (
        <>
          <p className="small muted">{kind === 'refs' ? `${total} reference${total === 1 ? '' : 's'} resolved` : `${(total ?? 0).toLocaleString()} citing work${total === 1 ? '' : 's'} on OpenAlex (showing ${results.length}, most cited first)`}{note ? `. ${note}` : ''}</p>
          {results.length === 0 ? <p className="muted small">{note || 'Nothing to show.'}</p> : (
            <ul className="explore-list">{results.map((m) => (
              <li key={m.source.id || m.title}><div><b>{m.title}</b><span className="muted small">{authorLine(m)} · {m.year ?? 'n.d.'}{m.citations ? ` · ${m.citations.count.toLocaleString()} citations` : ''}</span></div>
                {known(m) ? <span className="in-lib"><Check size={13} />In library</span> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => onReview(m)}><Download size={14} />Review</button>}</li>))}</ul>
          )}
          {kind === 'cited' && total > results.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => run('cited', page + 1)}>Load more</button>}
        </>
      )}
    </div>
  );
}
