import React from 'react';
import { motion } from 'framer-motion';
import { Quote, ArrowUpRight } from 'lucide-react';
import { CLUSTERS } from '../data/seed.js';
import { BookmarkButton, Highlight, ProvenanceBadge, StatusPill } from './ui.jsx';
import { authorLine } from '../lib/papers.js';

export { authorLine };
const SRC = { openalex: 'OpenAlex', crossref: 'Crossref' };
const date = (iso) => (iso ? iso.slice(0, 10) : '');

/** Citation line that always says WHERE the number came from (or that it is a sample / unavailable). */
export function CitationCount({ paper: p }) {
  if (p.citationInfo) return <span title={`Citation count from ${SRC[p.citationInfo.source] || p.citationInfo.source}, retrieved ${date(p.citationInfo.retrievedAt)}. Counts change over time.`}>{p.citations.toLocaleString()} citations <small>({SRC[p.citationInfo.source]}, {date(p.citationInfo.retrievedAt)})</small></span>;
  if (p.demo) return <span title="Illustrative number for a sample record">{p.citations.toLocaleString()} citations <small>(sample)</small></span>;
  return <span className="muted">Citation count not available</span>;
}

export default function PaperCard({ level = 3, paper: p, query = '', saved, onSave, onOpen, index = 0, compact = false, selectable = false, selected = false, onSelect }) {
  const c = CLUSTERS[p.color] || CLUSTERS.sage;
  return (
    <motion.article className={`paper-card ${compact ? 'compact' : ''} ${selected ? 'is-selected' : ''}`} style={{ '--accent': c.color }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.05, 0.3), duration: 0.35 }} whileHover={{ y: -2 }}>
      <div className="paper-card-top">
        {selectable && <label className="card-select"><input type="checkbox" checked={selected} onChange={() => onSelect(p.id)} aria-label={`Select ${p.title}`} /></label>}
        <span className="topic-tag"><i />{p.topic}</span>
        <ProvenanceBadge origin={p.origin} edited={!!p.editedFields?.length} />
        <span className="year">{p.year ?? 'n.d.'}</span>
      </div>
      {React.createElement(`h${level}`, null, <button type="button" className="title-btn" onClick={onOpen}><Highlight text={p.title} query={query} /></button>)}
      <p className="byline"><Highlight text={authorLine(p)} query={query} /></p>
      <p className="journal">{p.journal || 'Publication not specified'}</p>
      {!compact && <div className="chips">{(p.keywords || []).slice(0, 5).map((k) => <span key={k}>{k}</span>)}{(p.tags || []).map((t) => <span key={`t-${t}`} className="tag-mine">#{t}</span>)}</div>}
      <div className="paper-card-foot">
        <span className="meta"><Quote size={13} /><CitationCount paper={p} /><StatusPill status={p.status} />{p.doi && <span className="doi">DOI {p.doi}</span>}</span>
        <span className="card-actions">
          <BookmarkButton saved={saved} onToggle={onSave} label={p.title} />
          <button type="button" className="link-btn" onClick={onOpen} aria-label={`Open details: ${p.title}`}>Details <ArrowUpRight size={14} /></button>
        </span>
      </div>
    </motion.article>
  );
}
