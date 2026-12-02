import React, { useEffect, useState } from 'react';
import { Trash2, Plus, Download } from 'lucide-react';
import { EXTRACTION_SECTIONS, ENTRY_TYPES, addEntry, removeEntry, setExtraction, clampProgress, extractionProgress, workspaceToMarkdown } from '../lib/workspace.js';
import { toPdf, downloadBytes, MIME } from '../lib/exporters.js';
import { notesDoc } from '../lib/reports.js';
import { downloadText } from '../lib/export.js';
import { STATUSES, authorLine } from '../lib/papers.js';

/** Text area that keeps its own draft and saves on blur, so typing never triggers a database write per keystroke. */
function Area({ value, onSave, rows = 3, label, max = 4000 }) {
  const [v, setV] = useState(value || ''); useEffect(() => setV(value || ''), [value]);
  return <label className="field">{label}<textarea rows={rows} maxLength={max} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value || '') && onSave(v)} /></label>;
}

export default function Workspace({ paper: p, onUpdate, notify }) {
  const ws = p.workspace; const [tab, setTab] = useState('extraction'); const [entry, setEntry] = useState({ type: 'highlight', text: '', page: '', comment: '' }); const [err, setErr] = useState('');
  useEffect(() => { setTab('extraction'); setErr(''); setEntry({ type: 'highlight', text: '', page: '', comment: '' }); }, [p.id]);
  const prog = extractionProgress(ws);
  const set = (fn) => onUpdate((x) => ({ ...x, workspace: fn(x.workspace) }));
  const add = (e) => { e.preventDefault(); const r = addEntry(ws, entry); if (!r.ok) return setErr(r.error); setErr(''); set(() => r.workspace); setEntry({ ...entry, text: '', comment: '' }); };
  const name = (p.title || 'paper').replace(/[^a-z0-9]+/gi, '-').slice(0, 40).toLowerCase();
  return (
    <section className="workspace-pane" aria-label={`Workspace for ${p.title}`}>
      <header><h2>{p.title}</h2><p className="muted small">{authorLine(p)} · {p.year ?? 'n.d.'}{p.doi ? ` · DOI ${p.doi}` : ''}</p>
        {!p.abstract && <p className="notice info small">No abstract is stored for this paper, so the assistant and the matrix can only use what you write here.</p>}</header>
      <div className="ws-top">
        <label className="select"><span>Status</span><select value={p.status} onChange={(e) => onUpdate((x) => ({ ...x, status: e.target.value }))}>{STATUSES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
        <label className="range"><span>Reading progress <b>{ws.progress}%</b></span><input type="range" min="0" max="100" step="5" value={ws.progress} onChange={(e) => set((w) => ({ ...w, progress: clampProgress(e.target.value) }))} aria-valuetext={`${ws.progress} percent`} /></label>
        <details className="menu"><summary className="btn btn-ghost btn-sm"><Download size={14} />Export notes</summary><div className="menu-pop">
          <button type="button" onClick={(e) => { e.currentTarget.closest('details').removeAttribute('open'); downloadText(`${name}-notes.md`, workspaceToMarkdown(p), MIME.md); }}>Markdown</button>
          <button type="button" onClick={(e) => { e.currentTarget.closest('details').removeAttribute('open'); downloadBytes(`${name}-notes.pdf`, toPdf(notesDoc(p)), MIME.pdf); }}>PDF</button>
          <button type="button" onClick={(e) => { e.currentTarget.closest('details').removeAttribute('open'); downloadText(`${name}-notes.json`, JSON.stringify({ title: p.title, doi: p.doi, status: p.status, notes: p.notes, workspace: ws }, null, 2), MIME.json); }}>JSON</button></div></details>
      </div>
      <div className="seg" role="tablist" aria-label="Workspace sections">{[['extraction', `Extraction ${prog.filled}/${prog.total}`], ['entries', `Highlights & quotes ${ws.entries.length}`], ['notes', 'Notes']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'extraction' && <div className="extraction">
        <p className="muted small">Your own structured notes. Nothing here is filled in automatically.</p>
        {EXTRACTION_SECTIONS.map((s) => <fieldset key={s.id}><legend>{s.label}</legend>{s.fields.map(([k, label]) => <Area key={`${p.id}-${k}`} label={label} value={ws.extraction[k]} onSave={(v) => set((w) => setExtraction(w, k, v))} />)}</fieldset>)}</div>}
      {tab === 'entries' && <div>
        <form onSubmit={add} className="entry-form" noValidate>
          <label className="select"><span>Type</span><select value={entry.type} onChange={(e) => setEntry({ ...entry, type: e.target.value })}>{Object.entries(ENTRY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="field grow">Text<textarea rows="2" value={entry.text} onChange={(e) => setEntry({ ...entry, text: e.target.value })} placeholder={entry.type === 'quote' ? 'Copy the exact words from the paper' : 'What matters here?'} /></label>
          <label className="field narrow">Page<input value={entry.page} onChange={(e) => setEntry({ ...entry, page: e.target.value })} placeholder="12" /></label>
          <label className="field grow">My comment <span className="hint">optional</span><input value={entry.comment} onChange={(e) => setEntry({ ...entry, comment: e.target.value })} /></label>
          <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} />Add</button>
        </form>
        {err && <p className="form-error" role="alert">{err}</p>}
        {ws.entries.length === 0 ? <p className="muted small">No entries yet. Add quotations with page numbers so you can cite them later.</p> : <ul className="entry-list">{ws.entries.map((e) => <li key={e.id}><div><span className="entry-type">{ENTRY_TYPES[e.type] || e.type}{e.page ? ` · p. ${e.page}` : ''}</span><p>{e.text}</p>{e.comment && <p className="muted small">My comment: {e.comment}</p>}</div><button type="button" className="icon-btn" aria-label={`Delete entry: ${e.text.slice(0, 30)}`} onClick={() => set((w) => removeEntry(w, e.id))}><Trash2 size={15} /></button></li>)}</ul>}</div>}
      {tab === 'notes' && <Area key={`n-${p.id}`} label="Free-form notes" rows={10} max={20000} value={p.notes} onSave={(v) => { onUpdate((x) => ({ ...x, notes: v })); notify?.('Notes saved'); }} />}
    </section>
  );
}
