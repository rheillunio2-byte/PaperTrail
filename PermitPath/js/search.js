/* PermitPath search & filtering (pure; works in browser and Node). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.search = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const SYN = [
    [/\bmayor'?s?\b|\bbplo\b|\bbplo?d\b|business licen[sc]e/g, 'business permit mayors'],
    [/\bbfp\b|\bfire\b|\bfsic\b/g, 'fire safety bfp'],
    [/\bcarinderia\b|\brestaurant\b|\bcafe\b|\bbakery\b/g, 'food sanitary'],
    [/\bsole prop\w*\b/g, 'sole proprietorship dti'],
    [/\bopc\b/g, 'one person corporation sec'],
    [/\bpag-?ibig\b/g, 'pagibig'],
    [/\bpollution\b|\bdenr\b|\bemb\b/g, 'environment denr-emb'],
    [/\btin\b|\bvat\b|\binvoice\w*\b|\breceipt\w*\b/g, 'bir tax invoice']
  ];
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const tokens = s => norm(s).split(/[^a-z0-9'-]+/).filter(t => t.length > 1);
  function expand(q) { let s = norm(q); for (const [re, add] of SYN) if (re.test(s)) s += ' ' + add; re_reset(); return s; }
  function re_reset() { SYN.forEach(([re]) => { re.lastIndex = 0; }); }

  function buildIndex(data) {
    const idx = [];
    const agencyById = Object.fromEntries(data.agencies.map(a => [a.id, a]));
    for (const p of data.permits) {
      idx.push({
        type: 'permit', id: p.id, title: p.name, abbr: p.abbr || '', sub: p.agencyName, agencyId: p.agencyId, category: p.category,
        scope: p.scope, label: p.label, industries: p.industries || [], hasRenewal: !!(p.renewal || (p.renewalCycle && p.renewalCycle.type !== 'none')),
        t: { name: norm(p.name), abbr: norm(p.abbr), agency: norm(p.agencyName + ' ' + p.agencyId), body: norm([p.summary, p.overview, p.whoNeeds, p.purpose].join(' ')), steps: norm((p.steps || []).map(s => s.title).join(' ')), docs: norm((p.documents || []).join(' ')) }
      });
    }
    for (const a of data.agencies) {
      idx.push({ type: 'agency', id: a.id, title: `${a.name}${a.abbr ? ' (' + a.abbr + ')' : ''}`, abbr: a.abbr, sub: a.role, agencyId: a.id, t: { name: norm(a.name), abbr: norm(a.abbr), agency: '', body: norm(a.role), steps: '', docs: '' } });
    }
    for (const d of data.documents.documents) {
      idx.push({ type: 'document', id: d.id, title: d.name, sub: (data.documents.categories.find(c => c.id === d.category) || {}).name, category: d.category, t: { name: norm(d.name), abbr: '', agency: '', body: norm(d.proves + ' ' + d.obtain), steps: '', docs: '' } });
    }
    for (const i of data.industries) {
      idx.push({ type: 'industry', id: i.id, title: i.name, sub: i.description, t: { name: norm(i.name), abbr: '', agency: '', body: norm(i.description + ' ' + (i.examples || []).join(' ')), steps: '', docs: '' } });
    }
    const cdo = data.lgus && data.lgus.cdo;
    if (cdo) {
      const items = [
        ['Cagayan de Oro: new business permit', 'Local guide · Business Permits and Licensing Division', 'cdo new application b.o.s.s. bponline bpld'],
        ['Cagayan de Oro: business permit renewal', 'Local guide · renewal kiosk and online', 'cdo renewal renew kiosk billing'],
        ['Cagayan de Oro: business retirement', 'Local guide · City Finance', 'cdo retire retirement closure'],
        ['Cagayan de Oro: offices and portals', 'Local guide · BPLD, City Treasurer, portals', 'cdo portal online offices treasurer']
      ];
      items.forEach((it, n) => idx.push({ type: 'local', id: 'cdo', title: it[0], sub: it[1], scope: 'local', t: { name: norm(it[0]), abbr: '', agency: '', body: norm(it[2]), steps: '', docs: '' } }));
    }
    idx.forEach(e => { e.agency = agencyById[e.agencyId] || null; });
    return idx;
  }

  function scoreEntry(e, qs, toks) {
    let s = 0; const t = e.t;
    if (t.name === qs || (t.abbr && t.abbr === qs)) s += 60;
    if (t.name.includes(qs)) s += 30;
    if (t.abbr && t.abbr.split(/[^a-z0-9]+/).includes(qs)) s += 25;
    for (const k of toks) {
      let hit = 0;
      if (t.name.includes(k)) hit += 10;
      if (t.abbr && t.abbr.includes(k)) hit += 8;
      if (t.agency && t.agency.includes(k)) hit += 5;
      if (t.body.includes(k)) hit += 3;
      if (t.steps && t.steps.includes(k)) hit += 2;
      if (t.docs && t.docs.includes(k)) hit += 1.5;
      if (!hit) return 0; // every token must match somewhere
      s += hit;
    }
    const typeBoost = { permit: 3, local: 2, document: 1, agency: 1, industry: 1 };
    return s + (typeBoost[e.type] || 0);
  }

  function search(index, query, opts) {
    opts = opts || {};
    const qs = norm(query).trim();
    if (!qs) return [];
    const toks = [...new Set(tokens(expand(query)))];
    const out = [];
    for (const e of index) {
      if (opts.types && !opts.types.includes(e.type)) continue;
      const sc = scoreEntry(e, qs, tokens(query).length ? tokens(query) : toks);
      if (sc > 0) out.push({ entry: e, score: sc });
    }
    // fallback: allow synonym-expanded tokens if strict pass found nothing
    if (!out.length) for (const e of index) {
      if (opts.types && !opts.types.includes(e.type)) continue;
      const sc = scoreEntry(e, qs, toks);
      if (sc > 0) out.push({ entry: e, score: sc * 0.7 });
    }
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, opts.limit || 30);
  }

  /** Filters for the permit directory. All keys optional; 'all' or '' = no filter. */
  function filterPermits(permits, f) {
    f = f || {};
    const on = v => v && v !== 'all';
    return permits.filter(p => {
      if (on(f.agency) && p.agencyId !== f.agency) return false;
      if (on(f.category) && p.category !== f.category) return false;
      if (on(f.label) && p.label !== f.label) return false;
      if (on(f.scope) && p.scope !== f.scope) return false;
      if (on(f.industry) && !((p.industries || []).includes(f.industry) || (p.industries || []).includes('all') && f.includeAll)) return false;
      if (on(f.kind)) {
        const hasRenewal = !!(p.renewal || (p.renewalCycle && ['annual', 'fixed'].includes(p.renewalCycle.type)));
        if (f.kind === 'renewal' && !hasRenewal) return false;
        if (f.kind === 'new' && !(p.steps && p.steps.length)) return false;
      }
      if (on(f.applicability)) {
        const map = { general: ['generally'], conditional: ['conditional', 'industry', 'lgu', 'employer'], optional: ['optional'] };
        if (!(map[f.applicability] || [f.applicability]).includes(p.label)) return false;
      }
      if (f.q) {
        const hits = search(buildIndexLite([p]), f.q, { limit: 1 });
        if (!hits.length) return false;
      }
      return true;
    });
  }
  function buildIndexLite(permits) { return buildIndex({ permits, agencies: [], documents: { documents: [], categories: [] }, industries: [], lgus: {} }); }

  const SUGGESTED = ['mayor\'s permit', 'barangay clearance', 'fire safety', 'sanitary permit', 'BIR registration', 'DTI business name', 'FDA license', 'employer registration', 'environmental', 'renewal'];
  return { buildIndex, search, filterPermits, norm, tokens, SUGGESTED };
});
