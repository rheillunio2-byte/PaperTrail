// Corpus analysis for Gap Explorer 2.0 and trends. Input: normalised works (metadata/normalize.js shape or library papers).
// Everything is derived from retrieved titles, keywords and ABSTRACTS only. Term detection is lexicon matching, which is
// approximate: it misses synonyms and can misread negations. Results are prompts for verification, never findings of absence.

const L = (...res) => res;
export const METHOD_LEXICON = {
  'Systematic review': L(/systematic review/i, /\bprisma\b/i), 'Meta-analysis': L(/meta-?analy/i), 'Scoping / literature review': L(/scoping review/i, /literature review/i, /narrative review/i),
  'Survey / questionnaire': L(/\bsurveys?\b/i, /questionnaire/i), 'Interviews': L(/interview/i), 'Focus groups': L(/focus group/i), 'Case study': L(/case stud/i),
  'Experiment / RCT': L(/randomi[sz]ed/i, /\bexperiment/i, /controlled trial/i), 'Quasi-experimental': L(/quasi-?experiment/i), 'Mixed methods': L(/mixed[- ]methods?/i),
  'Qualitative': L(/qualitative/i, /thematic analysis/i, /grounded theory/i), 'Quantitative': L(/quantitative/i, /regression/i, /structural equation/i),
  'Machine learning': L(/machine learning/i, /deep learning/i, /neural network/i), 'Content analysis': L(/content analysis/i), 'Longitudinal': L(/longitudinal/i),
};
export const POPULATION_LEXICON = {
  'Students': L(/\bstudents?\b/i, /\blearners?\b/i, /\bpupils?\b/i), 'Undergraduates': L(/undergraduate/i), 'Graduate students': L(/graduate students?/i, /postgraduate/i, /doctoral/i),
  'Teachers / educators': L(/\bteachers?\b/i, /\beducators?\b/i, /instructors?/i), 'Faculty / academics': L(/\bfaculty\b/i, /academic staff/i, /lecturers?/i),
  'Children': L(/\bchildren\b/i, /\bchild\b/i), 'Adolescents': L(/adolescen/i, /teenagers?/i), 'Older adults': L(/older adults?/i, /\belderly\b/i, /\bseniors?\b/i),
  'Patients': L(/\bpatients?\b/i), 'Nurses': L(/\bnurses?\b/i, /nursing students?/i), 'Healthcare workers': L(/health ?care (workers|professionals)/i, /clinicians?/i, /physicians?/i),
  'Employees / workers': L(/\bemployees?\b/i, /\bworkers?\b/i, /workforce/i), 'Managers / leaders': L(/\bmanagers?\b/i, /\bleaders?\b/i), 'SMEs / small businesses': L(/\bsmes?\b/, /small (and medium )?(enterprises?|businesses)/i, /entrepreneurs?/i),
  'Women': L(/\bwomen\b/i, /female/i),
};
const COUNTRIES = ['Philippines', 'Indonesia', 'Malaysia', 'Thailand', 'Vietnam', 'Singapore', 'Cambodia', 'Myanmar', 'Laos', 'India', 'Pakistan', 'Bangladesh', 'Sri Lanka', 'Nepal', 'China', 'Japan', 'South Korea', 'Taiwan', 'Hong Kong', 'Australia', 'New Zealand', 'United States', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Colombia', 'Peru', 'United Kingdom', 'Ireland', 'France', 'Germany', 'Spain', 'Italy', 'Portugal', 'Netherlands', 'Belgium', 'Sweden', 'Norway', 'Finland', 'Denmark', 'Poland', 'Russia', 'Turkey', 'Greece', 'Egypt', 'Nigeria', 'Ghana', 'Kenya', 'Ethiopia', 'South Africa', 'Tanzania', 'Uganda', 'Saudi Arabia', 'United Arab Emirates', 'Iran', 'Iraq', 'Israel', 'Jordan', 'Oman', 'Qatar'];
const REGIONS = ['Southeast Asia', 'South Asia', 'East Asia', 'Sub-Saharan Africa', 'Latin America', 'Middle East', 'Europe', 'Africa', 'Asia'];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const PLACE_LEXICON = { ...Object.fromEntries(COUNTRIES.map((c) => [c, L(new RegExp(`\\b${escRe(c)}\\b`, 'i'), ...(c === 'Philippines' ? [/\bFilipino/i, /\bPhilippine\b/i] : []), ...(c === 'United States' ? [/\bU\.?S\.?A?\b/, /\bAmerican\b/] : []), ...(c === 'United Kingdom' ? [/\bUK\b/, /\bBritain\b/i, /\bEngland\b/i] : []))])),
  ...Object.fromEntries(REGIONS.map((r) => [r, L(new RegExp(`\\b${escRe(r)}\\b`, 'i'))])) };
const LIMIT_RE = /(limitation|limited to|small sample|sample size|further (research|studies|work|investigation)|future (research|studies|work)|generali[sz]|should be (explored|investigated|examined)|remains? (unclear|unexplored|underexplored))/i;

export const detectTerms = (text, lexicon) => Object.entries(lexicon).filter(([, res]) => res.some((r) => r.test(text))).map(([label]) => label);
export const splitSentences = (text) => String(text || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z“"(])/).filter(Boolean);
const sentenceWith = (text, res) => splitSentences(text).find((s) => res.some((r) => r.test(s))) || '';
const cut = (s, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
export const workKey = (w) => (w.doi ? `doi:${w.doi}` : w.source?.id ? `id:${w.source.id}` : `t:${(w.title || '').toLowerCase()}`);

/** Detect methods, populations, places and stated limitations in one work. Abstract-less works get empty detections (not guesses). */
export function annotateWork(w) {
  const abstract = w.abstract || ''; const text = `${w.title || ''}. ${abstract}`;
  const hasAbstract = abstract.trim().length >= 80;
  return {
    key: workKey(w), hasAbstract,
    methods: hasAbstract ? detectTerms(text, METHOD_LEXICON) : [], populations: hasAbstract ? detectTerms(text, POPULATION_LEXICON) : [], places: hasAbstract ? detectTerms(text, PLACE_LEXICON) : [],
    limitations: hasAbstract ? splitSentences(abstract).filter((s) => LIMIT_RE.test(s)).map((s) => cut(s)) : [],
  };
}

const count = (items) => { const m = new Map(); items.forEach((k) => m.set(k, (m.get(k) || 0) + 1)); return m; };
const ranked = (map, n = 12) => [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);

/** Summarise a retrieved set of works. `query` terms are excluded from topic lists (they would dominate trivially). */
export function analyzeCorpus(works, { query = '', retrievedAt = null, total = null } = {}) {
  const ann = works.map((w) => ({ w, a: annotateWork(w) })); const q = query.toLowerCase();
  const isQ = (label) => { const l = label.toLowerCase(); return q.includes(l) || (l.length > 3 && l.split(/\s+/).every((t) => q.includes(t))); };
  const topicOf = (w) => [...new Set([w.topic, ...(w.keywords || [])].filter(Boolean))].filter((t) => !isQ(t));
  const topics = ranked(count(ann.flatMap(({ w }) => topicOf(w))), 15).map(([label, n]) => ({ label, n }));
  const mk = (sel) => ranked(count(ann.flatMap(({ a }) => sel(a))), 12).map(([label, n]) => ({ label, n }));
  const years = ranked(count(works.map((w) => w.year).filter(Boolean)), 100).map(([year, n]) => ({ year, n })).sort((a, b) => a.year - b.year);
  const limitations = ann.flatMap(({ w, a }) => a.limitations.slice(0, 1).map((sentence) => ({ title: w.title, year: w.year, doi: w.doi || '', sentence }))).slice(0, 15);
  const withAbstract = ann.filter(({ a }) => a.hasAbstract).length;
  return { n: works.length, total, withAbstract, retrievedAt, query, years, topics, methods: mk((a) => a.methods), populations: mk((a) => a.populations), places: mk((a) => a.places), limitations,
    notes: [`${withAbstract} of ${works.length} retrieved works had an abstract. Methods, populations, places and limitations were detected in those abstracts only.`, ...(total && total > works.length ? [`This is a sample of the ${total.toLocaleString()} works matching the query, not the full literature.`] : []), 'Detection uses keyword patterns, so synonyms are missed and negations can be misread.'] };
}

const DIMS = [['topic', 'Topic'], ['method', 'Method'], ['population', 'Population'], ['place', 'Place']];
const PAIRS = [['topic', 'method'], ['topic', 'population'], ['topic', 'place'], ['population', 'method'], ['method', 'place']];
const TEMPLATES = {
  'topic|method': (a, b) => [`What can be learned about ${a} using ${b.toLowerCase()} approaches?`, `How do findings on ${a} differ when studied with ${b.toLowerCase()} designs?`],
  'topic|population': (a, b) => [`How does ${a} relate to outcomes for ${b.toLowerCase()}?`, `What do ${b.toLowerCase()} report about ${a}?`],
  'topic|place': (a, b) => [`How is ${a} experienced in ${b}?`, `Do findings on ${a} from elsewhere hold in ${b}?`],
  'population|method': (a, b) => [`Can ${b.toLowerCase()} designs reveal new insights about ${a.toLowerCase()}?`],
  'method|place': (a, b) => [`Has ${a.toLowerCase()} research been carried out in ${b}?`],
};

/**
 * Find combinations that are each reasonably common in the retrieved corpus but (almost) never co-occur.
 * Returns suggestions with supporting works, evidence sentences, years and limitations. Wording is deliberately tentative.
 */
export function findCorpusGaps(works, { query = '', minSupport = 3, maxCo = 0, limit = 12 } = {}) {
  const ann = works.map((w) => ({ w, a: annotateWork(w) })); const q = query.toLowerCase();
  const labelsOf = (w, a, dim) => (dim === 'topic' ? [...new Set([w.topic, ...(w.keywords || [])].filter(Boolean))].filter((t) => !q.includes(t.toLowerCase())) : dim === 'method' ? a.methods : dim === 'population' ? a.populations : a.places);
  const pats = { method: METHOD_LEXICON, population: POPULATION_LEXICON, place: PLACE_LEXICON };
  const evid = (w, dim, label) => { const text = w.abstract || ''; const res = dim === 'topic' ? [new RegExp(escRe(label), 'i')] : pats[dim][label]; const s = sentenceWith(text, res || []); return s ? cut(s) : ''; };
  const out = [];
  for (const [d1, d2] of PAIRS) {
    const universe = ann.filter(({ a }) => (d1 === 'topic' && d2 === 'topic') || (d1 !== 'topic' || d2 !== 'topic') ? (d1 === 'topic' ? true : a.hasAbstract) && (d2 === 'topic' ? true : a.hasAbstract) : true);
    const members = (dim) => { const m = new Map(); universe.forEach(({ w, a }) => labelsOf(w, a, dim).forEach((l) => { if (!m.has(l)) m.set(l, []); m.get(l).push({ w, a }); })); return m; };
    const M1 = members(d1), M2 = members(d2);
    const A = [...M1.entries()].filter(([, v]) => v.length >= minSupport).sort((x, y) => y[1].length - x[1].length).slice(0, 10);
    const B = [...M2.entries()].filter(([, v]) => v.length >= minSupport).sort((x, y) => y[1].length - x[1].length).slice(0, 10);
    for (const [la, wa] of A) for (const [lb, wb] of B) {
      if (la === lb) continue;
      const keysB = new Set(wb.map((x) => x.a.key)); const co = wa.filter((x) => keysB.has(x.a.key)).length;
      if (co > maxCo) continue;
      const supA = wa.slice(0, 3), supB = wb.slice(0, 3); const years = [...wa, ...wb].map((x) => x.w.year).filter(Boolean);
      const lab = (d, l) => ({ type: d, label: l });
      out.push({
        id: `cg-${d1}-${la}--${d2}-${lb}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'), dims: [{ ...lab(d1, la), support: wa.length }, { ...lab(d2, lb), support: wb.length }], coOccurrence: co, universe: universe.length,
        labels: ['Potentially underexplored', 'Limited evidence found in the retrieved literature', 'Requires further literature verification'],
        title: `${la} × ${lb}`,
        why: `${wa.length} retrieved works involve ${d1 === 'topic' ? 'the topic ' : ''}“${la}” and ${wb.length} involve ${d2 === 'topic' ? 'the topic ' : ''}“${lb}”, but ${co === 0 ? 'none' : `only ${co}`} of the ${universe.length} works examined involve both. This may reflect the sample, the search wording or detection limits rather than a real gap.`,
        supporting: [{ side: la, works: supA.map(({ w }) => ({ title: w.title, year: w.year, doi: w.doi || '', evidence: evid(w, d1, la) })) }, { side: lb, works: supB.map(({ w }) => ({ title: w.title, year: w.year, doi: w.doi || '', evidence: evid(w, d2, lb) })) }],
        yearRange: years.length ? [Math.min(...years), Math.max(...years)] : null,
        questions: (TEMPLATES[`${d1}|${d2}`] || (() => []))(la, lb),
        limitations: [`Based on ${universe.length} retrieved works${d1 !== 'topic' || d2 !== 'topic' ? ' that have abstracts' : ''}, not the whole literature.`, 'Terms are matched by keyword patterns; synonyms and full-text details are not seen.', 'Absence in these results does not show that nothing has been published.'],
        score: Math.min(wa.length, wb.length) * 10 - co * 6 + (wa.length + wb.length) * 0.1,
      });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}

/** Share of retrieved works per year for one topic label (keywords/topic), with the total per year for context. */
export function topicTrend(works, topic) {
  const t = topic.toLowerCase(); const byYear = new Map();
  works.filter((w) => w.year).forEach((w) => { const e = byYear.get(w.year) || { year: w.year, total: 0, matching: 0 }; e.total++; if ([w.topic, ...(w.keywords || [])].some((k) => k && k.toLowerCase() === t)) e.matching++; byYear.set(w.year, e); });
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}
