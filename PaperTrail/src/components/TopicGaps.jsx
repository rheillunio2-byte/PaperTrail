import React, { useRef, useState } from 'react';
import { Search, Download, BookmarkPlus, BookmarkCheck, FlaskConical } from 'lucide-react';
import { ErrorNotice, Spinner, EmptyState } from './ui.jsx';
import { HBars, ColumnChart } from './charts.jsx';
import { fetchCorpus, exploreTopic } from '../lib/corpus.js';
import { gapReportDoc, gapSheets } from '../lib/reports.js';
import { toPdf, toXlsx, downloadBytes, MIME } from '../lib/exporters.js';
import { downloadText } from '../lib/export.js';
import { logSearch } from '../lib/searchlog.js';
import { userMessage } from '../lib/errors.js';

const day = (iso) => (iso ? new Date(iso).toLocaleDateString([], { dateStyle: 'medium' }) : '');

export default function TopicGaps({ service, directions, saveDirection, deleteDirection, onReview, initialTopic }) {
  const [text, setText] = useState(initialTopic || ''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [min, setMin] = useState(3);
  const [st, setSt] = useState({ phase: 'idle', progress: null, error: '', result: null }); const ctrl = useRef(null);
  const saved = new Set(directions.map((d) => d.id));
  const run = async (e) => {
    e?.preventDefault(); const q = text.trim(); if (q.length < 3) return; ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; logSearch(q);
    setSt({ phase: 'loading', progress: { loaded: 0 }, error: '', result: null });
    try {
      const filters = { yearFrom: Number(from) || undefined, yearTo: Number(to) || undefined };
      const corpus = await fetchCorpus(service, q, { filters, max: 120, signal: c.signal, onProgress: (p) => setSt((s) => ({ ...s, progress: p })) });
      if (!corpus.works.length) return setSt({ phase: 'done', progress: null, error: '', result: { q, empty: true } });
      setSt({ phase: 'done', progress: null, error: '', result: { q, corpus, min, ...exploreTopic(corpus, q, { minSupport: min }) } });
    } catch (er) { if (er.code !== 'cancelled') setSt({ phase: 'error', progress: null, error: userMessage(er), result: null }); }
  };
  const r = st.result;
  const exportAs = (kind) => {
    const base = `gaps-${r.q.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40)}`;
    if (kind === 'pdf') downloadBytes(`${base}.pdf`, toPdf(gapReportDoc({ query: r.q, analysis: r.analysis, gaps: r.gaps })), MIME.pdf);
    if (kind === 'xlsx') downloadBytes(`${base}.xlsx`, toXlsx(gapSheets(r)), MIME.xlsx);
    if (kind === 'json') downloadText(`${base}.json`, JSON.stringify({ query: r.q, retrievedAt: r.analysis.retrievedAt, provider: r.corpus.provider, analysis: r.analysis, gaps: r.gaps, caveat: 'Exploratory output from a retrieved sample. Requires further literature verification.' }, null, 2), MIME.json);
  };
  const keep = (g) => saveDirection({ id: g.id, kind: 'corpus', a: g.dims[0].label, b: g.dims[1].label, question: g.questions[0] || g.title, explanation: g.why, paperTitles: g.supporting.flatMap((s) => s.works.map((w) => w.title)), savedAt: new Date().toISOString(), method: `Co-occurrence analysis of ${r.analysis.n} works retrieved for “${r.q}” on ${day(r.analysis.retrievedAt)}` });

  return (
    <>
      <aside className="notice" role="note"><FlaskConical size={18} aria-hidden="true" /><p><b>Possible opportunities, not proven gaps.</b> PaperTrail retrieves a sample of works on your topic and looks for combinations (topic, method, population, place) that are each common but rarely appear together. Not finding something here does not mean it has not been studied.</p></aside>
      <form className="toolbar" role="search" onSubmit={run}>
        <label className="searchbox"><Search size={18} aria-hidden="true" /><span className="sr-only">Research topic or question</span><input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. artificial intelligence in higher education" /></label>
        <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="From year" /></label>
        <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="To year" /></label>
        <label className="select"><span>Min. works per item</span><select value={min} onChange={(e) => setMin(Number(e.target.value))}>{[2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
        <button type="submit" className="btn btn-primary" disabled={st.phase === 'loading' || text.trim().length < 3}>{st.phase === 'loading' ? <Spinner /> : null}Analyse literature</button>
      </form>
      {st.phase === 'loading' && <p className="small" role="status"><Spinner /> Retrieving works… {st.progress?.loaded || 0}{st.progress?.total ? ` of up to ${Math.min(st.progress.total, 120)}` : ''}</p>}
      {st.phase === 'error' && <ErrorNotice onRetry={run}>{st.error}</ErrorNotice>}
      {st.phase === 'idle' && <EmptyState image="empty-search.svg" title="Ask a research question">Enter a topic. PaperTrail retrieves real publication records, summarises the landscape and suggests combinations worth verifying, each tied to supporting papers.</EmptyState>}
      {r?.empty && <p className="muted">No works were found for “{r.q}”. Try broader wording.</p>}
      {r && !r.empty && (
        <>
          <p className="data-note" role="status"><b>{r.analysis.n}</b> works analysed{r.analysis.total ? ` of ${r.analysis.total.toLocaleString()} matching` : ''} from {r.corpus.provider === 'openalex' ? 'OpenAlex' : 'Crossref'} · retrieved {day(r.analysis.retrievedAt)} · {r.analysis.withAbstract} with abstracts</p>
          {r.corpus.warnings.length > 0 && <p className="notice warn small" role="status">{r.corpus.warnings.join(' · ')}</p>}
          <div className="results-actions"><button type="button" className="btn btn-ghost btn-sm" onClick={() => exportAs('pdf')}><Download size={14} />PDF report</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => exportAs('xlsx')}><Download size={14} />Excel</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => exportAs('json')}><Download size={14} />JSON</button></div>
          <section className="block" aria-labelledby="land-h"><header className="block-head"><div><p className="eyebrow">What the sample shows</p><h2 id="land-h">Landscape</h2></div></header>
            <div className="insight-grid">
              <div className="panel"><h3>Frequently appearing topics</h3><HBars rows={r.analysis.topics.slice(0, 10)} label="Topics" /></div>
              <div className="panel"><h3>Common methodologies</h3><HBars rows={r.analysis.methods} label="Methods" /></div>
              <div className="panel"><h3>Populations studied</h3><HBars rows={r.analysis.populations} label="Populations" /></div>
              <div className="panel"><h3>Geographic coverage</h3><HBars rows={r.analysis.places.slice(0, 10)} label="Places" /></div>
            </div>
            <div className="panel ext-panel"><h3>Research over time (in this sample)</h3><ColumnChart data={r.analysis.years.map((y) => ({ label: String(y.year), value: y.n }))} label="Works per year in the analysed sample" unit="works" /></div>
            {r.analysis.limitations.length > 0 && <div className="panel ext-panel"><h3>Limitations stated by researchers</h3><ul className="limit-list">{r.analysis.limitations.map((l, i) => <li key={i}>“{l.sentence}” <span className="muted small">— {l.title} ({l.year ?? 'n.d.'})</span></li>)}</ul><p className="muted small">Sentences taken from abstracts that mention limitations or future work.</p></div>}
          </section>
          <section className="block" aria-labelledby="opp-h"><header className="block-head"><div><p className="eyebrow">Requires verification</p><h2 id="opp-h">Possible research opportunities</h2></div></header>
            {r.gaps.length === 0 ? <p className="muted">No combinations met the thresholds in this sample. Try a broader topic, a lower minimum, or a wider year range.</p> : (
              <div className="gap-list">{r.gaps.map((g, i) => (
                <article className="gap-card" key={g.id}>
                  <div className="gap-index"><span>{String(i + 1).padStart(2, '0')}</span><em className="signal">Possible research opportunity</em></div>
                  <div className="gap-main">
                    <p className="gap-between">{g.dims[0].label} <i aria-hidden="true">×</i> {g.dims[1].label}</p>
                    <h3>{g.questions[0] || g.title}</h3>
                    <p>{g.labels.map((l) => <span className="label-chip" key={l}>{l}</span>)}</p>
                    <p><b>Why it may be worth investigating.</b> {g.why}</p>
                    <p className="evidence"><b>{g.dims[0].support}</b> works for “{g.dims[0].label}” · <b>{g.dims[1].support}</b> for “{g.dims[1].label}” · <b>{g.coOccurrence}</b> with both · publication years {g.yearRange ? `${g.yearRange[0]}–${g.yearRange[1]}` : 'n/a'}</p>
                    {g.supporting.map((s) => <div className="support-block" key={s.side}><span className="support-head">Supporting works: {s.side}</span><ul>{s.works.map((w) => <li key={w.title}><b>{w.title}</b> <span className="muted small">({w.year ?? 'n.d.'}{w.doi ? `, doi:${w.doi}` : ''})</span>{w.evidence && <blockquote>“{w.evidence}”<cite> — abstract</cite></blockquote>}</li>)}</ul></div>)}
                    {g.questions.length > 1 && <div className="support-block"><span className="support-head">Other possible research questions (templates)</span><ul>{g.questions.slice(1).map((q) => <li key={q}>{q}</li>)}</ul></div>}
                    <p className="caveat small"><b>Limitations of this analysis.</b> {g.limitations.join(' ')}</p>
                  </div>
                  <button type="button" className={`btn ${saved.has(g.id) ? 'btn-soft' : 'btn-ghost'}`} aria-pressed={saved.has(g.id)} onClick={() => (saved.has(g.id) ? deleteDirection(g.id) : keep(g))}>{saved.has(g.id) ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}{saved.has(g.id) ? 'Saved' : 'Save direction'}</button>
                </article>))}</div>)}
          </section>
          <section className="block" aria-labelledby="src-h"><header className="block-head"><div><p className="eyebrow">Source records</p><h2 id="src-h">Works analysed</h2></div></header>
            <ul className="explore-list">{r.corpus.works.slice(0, 15).map((w) => <li key={w.source.id || w.title}><div><b>{w.title}</b><span className="muted small">{(w.authors || []).slice(0, 3).join(', ')} · {w.year ?? 'n.d.'}</span></div><button type="button" className="btn btn-ghost btn-sm" onClick={() => onReview(w)}>Review &amp; add</button></li>)}</ul>
            {r.corpus.works.length > 15 && <p className="muted small">Showing 15 of {r.corpus.works.length} analysed works. The full list is in the exports.</p>}</section>
        </>
      )}
    </>
  );
}
