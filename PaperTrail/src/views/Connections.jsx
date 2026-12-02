import React, { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import CitationMap from '../components/CitationMap.jsx';
import { EmptyState } from '../components/ui.jsx';
import { filterGraph, networkStats, BASIS_LABEL } from '../lib/graph.js';

const BASES = [['verified', 'Verified'], ['manual', 'Entered by you'], ['demo', 'Sample']];

export default function Connections({ papers, edges, open, go }) {
  const [sel, setSel] = useState(null);
  const [bases, setBases] = useState(new Set(['verified', 'manual', 'demo'])); const [related, setRelated] = useState(true);
  const [authors, setAuthors] = useState(true); const [find, setFind] = useState(''); const [topic, setTopic] = useState('all'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [hide, setHide] = useState(false);
  const topics = useMemo(() => [...new Set(papers.map((p) => p.topic))].sort(), [papers]);
  const g = useMemo(() => filterGraph(papers, edges, { bases, topic, yearFrom: from ? Number(from) : null, yearTo: to ? Number(to) : null, showRelated: related, showAuthors: authors, hideIsolated: hide }), [papers, edges, bases, topic, from, to, related, authors, hide]);
  const hits = useMemo(() => { const q = find.trim().toLowerCase(); if (q.length < 2) return null; return new Set(g.papers.filter((p) => `${p.title} ${(p.authors || []).join(' ')} ${p.doi} ${(p.keywords || []).join(' ')}`.toLowerCase().includes(q)).map((p) => p.id)); }, [find, g]);
  const stats = useMemo(() => networkStats(g.papers, g.edges), [g]);
  const withRefs = papers.filter((p) => (p.references?.openalexIds?.length || p.references?.dois?.length)).length;
  const toggle = (b) => setBases((s) => { const n = new Set(s); n.has(b) ? n.delete(b) : n.add(b); return n; });
  const topCited = stats.mostCitedInCollection.map((m) => papers.find((p) => p.id === m.id)?.title).filter(Boolean);
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Citation landscape</p><h1>Where ideas meet</h1>
        <p className="lede">How the papers in <em>your library</em> cite one another. Links appear only when a provider’s reference list or you say so.</p></header>
      {papers.length === 0 ? <EmptyState image="empty-search.svg" title="Nothing to map yet" action={<button type="button" className="btn btn-primary" onClick={() => go('discover')}>Discover papers</button>}>Add papers to your library and their citation links will appear here.</EmptyState> : (
        <>
          <aside className="notice info" role="note"><Info size={18} aria-hidden="true" /><p><b>What these links mean.</b> A <i>verified</i> link means a paper’s reference list (from {withRefs} of your {papers.length} papers that have one) names another paper in your library. A citation <i>count</i> never creates a link, because a count does not say which papers cite it. If a provider has no reference data, nothing is drawn rather than guessed. Use “Explore connected publications” on a paper to look further.</p></aside>
          <div className="graph-filters" role="group" aria-label="Graph filters">
            <fieldset><legend>Citation links</legend>{BASES.map(([b, l]) => <label className="check inline" key={b}><input type="checkbox" checked={bases.has(b)} onChange={() => toggle(b)} /><span>{l}</span></label>)}<label className="check inline"><input type="checkbox" checked={related} onChange={(e) => setRelated(e.target.checked)} /><span>Shared keywords (not citations)</span></label><label className="check inline"><input type="checkbox" checked={authors} onChange={(e) => setAuthors(e.target.checked)} /><span>Shared authors (not citations)</span></label></fieldset>
            <label className="select"><span>Find in network</span><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="title, author, DOI…" aria-label="Find in network" />{hits && <b className="muted small" role="status">{hits.size} found</b>}</label>
            <label className="select"><span>Topic</span><select value={topic} onChange={(e) => setTopic(e.target.value)}><option value="all">All</option>{topics.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="From year" /></label>
            <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="To year" /></label>
            <label className="check inline"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /><span>Hide unconnected papers</span></label>
          </div>
          <dl className="net-stats" aria-label="Network statistics for the filtered view">
            <div><dt>Papers</dt><dd>{stats.papers}</dd></div><div><dt>Citation links</dt><dd>{stats.citationLinks}</dd></div><div><dt>Author / keyword links</dt><dd>{stats.authorLinks} / {stats.keywordLinks}</dd></div>
            <div><dt>Density</dt><dd>{(stats.density * 100).toFixed(1)}%</dd></div><div><dt>Clusters</dt><dd>{stats.components}</dd></div><div><dt>Unconnected</dt><dd>{stats.isolated}</dd></div>
            <div className="grow"><dt>By basis</dt><dd>{Object.entries(stats.byBasis).map(([b, n]) => `${n} ${BASIS_LABEL[b].split(' (')[0].toLowerCase()}`).join(' · ') || 'none'}</dd></div>
            {topCited.length > 0 && <div className="grow"><dt>Most cited within your library</dt><dd>{topCited[0]}</dd></div>}
          </dl>
          {g.papers.length ? <CitationMap papers={g.papers} edges={g.edges} selectedId={g.papers.some((p) => p.id === sel) ? sel : null} highlightIds={hits} onSelect={(id) => setSel(id === sel ? null : id)} onOpen={open} /> : <p className="muted">No papers match these filters.</p>}
        </>
      )}
    </div>
  );
}
