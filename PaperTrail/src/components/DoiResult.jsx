import React, { useState } from 'react';
import { Copy, Download, ExternalLink, Check } from 'lucide-react';
import { ErrorNotice, Spinner, ProvenanceBadge } from './ui.jsx';
import { CITATION_STYLES, formatCitation } from '../lib/export.js';
import { createPaperFromMetadata, authorLine, findDuplicates, formatPubDate } from '../lib/papers.js';
import { doiUrl } from '../lib/doi.js';
import { userMessage } from '../lib/errors.js';

const SRC = { openalex: 'OpenAlex', crossref: 'Crossref' };
const when = (iso) => (iso ? new Date(iso).toLocaleDateString([], { dateStyle: 'medium' }) : '');

/** Full DOI intelligence card: metadata, abstract, citations in four styles, related works, save to library. */
export default function DoiResult({ meta, papers, service, onReview, onOpen, notify }) {
  const paper = createPaperFromMetadata(meta, { id: 'preview' }); const have = findDuplicates(paper, papers).find((d) => d.strength >= 3)?.paper;
  const [rel, setRel] = useState({ loading: false, error: '', data: null });
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); notify('Citation copied'); } catch { notify('Could not copy. Select the text and copy it manually.', null, 'error'); } };
  const loadRelated = async () => { setRel({ loading: true, error: '', data: null }); try { setRel({ loading: false, error: '', data: await service.related(meta) }); } catch (e) { setRel({ loading: false, error: userMessage(e), data: null }); } };
  const link = doiUrl(meta.doi) || meta.url;
  return (
    <article className="doi-card">
      <div className="paper-card-top"><ProvenanceBadge origin={meta.source.provider} /><span className="muted small">retrieved {when(meta.source.retrievedAt)} from {SRC[meta.source.provider]}</span></div>
      <h2>{meta.title}</h2><p className="byline">{authorLine(meta)}</p>
      {meta.authorDetails?.some((a) => a.affiliations.length) && <details className="small"><summary>Author affiliations</summary><ul>{meta.authorDetails.filter((a) => a.affiliations.length).map((a) => <li key={a.name}><b>{a.name}</b>: {a.affiliations.join('; ')}</li>)}</ul></details>}
      <dl className="detail-facts">
        <div><dt>Journal</dt><dd>{meta.journal || 'Not provided'}</dd></div><div><dt>Published</dt><dd>{formatPubDate(meta.publicationDate, meta.year) || 'Not provided'}</dd></div><div><dt>Publisher</dt><dd>{meta.publisher || 'Not provided'}</dd></div>
        <div><dt>Volume / issue / pages</dt><dd>{[meta.biblio?.volume && `vol. ${meta.biblio.volume}`, meta.biblio?.issue && `no. ${meta.biblio.issue}`, meta.biblio?.pages && `pp. ${meta.biblio.pages}`].filter(Boolean).join(', ') || 'Not provided'}</dd></div>
        <div><dt>DOI</dt><dd className="mono">{meta.doi || 'Not provided'}</dd></div><div><dt>Type / field</dt><dd>{[meta.type, meta.field].filter(Boolean).join(' · ') || 'Not provided'}</dd></div>
        <div><dt>Open access</dt><dd>{meta.openAccess ? (meta.openAccess.isOa ? `Open${meta.openAccess.status ? ` (${meta.openAccess.status})` : ''}` : 'Not open access') : `Not stated by ${SRC[meta.source.provider]}`}{meta.openAccess?.isOa && meta.openAccess.url && <> · <a href={meta.openAccess.url} target="_blank" rel="noopener noreferrer">free version</a></>}</dd></div>
        <div><dt>Citation count</dt><dd>{meta.citations ? `${meta.citations.count.toLocaleString()} (${SRC[meta.citations.source]}, ${when(meta.citations.retrievedAt)}). Counts are never complete or perfectly current.` : 'Not provided'}</dd></div>
      </dl>
      <section><h4>Abstract</h4><p className="abstract">{meta.abstract || 'No abstract is available from this provider.'}</p></section>
      <section><h4>Cite this work</h4>
        <ul className="cite-list-box">{Object.entries(CITATION_STYLES).map(([k, [label]]) => { const c = formatCitation(paper, k); return (
          <li key={k}><div><span className="cite-style">{label}</span><p className="citation-text">{c.text}</p>{c.missing.length > 0 && <p className="small warn-text">Missing in the record: {c.missing.join(', ')} (marked, not guessed).</p>}</div><button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(c.text)}><Copy size={14} />Copy</button></li>); })}</ul></section>
      <section><h4>Related publications</h4>
        {!rel.data && !rel.loading && <button type="button" className="btn btn-ghost btn-sm" onClick={loadRelated} disabled={!meta.relatedIds?.length}>{meta.relatedIds?.length ? 'Show related publications' : 'No related-works list from this provider'}</button>}
        {rel.loading && <p className="small"><Spinner /> Loading…</p>}{rel.error && <ErrorNotice onRetry={loadRelated}>{rel.error}</ErrorNotice>}
        {rel.data && <><p className="muted small">{rel.data.note}</p><ul className="explore-list">{rel.data.results.map((m) => <li key={m.source.id}><div><b>{m.title}</b><span className="muted small">{authorLine(m)} · {m.year ?? 'n.d.'}</span></div><button type="button" className="btn btn-ghost btn-sm" onClick={() => onReview(m)}>Review &amp; add</button></li>)}</ul></>}</section>
      <div className="modal-actions">{link && <a className="btn btn-ghost" href={link} target="_blank" rel="noopener noreferrer">Original source <ExternalLink size={14} /></a>}<span className="spacer" />
        {have ? <><span className="in-lib"><Check size={14} />In your library</span><button type="button" className="btn btn-ghost" onClick={() => onOpen(have)}>Open</button></> : <button type="button" className="btn btn-primary" onClick={() => onReview(meta)}><Download size={15} />Review &amp; save to library</button>}</div>
    </article>
  );
}
