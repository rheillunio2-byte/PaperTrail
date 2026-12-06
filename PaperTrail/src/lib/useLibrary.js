// Library state + actions. Updates are optimistic; if persistence fails the change is rolled back and the error shown.
import { useCallback, useEffect, useRef, useState } from 'react';
import { userMessage } from './errors.js';
import { newId, findConflict, identityChanged } from './papers.js';

const emptyDb = { papers: [], collections: [], directions: [], matrices: [], activity: [], prefs: { theme: 'system', citationStyle: 'apa' } };

export function useLibrary(repo, notify) {
  const [db, setDb] = useState(emptyDb);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const ref = useRef(db); ref.current = db;
  const repoRef = useRef(repo); repoRef.current = repo;

  const load = useCallback(async () => {
    setStatus('loading'); setError(null);
    try { const d = await repoRef.current.load(); setDb({ ...emptyDb, ...d }); setStatus('ready'); (d.notices || []).forEach((n) => notify(n, null, 'error')); }
    catch (e) { setError(userMessage(e)); setStatus('error'); }
  }, [notify]);
  useEffect(() => { setDb(emptyDb); load(); }, [repo, load]);

  /** Apply `next` immediately, run `work`, and restore the previous state if it throws. Returns true on success. */
  const commit = useCallback(async (next, work, failMsg) => {
    const prev = ref.current; const nd = typeof next === 'function' ? next(prev) : next; setDb(nd); ref.current = nd;
    try { await work(repoRef.current); return true; }
    catch (e) { setDb(prev); ref.current = prev; notify(`${failMsg ? `${failMsg} ` : ''}${userMessage(e)}`, null, 'error'); return false; }
  }, [notify]);

  const log = useCallback((text) => {
    const a = { id: newId(), text, at: Date.now() };
    setDb((d) => ({ ...d, activity: [a, ...d.activity].slice(0, 30) })); repoRef.current.addActivity(a).catch(() => { /* activity is best-effort */ });
  }, []);

  const A = {
    reload: load,
    addPaper: (p) => { const c = findConflict(p, ref.current.papers); if (c) { notify(`Already in your library: “${c.paper.title}” (${c.reason}).`, null, 'error'); return Promise.resolve(false); } return A.addPaperUnchecked(p); },
    addPaperUnchecked: (p) => commit((d) => ({ ...d, papers: [p, ...d.papers] }), (r) => r.savePaper(p), 'Could not add the paper.').then((ok) => { if (ok) log(`Added “${p.title}”`); return ok; }),
    addMany: (all) => {
      const seen = []; const list = all.filter((p) => { if (findConflict(p, [...ref.current.papers, ...seen])) return false; seen.push(p); return true; });
      if (all.length - list.length) notify(`${all.length - list.length} paper${all.length - list.length === 1 ? ' was' : 's were'} skipped because ${all.length - list.length === 1 ? 'it is' : 'they are'} already in your library.`);
      if (!list.length) return Promise.resolve(false);
      return commit((d) => ({ ...d, papers: [...list, ...d.papers] }), (r) => r.savePapers(list), 'Could not import.').then((ok) => { if (ok) log(`Imported ${list.length} paper${list.length === 1 ? '' : 's'}`); return ok; });
    },
    updatePaper: (id, fn, failMsg = 'Could not save your changes.') => {
      const cur = ref.current.papers.find((p) => p.id === id); if (!cur) return Promise.resolve(false); const nextP = { ...fn(cur), updatedAt: new Date().toISOString() };
      if (identityChanged(cur, nextP)) { const c = findConflict(nextP, ref.current.papers); if (c) { notify(`Not saved: “${c.paper.title}” already has ${c.reason === 'same DOI' ? 'that DOI' : 'that record'}.`, null, 'error'); return Promise.resolve(false); } }
      return commit((d) => ({ ...d, papers: d.papers.map((p) => (p.id === id ? nextP : p)) }), (r) => r.savePaper(nextP), failMsg);
    },
    deletePapers: async (ids) => {
      const removed = ref.current.papers.filter((p) => ids.includes(p.id)); if (!removed.length) return false;
      const ok = await commit((d) => ({ ...d, papers: d.papers.filter((p) => !ids.includes(p.id)).map((p) => ({ ...p, cites: (p.cites || []).filter((c) => !ids.includes(c)) })) }), (r) => r.deletePapers(ids), 'Could not delete.');
      if (ok) { log(removed.length === 1 ? `Deleted “${removed[0].title}”` : `Deleted ${removed.length} papers`); notify(removed.length === 1 ? 'Paper deleted' : `${removed.length} papers deleted`, { label: 'Undo', run: () => commit((d) => ({ ...d, papers: [...removed, ...d.papers] }), (r) => r.savePapers(removed), 'Could not undo.') }); }
      return ok;
    },
    bulkUpdate: (ids, fn, failMsg) => {
      const list = ref.current.papers.filter((p) => ids.includes(p.id)).map((p) => ({ ...fn(p), updatedAt: new Date().toISOString() })); const m = new Map(list.map((p) => [p.id, p]));
      return commit((d) => ({ ...d, papers: d.papers.map((p) => m.get(p.id) || p) }), (r) => r.savePapers(list), failMsg || 'Could not save your changes.');
    },
    saveCollection: (c) => commit((d) => ({ ...d, collections: d.collections.some((x) => x.id === c.id) ? d.collections.map((x) => (x.id === c.id ? c : x)) : [...d.collections, c] }), (r) => r.saveCollection(c), 'Could not save the collection.'),
    deleteCollection: (id) => commit((d) => ({ ...d, collections: d.collections.filter((c) => c.id !== id), papers: d.papers.map((p) => ({ ...p, collectionIds: (p.collectionIds || []).filter((c) => c !== id) })) }), (r) => r.deleteCollection(id), 'Could not delete the collection.'),
    saveDirection: (g) => commit((d) => ({ ...d, directions: [g, ...d.directions.filter((x) => x.id !== g.id)] }), (r) => r.saveDirection(g), 'Could not save this direction.'),
    deleteDirection: (id) => commit((d) => ({ ...d, directions: d.directions.filter((x) => x.id !== id) }), (r) => r.deleteDirection(id), 'Could not remove this direction.'),
    saveMatrix: (m) => commit((d) => ({ ...d, matrices: d.matrices.some((x) => x.id === m.id) ? d.matrices.map((x) => (x.id === m.id ? m : x)) : [...d.matrices, m] }), (r) => r.saveMatrix(m), 'Could not save the matrix.'),
    deleteMatrix: (id) => commit((d) => ({ ...d, matrices: d.matrices.filter((m) => m.id !== id) }), (r) => r.deleteMatrix(id), 'Could not delete the matrix.'),
    /** Add the result of libio.mergeImport: collections first (papers may reference them), then papers, then matrices. */
    importMerged: async ({ papers, collections, matrices, directions = [] }) => {
      const prev = ref.current; const nd = { ...prev, papers: [...papers, ...prev.papers], collections: [...prev.collections, ...collections], matrices: [...prev.matrices, ...matrices], directions: [...directions, ...prev.directions] }; setDb(nd); ref.current = nd;
      try { for (const c of collections) await repoRef.current.saveCollection(c); if (papers.length) await repoRef.current.savePapers(papers); for (const m of matrices) await repoRef.current.saveMatrix(m); for (const d of directions) await repoRef.current.saveDirection(d); return true; }
      catch (e) { setDb(prev); ref.current = prev; notify(`Could not import. ${userMessage(e)}`, null, 'error'); return false; }
    },
    savePrefs: (p) => commit((d) => ({ ...d, prefs: { ...d.prefs, ...p } }), (r) => r.savePrefs({ ...ref.current.prefs, ...p }), 'Could not save preferences.'),
    removeDemo: () => commit((d) => ({ ...d, papers: d.papers.filter((p) => !p.demo), collections: d.collections.filter((c) => !c.demo) }), (r) => r.removeDemo(), 'Could not remove sample papers.'),
    log,
  };
  return { ...db, status, error, ...A };
}
