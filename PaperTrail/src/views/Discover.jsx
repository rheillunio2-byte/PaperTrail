import React, { useEffect, useRef, useState } from 'react';
import { Search, Download, Check, ChevronLeft, ChevronRight, ChevronDown, ExternalLink } from 'lucide-react';
import { ErrorNotice, SkeletonCards, EmptyState } from '../components/ui.jsx';
import { userMessage } from '../lib/errors.js';
import { authorLine, findDuplicates } from '../lib/papers.js';
import { doiUrl } from '../lib/doi.js';

const MODES = [['keyword', 'Title or keywords'], ['author', 'Author'], ['doi', 'DOI']];
const PROVIDERS = [['', 'Auto (OpenAlex, then Crossref)'], ['openalex', 'OpenAlex only'], ['crossref', 'Crossref only']];
const NAME = { openalex: 'OpenAlex', crossref: 'Crossref' };
const PER = 20;

export default function Discover({ service, papers, seed, onReview, onOpen }) {
  const [text, setText] = useState(seed?.q || ''); const [mode, setMode] = useState('keyword'); const [provider, setProvider] = useState('');
  const [state, setState] = useState({ loading: false, error: '', result: null, query: null }); const [open, setOpen] = useState(null);
  const ctrl = useRef(null); const heading = useRef(null);

  async function run(page = 1, q = { text, mode, provider }) {
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c;
    setState((s) => ({ ...s, loading: true, error: '' })); setOpen(null);
    try {
      const result = await service.search({ text: q.text, mode: q.mode === 'doi' ? 'keyword' : q.mode, page, perPage: PER, provider: q.provider || undefined, signal: c.signal });
      setState({ loading: false, error: '', result, query: { ...q, page } });
      heading.current?.focus();
    } catch (e) { if (e.code === 'cancelled') return; setState((s) => ({ ...s, loading: false, error: userMessage(e) })); }
  }
  useEffect(() => { if (seed?.q) run(1, { text: seed.q, mode: 'keyword', provider: '' }); return () => ctrl.current?.abort(); }, [seed?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e) => { e.preventDefault(); run(1); };
  const { loading, error, result, query } = state;
  const pages = result ? Math.max(1, Math.ceil(Math.min(result.total, 10000) / PER)) : 1;
  const inLib = (m) => findDuplicates({ ...m, id: 'x', externalIds: { openalex: m.source.provider === 'openalex' ? m.source.id : null } }, papers).find((d) => d.strength >= 3)?.paper;

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Academic literature</p><h1>Discover papers</h1><p className="lede">Search real publication records from OpenAlex and Crossref. Review the metadata, then add what you want to your library.</p></header>
      <form className="toolbar discover-form" role="search" onSubmit={submit}>
        <label className="searchbox"><Search size={18} aria-hidden="true" /><span className="sr-only">Search the academic literature</span>
          <input id="discover-search" value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'author' ? 'Author name, e.g. Ada Lovelace' : mode === 'doi' ? '10.1000/xyz123' : 'Title, topic or keywords'} /></label>
        <label className="select"><span>Search by</span><select value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="select"><span>Source</span><select value={provider} onChange={(e) => setProvider(e.target.value)}>{PROVIDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <button type="submit" className="btn btn-primary" disabled={loading || text.trim().length < 2}>Search</button>
      </form>

      {loading && <div className="discover-loading" role="status"><SkeletonCards count={3} /></div>}
      {error && <ErrorNotice onRetry={() => run(query?.page || 1)}>{error} Your library still works offline; only searching needs a connection.</ErrorNotice>}
      {!loading && result && (
        <>
          <div className="results-line" aria-live="polite">
            <span><span ref={heading} tabIndex={-1} className="focus-target">{result.total.toLocaleString()} result{result.total === 1 ? '' : 's'}</span> · {NAME[result.provider]} · retrieved {new Date(result.retrievedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>Page {query.page} of {pages.toLocaleString()}</span>
          </div>
          {result.warnings?.length > 0 && <p className="notice warn small" role="status">Some sources failed, so results come from {NAME[result.provider]} instead: {result.warnings.join(' · ')}</p>}
          {result.results.length === 0 ? <EmptyState image="empty-search.svg" title="No matching papers">Try fewer or different words, search by DOI, or choose another source.</EmptyState> : (
            <ul className="result-list">
              {result.results.map((m, i) => {
                const have = inLib(m); const key = `${m.source.id}-${i}`; const exp = open === key; const link = doiUrl(m.doi) || m.url;
                return (
                  <li key={key} className="result-card">
                    <div className="result-main">
                      <h3>{m.title}</h3>
                      <p className="byline">{authorLine(m)}</p>
                      <p className="journal">{[m.journal, m.year, m.publisher].filter(Boolean).join(' · ') || 'Publication details not provided'}</p>
                      <p className="meta small muted">{m.doi ? <span className="mono">DOI {m.doi}</span> : 'No DOI'}{m.citations ? ` · ${m.citations.count.toLocaleString()} citations (${NAME[m.citations.source]})` : ' · citation count not provided'}</p>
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
      {!loading && !result && !error && <EmptyState image="empty-search.svg" title="Find your next paper">Search by title, topic, author or DOI. Results come straight from OpenAlex and Crossref. Nothing is invented, and missing fields stay blank.</EmptyState>}
    </div>
  );
}
