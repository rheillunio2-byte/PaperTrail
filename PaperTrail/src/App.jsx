import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { buildEdges } from './lib/graph.js';
import { useHashRoute, useReducedMotion } from './lib/store.js';
import { readConfig, createLocalRepo, createCloudRepo } from './lib/repo/index.js';
import { createAuth } from './lib/auth.js';
import { createMetadataService } from './lib/metadata/service.js';
import { useLibrary } from './lib/useLibrary.js';
import { prepareForCloud } from './lib/migrate.js';
import { createManualPaper, createPaperFromMetadata, validatePaperInput, applyEdit, defaultFilters } from './lib/papers.js';
import Nav, { ROUTES } from './components/Nav.jsx';
import { Logo, Splash, Toasts, SkeletonCards, ConfirmDialog, ErrorNotice } from './components/ui.jsx';
import PaperDetail from './components/PaperDetail.jsx';
import PaperForm from './components/PaperForm.jsx';
import ImportReview from './components/ImportReview.jsx';
import CollectionManager from './components/CollectionManager.jsx';
import AccountModal, { ResetPasswordModal } from './components/AccountModal.jsx';
import { mergeImport } from './lib/libio.js';
import { readSearches, topSearches } from './lib/searchlog.js';
import Overview from './views/Overview.jsx';
import Library from './views/Library.jsx';
import Shelf from './views/Shelf.jsx';

const Connections = lazy(() => import('./views/Connections.jsx'));
const Gaps = lazy(() => import('./views/Gaps.jsx'));
const Discover = lazy(() => import('./views/Discover.jsx'));
const Matrix = lazy(() => import('./views/Matrix.jsx'));
const Analytics = lazy(() => import('./views/Analytics.jsx'));
const Assistant = lazy(() => import('./views/Assistant.jsx'));
const readRecent = () => { try { return JSON.parse(localStorage.getItem('pt.recent')) || []; } catch { return []; } };

export default function App() {
  const reduced = useReducedMotion();
  const [route, go] = useHashRoute(ROUTES.map((r) => r.id), 'overview');
  const cfg = useMemo(() => readConfig(), []);
  const auth = useMemo(() => createAuth(cfg), [cfg]);
  const localRepo = useMemo(() => createLocalRepo(), []);
  const cloudRepo = useMemo(() => createCloudRepo(cfg, auth), [cfg, auth]);
  const service = useMemo(() => createMetadataService({ mailto: cfg.mailto }), [cfg.mailto]);
  const [session, setSession] = useState(auth.session);
  useEffect(() => auth.onChange(setSession), [auth]);
  const repo = session ? cloudRepo : localRepo;

  const [toasts, setToasts] = useState([]); const toastId = useRef(0);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback((msg, action, kind) => { const id = ++toastId.current; setToasts((t) => [...t.slice(-2), { id, msg, action, kind }]); setTimeout(() => dismiss(id), kind === 'error' ? 9000 : action ? 6000 : 2800); }, [dismiss]);
  const lib = useLibrary(repo, notify);
  const { papers, collections, directions, matrices, activity, prefs, status } = lib;

  const [filters, setFilters] = useState(defaultFilters);
  const [selectedId, setSelectedId] = useState(null);
  const [dialog, setDialog] = useState(null); // {type:'add'|'edit'|'review'|'confirm'|'collections'|'account', ...}
  const [recent, setRecent] = useState(readRecent);
  const [seed, setSeed] = useState(null);
  const [shelfFocus, setShelfFocus] = useState(null); const [assistantIds, setAssistantIds] = useState(null); const [searches, setSearches] = useState(() => topSearches(readSearches()));
  useEffect(() => { setSearches(topSearches(readSearches())); }, [route]);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), reduced ? 0 : 950); return () => clearTimeout(t); }, [reduced]);

  const edges = useMemo(() => buildEdges(papers, { includeAuthors: true }), [papers]);

  // Email links (password recovery, confirmation) return with tokens in the URL hash, which would otherwise be read as a route.
  useEffect(() => {
    if (!auth.configured || !/(access_token|error)=/.test(window.location.hash)) return;
    auth.handleRedirect(window.location.hash).then((r) => {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#overview`);
      if (!r) return; if (r.error) return notify(r.error, null, 'error');
      if (r.type === 'recovery') setDialog({ type: 'reset' }); else notify('Signed in');
    });
  }, [auth]); // eslint-disable-line react-hooks/exhaustive-deps
  const selected = papers.find((p) => p.id === selectedId) || null;
  useEffect(() => { if (selectedId && status === 'ready' && !selected) setSelectedId(null); }, [selectedId, selected, status]);

  // theme
  useEffect(() => { const t = prefs.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }, [prefs.theme]);
  const cycleTheme = () => lib.savePrefs({ theme: { system: 'light', light: 'dark', dark: 'system' }[prefs.theme] || 'light' });

  const open = useCallback((p) => { setSelectedId(p.id); setRecent((r) => { const n = [p.id, ...r.filter((x) => x !== p.id)].slice(0, 6); try { localStorage.setItem('pt.recent', JSON.stringify(n)); } catch { /* ignore */ } return n; }); }, []);
  const close = () => setDialog(null);

  const toggleSave = (id) => { const p = papers.find((x) => x.id === id); if (!p) return; lib.updatePaper(id, (x) => ({ ...x, saved: !x.saved })).then((ok) => { if (ok) { notify(p.saved ? 'Removed from reading shelf' : 'Saved to reading shelf', p.saved ? { label: 'Undo', run: () => lib.updatePaper(id, (x) => ({ ...x, saved: true })) } : null); lib.log(`${p.saved ? 'Removed' : 'Saved'} “${p.title}”${p.saved ? ' from shelf' : ''}`); } }); };
  const clearShelf = () => { const ids = papers.filter((p) => p.saved).map((p) => p.id); lib.bulkUpdate(ids, (p) => ({ ...p, saved: false })).then((ok) => ok && notify('Shelf cleared', { label: 'Undo', run: () => lib.bulkUpdate(ids, (p) => ({ ...p, saved: true })) })); };

  const addManual = async (value, cites) => { const p = createManualPaper(value); p.cites = cites || []; const ok = await lib.addPaper(p); if (ok) { setFilters(defaultFilters); go('library'); notify('Paper added to your library'); } return ok; };
  const saveEdit = async (value, cites) => { const ok = await lib.updatePaper(dialog.paper.id, (p) => ({ ...applyEdit(p, value), cites })); if (ok) notify('Changes saved'); return ok; };
  const importMeta = async (meta, cols = []) => { const p = createPaperFromMetadata(meta); p.collectionIds = cols; const ok = await lib.addPaper(p); if (ok) notify('Paper added to your library'); return ok; };
  const importBib = async (entries) => {
    const list = entries.map((e) => { const v = validatePaperInput({ ...e, authors: e.authors.join('; '), topic: '', tags: '' }); if (!v.ok) return null; const p = createManualPaper(v.value); p.publicationDate = e.publicationDate || ''; return p; }).filter(Boolean);
    const ok = await lib.addMany(list); if (ok) { notify(`Imported ${list.length} paper${list.length === 1 ? '' : 's'}`); go('library'); } return ok;
  };
  const confirmDelete = (ids, after) => { const n = ids.length; setDialog({ type: 'confirm', title: n === 1 ? 'Delete this paper?' : `Delete ${n} papers?`, body: n === 1 ? `“${papers.find((p) => p.id === ids[0])?.title}” will be removed from your library, collections and notes. You can undo right after.` : `${n} papers will be removed from your library, collections and notes. You can undo right after.`, run: async () => { if (await lib.deletePapers(ids)) { after?.(); setSelectedId(null); } } }); };
  const migrate = async () => {
    const local = await localRepo.exportAll(); const prep = prepareForCloud(local, papers);
    for (const c of prep.collections) await cloudRepo.saveCollection(c);
    await cloudRepo.savePapers(prep.papers); await lib.reload(); return { uploaded: prep.papers.length, skipped: prep.skipped.length };
  };
  const localCount = useMemo(() => { try { return JSON.parse(localStorage.getItem('pt.v3'))?.papers?.filter((p) => !p.demo).length || 0; } catch { return 0; } }, [session, papers]); // eslint-disable-line react-hooks/exhaustive-deps

  const focusSearch = () => { go('library'); setTimeout(() => document.getElementById('library-search')?.focus(), 80); };
  useEffect(() => {
    const onKey = (e) => { const typing = /input|textarea|select/i.test(document.activeElement?.tagName || ''); if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !dialog)) { e.preventDefault(); focusSearch(); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });
  const askConfirm = ({ title, body, confirmLabel, run }) => setDialog({ type: 'confirm', title, body, confirmLabel, run });
  const appendNote = (id, text) => lib.updatePaper(id, (p) => ({ ...p, notes: p.notes?.trim() ? `${p.notes.trim()}\n\n${text}` : text }));
  const importJson = async (file) => {
    if (file.size > 20 * 1024 * 1024) return notify('That file is larger than 20 MB, which is above the import limit.', null, 'error');
    const r = mergeImport(await file.text(), { papers, collections, matrices, directions });
    if (r.error) return notify(r.error, null, 'error');
    if (!r.papers.length && !r.collections.length && !r.matrices.length && !r.directions.length) return notify(`Nothing new to import${r.skipped.length ? ` (${r.skipped.length} duplicate${r.skipped.length === 1 ? '' : 's'} skipped)` : ''}.`);
    if (await lib.importMerged(r)) { notify(`Imported ${r.papers.length} paper${r.papers.length === 1 ? '' : 's'}${r.skipped.length ? `, skipped ${r.skipped.length} duplicate${r.skipped.length === 1 ? '' : 's'}` : ''}`); lib.log(`Imported ${r.papers.length} papers from a backup`); }
  };
  const discover = (q) => { if (q) setSeed({ q, n: Date.now() }); go('discover'); };

  const common = { papers, collections, edges, open };
  const view = {
    overview: <Overview {...common} recent={recent} activity={activity} searches={searches} onAddDoi={() => setDialog({ type: 'add', tab: 'doi' })} onExploreTopic={(q) => discover(q)} status={status} toggleSave={toggleSave} go={go} searchFor={(q) => { setFilters({ ...defaultFilters, query: q }); go('library'); }} openCollection={(id) => { setFilters({ ...defaultFilters, collection: id }); go('library'); }} onDiscover={() => discover()} onRemoveDemo={() => setDialog({ type: 'confirm', title: 'Remove sample papers?', confirmLabel: 'Remove samples', body: 'The illustrative sample papers and their collections will be deleted. Papers you added yourself are not affected.', run: () => lib.removeDemo() })} />,
    library: <Library {...common} matrices={matrices} citationStyle={prefs.citationStyle} onImportJson={importJson} filters={filters} setFilters={setFilters} toggleSave={toggleSave} onAdd={() => setDialog({ type: 'add' })} onDiscover={() => discover()} onManageCollections={() => setDialog({ type: 'collections' })} onBulk={(ids, fn) => lib.bulkUpdate(ids, fn)} onDeleteMany={confirmDelete} notify={notify} />,
    discover: <Discover service={service} papers={papers} seed={seed} notify={notify} onReview={(meta) => setDialog({ type: 'review', meta })} onOpen={open} />,
    connections: <Connections papers={papers} edges={edges} open={open} go={go} />,
    gaps: <Gaps papers={papers} edges={edges} directions={directions} saveDirection={lib.saveDirection} deleteDirection={lib.deleteDirection} open={open} service={service} onReview={(meta) => setDialog({ type: 'review', meta })} onSearchLiterature={discover} />,
    shelf: <Shelf papers={papers} toggleSave={toggleSave} open={open} updatePaper={lib.updatePaper} notify={notify} go={go} focusId={shelfFocus} />,
    matrix: <Matrix papers={papers} matrices={matrices} saveMatrix={lib.saveMatrix} deleteMatrix={lib.deleteMatrix} open={open} notify={notify} go={go} confirm={askConfirm} />,
    analytics: <Analytics papers={papers} service={service} go={go} />,
    assistant: <Assistant papers={papers} auth={auth} session={session} onOpen={open} onAppendNote={appendNote} notify={notify} initialIds={assistantIds} />,
  }[route];

  return (
    <MotionConfig reducedMotion="user">
      <Splash done={ready} />
      <a className="skip-link" href="#main">Skip to content</a>
      <Nav route={route} go={go} savedCount={papers.filter((p) => p.saved).length} libraryCount={papers.length} onAdd={() => setDialog({ type: 'add' })} onSearch={focusSearch} onAccount={() => setDialog({ type: 'account' })} signedIn={!!session} theme={prefs.theme} onTheme={cycleTheme} />
      <main id="main" tabIndex={-1}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={route} initial={{ opacity: 0, y: reduced ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -6 }} transition={{ duration: reduced ? 0 : 0.28, ease: 'easeOut' }}>
            {status === 'loading' ? <div className="page"><SkeletonCards /></div>
              : status === 'error' ? <div className="page"><ErrorNotice onRetry={lib.reload}>Your library could not be loaded. {lib.error}</ErrorNotice>{session && <p className="muted small">You can <button type="button" className="link-btn" onClick={() => auth.signOut()}>sign out</button> to use the library stored in this browser instead.</p>}</div>
              : <Suspense fallback={<div className="page"><SkeletonCards /></div>}>{view}</Suspense>}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="site-footer"><Logo height={26} /><p>{session ? `Synced to your account (${session.user.email}).` : 'Stored in this browser only; sign in to sync.'} Metadata from OpenAlex and Crossref. Papers marked “Sample” are illustrative, not real publications.</p></footer>

      <AnimatePresence>
        {dialog?.type === 'add' && <PaperForm key="add" initialTab={dialog.tab} papers={papers} service={service} onClose={close} onSave={addManual} onReviewImport={(meta) => setDialog({ type: 'review', meta })} onImportMany={importBib} onOpenExisting={open} />}
        {dialog?.type === 'edit' && <PaperForm key="edit" papers={papers} paper={dialog.paper} service={service} onClose={close} onSave={saveEdit} onOpenExisting={open} />}
        {dialog?.type === 'review' && <ImportReview key="review" meta={dialog.meta} papers={papers} collections={collections} onClose={close} onConfirm={importMeta} onOpenExisting={open} />}
        {dialog?.type === 'collections' && <CollectionManager key="cols" collections={collections} papers={papers} onSave={lib.saveCollection} onDelete={(c) => setDialog({ type: 'confirm', title: `Delete “${c.name}”?`, body: 'The collection is removed. The papers in it stay in your library.', back: 'collections', run: () => lib.deleteCollection(c.id) })} onClose={close} />}
        {dialog?.type === 'account' && <AccountModal key="acct" auth={auth} session={session} localCount={localCount} onMigrate={migrate} onClose={close} notify={notify} />}
        {dialog?.type === 'reset' && <ResetPasswordModal key="reset" auth={auth} onClose={close} notify={notify} />}
        {dialog?.type === 'confirm' && <ConfirmDialog key="confirm" title={dialog.title} confirmLabel={dialog.confirmLabel} onConfirm={dialog.run} onClose={() => setDialog(dialog.back ? { type: dialog.back } : null)}>{dialog.body}</ConfirmDialog>}
        {selected && !dialog && <PaperDetail key="detail" paper={selected} papers={papers} edges={edges} collections={collections} prefs={prefs} service={service} notify={notify} onClose={() => setSelectedId(null)} onOpenPaper={open}
          onUpdate={(fn) => lib.updatePaper(selected.id, fn)} onEdit={() => setDialog({ type: 'edit', paper: selected })} onDelete={() => confirmDelete([selected.id])} onReview={(meta) => setDialog({ type: 'review', meta })} onStyle={(s) => lib.savePrefs({ citationStyle: s })}
          onWorkspace={(p) => { setShelfFocus(p.id); setSelectedId(null); go('shelf'); }} onAssistant={(p) => { setAssistantIds([p.id]); setSelectedId(null); go('assistant'); }} />}
      </AnimatePresence>
      <Toasts toasts={toasts} dismiss={dismiss} />
    </MotionConfig>
  );
}
