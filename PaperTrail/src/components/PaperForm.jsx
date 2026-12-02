import React, { useRef, useState } from 'react';
import { Plus, Save, Search, FileUp } from 'lucide-react';
import { Modal, Spinner, ErrorNotice } from './ui.jsx';
import { validatePaperInput, createManualPaper, findDuplicates } from '../lib/papers.js';
import { parseBibtex } from '../lib/export.js';
import { userMessage } from '../lib/errors.js';

const toForm = (p) => (p ? { title: p.title, authors: (p.authors || []).join('; '), year: p.year ?? '', journal: p.journal, volume: p.volume || '', issue: p.issue || '', pages: p.pages || '', publisher: p.publisher || '', doi: p.doi || '', topic: p.topic === 'Uncategorised' ? '' : p.topic, keywords: (p.keywords || []).join(', '), tags: (p.tags || []).join(', '), url: p.url || '', abstract: p.abstract || '' } : { title: '', authors: '', year: '', journal: '', volume: '', issue: '', pages: '', publisher: '', doi: '', topic: '', keywords: '', tags: '', url: '', abstract: '' });

export default function PaperForm({ initialTab = 'manual', papers, paper, service, onClose, onSave, onReviewImport, onImportMany, onOpenExisting }) {
  const editing = !!paper;
  const [tab, setTab] = useState(initialTab);
  const [f, setF] = useState(() => toForm(paper));
  const [cites, setCites] = useState(paper?.cites || []);
  const [errs, setErrs] = useState({}); const [dupes, setDupes] = useState(null); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: undefined }); setDupes(null); };

  const submit = async (e) => {
    e.preventDefault();
    const v = validatePaperInput(f); setErrs(v.errors); if (!v.ok) { document.querySelector('.add-form [aria-invalid="true"]')?.focus(); return; }
    if (!editing && !dupes) {
      const found = findDuplicates({ ...createManualPaper(v.value), id: 'candidate' }, papers);
      if (found.length) { setDupes(found); return; }
    }
    setBusy(true); const ok = await onSave(v.value, cites); setBusy(false); if (ok !== false) onClose();
  };
  const err = (k) => errs[k] && <span className="field-err" id={`err-${k}`}>{errs[k]}</span>;
  const inv = (k) => ({ 'aria-invalid': !!errs[k], 'aria-describedby': errs[k] ? `err-${k}` : undefined });

  return (
    <Modal onClose={onClose} label={editing ? 'Edit paper' : 'Add a research paper'}>
      <div className="eyebrow">{editing ? 'Update the record' : 'Expand your collection'}</div>
      <h2>{editing ? 'Edit paper' : 'Add a paper'}</h2>
      {!editing && <div className="seg" role="tablist" aria-label="How to add">{[['manual', 'Enter by hand'], ['doi', 'Look up DOI'], ['bibtex', 'Import BibTeX']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>}
      {tab === 'manual' && (
        <form onSubmit={submit} className="add-form" noValidate>
          <p className="muted small">{editing && paper.origin !== 'manual' && paper.origin !== 'demo' ? `Imported from ${paper.origin === 'openalex' ? 'OpenAlex' : 'Crossref'}. Fields you change are marked as edited; the original source stays recorded.` : 'Entered by hand. PaperTrail does not verify manual entries, so check details against the source.'}</p>
          <label className="field">Title<input value={f.title} onChange={set('title')} placeholder="Full paper title" required {...inv('title')} />{err('title')}</label>
          <label className="field">Authors <span className="hint">separate with commas or semicolons</span><input value={f.authors} onChange={set('authors')} placeholder="Ada Lovelace; Alan Turing" /></label>
          <div className="field-row"><label className="field">Journal or source<input value={f.journal} onChange={set('journal')} /></label><label className="field narrow">Year<input inputMode="numeric" value={f.year} onChange={set('year')} {...inv('year')} />{err('year')}</label></div>
          <div className="field-row"><label className="field narrow">Volume<input value={f.volume} onChange={set('volume')} /></label><label className="field narrow">Issue<input value={f.issue} onChange={set('issue')} /></label><label className="field narrow">Pages<input value={f.pages} onChange={set('pages')} placeholder="45–60" /></label></div>
          <div className="field-row"><label className="field">DOI<input value={f.doi} onChange={set('doi')} placeholder="10.xxxx/xxxxx" {...inv('doi')} />{err('doi')}</label><label className="field">Topic<input value={f.topic} onChange={set('topic')} placeholder="e.g. Student wellbeing" /></label></div>
          <div className="field-row"><label className="field">Keywords <span className="hint">comma separated</span><input value={f.keywords} onChange={set('keywords')} /></label><label className="field">Your tags <span className="hint">comma separated</span><input value={f.tags} onChange={set('tags')} /></label></div>
          <label className="field">Link <span className="hint">optional</span><input type="url" value={f.url} onChange={set('url')} placeholder="https://" {...inv('url')} />{err('url')}</label>
          <label className="field">Abstract<textarea rows="3" value={f.abstract} onChange={set('abstract')} /></label>
          {papers.filter((p) => p.id !== paper?.id).length > 0 && <fieldset className="field cite-picker"><legend>This paper cites… <span className="hint">your own claim, shown as “entered by you” on the map, not verified</span></legend>
            <div className="cite-list">{papers.filter((p) => p.id !== paper?.id).map((p) => <label key={p.id} className="check"><input type="checkbox" checked={cites.includes(p.id)} onChange={() => setCites(cites.includes(p.id) ? cites.filter((x) => x !== p.id) : [...cites, p.id])} /><span>{p.title}</span></label>)}</div></fieldset>}
          {dupes && <div className="notice warn" role="alert"><div><b>This may already be in your library.</b><ul>{dupes.slice(0, 3).map((d) => <li key={d.paper.id}>{d.reason}: <button type="button" className="link-btn" onClick={() => { onOpenExisting(d.paper); onClose(); }}>{d.paper.title}</button></li>)}</ul></div></div>}
          <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{editing ? <Save size={15} /> : <Plus size={15} />}{editing ? 'Save changes' : dupes ? 'Add anyway' : 'Add to library'}</button></div>
        </form>
      )}
      {tab === 'doi' && <DoiLookup service={service} onResult={(meta) => { onReviewImport(meta); onClose(); }} />}
      {tab === 'bibtex' && <BibtexImport papers={papers} onImport={async (entries) => { const ok = await onImportMany(entries); if (ok !== false) onClose(); }} />}
    </Modal>
  );
}

function DoiLookup({ service, onResult }) {
  const [doi, setDoi] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await service.lookupDoi(doi); onResult(r.paper); } catch (er) { setError(userMessage(er)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={go} className="add-form" noValidate>
      <p className="muted small">Looks the DOI up in OpenAlex, falling back to Crossref. You review the record before it is added. Nothing is saved until you confirm.</p>
      <label className="field">DOI<input value={doi} onChange={(e) => setDoi(e.target.value)} placeholder="10.1000/xyz123 or https://doi.org/…" autoFocus /></label>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="modal-actions"><span className="spacer" /><button type="submit" className="btn btn-primary" disabled={busy || !doi.trim()}>{busy ? <Spinner /> : <Search size={15} />}Look up</button></div>
    </form>
  );
}

function BibtexImport({ papers, onImport }) {
  const [text, setText] = useState(''); const [parsed, setParsed] = useState(null); const file = useRef(null);
  const parse = (t) => { setText(t); setParsed(t.trim() ? parseBibtex(t) : null); };
  const rows = (parsed?.entries || []).map((e) => ({ e, dup: findDuplicates({ ...createManualPaper(validatePaperInput({ ...e, authors: e.authors.join('; ') }).value), id: 'c' }, papers)[0] }));
  const fresh = rows.filter((r) => !r.dup);
  return (
    <div className="add-form">
      <p className="muted small">Paste BibTeX or choose a .bib file. Imported entries are marked “Your entry” because BibTeX is not verified metadata. Duplicates are skipped.</p>
      <input ref={file} type="file" accept=".bib,.txt,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) parse(await f.text()); e.target.value = ''; }} />
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}><FileUp size={15} />Choose .bib file</button>
      <label className="field">BibTeX<textarea rows="6" value={text} onChange={(e) => parse(e.target.value)} placeholder="@article{key, title={…}, author={…}, year={…}}" /></label>
      {parsed && <p className="small" role="status">{parsed.entries.length} entr{parsed.entries.length === 1 ? 'y' : 'ies'} found · {fresh.length} new · {rows.length - fresh.length} duplicate{rows.length - fresh.length === 1 ? '' : 's'} skipped{parsed.skipped ? ` · ${parsed.skipped} unreadable skipped` : ''}</p>}
      <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-primary" disabled={!fresh.length} onClick={() => onImport(fresh.map((r) => r.e))}>Import {fresh.length || ''}</button></div>
    </div>
  );
}
