import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowUpRight, Trash2 } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';
import { authorLine, STATUSES } from '../lib/papers.js';

export default function Shelf({ papers, setStatus, unsave, clear, open, go }) {
  const [filter, setFilter] = useState('all');
  const shelf = papers.filter((p) => p.saved);
  const count = (s) => shelf.filter((p) => p.status === s).length;
  const list = shelf.filter((p) => filter === 'all' || p.status === filter);
  const done = shelf.length ? Math.round((count('completed') / shelf.length) * 100) : 0;
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Focused reading</p><h1>Reading shelf</h1><p className="lede">Bookmarked papers and where you are with each one.</p></header>
      {shelf.length ? (
        <>
          <div className="progress-card" role="group" aria-label="Reading progress">
            <div className="progress-bar" role="img" aria-label={`${done}% of shelf completed`}><i style={{ width: `${done}%` }} /></div>
            <p className="small muted">{count('completed')} of {shelf.length} completed · {count('reading')} reading · {count('to-read')} to read · {count('none')} without a status</p>
          </div>
          <div className="chip-filter" role="group" aria-label="Filter by reading status"><button type="button" className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({shelf.length})</button>{STATUSES.map(([id, l]) => <button type="button" key={id} className={filter === id ? 'on' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{l} ({count(id)})</button>)}</div>
          <div className="results-line"><span>{list.length} shown</span><button type="button" className="link-btn" onClick={clear}><Trash2 size={14} />Clear shelf</button></div>
          <ul className="shelf-list">
            <AnimatePresence initial={false}>
              {list.map((p) => (
                <motion.li key={p.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
                  <div className="shelf-year">{p.year ?? 'n.d.'}</div>
                  <div className="shelf-main"><button type="button" className="title-btn" onClick={() => open(p)}>{p.title}</button><p>{authorLine(p)} · {p.journal || 'Publication not specified'}</p></div>
                  <label className="select compact"><span className="sr-only">Reading status for {p.title}</span><select value={p.status} onChange={(e) => setStatus(p.id, e.target.value)}>{STATUSES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
                  <span className="row-actions"><button type="button" className="link-btn" onClick={() => open(p)} aria-label={`Open ${p.title}`}>Open <ArrowUpRight size={14} /></button>
                    <button type="button" className="icon-btn" onClick={() => unsave(p.id)} aria-label={`Remove from shelf: ${p.title}`}><X size={17} /></button></span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      ) : <EmptyState image="empty-shelf.svg" title="Your shelf is clear" action={<button type="button" className="btn btn-primary" onClick={() => go('library')}>Browse the library</button>}>Bookmark papers from the library and they will wait for you here.</EmptyState>}
    </div>
  );
}
