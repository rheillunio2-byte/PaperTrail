/* Directory, permit guides, agencies, local guide, sources */
(function () {
  const PP = window.PP, { $, $$, esc, ic, D, byId } = PP; const L = PP.logic;
  const V = PP.views = PP.views || {};
  const CATS = { entity: 'Business registration', local: 'Local government', tax: 'Tax', safety: 'Fire, health and safety', environment: 'Environment', industry: 'Industry-specific', employer: 'Employer', incentive: 'Incentives' };
  const LABEL_HELP = { generally: 'Most operating businesses need this.', conditional: 'Applies only in certain situations. Not every business needs it.', industry: 'Applies only to specific industries or regulated activities.', lgu: 'Set by your city or municipality, so requirements differ by LGU.', employer: 'Applies if you hire employees.', optional: 'Optional or incentive-related. Not an operating permit.' };
  const F = { q: '', agency: 'all', industry: 'all', category: 'all', label: 'all', scope: 'all', kind: 'all' };
  const nullText = 'Not confirmed from an official source. Confirm current requirements with the issuing agency.';
  PP.CATS = CATS;

  const card = (p, i) => `<a class="card lift perm" style="--i:${Math.min(i, 12)}" href="#/permit/${p.id}" aria-label="${esc(p.name)}">
    <div class="agency-line">${ic('bldg')} ${esc(p.agencyName)}</div><h3>${esc(p.name)}${p.abbr ? ` <span class="muted" style="font:500 14px var(--font-sans)">(${esc(p.abbr)})</span>` : ''}</h3><p>${esc(p.summary)}</p>
    <div class="meta">${PP.tierBadge(p.label)}${PP.scopeBadge(p.scope)}${PP.verifBadge(p.verification)}</div></a>`;

  function results(root) {
    const idx = V._idx || (V._idx = PP.search.buildIndex(D));
    let list = D.permits;
    if (F.q.trim()) { const hits = PP.search.search(idx, F.q, { types: ['permit'], limit: 60 }); const ids = new Set(hits.map(h => h.entry.id)); list = hits.map(h => byId[h.entry.id]); }
    list = PP.search.filterPermits(list, Object.assign({}, F, { q: '', includeAll: false }));
    if (F.industry !== 'all') list = list.filter(p => (p.industries || []).includes(F.industry) || ((p.industries || []).includes('all') && ['entity', 'local', 'tax', 'employer'].includes(p.category)));
    const active = Object.entries(F).filter(([k, v]) => k !== 'q' && v !== 'all');
    $('#permCount', root).textContent = `${list.length} of ${D.permits.length} records`;
    $('#permGrid', root).innerHTML = list.length ? list.map(card).join('') : PP.empty('No matching permits', 'Try fewer filters or a different word. You can also ask Ask Permit.', '<button class="btn btn-ghost" id="clearF" type="button">Clear filters</button>');
    $('#activeF', root).innerHTML = active.map(([k, v]) => `<button class="tab on" data-clear="${k}" type="button" aria-label="Remove filter ${esc(k)}">${esc(({ agency: (PP.agencyById[v] || {}).abbr, category: CATS[v], label: PP.roadmap.TIER_LABEL[v], scope: v === 'local' ? 'Local' : 'National', kind: v === 'new' ? 'New application' : 'Has renewal rules', industry: (PP.roadmap.INDUSTRIES.find(i => i[0] === v) || [])[1] })[k] || v)} ×</button>`).join('') + (active.length ? '<button class="linkbtn small" id="clearAll" type="button">Clear all</button>' : '');
    const c = $('#clearF', root); if (c) c.onclick = clearAll;
    $$('[data-clear]', root).forEach(b => b.onclick = () => { F[b.dataset.clear] = 'all'; syncControls(root); results(root); });
    const ca = $('#clearAll', root); if (ca) ca.onclick = clearAll;
    function clearAll() { Object.assign(F, { agency: 'all', industry: 'all', category: 'all', label: 'all', scope: 'all', kind: 'all' }); syncControls(root); results(root); }
  }
  function syncControls(root) { for (const k of Object.keys(F)) { const el = $('#f_' + k, root); if (el) el.value = F[k]; } $$('[data-cat]', root).forEach(b => b.setAttribute('aria-pressed', String(F.category === b.dataset.cat))); }

  V.directory = {
    title: 'Permit and Registration Directory',
    render(args, query) {
      if (query && Object.keys(query).length) for (const k of Object.keys(F)) if (query[k]) F[k] = query[k];
      const agencies = D.agencies.filter(a => D.permits.some(p => p.agencyId === a.id));
      const sel = (id, label, opts) => `<div><label class="sr-only" for="f_${id}">${label}</label><select id="f_${id}"><option value="all">${label}: all</option>${opts.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select></div>`;
      return `<div class="page-head view-enter"><div class="eyebrow">Plan and learn</div><h1 id="h1" tabindex="-1">Permit and registration <em>directory</em></h1><p>${D.permits.length} registrations, permits, clearances and compliance obligations. A label shows whether each is generally required, conditional, industry-specific, set by your LGU, employer-related or optional. Nobody needs all of them.</p></div>
      <div class="searchbox">${ic('search')}<label class="sr-only" for="f_q">Search the directory</label><input id="f_q" type="search" placeholder="Search by name, agency, document or step" autocomplete="off" value="${esc(F.q)}"></div>
      <div class="chips" aria-label="Suggested searches"><span class="small muted" style="align-self:center">Try:</span>${PP.search.SUGGESTED.map(s => `<button class="tab" type="button" data-sugg="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="tabs" role="group" aria-label="Category"><button class="tab" data-cat="all" aria-pressed="true" type="button">All categories</button>${Object.entries(CATS).map(([k, v]) => `<button class="tab" data-cat="${k}" aria-pressed="false" type="button">${v}</button>`).join('')}</div>
      <div class="filters">${sel('agency', 'Agency', agencies.map(a => [a.id, a.abbr + ': ' + a.name]))}${sel('industry', 'Industry', PP.roadmap.INDUSTRIES)}${sel('label', 'Applicability', Object.entries(PP.roadmap.TIER_LABEL))}${sel('scope', 'Location scope', [['national', 'National'], ['local', 'Local (LGU)']])}${sel('kind', 'Application type', [['new', 'New application guide'], ['renewal', 'Has renewal rules']])}</div>
      <div class="row between" style="margin-bottom:12px"><div class="chips" id="activeF" style="margin:0"></div><span class="small muted" id="permCount" aria-live="polite"></span></div>
      ${PP.S.lgu.id === 'cdo' ? `<div class="notice info mb">${ic('info')}<p>Your location is Cagayan de Oro City. Local permits link to the <a href="#/location">Cagayan de Oro local guide</a>, shown separately from national rules.</p></div>` : ''}
      <div class="perm-grid stagger" id="permGrid"></div>`;
    },
    after(root) {
      syncControls(root); results(root); PP.animateIn(root);
      let t; $('#f_q', root).addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; results(root); }, 120); });
      $$('select[id^="f_"]', root).forEach(s => s.addEventListener('change', () => { F[s.id.slice(2)] = s.value; results(root); }));
      $$('[data-cat]', root).forEach(b => b.addEventListener('click', () => { F.category = b.dataset.cat; syncControls(root); results(root); }));
      $$('[data-sugg]', root).forEach(b => b.addEventListener('click', () => { F.q = b.dataset.sugg; $('#f_q', root).value = F.q; results(root); }));
    }
  };

  function docChecklistText(p) {
    return `${p.name}\n${p.agencyName}\nPreparation checklist (PermitPath, ${L.today()})\n\n${(p.documents || []).map(d => '[ ] ' + d).join('\n')}\n\nSteps:\n${(p.steps || []).map((s, i) => `${i + 1}. ${s.title}: ${s.detail}`).join('\n')}\n\nThis is a preparation guide, not an official requirements list. ${p.confirmNote || 'Confirm current requirements with the issuing agency.'}\nOfficial page: ${p.officialUrl || 'n/a'}\n`;
  }
  const cdoPanel = p => {
    const c = D.lgus.cdo; if (PP.S.lgu.id !== 'cdo') return '';
    const m = { 'mayors-permit': () => `<p>${esc(c.newApplication.summary)}</p><p><b>Renewal:</b> ${esc(c.renewal.summary)}</p>`, 'barangay-clearance': () => `<p>${esc(c.barangayClearance.summary)}</p><ul>${c.barangayClearance.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`, 'business-retirement': () => `<p>${esc(c.retirement.summary)}</p>`, 'building-permit': () => `<p>${esc(c.regulatoryClearances[1].note)}</p>`, 'occupancy-permit': () => `<p>${esc(c.regulatoryClearances[1].note)}</p>`, 'sanitary-permit': () => `<p>${esc(c.regulatoryClearances[2].note)}</p>`, 'health-certificate': () => `<p>${esc(c.regulatoryClearances[2].note)}</p>` }[p.id];
    if (!m) return '';
    return `<section class="card mb" style="border-color:var(--c-correction)"><div class="row between"><h3 style="font-size:20px">Local: Cagayan de Oro City</h3>${PP.badge('Local guidance, not national', 'scope-local')}</div>${m()}<p class="small"><a href="#/location">Open the full Cagayan de Oro guide</a>. ${esc(c.confirmNote)}</p></section>`;
  };

  V.permit = {
    title: 'Permit guide',
    render(args) {
      const p = byId[args[0]];
      if (!p) return `<div class="crumbs"><a href="#/directory">Directory</a></div>${PP.empty('Permit not found', 'That record does not exist. It may have been renamed.', '<a class="btn" href="#/directory">Back to the directory</a>')}`;
      V.permit.title = p.name;
      const S = PP.S; const ps = L.permitStatus(p.id, S.applications);
      const sec = (title, body, open) => `<details class="acc" ${open ? 'open' : ''}><summary>${title}</summary><div class="acc-body">${body}</div></details>`;
      const val = (v, fb) => v ? `<p>${esc(v)}</p>` : `<p class="muted">${esc(fb || nullText)}</p>`;
      const list = a => a && a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
      const docs = (p.documents || []);
      const related = (p.related || []).map(id => byId[id]).filter(Boolean);
      const cdoBlock = cdoPanel(p);
      return `
      <div class="crumbs"><a href="#/directory">Directory</a> / ${esc(CATS[p.category] || '')}</div>
      <header class="detail-head view-enter"><div class="eyebrow">${esc(p.agencyName)}</div><h1 id="h1" tabindex="-1">${esc(p.name)}${p.abbr ? ` <span style="font:500 .5em var(--font-sans);opacity:.8">(${esc(p.abbr)})</span>` : ''}</h1><p>${esc(p.summary)}</p>
        <div class="row" style="margin-top:14px">${PP.tierBadge(p.label)}${PP.scopeBadge(p.scope)}${PP.verifBadge(p.verification)}</div><p class="small" style="margin:12px 0 0;opacity:.85">${esc(LABEL_HELP[p.label])}</p></header>
      <div class="detail-layout">
        <div>
          ${cdoBlock}
          ${sec('1. Overview', val(p.overview), true)}
          ${sec('2. Purpose', val(p.purpose))}
          ${sec('3. Who needs it', `${val(p.whoNeeds)}<p><b>Possible exemptions:</b> ${p.exemptions ? esc(p.exemptions) : 'No exemption is recorded because none is supported by an official source we read. Ask the issuing agency.'}</p>`, true)}
          ${sec('4. When to apply', val(p.whenToApply))}
          ${sec('5. Eligibility', val(p.eligibility, 'No specific eligibility rule recorded.'))}
          ${sec(`6. Documentary requirements${docs.length ? ` (${docs.length})` : ''}`, `${list(docs) || `<p class="muted">${nullText}</p>`}<div class="row no-print" style="margin-top:10px"><button class="btn btn-ghost btn-sm" data-dl type="button">${ic('down')} Download checklist</button><button class="btn btn-ghost btn-sm" data-print type="button">Print</button></div>`, true)}
          ${sec('7. Where to apply', `${val(p.whereToApply)}${p.officialUrl ? `<p>${PP.link(p.officialUrl, 'Official page')}</p>` : '<p class="muted">No single official application page is recorded for this item.</p>'}`)}
          ${sec('8. Application steps', `<ol class="trail">${(p.steps || []).map((s, i) => { const st = typeof s === 'string' ? { title: s, detail: '' } : s; return `<li><span class="node" aria-hidden="true">${i + 1}</span><h4>${esc(st.title.replace(/^\d+\.\s*/, ''))}</h4><div class="sub">${esc(st.detail)}</div></li>`; }).join('') || `<li class="muted">${nullText}</li>`}</ol>`, true)}
          ${sec('9. Assessment and payment', val(p.assessment, 'No assessment or payment notes recorded.'))}
          ${sec('10. Inspection', val(p.inspection, 'No inspection step recorded for this item.'))}
          ${sec('11 and 12. Processing time and fees', `<p><b>Processing time:</b> ${p.processing ? esc(p.processing) : 'No officially published processing time recorded.'}</p><p><b>Fees:</b> ${p.fees ? esc(p.fees) : 'No officially published fee recorded. PermitPath does not guess fees.'}</p>`)}
          ${sec('13. Validity and renewal', `<p><b>Validity:</b> ${p.validity ? esc(p.validity) : 'Not confirmed.'}</p><p><b>Renewal:</b> ${p.renewal ? esc(p.renewal) : esc((p.renewalCycle && p.renewalCycle.note) || 'No renewal rule confirmed.')}</p>`)}
          ${sec('14. Common mistakes', list(p.commonMistakes) || '<p class="muted">None recorded.</p>')}
          ${sec('15. Official resources and laws', `<h4 style="font:600 14px var(--font-sans);margin-bottom:8px">Sources</h4>${PP.sourceList(p.sources)}${(p.laws || []).length ? `<h4 style="font:600 14px var(--font-sans);margin:14px 0 8px">Relevant laws and guidelines</h4><ul>${p.laws.map(l => `<li>${l.url ? PP.link(l.url, l.title) : esc(l.title)}</li>`).join('')}</ul>` : ''}`, true)}
          ${sec('16. Last verified', `<p>${esc(PP.fmtDate(p.lastVerified) || 'Unknown')} · ${PP.verifBadge(p.verification)}</p><p class="small muted">${p.verification === 'verified' ? 'Main steps and documents were checked against an official page.' : p.verification === 'partial' ? 'Some parts were checked against official pages; others describe the general process.' : 'Not fully verified. Use as a starting point only.'} ${esc(p.confirmNote || '')}</p>`)}
          ${related.length ? `<h3 style="font-size:20px;margin:24px 0 10px">Related</h3><div class="chips">${related.map(r => `<a class="tab" href="#/permit/${r.id}" style="text-decoration:none">${esc(r.abbr || r.name)}</a>`).join('')}</div>` : ''}
        </div>
        <aside class="stack sticky">
          <section class="card"><div class="eyebrow plain">Your status</div><div style="margin:8px 0 12px">${PP.statusBadge(ps.status)}</div>
            ${ps.app ? `<a class="btn btn-ghost" style="width:100%" href="#/applications">View in tracker</a>` : `<button class="btn" style="width:100%" id="trackBtn" type="button">${ic('plus')} Track this application</button>`}
            <p class="small muted" style="margin:10px 0 0">Tracking is user-maintained. PermitPath cannot see government systems.</p></section>
          <section class="card"><dl class="kv">
            <div><dt>Agency</dt><dd>${esc(p.agencyName)}</dd></div><div><dt>Where</dt><dd>${esc(p.whereToApply || 'See official page')}</dd></div>
            <div><dt>Fees</dt><dd>${p.fees ? esc(p.fees.slice(0, 140)) + (p.fees.length > 140 ? '…' : '') : 'Not officially confirmed'}</dd></div><div><dt>Validity</dt><dd>${p.validity ? esc(p.validity.slice(0, 120)) : 'Not confirmed'}</dd></div></dl>
            ${p.officialUrl ? `<p style="margin:14px 0 0"><a class="btn btn-gold" style="width:100%" href="${esc(p.officialUrl)}" target="_blank" rel="noopener noreferrer">Official page ${ic('ext')}</a></p>` : ''}
            <button class="btn btn-ghost mt" style="width:100%" id="askBtn" type="button">${ic('chat')} Ask Permit about this</button></section>
          <p class="small muted">${esc(p.confirmNote || 'Confirm current requirements with the issuing agency.')}</p>
        </aside>
      </div>`;
    },
    after(root, args) {
      const p = byId[args[0]]; if (!p) return; PP.animateIn(root);
      const tb = $('#trackBtn', root); if (tb) tb.onclick = () => PP.openApplicationModal({ permitId: p.id });
      $('#askBtn', root).onclick = () => PP.openAssistant(`How does ${p.abbr || p.name} work?`);
      $('[data-dl]', root) && ($('[data-dl]', root).onclick = () => PP.download(`${p.id}-checklist.txt`, docChecklistText(p)));
      $('[data-print]', root) && ($('[data-print]', root).onclick = () => { $$('details.acc', root).forEach(d => d.open = true); window.print(); });
    }
  };

  V.agencies = {
    title: 'Agencies',
    render() {
      return `<div class="page-head view-enter"><div class="eyebrow">Who handles what</div><h1 id="h1" tabindex="-1">Government <em>agencies</em></h1><p>Which office issues which permit. Agency links are the official sites; some could not be opened during PermitPath's research and are marked.</p></div>
      <div class="grid g3 stagger">${D.agencies.map((a, i) => { const n = D.permits.filter(p => p.agencyId === a.id).length; return `<article class="card lift" style="--i:${Math.min(i, 12)}"><div class="eyebrow plain">${esc(a.abbr)}</div><h3 style="font-size:19px;margin:6px 0">${esc(a.name)}</h3><p class="small muted">${esc(a.role)}</p><div class="row between"><span class="small">${n} record${n === 1 ? '' : 's'}</span><span class="row" style="gap:6px">${n ? `<a class="btn btn-ghost btn-sm" href="#/directory?agency=${a.id}">View</a>` : ''}${a.url ? `<a class="btn btn-ghost btn-sm" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Website ${ic('ext')}</a>` : ''}</span></div><p class="small muted" style="margin:8px 0 0">${esc(a.urlNote || '')}</p></article>`; }).join('')}</div>`;
    },
    after(root) { PP.animateIn(root); }
  };

  /* ---- Location: modal + local guide ---- */
  PP.openLocationModal = function () {
    const S = PP.S, cur = S.lgu;
    PP.modal({
      eyebrow: 'Location', title: 'Where will your business operate?', submit: 'Apply location',
      body: `<div class="choices"><label class="choice"><input type="radio" name="lgu" value="cdo" ${cur.id === 'cdo' ? 'checked' : ''}><span><strong>Cagayan de Oro City, Misamis Oriental</strong><small>Local guide available (labeled separately from national rules)</small></span></label>
      <label class="choice"><input type="radio" name="lgu" value="other" ${cur.id === 'other' ? 'checked' : ''}><span><strong>Another city or municipality</strong><small>You get national guidance plus a pointer to your local BPLO. No local rules are assumed.</small></span></label></div>
      <div id="otherFields" class="mt" ${cur.id === 'other' ? '' : 'hidden'}><div class="field"><label for="lc">City or municipality</label><input id="lc" name="city" type="text" value="${PP.esc(cur.id === 'other' ? cur.city : '')}"></div><div class="field"><label for="lp">Province</label><input id="lp" name="province" type="text" value="${PP.esc(cur.province || '')}"></div><div class="field"><label for="lr">Region</label><select id="lr" name="region"><option value="">Select region</option>${PP.roadmap.REGIONS.map(r => `<option ${cur.region === r ? 'selected' : ''}>${PP.esc(r)}</option>`).join('')}</select></div></div>`,
      onOpen(box) { $$('input[name=lgu]', box).forEach(r => r.addEventListener('change', () => { $('#otherFields', box).hidden = r.value !== 'other' || !r.checked; })); },
      onSubmit(fd) {
        const id = fd.get('lgu'); if (!id) { PP.toast('Choose a location first.', 'warn'); return false; }
        if (id === 'other' && !String(fd.get('city')).trim()) { PP.toast('Enter your city or municipality.', 'warn'); return false; }
        S.lgu = id === 'cdo' ? { id: 'cdo', city: 'Cagayan de Oro City', province: 'Misamis Oriental', region: 'Region X (Northern Mindanao)' } : { id: 'other', city: String(fd.get('city')).trim(), province: String(fd.get('province')).trim(), region: fd.get('region') || '' };
        if (S.profile) { Object.assign(S.profile.answers, { lgu: S.lgu.id, city: S.lgu.city, province: S.lgu.province, region: S.lgu.region }); }
        PP.logAct('Location set to ' + (S.lgu.city)); PP.save(); PP.refreshShell(); PP.toast('Location updated'); PP.rerender();
      }
    });
  };

  V.location = {
    title: 'Local guidance',
    render() {
      const S = PP.S;
      if (S.lgu.id !== 'cdo') return `<div class="page-head view-enter"><div class="eyebrow">Local guidance</div><h1 id="h1" tabindex="-1">Local <em>requirements</em></h1><p>PermitPath starts with national rules, then adds city-specific guides. ${S.lgu.id === 'other' ? `A guide for ${esc(S.lgu.city)} is not available yet.` : 'Choose your location to see what is available.'}</p></div>
      <div class="grid g2"><section class="card"><h3>Find your local rules</h3><ol class="plain-list"><li>Contact your city or municipal Business Permits and Licensing Office (BPLO).</li><li>Ask for the current Citizen's Charter checklist for new applications and renewals.</li><li>Ask which barangay, zoning, fire, health and sanitary clearances come first.</li></ol><p class="small muted">${PP.link('https://business.gov.ph/', 'Philippine Business Hub')} lists national guidance.</p><button class="btn" id="chooseLoc" type="button">Choose a location</button></section>
      <section class="card"><h3>Available local guides</h3><p>Cagayan de Oro City is the first local guide. More LGUs can be added by contributors. See the README.</p><button class="btn btn-ghost" id="useCdo" type="button">Use Cagayan de Oro</button></section></div>`;
      const c = D.lgus.cdo; const steps = a => `<ol class="trail">${a.map((s, i) => `<li><span class="node" aria-hidden="true">${i + 1}</span><h4>${esc(s.title)}</h4><div class="sub">${esc(s.detail)}</div></li>`).join('')}</ol>`;
      return `<div class="page-head view-enter"><div class="eyebrow">${esc(c.lgu.province)} · ${esc(c.lgu.region)}</div><h1 id="h1" tabindex="-1">Cagayan de Oro <em>City</em></h1><p>Local guidance for business permits, kept separate from national requirements. It applies to this city only.</p></div>
      <div class="notice mb">${ic('info')}<p><b>${PP.badge(c.verification === 'partial' ? 'Partly verified' : c.verification, 'v-partial')}</b> Last verified ${esc(PP.fmtDate(c.lastVerified))}. Fees and processing times are not listed because the city's Citizen's Charter text could not be read during research. ${esc(c.confirmNote)}</p></div>
      <div class="grid g-main"><div class="stack">
        <section class="card"><h3>New business permit</h3><p>${esc(c.newApplication.summary)}</p>${steps(c.newApplication.steps)}<ul class="small muted">${c.newApplication.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>
        <section class="card"><h3>Business permit renewal</h3><p>${esc(c.renewal.summary)}</p>${steps(c.renewal.steps)}<h4 style="font:600 14px var(--font-sans)">Documents for businesses newly registered last year</h4><ul>${c.renewal.documents.map(d => `<li>${esc(d)}</li>`).join('')}</ul><p class="small muted">Renewal schedule: ${c.renewal.schedule ? esc(c.renewal.schedule) : 'not confirmed. Ask the BPLD.'}</p></section>
        <section class="card"><h3>Barangay clearance</h3><p>${esc(c.barangayClearance.summary)}</p><ul>${c.barangayClearance.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>
        <section class="card"><h3>Regulatory clearances to check</h3><ul>${c.regulatoryClearances.map(r => `<li><b>${esc(r.name)}</b> (${esc(r.office)}). ${esc(r.note)}</li>`).join('')}</ul></section>
        <section class="card"><h3>Business retirement</h3><p>${esc(c.retirement.summary)}</p><p class="small muted">${c.retirement.steps.length ? '' : 'Steps are not published on the page we read. Ask the BPLD or City Finance Department.'}</p></section>
        <section class="card"><h3>Known gaps in this guide</h3><ul>${c.gaps.map(g => `<li>${esc(typeof g === 'string' ? g : g.text || JSON.stringify(g))}</li>`).join('')}</ul></section>
      </div>
      <aside class="stack sticky"><section class="card"><h3 style="font-size:19px">Offices</h3><ul class="plain-list small">${c.offices.map(o => `<li><b>${o.url ? PP.link(o.url, o.name) : esc(o.name)}</b><br>${esc(o.role)}</li>`).join('')}</ul></section>
        <section class="card"><h3 style="font-size:19px">Portals</h3><ul class="src-list">${c.portals.map(o => `<li><span class="src-dot ${esc(o.status)}" aria-hidden="true"></span><span>${PP.link(o.url, o.title)}<span class="src-state">${esc(PP.srcStatusText[o.status] || o.status)}</span></span></li>`).join('')}</ul><p class="small muted">${esc(c.onlineAvailability)}</p></section>
        <section class="card"><h3 style="font-size:19px">Sources</h3>${PP.sourceList(c.sources)}</section></aside></div>`;
    },
    after(root) { PP.animateIn(root); const a = $('#chooseLoc', root); if (a) a.onclick = PP.openLocationModal; const b = $('#useCdo', root); if (b) b.onclick = () => { PP.S.lgu = { id: 'cdo', city: 'Cagayan de Oro City', province: 'Misamis Oriental', region: 'Region X (Northern Mindanao)' }; PP.save(); PP.refreshShell(); PP.rerender(); }; }
  };

  V.sources = {
    title: 'How we verify',
    render() {
      const all = D.permits.flatMap(p => p.sources); const st = all.reduce((m, s) => (m[s.status] = (m[s.status] || 0) + 1, m), {});
      const ver = D.permits.reduce((m, p) => (m[p.verification] = (m[p.verification] || 0) + 1, m), {});
      return `<div class="page-head view-enter"><div class="eyebrow">Transparency</div><h1 id="h1" tabindex="-1">How PermitPath <em>verifies</em></h1><p>A compliance guide is only useful if it is honest about what it knows. This page explains how records are built and where the gaps are.</p></div>
      <div class="grid g3 mb"><div class="card stat"><span class="k">Verified records</span><span class="v">${ver.verified || 0}</span><span class="f">Main steps checked against an official page</span></div><div class="card stat"><span class="k">Partly verified</span><span class="v">${ver.partial || 0}</span><span class="f">Some details are general knowledge of the process</span></div><div class="card stat"><span class="k">Unverified</span><span class="v">${ver.unverified || 0}</span><span class="f">Starting points only. Check with the agency</span></div></div>
      <div class="grid g2"><section class="card"><h3>Our rules</h3><ul><li>Every record lists its sources, with the agency and verification date.</li><li>Official sources are preferred over blogs and commercial guides.</li><li>Fees, processing times, forms and exemptions are shown only when an official source states them. Otherwise they are blank.</li><li>Nothing is presented as required for everyone. Each record carries an applicability label.</li><li>Local rules are labeled separately from national rules.</li><li>Source links that could not be opened during research are flagged. ${st.unreachable || 0} of ${all.length} source links are currently flagged.</li></ul></section>
      <section class="card"><h3>What PermitPath is not</h3><ul><li>Not a government agency, and not affiliated with one.</li><li>Not legal or tax advice, and not a legal determination of what you need.</li><li>Not connected to government systems. Your application statuses are records you keep yourself.</li><li>Ask Permit is a rule-based guide, not an AI model.</li></ul><p class="small muted">Data last generated ${esc(D.generated)}. To update a record, edit the JSON in <code>data/src</code> and rebuild. See the README.</p></section></div>
      <h2 style="font-size:26px;margin:30px 0 12px">Source status by record</h2>
      <div class="table-wrap"><table class="t rt"><thead><tr><th>Record</th><th>Verification</th><th>Sources opened</th><th>Flagged</th><th>Last verified</th></tr></thead><tbody>${D.permits.map(p => `<tr><td data-l="Record"><a href="#/permit/${p.id}">${esc(p.name)}</a></td><td data-l="Verification">${PP.verifBadge(p.verification)}</td><td data-l="Opened">${p.sources.filter(s => s.status === 'ok').length} of ${p.sources.length}</td><td data-l="Flagged">${p.sources.filter(s => s.status !== 'ok').length}</td><td data-l="Verified">${esc(PP.fmtDate(p.lastVerified))}</td></tr>`).join('')}</tbody></table></div>`;
    },
    after(root) { PP.animateIn(root); }
  };
})();
