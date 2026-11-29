import React, { useMemo, useState } from 'react';
import { Download, AlertTriangle } from 'lucide-react';
import { Modal, ProvenanceBadge } from './ui.jsx';
import { createPaperFromMetadata, findDuplicates, authorLine } from '../lib/papers.js';

const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const SRC = { openalex: 'OpenAlex', crossref: 'Crossref' };

/** Review step: shows exactly what will be stored, where it came from and any duplicates, before anything is saved. */
export default function ImportReview({ meta, papers, collections, onClose, onConfirm, onOpenExisting }) {
  const candidate = useMemo(() => createPaperFromMetadata(meta, { id: 'candidate' }), [meta]);
  const dupes = useMemo(() => findDuplicates(candidate, papers), [candidate, papers]);
  const hard = dupes.find((d) => d.strength >= 3);
  const [force, setForce] = useState(false); const [cols, setCols] = useState([]); const [busy, setBusy] = useState(false);
  const blocked = !!hard || (dupes.length > 0 && !force);
  const Row = ({ k, children }) => <div><dt>{k}</dt><dd>{children || <span className="muted">Not provided by {SRC[meta.source.provider]}</span>}</dd></div>;
  return (
    <Modal onClose={onClose} label="Review before importing" wide>
      <div className="eyebrow">Review before importing</div>
      <h2>{meta.title}</h2>
      <p className="byline-line"><ProvenanceBadge origin={meta.source.provider} /> <span className="muted small">Retrieved {when(meta.source.retrievedAt)} from {SRC[meta.source.provider]}. Nothing has been added yet.</span></p>
      <dl className="review-facts">
        <Row k="Authors">{authorLine(meta) !== 'Unknown authors' && authorLine(meta)}</Row>
        <Row k="Year">{meta.year}</Row><Row k="Journal">{meta.journal}</Row><Row k="Publisher">{meta.publisher}</Row>
        <Row k="DOI">{meta.doi && <span className="mono">{meta.doi}</span>}</Row>
        <Row k="Citation count">{meta.citations && `${meta.citations.count.toLocaleString()} (${SRC[meta.citations.source]}, ${when(meta.citations.retrievedAt)})`}</Row>
        <Row k="Keywords">{meta.keywords?.length ? meta.keywords.join(', ') : ''}</Row>
        <Row k="Reference list">{meta.references.openalexIds.length || meta.references.dois.length ? `${meta.references.openalexIds.length || meta.references.dois.length} references available to build verified citation links` : ''}</Row>
      </dl>
      <section><h4>Abstract</h4><p className="abstract">{meta.abstract || <span className="muted">No abstract available from this provider. Nothing was filled in.</span>}</p></section>
      {dupes.length > 0 && <div className="notice warn" role="alert"><AlertTriangle size={18} aria-hidden="true" /><div><b>{hard ? 'Already in your library.' : 'Possible duplicate.'}</b>
        <ul>{dupes.slice(0, 3).map((d) => <li key={d.paper.id}>{d.reason}: <button type="button" className="link-btn" onClick={() => { onOpenExisting(d.paper); onClose(); }}>{d.paper.title}</button></li>)}</ul>
        {!hard && <label className="check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /><span>Add it anyway</span></label>}</div></div>}
      {collections.length > 0 && <fieldset className="field cite-picker"><legend>Add to collections <span className="hint">optional</span></legend><div className="chip-filter">{collections.map((c) => <button type="button" key={c.id} className={cols.includes(c.id) ? 'on' : ''} aria-pressed={cols.includes(c.id)} onClick={() => setCols(cols.includes(c.id) ? cols.filter((x) => x !== c.id) : [...cols, c.id])}>{c.name}</button>)}</div></fieldset>}
      <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={blocked || busy} onClick={async () => { setBusy(true); const ok = await onConfirm(meta, cols); setBusy(false); if (ok !== false) onClose(); }}><Download size={15} />Add to library</button></div>
    </Modal>
  );
}
