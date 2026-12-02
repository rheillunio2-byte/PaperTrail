/* Permit Finder wizard and personalized roadmap */
(function () {
  const PP = window.PP, { $, $$, esc, ic, D, byId } = PP; const L = PP.logic, R = PP.roadmap;
  const V = PP.views = PP.views || {};
  let draft = null, stepIdx = 0, jumpFromRoadmap = false;

  const screens = a => { const seen = []; R.visibleQuestions(a).forEach(q => { if (!seen.includes(q.step)) seen.push(q.step); }); return seen; };
  const SCREEN_TITLE = { Where: 'Where will you operate?', Structure: 'Your business structure', Industry: 'Your industry', Operations: 'How you will operate', Products: 'Products and food', Environment: 'Environmental triggers', People: 'Employees', Optional: 'Optional incentives' };

  function field(q, a, errs) {
    const err = errs[q.id] || (q.type === 'lgu' && (errs.lgu || errs.city));
    const eid = `e_${q.id}`;
    let body = '';
    if (q.type === 'lgu') {
      body = `<div class="choices two"><label class="choice"><input type="radio" name="lgu" value="cdo" ${a.lgu === 'cdo' ? 'checked' : ''}><span><strong>Cagayan de Oro City</strong><small>Misamis Oriental · local guide available</small></span></label><label class="choice"><input type="radio" name="lgu" value="other" ${a.lgu === 'other' ? 'checked' : ''}><span><strong>Another city or municipality</strong><small>National guidance + your local BPLO</small></span></label></div>
      <div id="otherLoc" class="mt" ${a.lgu === 'other' ? '' : 'hidden'}><div class="grid g3"><div class="field"><label for="w_city">City or municipality</label><input id="w_city" type="text" data-k="city" value="${esc(a.city || '')}" ${errs.city ? `aria-invalid="true" aria-describedby="e_city"` : ''}>${errs.city ? `<span class="err" id="e_city">${esc(errs.city)}</span>` : ''}</div><div class="field"><label for="w_prov">Province</label><input id="w_prov" type="text" data-k="province" value="${esc(a.province || '')}"></div><div class="field"><label for="w_reg">Region</label><select id="w_reg" data-k="region"><option value="">Select</option>${R.REGIONS.map(r => `<option ${a.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div></div></div>`;
    } else if (q.type === 'radio') {
      body = `<div class="choices ${q.options.length > 3 ? 'two' : ''}" role="radiogroup" aria-labelledby="lb_${q.id}">${q.options.map(o => `<label class="choice"><input type="radio" name="${q.id}" value="${o[0]}" ${a[q.id] === o[0] ? 'checked' : ''}><span><strong>${esc(o[1])}</strong>${o[2] ? `<small>${esc(o[2])}</small>` : ''}</span></label>`).join('')}</div>`;
    } else if (q.type === 'check') {
      const cur = a[q.id] || [];
      body = `<div class="choices" role="group" aria-labelledby="lb_${q.id}">${q.options.map(o => `<label class="choice"><input type="checkbox" name="${q.id}" value="${o[0]}" ${cur.includes(o[0]) ? 'checked' : ''}><span><strong>${esc(o[1])}</strong></span></label>`).join('')}</div>`;
    } else if (q.type === 'select') {
      body = `<select name="${q.id}" id="w_${q.id}" ${err ? `aria-invalid="true" aria-describedby="${eid}"` : ''}><option value="">Select one</option>${q.options.map(o => `<option value="${o[0]}" ${a[q.id] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    } else body = `<input type="text" name="${q.id}" id="w_${q.id}" value="${esc(a[q.id] || '')}" placeholder="${esc(q.placeholder || '')}" maxlength="140">`;
    return `<div class="wiz-q" data-q="${q.id}"><fieldset style="border:0;padding:0;margin:0"><legend class="lbl" id="lb_${q.id}" style="font:560 21px var(--font-serif);margin-bottom:6px">${esc(q.label)}${q.required ? '' : ' <span class="small muted" style="font:400 13px var(--font-sans)">(optional)</span>'}</legend>${q.help ? `<p class="hint" style="margin:0 0 12px">${esc(q.help)}</p>` : ''}${body}${err && q.type !== 'lgu' ? `<div class="err" id="${eid}" role="alert" style="margin-top:8px">${esc(err)}</div>` : ''}${q.type === 'lgu' && errs.lgu ? `<div class="err" role="alert" style="margin-top:8px">${esc(errs.lgu)}</div>` : ''}</fieldset></div>`;
  }

  function drawWizard(root, errs) {
    errs = errs || {};
    // defaults
    R.visibleQuestions(draft).forEach(q => { if (q.defaultFor && draft[q.id] === undefined) { const v = q.defaultFor(draft); if (v !== undefined) draft[q.id] = v; } });
    const sc = screens(draft); if (stepIdx >= sc.length) stepIdx = sc.length - 1;
    const cur = sc[stepIdx]; const qs = R.visibleQuestions(draft).filter(q => q.step === cur);
    const last = stepIdx === sc.length - 1;
    $('#wiz', root).innerHTML = `<div class="wiz-steps" aria-hidden="true">${sc.map((s, i) => `<i class="${i <= stepIdx ? 'on' : ''}"></i>`).join('')}</div>
      <div class="card wiz-card"><div class="eyebrow">Step ${stepIdx + 1} of ${sc.length}</div><h2 id="h1" tabindex="-1">${esc(SCREEN_TITLE[cur] || cur)}</h2>
      <form id="wizForm" novalidate>${qs.map(q => field(q, draft, errs)).join('')}
      <div class="wiz-actions"><button class="btn btn-ghost" type="button" id="wBack" ${stepIdx === 0 ? 'disabled' : ''}>Back</button><button class="btn" type="submit">${last ? 'Build my roadmap' : 'Continue'} ${ic('check')}</button></div></form></div>
      <p class="small muted" style="text-align:center;margin-top:14px">Your answers stay in this browser. The roadmap is a preparation guide, not a legal determination.</p>`;
    const form = $('#wizForm', root);
    const readAll = () => {
      qs.forEach(q => {
        if (q.type === 'lgu') {
          const v = form.querySelector('input[name=lgu]:checked'); draft.lgu = v ? v.value : draft.lgu;
          if (draft.lgu === 'cdo') Object.assign(draft, { city: 'Cagayan de Oro City', province: 'Misamis Oriental', region: 'Region X (Northern Mindanao)' });
          else { draft.city = ($('[data-k=city]', form) || {}).value || ''; draft.province = ($('[data-k=province]', form) || {}).value || ''; draft.region = ($('[data-k=region]', form) || {}).value || ''; }
        } else if (q.type === 'radio') { const v = form.querySelector(`input[name=${q.id}]:checked`); if (v) draft[q.id] = v.value; }
        else if (q.type === 'check') draft[q.id] = [...form.querySelectorAll(`input[name=${q.id}]:checked`)].map(x => x.value);
        else { const el = form.querySelector(`[name=${q.id}]`); if (el) draft[q.id] = el.value; }
      });
    };
    form.addEventListener('change', e => {
      // exclusive "none" handling for checkbox groups
      if (e.target.type === 'checkbox') { const grp = $$(`input[name=${e.target.name}]`, form); if (['none', 'unsure'].includes(e.target.value) && e.target.checked) grp.forEach(x => { if (x !== e.target) x.checked = false; }); else if (e.target.checked) grp.forEach(x => { if (['none', 'unsure'].includes(x.value)) x.checked = false; }); }
      const before = JSON.stringify(screens(draft)) + JSON.stringify(R.visibleQuestions(draft).map(q => q.id)); readAll();
      const after = JSON.stringify(screens(draft)) + JSON.stringify(R.visibleQuestions(draft).map(q => q.id));
      const oth = $('#otherLoc', form); if (oth) oth.hidden = draft.lgu !== 'other';
      if (before !== after) drawWizard(root, {});
    });
    form.addEventListener('input', e => { if (e.target.type === 'text') readAll(); });
    $('#wBack', root).onclick = () => { readAll(); stepIdx = Math.max(0, stepIdx - 1); drawWizard(root); focusH1(); };
    form.addEventListener('submit', e => {
      e.preventDefault(); readAll();
      const all = R.validate(draft); const here = {}; qs.forEach(q => { if (all[q.id]) here[q.id] = all[q.id]; if (q.type === 'lgu') { if (all.lgu) here.lgu = all.lgu; if (all.city) here.city = all.city; } });
      if (Object.keys(here).length) { drawWizard(root, here); const f = $('[aria-invalid=true],.err'); if (f) (f.focus ? f : f.closest('.wiz-q')).scrollIntoView({ block: 'center', behavior: 'smooth' }); PP.toast('Please complete the highlighted question.', 'warn'); return; }
      if (!last) { stepIdx++; drawWizard(root); focusH1(); return; }
      finish();
    });
  }
  const focusH1 = () => { const h = $('#h1'); if (h) h.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  function finish() {
    const S = PP.S; const a = R.clean(draft);
    const isNew = !S.profile;
    S.profile = { answers: a, createdAt: (S.profile && S.profile.createdAt) || L.today(), updatedAt: L.today(), demo: false };
    S.lgu = a.lgu === 'cdo' ? { id: 'cdo', city: a.city, province: a.province, region: a.region } : { id: 'other', city: a.city, province: a.province, region: a.region };
    PP.logAct(isNew ? 'Created your business profile and roadmap' : 'Updated your answers and regenerated the roadmap');
    PP.save(); PP.refreshShell(); PP.toast('Roadmap generated');
    location.hash = '#/roadmap';
  }

  V.wizard = {
    title: 'Permit Finder',
    render(args, query) {
      const S = PP.S;
      if (!draft || (query && query.fresh)) { draft = S.profile ? JSON.parse(JSON.stringify(S.profile.answers)) : (S.lgu.id ? { lgu: S.lgu.id, city: S.lgu.city, province: S.lgu.province, region: S.lgu.region } : {}); stepIdx = 0; if (query && query.step) { const i = screens(draft).indexOf(query.step); if (i >= 0) stepIdx = i; } }
      return `<div class="page-head view-enter"><div class="eyebrow">Permit Finder</div><h1>${S.profile ? 'Edit your <em>answers</em>' : 'Tell us about your <em>business</em>'}</h1><p>Answer a few questions and PermitPath builds a roadmap showing what is commonly required, what may apply, and why. Questions appear only when they are relevant to you.</p></div><div class="wiz view-enter" id="wiz"></div>`;
    },
    after(root) { drawWizard(root); },
    leave() { draft = null; }
  };

  /* ---------- Roadmap ---------- */
  const roadmapText = (rm, a) => `PermitPath roadmap (${L.today()})\n${R.summarize(a)} · ${rm.location}\n\n${rm.stages.map(s => `${s.id}. ${s.name}\n${s.items.map(i => `   [ ] ${byId[i.permitId].name} (${R.CONF_LABEL[i.confidence]}; ${R.TIER_LABEL[i.tier]})\n       Why: ${i.reasons.join(' ')}\n       ${byId[i.permitId].officialUrl || ''}`).join('\n')}`).join('\n\n')}\n\n${rm.disclaimer}\n`;

  V.roadmap = {
    title: 'My roadmap',
    render() {
      const a = PP.answers(); if (!a) return `<div class="page-head view-enter"><div class="eyebrow">Your roadmap</div><h1 id="h1" tabindex="-1">Your compliance <em>roadmap</em></h1></div>${PP.empty('No roadmap yet', 'Answer the Permit Finder questions and your roadmap appears here, with the reason behind every item.', '<a class="btn" href="#/wizard">Start the Permit Finder</a>')}`;
      const rm = PP.getRoadmap(); const S = PP.S; const now = L.today(); const pr = L.progress(rm, S.applications, now);
      const chips = [['Where', PP.lguName() || a.city], ['Structure', ({ sole: 'Sole proprietorship', opc: 'One Person Corporation', corp: 'Corporation', partnership: 'Partnership', coop: 'Cooperative' })[a.structure]], ['Industry', (R.INDUSTRIES.find(i => i[0] === a.industry) || [])[1]], ['Operations', ({ physical: 'Physical premises', home: 'Home-based', online: 'Online-only', mobile: 'Mobile' })[a.mode]], ['People', a.employs === 'yes' ? 'Employees' : a.employs === 'later' ? 'Hiring later' : 'No employees']].filter(c => c[1]);
      const cnt = c => rm.items.filter(i => i.confidence === c && !i.later && !i.info).length;
      const itemHtml = i => {
        const p = byId[i.permitId]; const ps = L.permitStatus(i.permitId, S.applications, now); const done = ps.status === 'approved';
        if (i.info) return `<div class="notice info" style="margin-top:10px">${ic('info')}<div><b>${esc(p.name)}</b><p>${esc(i.reasons[0])} <a href="#/permit/${p.id}">Read more</a></p></div></div>`;
        const local = S.lgu.id === 'cdo' && p.scope === 'local' ? `<a class="badge scope-local" href="#/location" style="text-decoration:none">Cagayan de Oro guide</a>` : '';
        return `<article class="rm-item ${done ? 'done' : ''}" data-permit="${p.id}"><div class="rm-top"><div style="flex:1;min-width:0"><div class="row" style="gap:6px;margin-bottom:6px">${PP.confBadge(i.confidence)}${PP.tierBadge(i.tier)}${PP.scopeBadge(p.scope)}${local}</div><h4><a class="title" href="#/permit/${p.id}">${esc(p.name)}</a></h4><div class="small muted">${esc(p.agencyName)}</div></div>${PP.statusBadge(ps.status)}</div>
          <div class="why"><b>Why this appears:</b> ${i.reasons.map(esc).join(' ')}</div>
          <div class="rm-actions no-print"><a class="btn btn-ghost btn-sm" href="#/permit/${p.id}">Open guide</a>${ps.app ? `<a class="btn btn-ghost btn-sm" href="#/applications">View application</a>` : `<button class="btn btn-sm" data-track="${p.id}" type="button">${ic('plus')} Start tracking</button>`}${!done ? `<button class="btn btn-ghost btn-sm" data-have="${p.id}" type="button">I already have this</button>` : ''}${p.officialUrl ? `<a class="btn btn-ghost btn-sm" href="${esc(p.officialUrl)}" target="_blank" rel="noopener noreferrer">Official page ${ic('ext')}</a>` : ''}</div></article>`;
      };
      const renewals = rm.items.filter(i => !i.info && byId[i.permitId].renewalCycle && ['annual', 'fixed'].includes(byId[i.permitId].renewalCycle.type));
      return `<div class="page-head view-enter"><div class="eyebrow">Your roadmap</div><h1 id="h1" tabindex="-1">A path for <em>your</em> business</h1><p>${esc(rm.disclaimer)}</p></div>
      <section class="card mb reveal"><div class="row between"><div class="answers">${chips.map(c => `<span class="badge" style="--c:var(--ink-2)"><b>${esc(c[0])}:</b> ${esc(c[1])}</span>`).join('')}</div><div class="row no-print"><a class="btn btn-ghost btn-sm" href="#/wizard">Edit answers</a><button class="btn btn-ghost btn-sm" id="dlRm" type="button">${ic('down')} Download</button><button class="btn btn-ghost btn-sm" id="prRm" type="button">Print</button></div></div></section>
      <div class="grid g4 mb stagger"><div class="card stat" style="--i:0"><span class="k">Commonly required</span><span class="v">${cnt('likely')}</span></div><div class="card stat" style="--i:1"><span class="k">May apply</span><span class="v">${cnt('possible')}</span></div><div class="card stat" style="--i:2"><span class="k">Confirm with agency</span><span class="v">${cnt('check')}</span></div><div class="card stat" style="--i:3"><span class="k">Approved so far</span><span class="v">${pr.approved}<small>/${pr.total}</small></span></div></div>
      <div class="notice mb">${ic('info')}<p><b>Suggested sequence.</b> Stages below follow a typical order. Your LGU decides the real order and requirements, and some steps run in parallel. ${S.lgu.id === 'cdo' ? 'See the <a href="#/location">Cagayan de Oro guide</a> for local steps.' : S.lgu.id === 'other' ? `Ask the BPLO of ${esc(S.lgu.city)} for its checklist.` : ''}</p></div>
      ${rm.stages.map(s => `<section class="stage reveal"><div class="stage-h"><h3><span class="muted" style="font-style:italic">${s.id}.</span> ${esc(s.name)}</h3><span>${esc(s.note)}</span></div>${s.items.map(itemHtml).join('')}</section>`).join('')}
      <section class="card reveal"><div class="card-h"><div><div class="eyebrow plain">Suggested reminders</div><h3>Renewals to plan for</h3></div><a class="btn btn-ghost btn-sm" href="#/reminders">Open reminders</a></div>
        ${renewals.length ? renewals.map(i => { const p = byId[i.permitId]; return `<div class="row between" style="padding:10px 0;border-bottom:1px solid var(--line)"><span><strong>${esc(p.name)}</strong><br><span class="small muted">${esc(p.renewalCycle.note || '')}</span></span><button class="btn btn-ghost btn-sm no-print" data-rem="${p.id}" type="button">${ic('bell')} Add reminder</button></div>`; }).join('') : '<p class="muted">No renewal cycles are confirmed for items on your roadmap.</p>'}
        <p class="small muted mt" style="margin-bottom:0">Dates are yours to set. PermitPath does not assume every permit renews annually.</p></section>
      <section class="card mt reveal"><div class="card-h"><div><div class="eyebrow plain">Prepare</div><h3>Documents for this roadmap</h3></div><a class="btn btn-sm" href="#/doc-center?roadmap=1">Open document checklist</a></div><p class="muted" style="margin:0">${rm.documents.length} commonly requested documents across these permits. Build a reusable checklist and link each to your vault.</p></section>`;
    },
    after(root) {
      PP.animateIn(root);
      if (!PP.answers()) return; // empty state has nothing to wire up
      $$('[data-track]', root).forEach(b => b.onclick = () => PP.openApplicationModal({ permitId: b.dataset.track, status: 'preparing' }));
      $$('[data-have]', root).forEach(b => b.onclick = () => PP.openApplicationModal({ permitId: b.dataset.have, status: 'approved', existing: true }));
      $$('[data-rem]', root).forEach(b => b.onclick = () => { const p = byId[b.dataset.rem]; PP.openReminderModal({ title: `Renew: ${p.name}`, detail: (p.renewalCycle && p.renewalCycle.note) || '', kind: 'custom' }); });
      const a = PP.answers(), rm = PP.getRoadmap();
      $('#dlRm', root).onclick = () => PP.download('permitpath-roadmap.txt', roadmapText(rm, a));
      $('#prRm', root).onclick = () => window.print();
    }
  };
})();
