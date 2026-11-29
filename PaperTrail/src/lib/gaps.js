// Gap analysis over the USER'S OWN COLLECTION. It finds theme pairs that are each well represented but never
// appear together and are rarely linked by citations. That is a prompt for reading, NOT evidence of a gap in the field.

export const GAP_LABELS = {
  area: 'Underexplored area in this collection',
  direction: 'Potential research direction',
  question: 'Suggested research question',
  caveat: 'Evidence requiring further literature review',
};

export const GAP_METHOD = [
  'Themes are the topics and keywords attached to papers in your library (case-insensitive).',
  'A theme needs at least the minimum number of papers (default 2) to be compared, so single mentions are ignored.',
  'For each pair of themes we count papers that carry both, and citation links between the two groups of papers.',
  'A pair is listed when no paper carries both themes. Pairs with fewer citation links between the groups rank higher.',
  'Questions are generated from a fixed template that names the two themes. They are prompts, not findings.',
];

export const GAP_LIMITATIONS = [
  'A small personal library is a biased sample. Missing combinations may simply reflect what you have collected so far.',
  'Keywords and topics come from providers or your own entry and may be inconsistent, so related ideas can look unconnected.',
  'Citation links only count papers inside this library, and verified links depend on provider reference data being available.',
  'Nothing here shows that the wider literature lacks work on a combination. Search the literature before relying on any result.',
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const themesOf = (p) => { const m = new Map(); [p.topic, ...(p.keywords || [])].filter(Boolean).forEach((t) => { if (!m.has(t.toLowerCase())) m.set(t.toLowerCase(), t); }); return m; };

/**
 * opts: {minSupport=2, yearFrom, yearTo, theme (must include this theme), limit=12}
 * Returns [{id, a, b, supportA, supportB, papersA, papersB, crossLinks, coOccurrence, labels, explanation, question, searchQuery, sampleOnly}]
 */
export function analyseGaps(papers, edges, { minSupport = 2, yearFrom = null, yearTo = null, theme = null, limit = 12 } = {}) {
  const ps = papers.filter((p) => (yearFrom == null || (p.year ?? 0) >= yearFrom) && (yearTo == null || (p.year ?? 1e9) <= yearTo));
  const display = new Map(); const members = new Map();
  ps.forEach((p) => themesOf(p).forEach((label, key) => { display.set(key, label); if (!members.has(key)) members.set(key, new Set()); members.get(key).add(p.id); }));
  const keys = [...members.keys()].filter((k) => members.get(k).size >= minSupport).sort();
  const cites = edges.filter((e) => e.kind === 'cites');
  const byId = new Map(ps.map((p) => [p.id, p]));
  const out = [];
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const A = members.get(keys[i]), B = members.get(keys[j]);
    if (theme && ![display.get(keys[i]), display.get(keys[j])].includes(theme)) continue;
    let both = 0; A.forEach((id) => { if (B.has(id)) both++; });
    if (both > 0) continue;
    const cross = cites.filter((e) => (A.has(e.from) && B.has(e.to)) || (B.has(e.from) && A.has(e.to))).length;
    const a = display.get(keys[i]), b = display.get(keys[j]);
    const papersA = [...A].map((id) => byId.get(id)).filter(Boolean).slice(0, 3), papersB = [...B].map((id) => byId.get(id)).filter(Boolean).slice(0, 3);
    out.push({
      id: `gap-${slug(a)}--${slug(b)}`, a, b, supportA: A.size, supportB: B.size, papersA, papersB, crossLinks: cross, coOccurrence: 0,
      labels: [GAP_LABELS.area, GAP_LABELS.direction, GAP_LABELS.caveat],
      explanation: `“${a}” appears in ${A.size} papers and “${b}” in ${B.size}, but no paper in this collection carries both themes. ${cross === 0 ? 'No citation links connect the two groups either.' : `Only ${cross} citation link${cross === 1 ? '' : 's'} connect${cross === 1 ? 's' : ''} the two groups.`}`,
      question: `How do ${a.toLowerCase()} and ${b.toLowerCase()} relate to one another?`,
      searchQuery: `${a} ${b}`,
      sampleOnly: [...papersA, ...papersB].every((p) => p.demo),
      score: Math.min(A.size, B.size) * 10 - cross * 4 + Math.min(A.size, B.size) + Math.max(A.size, B.size) * 0.1,
    });
  }
  return out.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id)).slice(0, limit);
}

/** Themes available for the filter control, with paper counts. */
export function themeCounts(papers, minSupport = 2) {
  const c = new Map(); papers.forEach((p) => themesOf(p).forEach((label, key) => { const e = c.get(key) || { label, n: 0 }; e.n++; c.set(key, e); }));
  return [...c.values()].filter((e) => e.n >= minSupport).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}
