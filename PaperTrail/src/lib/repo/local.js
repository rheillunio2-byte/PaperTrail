// Browser-only persistence (default; works with no account). One versioned JSON document in localStorage.
import { makeDemoPapers, demoCollections } from '../../data/seed.js';
import { withDefaults, findConflict, identityChanged } from '../papers.js';
import { ServiceError } from '../errors.js';

const KEY = 'pt.v3';
const empty = () => ({ version: 3, papers: [], collections: [], directions: [], matrices: [], activity: [], prefs: { theme: 'system', citationStyle: 'apa' }, seeded: false });

export function createLocalRepo(storage = globalThis.localStorage) {
  const read = () => { try { const v = JSON.parse(storage.getItem(KEY)); return v && v.version === 3 ? { ...empty(), ...v } : null; } catch { return null; } };
  const write = (db) => { try { storage.setItem(KEY, JSON.stringify(db)); } catch (e) { throw new Error('Could not save to this browser (storage full or blocked).', { cause: e }); } };
  const getLegacy = (k, d) => { try { const v = storage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };

  /** v2 stored only user-added papers + saved ids. Convert them once; demo records are re-seeded as ordinary records. */
  function migrate() {
    const db = empty(); db.seeded = true;
    const demo = makeDemoPapers(); const savedLegacy = getLegacy('pt.saved', null);
    if (Array.isArray(savedLegacy)) demo.forEach((p) => { p.saved = savedLegacy.includes(Number(p.id.replace('demo-', ''))); });
    const user = getLegacy('pt.userPapers', []);
    const legacyCites = (c) => (c || []).map((x) => (typeof x === 'number' && x >= 1 && x <= 6 ? `demo-${x}` : String(x)));
    const migrated = (Array.isArray(user) ? user : []).filter((p) => p && p.title).map((p) => ({
      id: `legacy-${p.id}`, origin: 'manual', demo: false, title: String(p.title), authors: p.authors || [], year: p.year ?? null, journal: p.journal || '', publisher: '', doi: p.doi || '', abstract: p.abstract || '', keywords: p.keywords || [], topic: p.topic || 'Uncategorised',
      color: p.color || 'sage', url: '', citations: 0, citationInfo: null, references: { dois: [], openalexIds: [], source: null }, externalIds: { openalex: null }, source: null, notes: '', tags: [], status: 'none',
      saved: Array.isArray(savedLegacy) && savedLegacy.includes(p.id), collectionIds: [], cites: legacyCites(p.cites), addedAt: new Date(Number(p.id) || Date.now()).toISOString(), updatedAt: new Date().toISOString(),
    }));
    db.papers = [...migrated, ...demo]; db.collections = [...demoCollections];
    const dirs = getLegacy('pt.directions', []); db.directions = []; db.legacyDirections = Array.isArray(dirs) ? dirs : [];
    return db;
  }
  // Never overwrite data we could not understand. If a stored library exists but is unreadable, corrupt or from a newer
  // version, keep an untouched copy under a recovery key BEFORE starting from a fresh library, and tell the user.
  const notices = [];
  function quarantine(raw, why) {
    const key = `${KEY}.recovered.${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try { storage.setItem(key, raw); notices.push(`Your saved library could not be read (${why}). An untouched copy was kept in this browser under "${key}" and a fresh library was started.`); }
    catch { notices.push(`Your saved library could not be read (${why}) and a backup copy could not be kept (storage is full). Nothing was overwritten yet; free up space and reload.`); throw new Error('Saved library is unreadable and could not be backed up.'); }
  }
  function checkUnique(papers, p) {
    if (!identityChanged(papers.find((x) => x.id === p.id), p)) return;
    const c = findConflict(p, papers);
    if (c) throw new ServiceError(`“${c.paper.title}” is already in your library (${c.reason}).`, { code: 'conflict' });
  }
  const state = () => {
    let db = read();
    if (!db) {
      const raw = storage.getItem(KEY);
      if (raw != null && raw !== '') { let why = 'invalid data'; try { const v = JSON.parse(raw); why = v && typeof v.version === 'number' && v.version > 3 ? 'it was saved by a newer version of PaperTrail' : 'unsupported format'; } catch { why = 'the stored data is corrupt'; } quarantine(raw, why); }
      db = migrate(); write(db);
    }
    return db;
  };
  const mutate = (fn) => { const db = state(); fn(db); write(db); return db; };

  return {
    mode: 'local',
    async load() { const { papers, collections, directions, activity, prefs, matrices } = state(); const n = notices.splice(0); return { notices: n, papers: papers.map(withDefaults), collections, directions, activity, prefs, matrices: matrices || [] }; },
    async saveMatrix(m) { mutate((db) => { db.matrices = db.matrices || []; const i = db.matrices.findIndex((x) => x.id === m.id); if (i >= 0) db.matrices[i] = m; else db.matrices.push(m); }); return m; },
    async deleteMatrix(id) { mutate((db) => { db.matrices = (db.matrices || []).filter((m) => m.id !== id); }); },
    // The same hard-duplicate rule the cloud database enforces with unique indexes: one record per DOI / OpenAlex id.
    // An unchanged identity is always allowed, so libraries that already contain older duplicates can still be edited.
    async savePaper(p) { mutate((db) => { checkUnique(db.papers, p); const i = db.papers.findIndex((x) => x.id === p.id); if (i >= 0) db.papers[i] = p; else db.papers.unshift(p); }); return p; },
    async savePapers(list) { mutate((db) => { const staged = [...db.papers]; list.forEach((p) => { checkUnique(staged, p); const i = staged.findIndex((x) => x.id === p.id); if (i >= 0) staged[i] = p; else staged.unshift(p); }); db.papers = staged; }); return list; },
    async deletePapers(ids) { const set = new Set(ids); mutate((db) => { db.papers = db.papers.filter((p) => !set.has(p.id)); db.papers.forEach((p) => { p.cites = (p.cites || []).filter((c) => !set.has(c)); }); }); },
    async saveCollection(c) { mutate((db) => { const i = db.collections.findIndex((x) => x.id === c.id); if (i >= 0) db.collections[i] = c; else db.collections.push(c); }); return c; },
    async deleteCollection(id) { mutate((db) => { db.collections = db.collections.filter((c) => c.id !== id); db.papers.forEach((p) => { p.collectionIds = (p.collectionIds || []).filter((c) => c !== id); }); }); },
    async saveDirection(d) { mutate((db) => { if (!db.directions.some((x) => x.id === d.id)) db.directions.unshift(d); }); return d; },
    async deleteDirection(id) { mutate((db) => { db.directions = db.directions.filter((d) => d.id !== id); }); },
    async addActivity(a) { mutate((db) => { db.activity = [a, ...db.activity].slice(0, 30); }); },
    async savePrefs(prefs) { mutate((db) => { db.prefs = { ...db.prefs, ...prefs }; }); return prefs; },
    /** Remove sample records (and their collections). User-created records are untouched. */
    async removeDemo() { mutate((db) => { db.papers = db.papers.filter((p) => !p.demo); db.collections = db.collections.filter((c) => !c.demo); }); },
    async exportAll() { return state(); },
  };
}
