import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, ArrowUpRight, Clock3, Trash2, Hash, Table2, Telescope, BookOpenCheck } from 'lucide-react';
import { ColumnChart } from '../components/charts.jsx';
import { Img } from '../components/ui.jsx';
import PaperCard from '../components/PaperCard.jsx';
import CitationMap from '../components/CitationMap.jsx';
import { authorLine } from '../lib/papers.js';
import { computeInsights } from '../lib/insights.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const IMGS = ['collection-learning.svg', 'collection-cognition.svg', 'collection-wellbeing.svg'];

function Bars({ rows, label, valueKey = 'n', nameKey }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  return <ul className="bars" aria-label={label}>{rows.map((r) => <li key={r[nameKey]}><span className="bar-name" title={String(r[nameKey])}>{r[nameKey]}</span><span className="bar-track" aria-hidden="true"><i style={{ width: `${(r[valueKey] / max) * 100}%` }} /></span><b>{r[valueKey]}</b></li>)}</ul>;
}

export default function Overview({ papers, collections, edges, recent, activity, searches = [], toggleSave, open, go, searchFor, openCollection, onDiscover, onAddDoi, onExploreTopic, onRemoveDemo, status }) {
  const [q, setQ] = useState('');
  const byId = new Map(papers.map((p) => [p.id, p]));
  const recentPapers = recent.map((id) => byId.get(id)).filter(Boolean).slice(0, 3);
  const continueList = recentPapers.length ? recentPapers : papers.slice(0, 3);
  const savedPapers = papers.filter((p) => p.saved);
  const ins = useMemo(() => computeInsights(papers), [papers]);
  const empty = papers.length === 0;
  const days = useMemo(() => { const out = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); const key = d.toISOString().slice(0, 10); out.push({ label: key.slice(5), value: activity.filter((a) => new Date(a.at).toISOString().slice(0, 10) === key).length }); } return out; }, [activity]);
  const readingNow = papers.filter((p) => p.status === 'reading');
  return (
    <div className="page overview">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="rule" />{greeting()}</p>
          <h1>Follow the trail<br />between <em>ideas.</em></h1>
          <p className="lede">Find real papers, build a library, see how they cite one another, and notice the questions your reading has not quite asked yet.</p>
          <form className="hero-search" role="search" onSubmit={(e) => { e.preventDefault(); searchFor(q); }}>
            <Search size={18} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your library" aria-label="Search your library" />
            <button type="submit" className="btn btn-primary btn-sm">Search</button>
          </form>
          <div className="quick-actions" role="group" aria-label="Quick actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={onDiscover}><Search size={14} />Search publications</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onAddDoi}><Hash size={14} />Add by DOI</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('matrix')}><Table2 size={14} />Literature matrix</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('gaps')}><Telescope size={14} />Explore gaps</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('shelf')}><BookOpenCheck size={14} />{readingNow.length ? `Continue reading (${readingNow.length})` : 'Reading workspace'}</button>
          </div>
          {ins.sampleCount > 0 && <p className="sample-banner small">Your library includes <b>{ins.sampleCount} illustrative sample papers</b> (not real publications). <button type="button" className="link-btn" onClick={onRemoveDemo}><Trash2 size={13} />Remove samples</button></p>}
        </div>
        <Img src="hero-research-desk.svg" alt="Illustration of stacked papers with a trail of connected nodes" ratio="5 / 4" className="hero-art" />
      </section>

      {status === 'ready' && !empty && (
        <section className="block" aria-labelledby="insights-h">
          <header className="block-head"><div><p className="eyebrow">Your library</p><h2 id="insights-h">Research at a glance</h2></div></header>
          <div className="stat-row">
            {[['Papers', ins.total], ['Currently reading', ins.byStatus.reading], ['Completed', ins.byStatus.completed], ['Favorites', ins.saved], ['Collections', collections.length]].map(([l, n]) => <div className="stat" key={l}><b>{n}</b><span>{l}</span></div>)}
          </div>
          <div className="insight-grid">
            <div className="panel"><h3>Papers by publication year</h3>{ins.years.length ? <Bars rows={ins.years.slice(-8)} label="Papers by year" nameKey="year" /> : <p className="muted small">No publication years recorded yet.</p>}</div>
            <div className="panel"><h3>Most frequent topics</h3>{ins.topTopics.length ? <Bars rows={ins.topTopics} label="Top topics" nameKey="topic" /> : <p className="muted small">No topics yet.</p>}</div>
            <div className="panel"><h3>Most represented authors</h3>{ins.topAuthors.length ? <Bars rows={ins.topAuthors} label="Top authors" nameKey="author" /> : <p className="muted small">No authors recorded yet.</p>}</div>
            <div className="panel"><h3>Collection growth</h3>{ins.growth.length > 1 ? <Bars rows={ins.growth.slice(-6)} label="Total papers by month added" valueKey="total" nameKey="month" /> : <p className="muted small">Growth appears once papers have been added in more than one month.</p>}</div>
          </div>
          <div className="panel ext-panel"><h3>External citation counts</h3>
            {ins.externalCitations.papersWithCounts ? <p className="small">{ins.externalCitations.papersWithCounts} paper{ins.externalCitations.papersWithCounts === 1 ? '' : 's'} carry a provider count ({ins.externalCitations.sources.join(', ')}): {ins.externalCitations.total.toLocaleString()} in total, highest {ins.externalCitations.max.toLocaleString()}. {ins.externalCitations.note}</p> : <p className="muted small">No imported papers have provider citation counts yet.</p>}
            <p className="muted small">These numbers come from OpenAlex or Crossref on the date each paper was imported. They are separate from the library statistics above, which are computed from your own collection only.</p></div>
        </section>
      )}

      {!empty && readingNow.length > 0 && <section className="block"><header className="block-head"><div><p className="eyebrow">In progress</p><h2>Currently reading</h2></div><button type="button" className="link-btn" onClick={() => go('shelf')}>Open workspace <ArrowUpRight size={14} /></button></header>
        <ul className="mini-list wide">{readingNow.slice(0, 4).map((p) => <li key={p.id}><button type="button" onClick={() => open(p)}><span>{p.title}</span><small>{authorLine(p)} · {p.workspace.progress}% read</small><span className="mini-progress" aria-hidden="true"><i style={{ width: `${p.workspace.progress}%` }} /></span></button></li>)}</ul></section>}
      {!empty && <section className="block">
        <header className="block-head"><div><p className="eyebrow">Recently viewed</p><h2>Pick up where you left off</h2></div><button type="button" className="link-btn" onClick={() => go('library')}>All papers <ArrowUpRight size={14} /></button></header>
        {recentPapers.length ? <div className="card-grid three">{recentPapers.map((p, i) => <PaperCard key={p.id} paper={p} compact saved={p.saved} onSave={() => toggleSave(p.id)} onOpen={() => open(p)} index={i} />)}</div> : <p className="muted small">Papers you open will appear here.</p>}
        {ins.recentlyAdded.length > 0 && <><h3 className="sub-h">Recently added</h3><ul className="mini-list wide">{ins.recentlyAdded.slice(0, 4).map((p) => <li key={p.id}><button type="button" onClick={() => open(p)}><span>{p.title}</span><small>{authorLine(p)} · added {p.addedAt.slice(0, 10)}</small></button></li>)}</ul></>}
      </section>}
      {!empty && <section className="block"><div className="insight-grid">
        <div className="panel"><h3>Research activity, last 14 days</h3><ColumnChart data={days} label="Library changes per day" unit="changes" height={140} />{days.every((d) => d.value === 0) && <p className="muted small">No changes recorded in this period.</p>}</div>
        <div className="panel"><h3>Frequently explored topics</h3>{searches.length ? <div className="chip-filter tight">{searches.map((s) => <button type="button" key={s.q} onClick={() => onExploreTopic(s.q)} title={`Searched ${s.n} time${s.n === 1 ? '' : 's'}`}>{s.q}{s.n > 1 ? ` · ${s.n}` : ''}</button>)}</div> : <p className="muted small">Topics you search for will appear here. This list is kept in this browser only.</p>}
          {ins.topTopics.length > 0 && <><h4>Topics in your library</h4><div className="chip-filter tight">{ins.topTopics.slice(0, 5).map((t) => <button type="button" key={t.topic} onClick={() => searchFor(t.topic)}>{t.topic} · {t.n}</button>)}</div></>}</div>
      </div></section>}

      {collections.length > 0 && <section className="block">
        <header className="block-head"><div><p className="eyebrow">Your collections</p><h2>Ways into the literature</h2></div></header>
        <div className="collection-grid">
          {collections.slice(0, 6).map((c, i) => { const n = papers.filter((p) => p.collectionIds.includes(c.id)).length; return (
            <motion.button type="button" key={c.id} className="collection-card" onClick={() => openCollection(c.id)} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
              <Img src={IMGS[i % IMGS.length]} alt="" ratio="16 / 9" />
              <span className="collection-body"><b>{c.name}</b>{c.note && <span>{c.note}</span>}<small>{n} paper{n === 1 ? '' : 's'}</small></span>
            </motion.button>); })}
        </div>
      </section>}

      {!empty && <section className="block split">
        <div>
          <header className="block-head"><div><p className="eyebrow">Citation network</p><h2>Your literature at a glance</h2></div><button type="button" className="link-btn" onClick={() => go('connections')}>Open the map <ArrowUpRight size={14} /></button></header>
          <div className="preview-frame"><CitationMap papers={papers} edges={edges} selectedId={null} onSelect={() => go('connections')} preview /></div>
          <p className="muted small caption">Arrows point from the citing paper to the cited one. Solid lines are citations; dotted lines only share keywords.</p>
        </div>
        <div className="side-stack">
          <div>
            <header className="block-head"><div><p className="eyebrow">Reading shelf</p><h2>Saved papers</h2></div></header>
            {savedPapers.length ? <ul className="mini-list">{savedPapers.slice(0, 4).map((p) => <li key={p.id}><button type="button" onClick={() => open(p)}><span>{p.title}</span><small>{authorLine(p)} · {p.year ?? 'n.d.'}</small></button></li>)}</ul> : <p className="muted small">Nothing saved yet. Use the bookmark on any paper.</p>}
            {savedPapers.length > 0 && <button type="button" className="link-btn" onClick={() => go('shelf')}>Open shelf <ArrowUpRight size={14} /></button>}
          </div>
          <div>
            <header className="block-head"><div><p className="eyebrow">Recent activity</p><h2>Latest changes</h2></div></header>
            {activity.length ? <ul className="activity">{activity.slice(0, 5).map((a) => <li key={a.id}><Clock3 size={13} aria-hidden="true" /><span>{a.text}</span><time>{ago(a.at)}</time></li>)}</ul> : <p className="muted small">Adding, deleting and importing papers will appear here.</p>}
          </div>
        </div>
      </section>}
      {empty && <section className="block"><div className="panel start-panel"><h3>Start your library</h3><p className="muted">Your library is empty. Search real publications, look up a DOI, import BibTeX or add a paper by hand.</p><button type="button" className="btn btn-primary" onClick={onDiscover}><Search size={15} />Discover papers</button></div></section>}
    </div>
  );
}
