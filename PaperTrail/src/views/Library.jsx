import React, { useMemo, useState } from 'react';
import { Search, Plus, X, Download, Trash2, FolderPlus, FolderCog, Bookmark, SlidersHorizontal } from 'lucide-react';
import { EmptyState, STATUS_LABEL } from '../components/ui.jsx';
import PaperCard from '../components/PaperCard.jsx';
import { filterPapers, defaultFilters, SORTS, STATUSES } from '../lib/papers.js';
import { toBibtex, toCsv, downloadText } from '../lib/export.js';

export default function Library({ papers, collections, filters, setFilters, toggleSave, open, onAdd, onDiscover, onManageCollections, onBulk, onDeleteMany, notify }) {
  const f = { ...defaultFilters, ...filters };
  const set = (patch) => setFilters({ ...f, ...patch });
  const [sel, setSel] = useState(new Set()); const [more, setMore] = useState(false);
  const uniq = (fn) => [...new Set(papers.flatMap(fn).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));
  const topics = useMemo(() => uniq((p) => [p.topic]), [papers]); // eslint-disable-line react-hooks/exhaustive-deps
  const years = useMemo(() => uniq((p) => [p.year]).reverse(), [papers]); // eslint-disable-line react-hooks/exhaustive-deps
  const keywords = useMemo(() => uniq((p) => p.keywords || []), [papers]); // eslint-disable-line react-hooks/exhaustive-deps
  const tags = useMemo(() => uniq((p) => p.tags || []), [papers]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = useMemo(() => filterPapers(papers, f), [papers, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const col = collections.find((c) => c.id === f.collection);
  const active = f.query || f.year !== 'all' || f.topic !== 'all' || f.keyword !== 'all' || f.tag !== 'all' || f.status !== 'all' || f.collection || f.savedOnly || f.origin !== 'all';
  const reset = () => setFilters({ ...defaultFilters, sort: f.sort });
  const chosen = results.filter((p) => sel.has(p.id));
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = results.length > 0 && chosen.length === results.length;
  const exportAs = (kind, list, name, e) => { e?.currentTarget?.closest('details')?.removeAttribute('open'); if (!list.length) return notify('Nothing to export.', null, 'error'); kind === 'bib' ? downloadText(`${name}.bib`, toBibtex(list), 'application/x-bibtex') : downloadText(`${name}.csv`, toCsv(list), 'text/csv'); notify(`Exported ${list.length} paper${list.length === 1 ? '' : 's'}`); };
  const target = chosen.length ? chosen : results; const label = chosen.length ? 'selected' : col ? col.name : active ? 'filtered' : 'all';

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Collection</p><h1>Research library</h1><p className="lede">Everything you have gathered. Search, filter, organise into collections and export.</p></header>
      <div className="toolbar" role="search">
        <label className="searchbox"><Search size={18} aria-hidden="true" /><span className="sr-only">Search library</span><input id="library-search" value={f.query} onChange={(e) => set({ query: e.target.value })} placeholder="Search titles, authors, topics, tags, DOIs" />{f.query && <button type="button" className="icon-btn" onClick={() => set({ query: '' })} aria-label="Clear search"><X size={16} /></button>}<kbd>Ctrl K</kbd></label>
        <label className="select"><span>Sort</span><select value={f.sort} onChange={(e) => set({ sort: e.target.value })}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <button type="button" className={`btn btn-ghost ${more ? 'is-on' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={15} />Filters</button>
        <button type="button" className="btn btn-ghost" onClick={onManageCollections}><FolderCog size={15} />Collections</button>
      </div>
      {more && (
        <div className="filter-panel">
          {[['Year', 'year', years], ['Topic', 'topic', topics], ['Keyword', 'keyword', keywords], ['Tag', 'tag', tags]].map(([l, k, opts]) => <label className="select" key={k}><span>{l}</span><select value={f[k]} onChange={(e) => set({ [k]: e.target.value })}><option value="all">All</option>{opts.map((o) => <option key={o} value={String(o)}>{o}</option>)}</select></label>)}
          <label className="select"><span>Status</span><select value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="all">All</option>{STATUSES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          <label className="select"><span>Source</span><select value={f.origin} onChange={(e) => set({ origin: e.target.value })}><option value="all">All</option><option value="openalex">OpenAlex</option><option value="crossref">Crossref</option><option value="manual">Entered by me</option><option value="demo">Sample</option></select></label>
          <label className="check inline"><input type="checkbox" checked={f.savedOnly} onChange={(e) => set({ savedOnly: e.target.checked })} /><span>Bookmarked only</span></label>
        </div>
      )}
      {collections.length > 0 && <div className="chip-filter" role="group" aria-label="Filter by collection"><button type="button" className={!f.collection ? 'on' : ''} aria-pressed={!f.collection} onClick={() => set({ collection: null })}>All papers</button>{collections.map((c) => <button type="button" key={c.id} className={f.collection === c.id ? 'on' : ''} aria-pressed={f.collection === c.id} onClick={() => set({ collection: f.collection === c.id ? null : c.id })}>{c.name}</button>)}</div>}
      <div className="results-line" aria-live="polite">
        <span>{results.length} of {papers.length} papers{col ? ` · ${col.name}` : ''}</span>
        <span className="results-actions">
          {results.length > 0 && <label className="check inline"><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(results.map((p) => p.id)))} /><span>Select all</span></label>}
          <details className="menu"><summary className="link-btn"><Download size={14} />Export {label}</summary><div className="menu-pop"><button type="button" onClick={(e) => exportAs('bib', target, 'papertrail', e)}>BibTeX (.bib)</button><button type="button" onClick={(e) => exportAs('csv', target, 'papertrail', e)}>CSV (.csv)</button></div></details>
          {active && <button type="button" className="link-btn" onClick={reset}>Clear filters</button>}
        </span>
      </div>
      {chosen.length > 0 && (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <b>{chosen.length} selected</b>
          {collections.length > 0 && <label className="select"><span><FolderPlus size={14} /> Add to</span><select value="" onChange={(e) => { if (e.target.value) { onBulk(chosen.map((p) => p.id), (p) => ({ ...p, collectionIds: [...new Set([...p.collectionIds, e.target.value])] })); } }}><option value="">Collection…</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
          <label className="select"><span>Status</span><select value="" onChange={(e) => e.target.value && onBulk(chosen.map((p) => p.id), (p) => ({ ...p, status: e.target.value }))}><option value="">Set…</option>{STATUSES.map(([id]) => <option key={id} value={id}>{STATUS_LABEL[id]}</option>)}</select></label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onBulk(chosen.map((p) => p.id), (p) => ({ ...p, saved: true }))}><Bookmark size={14} />Bookmark</button>
          <button type="button" className="btn btn-ghost btn-sm btn-danger-ghost" onClick={() => onDeleteMany(chosen.map((p) => p.id), () => setSel(new Set()))}><Trash2 size={14} />Delete</button>
          <button type="button" className="link-btn" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      {results.length ? <div className="card-grid two">{results.map((p, i) => <PaperCard key={p.id} paper={p} query={f.query} saved={p.saved} onSave={() => toggleSave(p.id)} onOpen={() => open(p)} index={i} selectable selected={sel.has(p.id)} onSelect={toggle} />)}</div>
        : <EmptyState image="empty-search.svg" title={papers.length ? 'No papers match' : 'Your library is empty'} action={<div className="empty-actions">{active && <button type="button" className="btn btn-ghost" onClick={reset}>Clear filters</button>}<button type="button" className="btn btn-primary" onClick={onDiscover}><Search size={15} />Discover papers</button><button type="button" className="btn btn-ghost" onClick={onAdd}><Plus size={15} />Add manually</button></div>}>{papers.length ? 'Try a different spelling, or remove a filter.' : 'Search real publications or add a paper by hand to start your collection.'}</EmptyState>}
    </div>
  );
}
