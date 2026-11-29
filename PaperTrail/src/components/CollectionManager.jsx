import React, { useState } from 'react';
import { Plus, Trash2, Check } from 'lucide-react';
import { Modal } from './ui.jsx';
import { newId } from '../lib/papers.js';

export default function CollectionManager({ collections, papers, onSave, onDelete, onClose }) {
  const [name, setName] = useState(''); const [editing, setEditing] = useState(null); const [err, setErr] = useState('');
  const count = (id) => papers.filter((p) => (p.collectionIds || []).includes(id)).length;
  const clean = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 120);
  const add = async (e) => {
    e.preventDefault(); const n = clean(name);
    if (!n) return setErr('Give the collection a name.');
    if (collections.some((c) => c.name.toLowerCase() === n.toLowerCase())) return setErr('You already have a collection with that name.');
    setErr(''); if (await onSave({ id: newId(), name: n, note: '' })) setName('');
  };
  const rename = async (c) => { const n = clean(editing.name); if (!n) return setErr('A collection needs a name.'); if (collections.some((x) => x.id !== c.id && x.name.toLowerCase() === n.toLowerCase())) return setErr('Another collection already has that name.'); setErr(''); if (await onSave({ ...c, name: n })) setEditing(null); };
  return (
    <Modal onClose={onClose} label="Manage collections">
      <div className="eyebrow">Organise</div><h2>Collections</h2>
      <p className="muted small">Group papers however you work: a thesis chapter, a reading list, a project. A paper can belong to several collections.</p>
      <form onSubmit={add} className="inline-form"><label className="field grow"><span className="sr-only">New collection name</span><input value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder="New collection name" aria-invalid={!!err} /></label><button type="submit" className="btn btn-primary btn-sm"><Plus size={15} />Create</button></form>
      {err && <p className="form-error" role="alert">{err}</p>}
      {collections.length === 0 ? <p className="muted small">No collections yet.</p> : (
        <ul className="col-list">{collections.map((c) => (
          <li key={c.id}>
            {editing?.id === c.id ? <form className="inline-form grow" onSubmit={(e) => { e.preventDefault(); rename(c); }}><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} aria-label="Collection name" autoFocus /><button className="icon-btn" type="submit" aria-label="Save name"><Check size={17} /></button></form>
              : <button type="button" className="title-btn grow" onClick={() => setEditing({ id: c.id, name: c.name })} title="Click to rename">{c.name}<small>{count(c.id)} paper{count(c.id) === 1 ? '' : 's'}{c.demo ? ' · sample' : ''}</small></button>}
            <button type="button" className="icon-btn" aria-label={`Delete collection ${c.name}`} onClick={() => onDelete(c)}><Trash2 size={16} /></button>
          </li>))}</ul>)}
      <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
