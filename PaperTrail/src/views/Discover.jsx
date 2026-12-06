import React, { useEffect, useRef, useState } from 'react';
import { Search, Download, Check, ChevronLeft, ChevronRight, ChevronDown, ExternalLink, SlidersHorizontal } from 'lucide-react';
import { ErrorNotice, SkeletonCards, EmptyState } from '../components/ui.jsx';
import DoiResult from '../components/DoiResult.jsx';
import { userMessage } from '../lib/errors.js';
import { authorLine, findDuplicates } from '../lib/papers.js';
import { doiUrl, isValidDoi } from '../lib/doi.js';
import { FIELDS } from '../lib/metadata/openalex.js';
import { logSearch } from '../lib/searchlog.js';

const MODES = [['keyword', 'Keywords or topic'], ['title', 'Title only'], ['author', 'Author'], ['doi', 'DOI']];
const PROVIDERS = [['', 'Auto (OpenAlex, then Crossref)'], ['openalex', 'OpenAlex only'], ['crossref', 'Crossref only']];
const SORTS = [['relevance', 'Relevance'], ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['cited', 'Most cited']];
const TYPES = [['', 'Any type'], ['article', 'Journal article'], ['review', 'Review'], ['preprint', 'Preprint'], ['book', 'Book'], ['chapter', 'Book chapter'], ['dissertation', 'Dissertation']];
const NAME = { openalex: 'OpenAlex', crossref: 'Crossref' };
const PER = 20;
const emptyFilters = { yearFrom: '', yearTo: '', type: '', openAccess: false, minCitations: '', field: '', journal: '', author: '' };

export default function Discover({ service, papers, seed, onReview, onOpen, notify }) {
  const [text, setText] = useState(seed?.q || ''); const [mode, setMode] = useState('keyword'); const [provider, setProvider] = useState(''); const [sort, setSort] = useState('relevance');
  const [filters, setFilters] = useState(emptyFilters); const [showFilters, setShowFilters] = useState(false);
  const [state, setState] = useState({ loading: false, error: '', result: null, query: null, doi: null }); const [open, setOpen] = useState(null);
  const ctrl = useRef(null); const heading = useRef(null); const timer = useRef(null);

  const apiFilters = (f) => ({ yearFrom: Number(f.yearFrom) || undefined, yearTo: Number(f.yearTo) || undefined, type: f.type || undefined, openAccess: f.openAccess || undefined, minCitations: Number(f.minCitations) || undefined, field: f.field || undefined, journal: f.journal.trim() || undefined, author: mode !== 'author' ? f.author.trim() || undefined : undefined });
  const activeCount = Object.entries(filters).filter(([, v]) => v !== '' && v !== false).length;

  async function run(page = 1, q = { text, mode, provider, sort, filters }) {
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; setState((s) => ({ ...s, loading: true, error: '', doi: null })); setOpen(null);
    try {
      if (q.mode === 'doi') {
        if (!isValidDoi(q.text)) throw Object.assign(new Error('That does not look like a valid DOI (expected 10.xxxx/…).'), { code: 'bad_input', name: 'ServiceError' });
        const r = await service.lookupDoi(q.text, { provider: q.provider || undefined, signal: c.signal }); logSearch(q.text);
        setState({ loading: false, error: '', result: null, query: { ...q, page: 1 }, doi: r }); return;
      }
      const result = await service.search({ text: q.text, mode: q.mode, filters: apiFilters(q.filters), sort: q.sort, page, perPage: PER, provider: q.provider || undefined, signal: c.signal });
      if (page === 1 && q.text.trim()) logSearch(q.text);
      setState({ loading: false, error: '', result, query: { ...q, page }, doi: null }); heading.current?.focus();
    } catch (e) { if (e.code === 'cancelled') return; setState((s) => ({ ...s, loading: false, error: e.code === 'bad_input' ? e.message : userMessage(e) })); }
  }
  useEffect(() => { if (seed?.q) { setText(seed.q); run(1, { text: seed.q, mode: 'keyword', provider: '', sort: 'relevance', filters: emptyFilters }); } return () => { ctrl.current?.abort(); clearTimeout(timer.current); }; }, [seed?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e) => { e.preventDefault(); run(1); };
  // changing sort or a filter re-runs an existing search shortly after (debounced so typing in a number box is not one request per key)
  const rerun = (next) => { if (!state.result && !state.query) return; clearTimeout(timer.current); timer.current = setTimeout(() => run(1, { text, mode, provider, sort, filters, ...next }), 450); };
  const setF = (patch) => { const nf = { ...filters, ...patch }; setFilters(nf); rerun({ filters: nf }); };

  const { loading, error, result, query, doi } = state;
  const pages = result ? Math.max(1, Math.ceil(Math.min(result.total, 10000) / PER)) : 1;
  const inLib = (m) => findDuplicates({ ...m, id: 'x', externalIds: { openalex: m.source.provider === 'openalex' ? m.source.id : null } }, papers).find((d) => d.strength >= 3)?.paper;
  const canSearch = text.trim().length >= 2 || (mode !== 'doi' && activeCount > 0);

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Academic literature</p><h1>Discover papers</h1><p className="lede">Search real publication records from OpenAlex and Crossref by topic, title, author, journal or DOI. Review the metadata, then add what you want to your library.</p></header>
      <form className="toolbar discover-form" role="search" onSubmit={submit}>
        <label className="searchbox"><Search size={18} aria-hidden="true" /><span className="sr-only">Search the academic literature</span>
          <input id="discover-search" value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'author' ? 'Author name, e.g. Ada Lovelace' : mode === 'title' ? 'Words from the paper title' : mode === 'doi' ? '10.1000/xyz123 or https://doi.org/…' : 'Title, topic or keywords'} /></label>
        <label className="select"><span>Search by</span><select value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {mode !== 'doi' && <label className="select"><span>Sort</span><select value={sort} onChange={(e) => { setSort(e.target.value); rerun({ sort: e.target.value }); }}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
        {mode !== 'doi' && <button type="button" className={`btn btn-ghost ${showFilters ? 'is-on' : ''}`} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15} />Filters{activeCount ? ` (${activeCount})` : ''}</button>}
        <button type="submit" className="btn btn-primary" disabled={loading || !canSearch}>Search</button>
      </form>
      {showFilters && mode !== 'doi' && (
        <div className="filter-panel" role="group" aria-label="Search filters">
          <label className="select"><span>Year from</span><input className="yr" inputMode="numeric" value={filters.yearFrom} onChange={(e) => setF({ yearFrom: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="any" /></label>
          <label className="select"><span>to</span><input className="yr" inputMode="numeric" value={filters.yearTo} onChange={(e) => setF({ yearTo: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="any" /></label>
          <label className="select"><span>Type</span><select value={filters.type} onChange={(e) => setF({ type: e.target.value })}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="select"><span>Field</span><select value={filters.field} onChange={(e) => setF({ field: e.target.value })}><option value="">Any field</option>{Object.entries(FIELDS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          <label className="select"><span>Min. citations</span><input className="yr" inputMode="numeric" value={filters.minCitations} onChange={(e) => setF({ minCitations: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="0" /></label>
          <label className="select"><span>Journal</span><input value={filters.journal} onChange={(e) => setF({ journal: e.target.value })} placeholder="any" /></label>
          {mode !== 'author' && <label className="select"><span>Author</span><input value={filters.author} onChange={(e) => setF({ author: e.target.value })} placeholder="any" /></label>}
          <label className="check inline"><input type="checkbox" checked={filters.openAccess} onChange={(e) => setF({ openAccess: e.target.checked })} /><span>Open access only</span></label>
          <label className="select"><span>Source</span><select value={provider} onChange={(e) => { setProvider(e.target.value); rerun({ provider: e.target.value }); }}>{PROVIDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {activeCount > 0 && <button type="button" className="link-btn" onClick={() => { setFilters(emptyFilters); rerun({ filters: emptyFilters }); }}>Clear filters</button>}
          <p className="muted small filter-note">Not every source supports every filter. When a filter cannot be applied, the results say so. Open access and field come from OpenAlex.</p>
        </div>
      )}

      {loading && <div className="discover-loading" role="status"><SkeletonCards count={3} /></div>}
      {error && <ErrorNotice onRetry={() => run(query?.page || 1)}>{error} Your library still works offline; only searching needs a connection.</ErrorNotice>}
      {!loading && doi && <DoiResult meta={doi.paper} papers={papers} service={service} onReview={onReview} onOpen={onOpen} notify={notify} />}
      {!loading && result && (
        <>
          <div className="results-line" aria-live="polite">
            <span><span ref={heading} tabIndex={-1} className="focus-target">{result.total.toLocaleString()} result{result.total === 1 ? '' : 's'}</span> · {NAME[result.provider]} · retrieved {new Date(result.retrievedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>Page {query.page} of {pages.toLocaleString()}</span>
          </div>
          {result.warnings?.length > 0 && <p className="notice warn small" role="status">{result.warnings.join(' · ')}</p>}
          {result.results.length === 0 ? <EmptyState image="empty-search.svg" title="No matching papers">Try fewer or different words, relax a filter, or choose another source.</EmptyState> : (
            <ul className="result-list">
              {result.results.map((m, i) => {
                const have = inLib(m); const key = `${m.source.id}-${i}`; const exp = open === key; const link = doiUrl(m.doi) || m.url;
                return (
                  <li key={key} className="result-card">
                    <div className="result-main">
                      <h2>{m.title}</h2>
                      <p className="byline">{authorLine(m)}</p>
                      {m.authorDetails?.[0]?.affiliations?.[0] && <p className="small muted">{m.authorDetails[0].name}: {m.authorDetails[0].affiliations[0]}{m.authorDetails.length > 1 ? ' …' : ''}</p>}
                      <p className="journal">{[m.journal, m.year, m.publisher].filter(Boolean).join(' · ') || 'Publication details not provided'}</p>
                      <p className="meta small muted">{m.doi ? <span className="mono">DOI {m.doi}</span> : 'No DOI'}{m.citations ? ` · ${m.citations.count.toLocaleString()} citations (${NAME[m.citations.source]})` : ' · citation count not provided'}{m.type ? ` · ${m.type}` : ''}{m.field ? ` · ${m.field}` : ''}</p>
                      <p className="chips">{m.openAccess ? <span className={m.openAccess.isOa ? 'oa-yes' : ''}>{m.openAccess.isOa ? `Open access${m.openAccess.status ? ` · ${m.openAccess.status}` : ''}` : 'Not open access'}</span> : <span className="muted">Open-access status not stated</span>}</p>
                      <button type="button" className="link-btn" aria-expanded={exp} onClick={() => setOpen(exp ? null : key)}><ChevronDown size={14} className={exp ? 'flip' : ''} />{exp ? 'Hide' : 'Preview'} abstract</button>
                      {exp && <div className="preview"><p className="abstract">{m.abstract || 'This provider did not supply an abstract for this record.'}</p>{m.keywords?.length > 0 && <div className="chips">{m.keywords.map((k) => <span key={k}>{k}</span>)}</div>}{link && <a className="link-btn" href={link} target="_blank" rel="noopener noreferrer">View at source <ExternalLink size={13} /></a>}</div>}
                    </div>
                    <div className="result-actions">{have ? <><span className="in-lib"><Check size={14} />In library</span><button type="button" className="link-btn" onClick={() => onOpen(have)}>Open</button></> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => onReview(m)}><Download size={14} />Review &amp; add</button>}</div>
                  </li>
                );
              })}
            </ul>
          )}
          <nav className="pager" aria-label="Result pages"><button type="button" className="btn btn-ghost btn-sm" disabled={query.page <= 1} onClick={() => run(query.page - 1, query)}><ChevronLeft size={15} />Previous</button><button type="button" className="btn btn-ghost btn-sm" disabled={query.page >= pages} onClick={() => run(query.page + 1, query)}>Next<ChevronRight size={15} /></button></nav>
        </>
      )}
      {!loading && !result && !doi && !error && <EmptyState image="empty-search.svg" title="Find your next paper">Search by title, topic, author or DOI. Results come straight from OpenAlex and Crossref. Nothing is invented, and missing fields stay blank.</EmptyState>}
    </div>
  );
}
