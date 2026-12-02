// Checks every official source URL in data/permits.json. Run locally (needs internet):  node tests/check-links.mjs
// Government sites sometimes block bots or time out, so treat results as "needs a human look", not proof of breakage.
import fs from 'node:fs';
const D = JSON.parse(fs.readFileSync(new URL('../data/permits.json', import.meta.url)));
const urls = new Map();
for (const p of D.permits) for (const s of [...(p.sources || []), ...(p.laws || [])]) if (s.url) (urls.get(s.url) || urls.set(s.url, []).get(s.url)).push(p.id);
let bad = 0;
for (const [u, ids] of urls) {
  try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000); const r = await fetch(u, { method: 'GET', redirect: 'follow', signal: c.signal, headers: { 'user-agent': 'PermitPath-link-check' } }); clearTimeout(t);
    if (!r.ok) { bad++; console.log(r.status, u, '←', ids.slice(0, 3).join(',')); } } catch (e) { bad++; console.log('ERR', u, '←', ids.slice(0, 3).join(','), e.name); }
}
console.log(`${urls.size} unique URLs checked, ${bad} need attention`);
