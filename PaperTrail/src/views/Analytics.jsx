import React, { useMemo, useRef, useState } from 'react';
import { Search, Download } from 'lucide-react';
import { ColumnChart, LineChart, HBars } from '../components/charts.jsx';
import { ErrorNotice, Spinner, EmptyState } from '../components/ui.jsx';
import { computeInsights } from '../lib/insights.js';
import { annotateWork } from '../lib/literature.js';
import { fetchCorpus } from '../lib/corpus.js';
import { analyzeCorpus } from '../lib/literature.js';
import { toXlsx, downloadBytes, MIME } from '../lib/exporters.js';
import { downloadText } from '../lib/export.js';
import { userMessage } from '../lib/errors.js';
import { logSearch } from '../lib/searchlog.js';

const day = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function Analytics({ papers, service, go }) {
  const [tab, setTab] = useState('library');
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Research analytics</p><h1>Trends and patterns</h1><p className="lede">What your library contains, and how research on a topic has developed. Every chart states how many publications it covers and where the data came from.</p></header>
      <div className="seg" role="tablist" aria-label="Analytics views">{[['library', 'My library'], ['topic', 'Topic explorer']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'library' ? <LibraryAnalytics papers={papers} go={go} /> : <TopicExplorer service={service} papers={papers} />}
    </div>
  );
}

function LibraryAnalytics({ papers, go }) {
  const [topic, setTopic] = useState('all'); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const topics = useMemo(() => [...new Set(papers.map((p) => p.topic))].sort(), [papers]);
  const subset = useMemo(() => papers.filter((p) => !p.demo && (topic === 'all' || p.topic === topic) && (!from || (p.year ?? 0) >= Number(from)) && (!to || (p.year ?? 1e9) <= Number(to))), [papers, topic, from, to]);
  const ins = useMemo(() => computeInsights(subset), [subset]); const ann = useMemo(() => subset.map(annotateWork), [subset]);
  const methods = useMemo(() => { const m = new Map(); ann.forEach((a) => a.methods.forEach((x) => m.set(x, (m.get(x) || 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, n]) => ({ label, n })); }, [ann]);
  const withAbs = ann.filter((a) => a.hasAbstract).length;
  const cites = useMemo(() => { const by = new Map(); subset.filter((p) => p.citationInfo && p.year).forEach((p) => by.set(p.year, (by.get(p.year) || 0) + p.citations)); return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, y })); }, [subset]);
  const sampleOnly = papers.length > 0 && papers.every((p) => p.demo);
  if (papers.length === 0 || sampleOnly) return <EmptyState image="empty-search.svg" title={sampleOnly ? 'Only sample papers so far' : 'No data yet'} action={<button type="button" className="btn btn-primary" onClick={() => go('discover')}>Discover papers</button>}>{sampleOnly ? 'Analytics exclude illustrative sample records. Add real papers to see statistics.' : 'Add papers to see statistics about your library.'}</EmptyState>;
  return (
    <>
      <div className="graph-filters" role="group" aria-label="Analytics filters">
        <label className="select"><span>Topic</span><select value={topic} onChange={(e) => setTopic(e.target.value)}><option value="all">All topics</option>{topics.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="From year" /></label>
        <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="To year" /></label>
      </div>
      <p className="data-note" role="status">Based on <b>{subset.length}</b> of your {papers.filter((p) => !p.demo).length} saved publications · computed {day(ins.generatedAt)} · sample records excluded.</p>
      <h2 className="sr-only">Your library in numbers</h2>
      <div className="insight-grid">
        <div className="panel"><h3>Publications by year</h3><ColumnChart data={ins.years.map((y) => ({ label: String(y.year), value: y.n }))} label="Publications by year" unit="papers" /></div>
        <div className="panel"><h3>Most frequent topics</h3><HBars rows={ins.topTopics.map((t) => ({ label: t.topic, n: t.n }))} label="Top topics" /></div>
        <div className="panel"><h3>Most represented authors</h3><HBars rows={ins.topAuthors.map((t) => ({ label: t.author, n: t.n }))} label="Top authors" /></div>
        <div className="panel"><h3>Common methodologies</h3><HBars rows={methods} label="Methods detected" /><p className="muted small">Detected by keyword matching in {withAbs} abstract{withAbs === 1 ? '' : 's'}; {subset.length - withAbs} paper{subset.length - withAbs === 1 ? ' has' : 's have'} no abstract and {subset.length - withAbs === 1 ? 'is' : 'are'} not counted.</p></div>
      </div>
      <div className="panel ext-panel"><h3>Citation counts by publication year</h3>
        {cites.length > 1 ? <LineChart series={[{ name: 'Citations', points: cites }]} label="Provider citation counts summed by publication year" yLabel={`Sum of provider counts for ${subset.filter((p) => p.citationInfo).length} papers that have one. Counts are snapshots from each paper's retrieval date and are not complete or current.`} /> : <p className="muted small">Needs papers from at least two publication years with provider citation counts.</p>}</div>
    </>
  );
}

function TopicExplorer({ service, papers }) {
  const [text, setText] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [state, setState] = useState({ loading: false, error: '', data: null }); const ctrl = useRef(null); const [deep, setDeep] = useState({ loading: false, error: '', analysis: null, progress: null });
  const libTopics = useMemo(() => [...new Set(papers.filter((p) => !p.demo).map((p) => p.topic))].filter((t) => t && t !== 'Uncategorised'), [papers]);
  const run = async (e) => {
    e?.preventDefault(); const q = text.trim(); if (q.length < 2) return; ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; logSearch(q); setDeep({ loading: false, error: '', analysis: null, progress: null });
    setState({ loading: true, error: '', data: null });
    try {
      const filters = { yearFrom: Number(from) || undefined, yearTo: Number(to) || undefined };
      const [years, areas] = await Promise.all([service.aggregate({ text: q, filters, group: 'publication_year', signal: c.signal }), service.aggregate({ text: q, filters, group: 'primary_topic.field.id', signal: c.signal })]);
      setState({ loading: false, error: '', data: { q, filters, total: years.total, retrievedAt: years.retrievedAt, years: years.groups.filter((g) => /^\d{4}$/.test(g.key)).map((g) => ({ year: Number(g.key), n: g.count })).sort((a, b) => a.year - b.year), areas: areas.groups.slice(0, 8).map((g) => ({ label: g.label, n: g.count })) } });
    } catch (er) { if (er.code !== 'cancelled') setState({ loading: false, error: userMessage(er), data: null }); }
  };
  const d = state.data;
  const analyse = async () => {
    setDeep({ loading: true, error: '', analysis: null, progress: { loaded: 0 } });
    try { const corpus = await fetchCorpus(service, d.q, { filters: d.filters, max: 100, onProgress: (p) => setDeep((x) => ({ ...x, progress: p })) }); setDeep({ loading: false, error: '', analysis: analyzeCorpus(corpus.works, { query: d.q, total: corpus.total, retrievedAt: corpus.retrievedAt }), progress: null }); }
    catch (er) { setDeep({ loading: false, error: userMessage(er), analysis: null, progress: null }); }
  };
  const exportData = (kind) => {
    const rows = [['Year', 'Works matching'], ...d.years.map((y) => [y.year, y.n])]; const base = `trend-${d.q.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40)}`;
    if (kind === 'xlsx') downloadBytes(`${base}.xlsx`, toXlsx([{ name: 'Works per year', rows, widths: [10, 16] }, { name: 'Research areas', rows: [['Field', 'Works'], ...d.areas.map((a) => [a.label, a.n])], widths: [40, 12] }, { name: 'About', rows: [['Query', d.q], ['Matching works (OpenAlex)', d.total], ['Retrieved', d.retrievedAt]], widths: [28, 40] }]), MIME.xlsx);
    else downloadText(`${base}.json`, JSON.stringify({ query: d.q, filters: d.filters, source: 'OpenAlex', retrievedAt: d.retrievedAt, totalMatching: d.total, perYear: d.years, areas: d.areas }, null, 2), MIME.json);
  };
  return (
    <>
      <form className="toolbar" role="search" onSubmit={run}>
        <label className="searchbox"><Search size={18} aria-hidden="true" /><span className="sr-only">Research topic</span><input list="lib-topics" value={text} onChange={(e) => setText(e.target.value)} placeholder="Research topic, e.g. artificial intelligence in higher education" /></label>
        <datalist id="lib-topics">{libTopics.map((t) => <option key={t} value={t} />)}</datalist>
        <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="From year" /></label>
        <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="To year" /></label>
        <button type="submit" className="btn btn-primary" disabled={state.loading || text.trim().length < 2}>{state.loading ? <Spinner /> : null}Explore</button>
      </form>
      {state.error && <ErrorNotice onRetry={run}>{state.error} Topic statistics need OpenAlex.</ErrorNotice>}
      {!d && !state.loading && !state.error && <EmptyState image="empty-search.svg" title="Explore a topic">Enter a topic to see how many works OpenAlex lists per year, which research areas they belong to, and (optionally) which methods appear in the top results.</EmptyState>}
      {d && (
        <>
          <p className="data-note" role="status"><b>{d.total.toLocaleString()}</b> works on OpenAlex match “{d.q}”{d.filters.yearFrom || d.filters.yearTo ? ` (${d.filters.yearFrom || '…'}–${d.filters.yearTo || '…'})` : ''} · retrieved {day(d.retrievedAt)} · counts cover all matches, but search matching is by words, so some results may be loosely related and some relevant work may be missed.</p>
          <h2 className="sr-only">Topic results</h2>
          <div className="insight-grid">
            <div className="panel"><h3>Works per year</h3>{d.years.length > 1 ? <ColumnChart data={d.years.map((y) => ({ label: String(y.year), value: y.n }))} label={`Works per year matching ${d.q}`} /> : <p className="muted small">Not enough yearly data.</p>}<p className="muted small">The most recent year may be incomplete.</p></div>
            <div className="panel"><h3>Related research areas</h3><HBars rows={d.areas} label="Research areas" /><p className="muted small">OpenAlex field of each matching work.</p></div>
          </div>
          <div className="panel ext-panel"><h3>Methods in the top results</h3>
            {!deep.analysis && !deep.loading && <><p className="muted small">Fetches the 100 most relevant works and detects methods and populations in their abstracts. This is a sample, not the whole literature.</p><button type="button" className="btn btn-ghost btn-sm" onClick={analyse}>Analyse top results</button></>}
            {deep.loading && <p className="small"><Spinner /> Loading {deep.progress?.loaded || 0} works…</p>}
            {deep.error && <ErrorNotice onRetry={analyse}>{deep.error}</ErrorNotice>}
            {deep.analysis && <><p className="data-note">{deep.analysis.n} works analysed ({deep.analysis.withAbstract} with abstracts).</p><div className="insight-grid"><div><h4>Methods</h4><HBars rows={deep.analysis.methods} label="Methods" /></div><div><h4>Populations</h4><HBars rows={deep.analysis.populations} label="Populations" /></div></div></>}
          </div>
          <div className="results-actions"><button type="button" className="btn btn-ghost btn-sm" onClick={() => exportData('xlsx')}><Download size={14} />Excel</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => exportData('json')}><Download size={14} />JSON</button></div>
        </>
      )}
    </>
  );
}
