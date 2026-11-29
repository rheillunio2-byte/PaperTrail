// Dashboard statistics. Everything is computed from the user's library; external citation counts are kept separate.
const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
const count = (items) => items.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());

export function computeInsights(papers, { now = Date.now() } = {}) {
  const real = papers.filter((p) => !p.demo);
  const byStatus = { 'to-read': 0, reading: 0, completed: 0, none: 0 };
  papers.forEach((p) => { byStatus[p.status] = (byStatus[p.status] || 0) + 1; });
  const years = [...count(papers.map((p) => p.year).filter(Boolean)).entries()].sort((a, b) => a[0] - b[0]).map(([year, n]) => ({ year, n }));
  const withCounts = papers.filter((p) => p.citationInfo);
  const dated = papers.filter((p) => p.addedAt).map((p) => p.addedAt.slice(0, 7)).sort();
  let run = 0; const growth = [...count(dated).entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, n]) => ({ month, added: n, total: (run += n) }));
  return {
    total: papers.length, sampleCount: papers.length - real.length,
    saved: papers.filter((p) => p.saved).length, byStatus, years,
    topTopics: top(count(papers.map((p) => p.topic).filter(Boolean)), 6).map(([topic, n]) => ({ topic, n })),
    topAuthors: top(count(papers.flatMap((p) => p.authors || [])), 6).map(([author, n]) => ({ author, n })),
    topKeywords: top(count(papers.flatMap((p) => p.keywords || [])), 8).map(([keyword, n]) => ({ keyword, n })),
    // External counts come from providers at a stated date; they are not derived from this library.
    externalCitations: { papersWithCounts: withCounts.length, total: withCounts.reduce((s, p) => s + p.citations, 0), max: withCounts.reduce((m, p) => Math.max(m, p.citations), 0), sources: [...new Set(withCounts.map((p) => p.citationInfo.source))], note: papers.length - withCounts.length ? `${papers.length - withCounts.length} paper(s) have no provider citation count and are excluded.` : '' },
    growth, recentlyAdded: [...papers].filter((p) => p.addedAt).sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 5),
    completionRate: papers.length ? byStatus.completed / papers.length : 0, generatedAt: new Date(now).toISOString(),
  };
}
