// Local log of what the user searched for, to show "frequently explored topics". Stored in the browser only.
const KEY = 'pt.searches';
const norm = (q) => String(q || '').trim().replace(/\s+/g, ' ').slice(0, 120);
export function readSearches(storage = globalThis.localStorage) { try { const v = JSON.parse(storage.getItem(KEY)); return Array.isArray(v) ? v.filter((x) => x && typeof x.q === 'string') : []; } catch { return []; } }
export function logSearch(q, storage = globalThis.localStorage, now = Date.now()) {
  const n = norm(q); if (n.length < 2) return readSearches(storage);
  const list = [{ q: n, at: now }, ...readSearches(storage)].slice(0, 200);
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* storage blocked: skip */ }
  return list;
}
/** Most frequent queries (case-insensitive), most recent spelling kept. */
export function topSearches(list, n = 6) {
  const m = new Map(); for (const s of list) { const k = s.q.toLowerCase(); const e = m.get(k) || { q: s.q, n: 0, last: 0 }; e.n++; e.last = Math.max(e.last, s.at); m.set(k, e); }
  return [...m.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, n);
}
export const clearSearches = (storage = globalThis.localStorage) => { try { storage.removeItem(KEY); } catch { /* ignore */ } };
