// Supabase (PostgREST) repository. Authorization is enforced by Row Level Security in the database, so even a
// tampered client can only ever read or write rows where user_id = auth.uid().
import { ServiceError } from '../errors.js';
import { withDefaults } from '../papers.js';

const arr = (v) => (Array.isArray(v) ? v : []);
export function paperToRow(p) {
  return {
    id: p.id, origin: p.origin, title: p.title, authors: arr(p.authors), year: p.year ?? null, journal: p.journal || '', publisher: p.publisher || '', doi: p.doi || null, abstract: p.abstract || '', keywords: arr(p.keywords), topic: p.topic || 'Uncategorised', color: p.color || 'sage', url: p.url || '',
    citations: p.citations || 0, citation_info: p.citationInfo || null, refs: p.references || null, external_ids: p.externalIds || {}, source: p.source || null, edited_fields: arr(p.editedFields),
    notes: p.notes || '', tags: arr(p.tags), status: p.status || 'none', saved: !!p.saved, manual_cites: arr(p.cites).filter((c) => /^[0-9a-f-]{36}$/i.test(c)), added_at: p.addedAt, updated_at: p.updatedAt,
    workspace: p.workspace || { progress: 0, extraction: {}, entries: [] },
    extra: { publicationDate: p.publicationDate || '', authorParts: p.authorParts || [], volume: p.volume || '', issue: p.issue || '', pages: p.pages || '', openAccess: p.openAccess || null, type: p.type || '', field: p.field || '', authorDetails: p.authorDetails || [], language: p.language || '', relatedIds: p.relatedIds || [] },
  };
}
export function rowToPaper(r, collectionIds = []) {
  const x = r.extra || {};
  return withDefaults({
    workspace: r.workspace, publicationDate: x.publicationDate || '', authorParts: x.authorParts || [], volume: x.volume || '', issue: x.issue || '', pages: x.pages || '', openAccess: x.openAccess || null, type: x.type || '', field: x.field || '', authorDetails: x.authorDetails || [], language: x.language || '', relatedIds: x.relatedIds || [],
    id: r.id, origin: r.origin, demo: false, title: r.title, authors: arr(r.authors), year: r.year, journal: r.journal || '', publisher: r.publisher || '', doi: r.doi || '', abstract: r.abstract || '', keywords: arr(r.keywords), topic: r.topic, color: r.color, url: r.url || '',
    citations: r.citations || 0, citationInfo: r.citation_info, references: r.refs || { dois: [], openalexIds: [], source: null }, externalIds: r.external_ids || { openalex: null }, source: r.source, editedFields: arr(r.edited_fields),
    notes: r.notes || '', tags: arr(r.tags), status: r.status, saved: r.saved, collectionIds, cites: arr(r.manual_cites), addedAt: r.added_at, updatedAt: r.updated_at,
  });
}

export function createCloudRepo(cfg, auth, { fetchImpl = globalThis.fetch } = {}) {
  async function rest(path, { method = 'GET', body, prefer } = {}) {
    const token = await auth.token();
    let res;
    try { res = await fetchImpl(`${cfg.url}/rest/v1/${path}`, { method, headers: { apikey: cfg.anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch (e) { throw new ServiceError('Could not reach the database. Your changes were not saved.', { code: 'network', cause: e }); }
    if (res.status === 401) { await auth.signOut(); throw new ServiceError('Your session has expired. Please sign in again.', { code: 'unauthorized', status: 401 }); }
    if (res.status === 409) throw new ServiceError('This paper already exists in your library (same DOI).', { code: 'conflict', status: 409 });
    if (res.status === 429) throw new ServiceError('Too many requests. Please wait a moment.', { code: 'rate_limited', status: 429 });
    if (!res.ok) { let m = ''; try { m = (await res.json()).message; } catch { /* ignore */ } throw new ServiceError(m || `Database error (${res.status}).`, { code: 'http', status: res.status }); }
    return res.status === 204 ? null : res.json().catch(() => null);
  }
  const uid = () => auth.session?.user?.id;
  const upsert = (table, rows, conflict = 'id') => rest(`${table}?on_conflict=${conflict}`, { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' });
  const syncLinks = async (p) => {
    await rest(`paper_collections?paper_id=eq.${p.id}`, { method: 'DELETE' });
    const ids = (p.collectionIds || []).filter((c) => !String(c).startsWith('demo-'));
    if (ids.length) await upsert('paper_collections', ids.map((c) => ({ paper_id: p.id, collection_id: c })), 'paper_id,collection_id');
  };

  return {
    mode: 'cloud',
    async load() {
      const [papers, links, collections, directions, activity, prefs, matrices] = await Promise.all([
        rest('papers?select=*&order=added_at.desc'), rest('paper_collections?select=paper_id,collection_id'), rest('collections?select=*&order=created_at.asc'),
        rest('directions?select=*&order=saved_at.desc'), rest('activity?select=*&order=at.desc&limit=30'), rest('preferences?select=*&limit=1'), rest('matrices?select=*&order=created_at.asc'),
      ]);
      const byPaper = new Map(); (links || []).forEach((l) => byPaper.set(l.paper_id, [...(byPaper.get(l.paper_id) || []), l.collection_id]));
      return {
        papers: (papers || []).map((r) => rowToPaper(r, byPaper.get(r.id) || [])), collections: (collections || []).map((c) => ({ id: c.id, name: c.name, note: c.note || '' })),
        directions: (directions || []).map((d) => ({ id: d.id, ...d.payload, savedAt: d.saved_at })), activity: (activity || []).map((a) => ({ id: a.id, text: a.text, at: Date.parse(a.at) })),
        prefs: prefs?.[0]?.data || { theme: 'system', citationStyle: 'apa' }, matrices: (matrices || []).map((m) => ({ id: m.id, ...m.payload })),
      };
    },
    async savePaper(p) { await upsert('papers', [paperToRow(p)]); await syncLinks(p); return p; },
    async savePapers(list) { if (list.length) await upsert('papers', list.map(paperToRow)); for (const p of list) if ((p.collectionIds || []).length) await syncLinks(p); return list; },
    async deletePapers(ids) { if (ids.length) await rest(`papers?id=in.(${ids.join(',')})`, { method: 'DELETE' }); },
    async saveCollection(c) { await upsert('collections', [{ id: c.id, name: c.name, note: c.note || '' }]); return c; },
    async deleteCollection(id) { await rest(`collections?id=eq.${id}`, { method: 'DELETE' }); },
    async saveDirection(d) { const { id, savedAt, ...payload } = d; await upsert('directions', [{ id, payload, saved_at: savedAt || new Date().toISOString() }], 'user_id,id'); return d; },
    async deleteDirection(id) { await rest(`directions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    async addActivity(a) { await rest('activity', { method: 'POST', body: [{ text: a.text, at: new Date(a.at).toISOString() }], prefer: 'return=minimal' }); },
    async saveMatrix(m) { const { id, ...payload } = m; await upsert('matrices', [{ id, payload }]); return m; },
    async deleteMatrix(id) { await rest(`matrices?id=eq.${id}`, { method: 'DELETE' }); },
    async savePrefs(prefs) { await upsert('preferences', [{ user_id: uid(), data: prefs }], 'user_id'); return prefs; },
    async removeDemo() { /* cloud libraries never contain sample records */ },
    async exportAll() { return this.load(); },
  };
}
