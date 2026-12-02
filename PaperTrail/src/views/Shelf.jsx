import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Star } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';
import Workspace from '../components/Workspace.jsx';
import { authorLine } from '../lib/papers.js';

const TABS = [['reading', 'Reading', (p) => p.status === 'reading'], ['favorites', 'Favorites', (p) => p.saved], ['to-read', 'To read', (p) => p.status === 'to-read'], ['important', 'Important', (p) => p.status === 'important'], ['completed', 'Completed', (p) => p.status === 'completed'], ['archived', 'Archived', (p) => p.status === 'archived'], ['all', 'All', (p) => p.status !== 'archived']];

export default function Shelf({ papers, toggleSave, open, updatePaper, notify, go, focusId }) {
  const counts = useMemo(() => Object.fromEntries(TABS.map(([id, , f]) => [id, papers.filter(f).length])), [papers]);
  const [tab, setTab] = useState(() => (counts.reading ? 'reading' : counts.favorites ? 'favorites' : 'all')); const [sel, setSel] = useState(focusId || null);
  const list = papers.filter(TABS.find(([id]) => id === tab)[2]); const current = papers.find((p) => p.id === sel) || null;
  useEffect(() => { if (focusId) setSel(focusId); }, [focusId]);
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Focused reading</p><h1>Reading workspace</h1><p className="lede">Track what you are reading, extract the key details and keep your own highlights with page references.</p></header>
      {papers.length === 0 ? <EmptyState image="empty-shelf.svg" title="Nothing to read yet" action={<button type="button" className="btn btn-primary" onClick={() => go('library')}>Open the library</button>}>Add papers to your library, then set a reading status to see them here.</EmptyState> : (
        <>
          <div className="chip-filter" role="group" aria-label="Reading list">{TABS.map(([id, l]) => <button type="button" key={id} className={tab === id ? 'on' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{l} ({counts[id]})</button>)}</div>
          <div className="reading-layout">
            <ul className="reading-list" aria-label="Papers">
              {list.length === 0 && <li className="muted small">Nothing in this list.</li>}
              {list.map((p) => (
                <li key={p.id} className={sel === p.id ? 'is-active' : ''}>
                  <button type="button" className="reading-item" onClick={() => setSel(p.id)} aria-current={sel === p.id}><b>{p.title}</b><small>{authorLine(p)} · {p.year ?? 'n.d.'}</small>
                    <span className="mini-progress" aria-hidden="true"><i style={{ width: `${p.workspace.progress}%` }} /></span></button>
                  <span className="row-actions"><button type="button" className={`icon-btn ${p.saved ? 'is-signed' : ''}`} aria-pressed={p.saved} aria-label={p.saved ? `Remove favorite: ${p.title}` : `Favorite: ${p.title}`} onClick={() => toggleSave(p.id)}><Star size={15} /></button>
                    <button type="button" className="icon-btn" aria-label={`Open details: ${p.title}`} onClick={() => open(p)}><ArrowUpRight size={15} /></button></span>
                </li>
              ))}
            </ul>
            <div className="reading-pane">{current ? <Workspace paper={current} onUpdate={(fn) => updatePaper(current.id, fn)} notify={notify} /> : <p className="muted">Select a paper to open its workspace.</p>}</div>
          </div>
        </>
      )}
    </div>
  );
}
