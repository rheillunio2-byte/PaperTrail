import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleHelp, BookmarkPlus, BookmarkCheck, FlaskConical, Search } from 'lucide-react';
import { analyseGaps, themeCounts, GAP_METHOD, GAP_LIMITATIONS } from '../lib/gaps.js';
import TopicGaps from '../components/TopicGaps.jsx';

function CollectionGaps({ papers, edges, directions, saveDirection, deleteDirection, open, onSearchLiterature }) {
  const [theme, setTheme] = useState('all'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [min, setMin] = useState(2);
  const themes = useMemo(() => themeCounts(papers, min), [papers, min]);
  const gaps = useMemo(() => analyseGaps(papers, edges, { minSupport: min, theme: theme === 'all' ? null : theme, yearFrom: from ? Number(from) : null, yearTo: to ? Number(to) : null }), [papers, edges, theme, from, to, min]);
  const savedIds = new Set(directions.map((d) => d.id));
  const save = (g) => saveDirection({ id: g.id, a: g.a, b: g.b, question: g.question, explanation: g.explanation, paperIds: [...g.papersA, ...g.papersB].map((p) => p.id), paperTitles: [...g.papersA, ...g.papersB].map((p) => p.title), savedAt: new Date().toISOString(), method: 'Co-occurrence analysis of this collection' });
  return (
    <>
      <aside className="notice" role="note"><FlaskConical size={18} aria-hidden="true" /><p><b>Underexplored in this collection, not proven gaps.</b> A missing combination may simply mean you have not collected those papers yet. Every item below needs a literature search before it is treated as a research gap.</p></aside>
      <div className="graph-filters" role="group" aria-label="Gap filters">
        <label className="select"><span>Theme</span><select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="all">All themes</option>{themes.map((t) => <option key={t.label} value={t.label}>{t.label} ({t.n})</option>)}</select></label>
        <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="Papers from year" /></label>
        <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="year" aria-label="Papers to year" /></label>
        <label className="select"><span>Min. papers per theme</span><select value={min} onChange={(e) => setMin(Number(e.target.value))}>{[2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
      <p className="results-line"><span>{gaps.length} potential direction{gaps.length === 1 ? '' : 's'} from {papers.length} papers</span></p>
      <h2 className="sr-only">Potential research directions in your collection</h2>
      <div className="gap-list">
        {gaps.map((g, i) => {
          const saved = savedIds.has(g.id);
          return (
            <motion.article key={g.id} className="gap-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.06, 0.4) }}>
              <div className="gap-index"><span>{String(i + 1).padStart(2, '0')}</span><em className="signal">Potential research direction</em></div>
              <div className="gap-main">
                <p className="gap-between">{g.a} <i aria-hidden="true">×</i> {g.b}</p>
                <h3>{g.question}</h3>
                <p><span className="label-chip">Underexplored area in this collection</span> {g.explanation}</p>
                <p className="evidence"><b>{g.supportA}</b> papers on “{g.a}” · <b>{g.supportB}</b> on “{g.b}” · <b>{g.crossLinks}</b> citation link{g.crossLinks === 1 ? '' : 's'} between the groups{g.sampleOnly ? ' · based only on sample records' : ''}</p>
                <div className="support"><span>Papers on “{g.a}”</span>{g.papersA.map((p) => <button type="button" key={p.id} onClick={() => open(p)}>{p.title}</button>)}</div>
                <div className="support"><span>Papers on “{g.b}”</span>{g.papersB.map((p) => <button type="button" key={p.id} onClick={() => open(p)}>{p.title}</button>)}</div>
                <p className="caveat small"><b>Evidence requiring further literature review.</b> This is generated from a fixed template over your keywords and topics.</p>
                <button type="button" className="link-btn" onClick={() => onSearchLiterature(g.searchQuery)}><Search size={14} />Search the literature for “{g.a} {g.b}”</button>
              </div>
              <button type="button" className={`btn ${saved ? 'btn-soft' : 'btn-ghost'}`} aria-pressed={saved} onClick={() => (saved ? deleteDirection(g.id) : save(g))}>{saved ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}{saved ? 'Saved' : 'Save direction'}</button>
            </motion.article>
          );
        })}
        {!gaps.length && <p className="muted">{papers.length < 4 ? 'Add more papers with topics or keywords. A theme needs at least the minimum number of papers before it can be compared.' : 'No uncovered combinations with these filters. Try lowering the minimum papers per theme or widening the years.'}</p>}
      </div>
      {directions.length > 0 && (
        <section className="block"><header className="block-head"><div><p className="eyebrow">Your shortlist</p><h2>Saved directions</h2></div></header>
          <ul className="saved-dirs">{directions.map((d) => <li key={d.id}><div><b>{d.question}</b><span className="muted small">{d.a} × {d.b} · saved {new Date(d.savedAt).toLocaleDateString()}</span>{d.paperTitles?.length > 0 && <span className="muted small">Based on: {[...new Set(d.paperTitles)].slice(0, 4).join('; ')}</span>}</div><button type="button" className="link-btn" onClick={() => deleteDirection(d.id)}>Remove</button></li>)}</ul></section>
      )}
      <section className="method-box" aria-labelledby="method-h">
        <h2 id="method-h"><CircleHelp size={16} aria-hidden="true" /> Method and limitations</h2>
        <div className="two-col"><div><h3>How this is calculated</h3><ol>{GAP_METHOD.map((m) => <li key={m}>{m}</li>)}</ol></div><div><h3>What it cannot tell you</h3><ul className="dots">{GAP_LIMITATIONS.map((m) => <li key={m}>{m}</li>)}</ul></div></div>
      </section>
    </>
  );
}

export default function Gaps(props) {
  const [tab, setTab] = useState(props.seedTopic ? 'topic' : 'topic');
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Research frontier</p><h1>Questions worth asking</h1><p className="lede">Explore what a research topic's literature covers, and where combinations look thin. Starting points for verification, not conclusions about the field.</p></header>
      <div className="seg" role="tablist" aria-label="Gap explorer modes">{[['topic', 'Explore a topic'], ['collection', 'My collection']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'topic' ? <TopicGaps service={props.service} directions={props.directions} saveDirection={props.saveDirection} deleteDirection={props.deleteDirection} onReview={props.onReview} initialTopic={props.seedTopic} /> : <CollectionGaps {...props} />}
    </div>
  );
}
