import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Copy, ArrowUpRight, Link2, Pencil, Trash2, Quote, ShieldCheck } from 'lucide-react';
import { CLUSTERS } from '../data/seed.js';
import { relatedTo, BASIS_LABEL } from '../lib/graph.js';
import { STATUSES, splitList, formatPubDate } from '../lib/papers.js';
import { CITATION_STYLES, formatCitation, shareLink } from '../lib/export.js';
import { BookmarkButton, Modal, ProvenanceBadge } from './ui.jsx';
import { authorLine, CitationCount } from './PaperCard.jsx';
import ExplorePanel from './ExplorePanel.jsx';

const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const PROVIDER = { openalex: 'OpenAlex', crossref: 'Crossref' };

export default function PaperDetail({ paper: p, papers, edges, collections, prefs, service, onClose, onOpenPaper, onUpdate, onEdit, onDelete, onReview, onStyle, onWorkspace, onAssistant, notify }) {
  const c = CLUSTERS[p.color] || CLUSTERS.sage;
  const related = useMemo(() => relatedTo(p, papers, edges), [p, papers, edges]);
  const [notes, setNotes] = useState(p.notes || ''); const [tags, setTags] = useState((p.tags || []).join(', '));
  const [style, setStyle] = useState(prefs.citationStyle || 'apa');
  useEffect(() => { setNotes(p.notes || ''); setTags((p.tags || []).join(', ')); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cite = formatCitation(p, style); const link = shareLink(p);
  const copy = async (text, ok) => { try { await navigator.clipboard.writeText(text); notify(ok); } catch { notify('Could not copy. Select the text and copy it manually.', null, 'error'); } };
  const edited = new Set(p.editedFields || []);
  const toggleCol = (id) => onUpdate((x) => ({ ...x, collectionIds: x.collectionIds.includes(id) ? x.collectionIds.filter((i) => i !== id) : [...x.collectionIds, id] }));
  const saveNotes = () => { if (notes !== (p.notes || '')) onUpdate((x) => ({ ...x, notes })); };
  const saveTags = () => { const t = [...new Set(splitList(tags))].slice(0, 30); if (t.join('|') !== (p.tags || []).join('|')) onUpdate((x) => ({ ...x, tags: t })); setTags(t.join(', ')); };
  const out = related.filter((r) => r.direction === 'out').length, inn = related.filter((r) => r.direction === 'in').length;

  return (
    <Modal onClose={onClose} label={`Paper details: ${p.title}`} wide>
      <div className="detail" style={{ '--accent': c.color }}>
        <div className="detail-head"><span className="topic-tag"><i />{p.topic}</span><ProvenanceBadge origin={p.origin} edited={edited.size > 0} /></div>
        <h2>{p.title}</h2>
        <p className="detail-authors">{authorLine(p)}</p>
        <dl className="detail-facts">
          <div><dt>Publication</dt><dd>{p.journal || 'Not specified'}</dd></div>
          <div><dt>Published</dt><dd>{formatPubDate(p.publicationDate, p.year) || 'Not specified'}</dd></div>
          <div><dt>Publisher</dt><dd>{p.publisher || 'Not specified'}</dd></div>
          <div><dt>Volume / issue / pages</dt><dd>{[p.volume && `vol. ${p.volume}`, p.issue && `no. ${p.issue}`, p.pages && `pp. ${p.pages}`].filter(Boolean).join(', ') || 'Not specified'}</dd></div>
          <div><dt>Open access</dt><dd>{p.openAccess ? (p.openAccess.isOa ? `Open${p.openAccess.status ? ` (${p.openAccess.status})` : ''}` : 'Not open access') : 'Not stated by the source'}{p.openAccess?.isOa && p.openAccess.url && <> · <a href={p.openAccess.url} target="_blank" rel="noopener noreferrer">free version</a></>}</dd></div>
          <div><dt>DOI</dt><dd className="mono">{p.doi || 'Not provided'}{p.demo && p.doi ? ' (sample, not a live DOI)' : ''}</dd></div>
          <div className="wide-fact"><dt>External citation count</dt><dd><CitationCount paper={p} /></dd></div>
        </dl>

        <section className="source-box" aria-label="Source information">
          <h4><ShieldCheck size={13} aria-hidden="true" /> Source</h4>
          {p.source ? <p className="small">Metadata from <b>{PROVIDER[p.source.provider]}</b>{p.source.id ? <> (record <span className="mono">{p.source.id}</span>)</> : null}, retrieved {when(p.source.retrievedAt)}.{edited.size > 0 && <> You edited: {[...edited].join(', ')}.</>} Citation counts are a snapshot from that date.</p>
            : p.demo ? <p className="small">Illustrative sample record. Title, authors, DOI and numbers are not real.</p> : <p className="small">Entered by you. Not verified against any academic database.</p>}
        </section>

        <section><h4>Abstract {p.origin === 'manual' && p.abstract ? <small className="from-you">written by you</small> : null}</h4><p className="abstract">{p.abstract || 'No abstract is available. Use your notes below for your own summary.'}</p></section>
        <section><h4>Keywords</h4><div className="chips">{(p.keywords || []).map((k) => <span key={k}>{k}</span>)}</div></section>

        <section className="workspace" aria-label="Your notes and organisation">
          <h4>Your workspace <small className="from-you">private to you</small></h4>
          <div className="seg" role="group" aria-label="Reading status">{STATUSES.map(([id, l]) => <button key={id} type="button" className={p.status === id ? 'on' : ''} aria-pressed={p.status === id} onClick={() => onUpdate((x) => ({ ...x, status: id }))}>{l}</button>)}</div>
          <label className="field">Tags <span className="hint">comma separated</span><input value={tags} onChange={(e) => setTags(e.target.value)} onBlur={saveTags} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} placeholder="methods, to-cite, thesis-ch2" /></label>
          {collections.length > 0 && <div><span className="field-label">Collections</span><div className="chip-filter tight">{collections.map((col) => <button type="button" key={col.id} className={p.collectionIds.includes(col.id) ? 'on' : ''} aria-pressed={p.collectionIds.includes(col.id)} onClick={() => toggleCol(col.id)}>{col.name}</button>)}</div></div>}
          <label className="field">Notes<textarea rows="4" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} placeholder="Your thoughts, quotes, questions. Saved when you click away." /></label>
        </section>

        <section>
          <h4>In your collection</h4>
          <p className="muted small">{out} paper{out === 1 ? '' : 's'} referenced here · {inn} paper{inn === 1 ? '' : 's'} referencing this one</p>
          {related.length === 0 ? <p className="muted small">No links yet. Verified links appear automatically when provider reference lists connect papers in your library.</p> : (
            <ul className="related">{related.map(({ paper: r, rel, kind, basis }) => (
              <li key={`${r.id}-${kind}-${basis}`}><button type="button" onClick={() => onOpenPaper(r)}><span className={`rel-kind ${kind}`}><Link2 size={13} /></span><span className="rel-title">{r.title}</span><em>{rel} · {BASIS_LABEL[basis]}</em><ArrowUpRight size={14} /></button></li>
            ))}</ul>
          )}
        </section>

        <section><h4>Explore connected publications</h4><ExplorePanel key={p.id} paper={p} papers={papers} service={service} onReview={onReview} /></section>

        <section>
          <h4><Quote size={12} aria-hidden="true" /> Cite this paper</h4>
          <div className="cite-row"><label className="select"><span className="sr-only">Citation style</span><select value={style} onChange={(e) => { setStyle(e.target.value); onStyle(e.target.value); }}>{Object.entries(CITATION_STYLES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(cite.text, 'Citation copied')}><Copy size={14} />Copy citation</button></div>
          <p className="citation-text">{cite.text}</p>
          {cite.missing.length > 0 && <p className="small warn-text" role="status">Missing from the record: {cite.missing.join(', ')}. Marked in the citation rather than guessed.</p>}
          <p className="muted small">Plain text; italicise journal and book titles in your editor where your style requires it.</p>
        </section>

        <div className="modal-actions">
          <span className="saver"><BookmarkButton saved={p.saved} onToggle={() => onUpdate((x) => ({ ...x, saved: !x.saved }))} label={p.title} /><span>{p.saved ? 'In your favorites' : 'Add to favorites'}</span></span>
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={() => onWorkspace(p)}>Reading workspace</button>
          {!p.demo && <button type="button" className="btn btn-ghost" onClick={() => onAssistant(p)}>Ask assistant</button>}
          <button type="button" className="btn btn-ghost" onClick={onEdit}><Pencil size={15} />Edit</button>
          <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={onDelete}><Trash2 size={15} />Delete</button>
          {link && <button type="button" className="btn btn-ghost" onClick={() => copy(link, 'Link copied')}><Copy size={15} />Copy link</button>}
          {link && <a className="btn btn-primary" href={link} target="_blank" rel="noopener noreferrer">Open source <ExternalLink size={14} /></a>}
        </div>
      </div>
    </Modal>
  );
}
