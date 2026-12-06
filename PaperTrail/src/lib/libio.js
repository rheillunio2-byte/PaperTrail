// JSON backup and import of a whole library. Imported data is untrusted: every field is coerced and bounded.
import { withDefaults, findDuplicates, newId, STATUS_IDS, COLORS, colorForTopic } from './papers.js';
import { normalizeDoi, isValidDoi } from './doi.js';

export const FORMAT = 'papertrail-library';
const str = (v, n) => String(v ?? '').slice(0, n);
const strList = (v, n, m) => (Array.isArray(v) ? v.map((x) => str(x, n).trim()).filter(Boolean).slice(0, m) : []);
const safeId = (v) => (typeof v === 'string' && /^[\w-]{6,64}$/.test(v) ? v : null);
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };

export function exportLibraryJson({ papers, collections, matrices = [], directions = [] }, { now = new Date() } = {}) {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: now.toISOString(), note: 'Metadata keeps its source and retrieval date. Sample records are excluded.', papers: papers.filter((p) => !p.demo), collections: collections.filter((c) => !c.demo), matrices, directions }, null, 2);
}

export function sanitizePaper(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const topic = str(raw.topic, 120).trim() || 'Uncategorised';
  const origin = ['openalex', 'crossref', 'manual'].includes(raw.origin) ? raw.origin : 'manual';
  const year = Number.isInteger(raw.year) && raw.year >= 1400 && raw.year <= 2200 ? raw.year : null;
  const doi = typeof raw.doi === 'string' && isValidDoi(raw.doi) ? normalizeDoi(raw.doi) : '';
  const src = raw.source && typeof raw.source === 'object' && ['openalex', 'crossref'].includes(raw.source.provider) ? { provider: raw.source.provider, id: raw.source.id ? str(raw.source.id, 100) : null, retrievedAt: str(raw.source.retrievedAt, 40) } : null;
  const ci = raw.citationInfo && typeof raw.citationInfo === 'object' ? { source: str(raw.citationInfo.source, 20), retrievedAt: str(raw.citationInfo.retrievedAt, 40) } : null;
  const ws = raw.workspace && typeof raw.workspace === 'object' ? raw.workspace : {};
  const ex = {}; if (ws.extraction && typeof ws.extraction === 'object') for (const [k, v] of Object.entries(ws.extraction)) if (/^[a-z]{3,20}$/.test(k)) ex[k] = str(v, 4000);
  const entries = Array.isArray(ws.entries) ? ws.entries.slice(0, 300).filter((e) => e && typeof e.text === 'string').map((e) => ({ id: safeId(e.id) || newId(), type: str(e.type, 20) || 'note', text: str(e.text, 3000), page: str(e.page, 20), comment: str(e.comment, 1500), at: str(e.at, 40) })) : [];
  const now = new Date().toISOString();
  return withDefaults({
    id: safeId(raw.id) || newId(), origin, demo: false, title: str(raw.title, 500).trim(), authors: strList(raw.authors, 200, 100), year, journal: str(raw.journal, 300), publisher: str(raw.publisher, 300), doi, abstract: str(raw.abstract, 8000),
    keywords: strList(raw.keywords, 80, 30), topic, color: COLORS.includes(raw.color) ? raw.color : colorForTopic(topic), url: safeUrl(raw.url), citations: Number.isInteger(raw.citations) && raw.citations >= 0 ? raw.citations : 0, citationInfo: ci,
    references: { dois: strList(raw.references?.dois, 120, 500), openalexIds: strList(raw.references?.openalexIds, 30, 500), source: raw.references?.source ? str(raw.references.source, 20) : null },
    externalIds: { openalex: raw.externalIds?.openalex ? str(raw.externalIds.openalex, 30) : null }, source: src, editedFields: strList(raw.editedFields, 20, 20), notes: str(raw.notes, 20000), tags: strList(raw.tags, 40, 30),
    status: STATUS_IDS.includes(raw.status) ? raw.status : 'none', saved: !!raw.saved, collectionIds: strList(raw.collectionIds, 64, 100), cites: strList(raw.cites, 64, 500),
    publicationDate: /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(raw.publicationDate || '')) ? String(raw.publicationDate) : '', authorParts: Array.isArray(raw.authorParts) ? raw.authorParts.slice(0, 100).filter((a) => a && typeof a.display === 'string').map((a) => ({ given: str(a.given, 200), family: str(a.family, 200), display: str(a.display, 400), ...(a.literal ? { literal: true } : {}) })) : [],
    volume: str(raw.volume, 40), issue: str(raw.issue, 40), pages: str(raw.pages, 40), openAccess: raw.openAccess && typeof raw.openAccess === 'object' ? { isOa: !!raw.openAccess.isOa, status: str(raw.openAccess.status, 20), url: safeUrl(raw.openAccess.url) } : null,
    type: str(raw.type, 40), field: str(raw.field, 120), language: str(raw.language, 20), relatedIds: strList(raw.relatedIds, 30, 50),
    workspace: { progress: Math.min(100, Math.max(0, Math.round(Number(ws.progress)) || 0)), extraction: ex, entries }, addedAt: str(raw.addedAt, 40) || now, updatedAt: now,
  });
}

/**
 * Merge an imported file into the current library. Returns {papers, collections, matrices, skipped, warnings}.
 * Duplicates (same DOI / OpenAlex id / near-identical title) are skipped; id collisions are re-keyed and references remapped.
 */
export function mergeImport(text, existing) {
  let data; try { data = JSON.parse(text); } catch { return { error: 'This file is not valid JSON.' }; }
  if (!data || data.format !== FORMAT || !Array.isArray(data.papers)) return { error: 'This is not a PaperTrail library export.' };
  if (data.papers.length > 5000) return { error: 'The file holds more than 5,000 papers, which is above the import limit.' };
  const takenIds = new Set([...existing.papers.map((p) => p.id), ...existing.collections.map((c) => c.id), ...(existing.matrices || []).map((m) => m.id)]);
  const idMap = new Map(); const skipped = []; const warnings = []; const accepted = [];
  const colMap = new Map(); const collections = [];
  for (const c of Array.isArray(data.collections) ? data.collections : []) { if (!c || typeof c.name !== 'string' || !c.name.trim()) continue; const prior = existing.collections.find((x) => x.name.toLowerCase() === c.name.trim().toLowerCase()); if (prior) { colMap.set(c.id, prior.id); continue; } let id = safeId(c.id) || newId(); if (takenIds.has(id)) id = newId(); takenIds.add(id); colMap.set(c.id, id); collections.push({ id, name: str(c.name, 120).trim(), note: str(c.note, 500) }); }
  const pool = [...existing.papers];
  for (const raw of data.papers) {
    const p = sanitizePaper(raw); if (!p) { warnings.push('One record without a title was ignored.'); continue; }
    const oldId = p.id;
    // Compare under a throwaway id: findDuplicates ignores records with the SAME id, which is exactly what a restored backup contains.
    const dup = findDuplicates({ ...p, id: '__incoming__' }, [...pool, ...accepted])[0];
    if (dup && dup.strength >= 2) { skipped.push({ title: p.title, reason: dup.reason }); idMap.set(oldId, dup.paper.id); continue; }
    if (takenIds.has(p.id)) p.id = newId(); takenIds.add(p.id); idMap.set(oldId, p.id); accepted.push(p);
  }
  const papers = accepted.map((p) => ({ ...p, cites: p.cites.map((c) => idMap.get(c)).filter(Boolean), collectionIds: p.collectionIds.map((c) => colMap.get(c)).filter(Boolean) }));
  const matrices = (Array.isArray(data.matrices) ? data.matrices : []).filter((m) => m && Array.isArray(m.rows) && Array.isArray(m.columns) && !(existing.matrices || []).some((x) => x.id === m.id)).map((m) => {
    let id = safeId(m.id) || newId(); if (takenIds.has(id)) id = newId(); takenIds.add(id);
    return { id, name: str(m.name, 120) || 'Imported matrix', createdAt: str(m.createdAt, 40), columns: m.columns.slice(0, 12).filter((c) => c && typeof c.label === 'string').map((c) => ({ id: str(c.id, 30) || newId(), label: str(c.label, 60), ...(c.extraction ? { extraction: str(c.extraction, 20) } : {}), ...(c.auto ? { auto: str(c.auto, 20) } : {}) })), rows: m.rows.slice(0, 1000).map((r) => ({ paperId: idMap.get(r.paperId) || (existing.papers.some((p) => p.id === r.paperId) ? r.paperId : null), cells: Object.fromEntries(Object.entries(r.cells || {}).slice(0, 30).map(([k, v]) => [str(k, 30), str(v, 4000)])), observation: str(r.observation, 4000) })).filter((r) => r.paperId) };
  });
  const have = new Set((existing.directions || []).map((d) => d.id));
  const directions = (Array.isArray(data.directions) ? data.directions : []).filter((d) => d && typeof d.id === 'string' && d.id.length <= 200 && !have.has(d.id)).slice(0, 500).map((d) => ({ id: d.id, kind: str(d.kind, 20) || undefined, a: str(d.a, 200), b: str(d.b, 200), question: str(d.question, 500), explanation: str(d.explanation, 1500), paperTitles: strList(d.paperTitles, 300, 20), savedAt: str(d.savedAt, 40) || new Date().toISOString(), method: str(d.method, 300) }));
  return { papers, collections, matrices, directions, skipped, warnings: [...new Set(warnings)] };
}
