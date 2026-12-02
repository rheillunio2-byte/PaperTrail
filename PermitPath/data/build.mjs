// Merges data/src/*.json into data/permits.js (browser) and data/permits.json (tests).
// Usage: node data/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'src');
const read = f => JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
const permits = fs.readdirSync(src).filter(f => f.startsWith('permits-')).sort().flatMap(read);
const ids = new Set(permits.map(p => p.id));
const problems = [];
if (ids.size !== permits.length) problems.push('duplicate permit ids');
for (const p of permits) {
  for (const r of p.related || []) if (!ids.has(r)) problems.push(`${p.id}: related id "${r}" not found`);
  if (!p.sources || !p.sources.length) problems.push(`${p.id}: no sources`);
  if (!p.lastVerified) p.lastVerified = (p.sources[0] && p.sources[0].verified) || null;
  if (p.fees && !p.sources.length) problems.push(`${p.id}: fee without source`);
}
const docs = read('documents.json');
for (const d of docs.documents) for (const r of d.requestedBy) if (!ids.has(r)) problems.push(`doc ${d.id}: unknown permit ${r}`);
const data = {
  generated: new Date().toISOString().slice(0, 10),
  permits,
  agencies: read('agencies.json'),
  industries: read('industries.json'),
  entityCompare: read('entity-compare.json'),
  documents: docs,
  lgus: { cdo: read('cdo.json') }
};
if (problems.length) { console.error('DATA PROBLEMS:\n- ' + problems.join('\n- ')); process.exit(1); }
fs.writeFileSync(path.join(here, 'permits.json'), JSON.stringify(data));
fs.writeFileSync(path.join(here, 'permits.js'), 'window.PP_DATA=' + JSON.stringify(data) + ';');
console.log(`Built data: ${permits.length} permits, ${data.documents.documents.length} documents, ${data.agencies.length} agencies.`);
