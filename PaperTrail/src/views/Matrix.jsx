import React, { useMemo, useState } from 'react';
import { Plus, Trash2, ChevronLeft, ChevronRight, Download, X, Columns3 } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';
import * as M from '../lib/matrix.js';
import { toXlsx, toPdf, downloadBytes, MIME } from '../lib/exporters.js';
import { matrixDoc, matrixSheets } from '../lib/reports.js';
import { downloadText } from '../lib/export.js';
import { authorLine } from '../lib/papers.js';

const ORIGIN_NOTE = { auto: 'Auto-detected from the abstract by keyword matching. Not verified. Edit to confirm.', extraction: 'From your reading workspace', edited: 'Edited by you' };

function Cell({ value, origin, onSave, label }) {
  const [v, setV] = useState(value); const [focus, setFocus] = useState(false);
  React.useEffect(() => { if (!focus) setV(value); }, [value, focus]);
  return <div className={`mx-cell o-${origin}`}><textarea aria-label={label} rows={3} value={v} onFocus={() => setFocus(true)} onChange={(e) => setV(e.target.value)} onBlur={() => { setFocus(false); if (v !== value) onSave(v); }} />{origin !== 'empty' && origin !== 'edited' && <small title={ORIGIN_NOTE[origin]}>{origin === 'auto' ? 'auto-detected' : 'from workspace'}</small>}</div>;
}
function HeaderEdit({ col, i, n, onRename, onMove, onRemove }) {
  const [v, setV] = useState(col.label);
  return <div className="mx-head"><input aria-label={`Column name: ${col.label}`} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() && v !== col.label ? onRename(v) : setV(col.label)} />
    <span><button type="button" className="icon-btn" disabled={i === 0} aria-label={`Move ${col.label} left`} onClick={() => onMove(-1)}><ChevronLeft size={14} /></button><button type="button" className="icon-btn" disabled={i === n - 1} aria-label={`Move ${col.label} right`} onClick={() => onMove(1)}><ChevronRight size={14} /></button><button type="button" className="icon-btn" aria-label={`Remove column ${col.label}`} onClick={onRemove}><X size={14} /></button></span></div>;
}

export default function Matrix({ papers, matrices, saveMatrix, deleteMatrix, open, notify, go, confirm }) {
  const [activeId, setActiveId] = useState(matrices[0]?.id || null); const [name, setName] = useState(''); const [newCol, setNewCol] = useState(''); const [colErr, setColErr] = useState('');
  const [f, setF] = useState({ yearFrom: '', yearTo: '', method: '' }); const [pick, setPick] = useState(new Set()); const [compare, setCompare] = useState(false); const [adding, setAdding] = useState(new Set());
  const m = matrices.find((x) => x.id === activeId) || matrices[0] || null;
  const byId = useMemo(() => new Map(papers.map((p) => [p.id, p])), [papers]);
  const rows = useMemo(() => (m ? M.filterRows(m, papers, { yearFrom: Number(f.yearFrom) || null, yearTo: Number(f.yearTo) || null, method: f.method }) : []), [m, papers, f]);
  const update = (fn) => saveMatrix(fn(m));
  const create = (e) => { e.preventDefault(); e.currentTarget.closest('details')?.removeAttribute('open'); const nm = M.newMatrix(name || 'Untitled matrix', [...adding]); saveMatrix(nm).then((ok) => { if (ok) { setActiveId(nm.id); setName(''); setAdding(new Set()); } }); };
  const cmp = m && compare && pick.size >= 2 ? M.compareTable(m, papers, [...pick]) : null;
  const exportAs = (kind, e) => {
    e?.currentTarget?.closest('details')?.removeAttribute('open'); const tbl = M.toTable(m, papers, rows); const base = m.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    if (kind === 'csv') downloadText(`${base}.csv`, [tbl.headers, ...tbl.rows].map((r) => r.map((c) => { let s = String(c ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n', MIME.csv);
    if (kind === 'xlsx') downloadBytes(`${base}.xlsx`, toXlsx(matrixSheets(m, papers, rows)), MIME.xlsx);
    if (kind === 'pdf') downloadBytes(`${base}.pdf`, toPdf(matrixDoc(m, papers, rows)), MIME.pdf);
    if (kind === 'json') downloadText(`${base}.json`, JSON.stringify({ matrix: m, table: tbl }, null, 2), MIME.json);
    notify(`Exported ${rows.length} row${rows.length === 1 ? '' : 's'}`);
  };
  const addable = m ? papers.filter((p) => !m.rows.some((r) => r.paperId === p.id)) : [];

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Synthesis</p><h1>Literature review matrix</h1><p className="lede">Compare publications side by side. Cells fill from your reading workspace, or from abstract keyword matching (always marked “auto-detected”). Everything is editable.</p></header>
      {papers.length === 0 ? <EmptyState image="empty-search.svg" title="Add papers first" action={<button type="button" className="btn btn-primary" onClick={() => go('discover')}>Discover papers</button>}>A matrix is built from publications in your library.</EmptyState> : (
        <>
          <div className="toolbar mx-toolbar">
            {matrices.length > 0 && <label className="select"><span>Matrix</span><select value={m?.id || ''} onChange={(e) => { setActiveId(e.target.value); setPick(new Set()); setCompare(false); }}>{matrices.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
            <details className="menu"><summary className="btn btn-ghost"><Plus size={15} />New matrix</summary>
              <form className="menu-pop wide" onSubmit={create}><label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chapter 2 sources" /></label>
                <div className="cite-list">{papers.map((p) => <label className="check" key={p.id}><input type="checkbox" checked={adding.has(p.id)} onChange={() => setAdding((s) => { const n = new Set(s); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })} /><span>{p.title}</span></label>)}</div>
                <button type="submit" className="btn btn-primary btn-sm">Create with {adding.size} paper{adding.size === 1 ? '' : 's'}</button></form></details>
            {m && <><details className="menu"><summary className="btn btn-ghost"><Download size={15} />Export</summary><div className="menu-pop">{[['csv', 'CSV'], ['xlsx', 'Excel (.xlsx)'], ['pdf', 'PDF'], ['json', 'JSON']].map(([k, l]) => <button type="button" key={k} onClick={(e) => exportAs(k, e)}>{l}</button>)}</div></details>
              <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={() => confirm({ title: `Delete “${m.name}”?`, body: 'The matrix and your edits in it are removed. Your papers are not affected.', run: () => deleteMatrix(m.id).then(() => setActiveId(null)) })}><Trash2 size={15} />Delete</button></>}
          </div>
          {!m ? <EmptyState image="empty-search.svg" title="No matrix yet">Create one with “New matrix” and choose the publications to compare.</EmptyState> : (
            <>
              <div className="graph-filters" role="group" aria-label="Matrix filters">
                <label className="select"><span>From</span><input className="yr" inputMode="numeric" value={f.yearFrom} onChange={(e) => setF({ ...f, yearFrom: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="year" aria-label="From year" /></label>
                <label className="select"><span>To</span><input className="yr" inputMode="numeric" value={f.yearTo} onChange={(e) => setF({ ...f, yearTo: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="year" aria-label="To year" /></label>
                <label className="select"><span>Methodology contains</span><input value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} placeholder="e.g. survey" aria-label="Methodology contains" /></label>
                <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const r = M.addColumn(m, newCol); if (!r.ok) return setColErr(r.error); setColErr(''); setNewCol(''); saveMatrix(r.matrix); }}><label className="select"><Columns3 size={14} aria-hidden="true" /><span className="sr-only">New column name</span><input value={newCol} onChange={(e) => { setNewCol(e.target.value); setColErr(''); }} placeholder="Add a column" /></label><button type="submit" className="btn btn-ghost btn-sm">Add</button></form>
                {addable.length > 0 && <label className="select"><span>Add paper</span><select value="" onChange={(e) => e.target.value && saveMatrix(M.addPapers(m, [e.target.value]))}><option value="">Choose…</option>{addable.map((p) => <option key={p.id} value={p.id}>{p.title.slice(0, 60)}</option>)}</select></label>}
              </div>
              {colErr && <p className="form-error" role="alert">{colErr}</p>}
              <div className="results-line"><span>{rows.length} of {m.rows.length} papers shown</span><span className="results-actions"><label className="check inline"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /><span>Compare selected side by side ({pick.size})</span></label></span></div>
              {cmp ? (
                <div className="matrix-scroll"><table className="matrix compare"><thead><tr><th scope="col">Attribute</th>{cmp.papers.map((t) => <th scope="col" key={t}>{t}</th>)}</tr></thead><tbody>{cmp.attrs.map((a) => <tr key={a.label}><th scope="row">{a.label}</th>{a.cells.map((c, i) => <td key={i} className={`o-${c.origin}`}>{c.value || <span className="muted">—</span>}{c.origin === 'auto' && c.value && <small className="auto-tag">auto-detected</small>}</td>)}</tr>)}</tbody></table></div>
              ) : rows.length === 0 ? <p className="muted">No papers match these filters.</p> : (
                <div className="matrix-scroll" tabIndex={0} role="region" aria-label="Literature review matrix (scrolls horizontally)">
                  <table className="matrix"><thead><tr>
                    {compare && <th scope="col" className="sel-col"><span className="sr-only">Select</span></th>}
                    <th scope="col" className="sticky-col">Publication</th><th scope="col">Year</th><th scope="col">Authors</th>
                    {m.columns.map((c, i) => <th scope="col" key={c.id}><HeaderEdit col={c} i={i} n={m.columns.length} onRename={(v) => saveMatrix(M.renameColumn(m, c.id, v))} onMove={(d) => saveMatrix(M.moveColumn(m, c.id, d))} onRemove={() => confirm({ title: `Remove column “${c.label}”?`, body: 'Values you typed in this column are deleted from this matrix.', confirmLabel: 'Remove', run: () => saveMatrix(M.removeColumn(m, c.id)) })} /></th>)}
                    <th scope="col">My observations</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
                    <tbody>{rows.map((r) => { const p = byId.get(r.paperId); if (!p) return null; return (
                      <tr key={r.paperId}>
                        {compare && <td className="sel-col"><input type="checkbox" aria-label={`Select ${p.title}`} checked={pick.has(r.paperId)} onChange={() => setPick((s) => { const n = new Set(s); n.has(r.paperId) ? n.delete(r.paperId) : n.add(r.paperId); return n; })} /></td>}
                        <th scope="row" className="sticky-col"><button type="button" className="title-btn" onClick={() => open(p)}>{p.title}</button></th><td>{p.year ?? '—'}</td><td className="small">{authorLine(p)}</td>
                        {m.columns.map((c) => { const { value, origin } = M.cellValue(r, c, p); return <td key={c.id}><Cell value={value} origin={origin} label={`${c.label} for ${p.title}`} onSave={(v) => saveMatrix(M.setCell(m, r.paperId, c.id, v))} /></td>; })}
                        <td><Cell value={r.observation} origin={r.observation ? 'edited' : 'empty'} label={`Observations for ${p.title}`} onSave={(v) => saveMatrix(M.setObservation(m, r.paperId, v))} /></td>
                        <td><button type="button" className="icon-btn" aria-label={`Remove ${p.title} from matrix`} onClick={() => saveMatrix(M.removePaper(m, r.paperId))}><X size={15} /></button></td>
                      </tr>); })}</tbody></table>
                </div>
              )}
              {compare && pick.size < 2 && <p className="muted small">Select two or more rows to compare them side by side.</p>}
              <p className="muted small caption">Cells marked “auto-detected” come from keyword matching in abstracts (methods, populations, stated limitations). They can be wrong or incomplete. Edit a cell to replace it with your own reading.</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
