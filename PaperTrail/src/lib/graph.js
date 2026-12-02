// Graph helpers: edge construction with honest relationship classification, layout, statistics and filtering.
//
// Edge basis (how we know the link exists):
//   verified : the citing paper's provider-supplied reference list contains the cited paper (matched by DOI or OpenAlex id)
//   manual   : the user declared it
//   demo     : illustrative link between sample records
//   keyword  : NOT a citation, only shared keywords (kind === 'related')
// A citation COUNT never creates an edge: counts say how often a paper is cited, not by which papers.

export const BASIS_LABEL = { metadata: 'Shared author name (names are not disambiguated; not a citation)', verified: 'Verified from provider reference list', manual: 'Entered by you', demo: 'Sample (illustrative)', keyword: 'Shared keywords (not a citation)' };

const nameKey = (n) => String(n || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function buildEdges(papers, { includeRelated = true, includeAuthors = false } = {}) {
  const byOa = new Map(), byDoi = new Map(), byId = new Map();
  papers.forEach((p) => { byId.set(p.id, p); if (p.externalIds?.openalex) byOa.set(p.externalIds.openalex, p); if (p.doi && !p.demo) byDoi.set(p.doi.toLowerCase(), p); });
  const key = (a, b) => `${a}>${b}`;
  const cites = new Map();
  const add = (from, to, basis, source) => {
    if (from === to) return; const k = key(from, to); const prev = cites.get(k);
    const rank = { verified: 3, manual: 2, demo: 1 };
    if (!prev || rank[basis] > rank[prev.basis]) cites.set(k, { from, to, kind: 'cites', basis, source: source || null, alsoManual: prev ? prev.alsoManual || prev.basis === 'manual' : false });
    else if (basis === 'manual') prev.alsoManual = true; // a stronger (verified) edge already exists; remember the user declared it too
  };
  papers.forEach((p) => {
    (p.references?.openalexIds || []).forEach((id) => { const t = byOa.get(id); if (t) add(p.id, t.id, 'verified', p.references.source); });
    (p.references?.dois || []).forEach((d) => { const t = byDoi.get(String(d).toLowerCase()); if (t) add(p.id, t.id, 'verified', p.references.source); });
    (p.cites || []).forEach((id) => { if (byId.has(id)) add(p.id, id, p.demo && byId.get(id).demo ? 'demo' : 'manual'); });
  });
  const edges = [...cites.values()];
  if (includeRelated) {
    const linked = new Set(edges.flatMap((e) => [key(e.from, e.to), key(e.to, e.from)]));
    const kwSets = papers.map((p) => new Set(p.keywords || []));
    for (let i = 0; i < papers.length; i++) for (let j = i + 1; j < papers.length; j++) {
      if (linked.has(key(papers[i].id, papers[j].id))) continue;
      const shared = [...kwSets[i]].filter((k) => kwSets[j].has(k));
      if (shared.length) edges.push({ from: papers[i].id, to: papers[j].id, kind: 'related', basis: 'keyword', shared });
    }
  }
  if (includeAuthors) {
    const names = papers.map((p) => new Set((p.authors || []).map(nameKey).filter((n) => { const t = n.split(' '); return t.length >= 2 && t[0].length >= 2 && t[t.length - 1].length >= 2; })));
    const have = new Set(edges.filter((e) => e.kind === 'cites').flatMap((e) => [key(e.from, e.to), key(e.to, e.from)]));
    for (let i = 0; i < papers.length; i++) for (let j = i + 1; j < papers.length; j++) {
      if (have.has(key(papers[i].id, papers[j].id))) continue;
      const shared = [...names[i]].filter((n) => names[j].has(n));
      if (shared.length) edges.push({ from: papers[i].id, to: papers[j].id, kind: 'author', basis: 'metadata', shared });
    }
  }
  return edges;
}

// Small deterministic force layout so any number of papers can be placed without hard-coded coordinates.
export function layout(papers, edges, w = 900, h = 520) {
  const n = papers.length;
  const pos = new Map();
  papers.forEach((p, i) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2;
    pos.set(p.id, { x: w / 2 + Math.cos(a) * w * 0.3, y: h / 2 + Math.sin(a) * h * 0.3, vx: 0, vy: 0 });
  });
  const ITER = n > 150 ? 70 : n > 60 ? 140 : 260;
  for (let it = 0; it < ITER; it++) {
    const cool = 1 - it / ITER;
    papers.forEach((a) => papers.forEach((b) => {
      if (a.id >= b.id) return;
      const pa = pos.get(a.id), pb = pos.get(b.id);
      let dx = pa.x - pb.x, dy = pa.y - pb.y; const d2 = Math.max(dx * dx + dy * dy, 40);
      const f = 52000 / d2, d = Math.sqrt(d2); dx /= d; dy /= d;
      pa.vx += dx * f * cool; pa.vy += dy * f * cool; pb.vx -= dx * f * cool; pb.vy -= dy * f * cool;
    }));
    edges.forEach((e) => {
      const pa = pos.get(e.from), pb = pos.get(e.to); if (!pa || !pb) return;
      const strong = e.kind === 'cites'; const rest = strong ? 190 : 250, k = strong ? 0.02 : 0.008;
      const dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.max(Math.hypot(dx, dy), 1), f = (d - rest) * k;
      pa.vx += (dx / d) * f; pa.vy += (dy / d) * f; pb.vx -= (dx / d) * f; pb.vy -= (dy / d) * f;
    });
    pos.forEach((p) => {
      p.vx += (w / 2 - p.x) * 0.004; p.vy += (h / 2 - p.y) * 0.004;
      p.x += Math.max(-24, Math.min(24, p.vx)); p.y += Math.max(-24, Math.min(24, p.vy));
      p.vx *= 0.6; p.vy *= 0.6;
      p.x = Math.max(70, Math.min(w - 70, p.x)); p.y = Math.max(60, Math.min(h - 70, p.y));
    });
  }
  // Fit the result to the canvas so small collections do not huddle in the middle.
  const xs = [...pos.values()].map((p) => p.x), ys = [...pos.values()].map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (n > 1) pos.forEach((p) => {
    p.x = x1 > x0 ? 100 + ((p.x - x0) / (x1 - x0)) * (w - 200) : w / 2;
    p.y = y1 > y0 ? 80 + ((p.y - y0) / (y1 - y0)) * (h - 190) : h / 2;
  });
  // Push apart any nodes that still sit too close, so circles and labels never collide.
  const MIN = 135, ids = [...pos.keys()];
  for (let it = 0; it < (n > 150 ? 20 : 80); it++) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = pos.get(ids[i]), b = pos.get(ids[j]);
    let dx = b.x - a.x, dy = b.y - a.y; let d = Math.hypot(dx, dy);
    if (d >= MIN) continue;
    if (d < 0.01) { dx = 1; dy = 0.3; d = Math.hypot(dx, dy); }
    const push = (MIN - d) / 2 + 0.5;
    a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push;
    [a, b].forEach((q) => { q.x = Math.max(80, Math.min(w - 80, q.x)); q.y = Math.max(70, Math.min(h - 110, q.y)); });
  }
  return pos;
}

export function relatedTo(paper, papers, edges) {
  const byId = new Map(papers.map((p) => [p.id, p])); const out = [];
  edges.forEach((e) => {
    if (e.from !== paper.id && e.to !== paper.id) return;
    const other = byId.get(e.from === paper.id ? e.to : e.from); if (!other) return;
    const rel = e.kind === 'cites' ? (e.from === paper.id ? 'Cited by this paper' : 'Cites this paper') : e.kind === 'author' ? `Shared author: ${e.shared.join(', ')}` : `Shares: ${e.shared.join(', ')}`;
    out.push({ paper: other, rel, kind: e.kind, basis: e.basis, direction: e.kind === 'cites' ? (e.from === paper.id ? 'out' : 'in') : null });
  });
  return out.sort((a, b) => (a.kind === 'cites' ? 0 : 1) - (b.kind === 'cites' ? 0 : 1));
}

/** Direct neighbours of a paper, split by citation direction. */
export function neighbours(id, edges) {
  const out = new Set(), inn = new Set(), rel = new Set(), auth = new Set();
  edges.forEach((e) => {
    if (e.kind === 'cites') { if (e.from === id) out.add(e.to); if (e.to === id) inn.add(e.from); }
    else { const set = e.kind === 'author' ? auth : rel; if (e.from === id) set.add(e.to); else if (e.to === id) set.add(e.from); }
  });
  return { references: [...out], citedBy: [...inn], related: [...rel], sharedAuthors: [...auth] };
}

/** Subset of the graph. opts: {bases:Set|null, topic, yearFrom, yearTo, showRelated, ids:Set|null}. Edges are kept only when both ends survive. */
export function filterGraph(papers, edges, { bases = null, topic = 'all', yearFrom = null, yearTo = null, showRelated = true, showAuthors = true, hideIsolated = false } = {}) {
  let ps = papers.filter((p) => (topic === 'all' || p.topic === topic) && (yearFrom == null || (p.year ?? 0) >= yearFrom) && (yearTo == null || (p.year ?? 1e9) <= yearTo));
  const ids = new Set(ps.map((p) => p.id));
  const es = edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (e.kind === 'related' ? showRelated : e.kind === 'author' ? showAuthors : (!bases || bases.has(e.basis))));
  if (hideIsolated) { const used = new Set(es.flatMap((e) => [e.from, e.to])); ps = ps.filter((p) => used.has(p.id)); }
  return { papers: ps, edges: es };
}

/** Descriptive statistics of the citation network INSIDE this collection (not the wider literature). */
export function networkStats(papers, edges) {
  const cit = edges.filter((e) => e.kind === 'cites');
  const n = papers.length; const inDeg = new Map(), outDeg = new Map();
  papers.forEach((p) => { inDeg.set(p.id, 0); outDeg.set(p.id, 0); });
  cit.forEach((e) => { outDeg.set(e.from, (outDeg.get(e.from) || 0) + 1); inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1); });
  // connected components over citation links (undirected)
  const parent = new Map(papers.map((p) => [p.id, p.id])); const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  cit.forEach((e) => parent.set(find(e.from), find(e.to)));
  const comps = new Set(papers.map((p) => find(p.id)));
  const byBasis = cit.reduce((a, e) => ({ ...a, [e.basis]: (a[e.basis] || 0) + 1 }), {});
  const top = [...inDeg.entries()].filter(([, d]) => d > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, d]) => ({ id, inDegree: d }));
  return {
    papers: n, citationLinks: cit.length, byBasis, keywordLinks: edges.filter((e) => e.kind === 'related').length, authorLinks: edges.filter((e) => e.kind === 'author').length,
    density: n > 1 ? cit.length / (n * (n - 1)) : 0, components: n ? comps.size : 0,
    isolated: papers.filter((p) => !inDeg.get(p.id) && !outDeg.get(p.id)).length, mostCitedInCollection: top,
  };
}

// Counts citation links that exist between the two topics in the current collection.
export function topicLinkCount(papers, edges, [ta, tb]) {
  const topic = new Map(papers.map((p) => [p.id, p.topic]));
  return edges.filter((e) => e.kind === 'cites' && ((topic.get(e.from) === ta && topic.get(e.to) === tb) || (topic.get(e.from) === tb && topic.get(e.to) === ta))).length;
}
