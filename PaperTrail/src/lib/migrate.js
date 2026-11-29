// Prepare a local library for upload to a cloud account: drop sample records, give every record a UUID,
// remap references between records and collections, and skip papers the account already has.
import { newId, findDuplicates } from './papers.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepareForCloud(local, cloudPapers = []) {
  const mine = local.papers.filter((p) => !p.demo);
  const colMap = new Map(); const collections = local.collections.filter((c) => !c.demo).map((c) => { const id = UUID.test(c.id) ? c.id : newId(); colMap.set(c.id, id); return { ...c, id }; });
  const idMap = new Map(mine.map((p) => [p.id, UUID.test(p.id) ? p.id : newId()]));
  const skipped = [];
  const papers = [];
  for (const p of mine) {
    const dup = findDuplicates(p, cloudPapers)[0];
    if (dup && dup.strength >= 2) { skipped.push({ title: p.title, reason: dup.reason }); idMap.set(p.id, dup.paper.id); continue; }
    papers.push({ ...p, id: idMap.get(p.id), cites: (p.cites || []).map((c) => idMap.get(c)).filter(Boolean), collectionIds: (p.collectionIds || []).map((c) => colMap.get(c)).filter(Boolean) });
  }
  return { papers, collections, skipped };
}
