/* Applications tracker, document vault, document center, reminders */
(function () {
  const PP = window.PP, { $, $$, esc, ic, D, byId, docById } = PP; const L = PP.logic;
  const V = PP.views = PP.views || {};
  const CATS = D.documents.categories; const catName = id => (CATS.find(c => c.id === id) || {}).name || 'Other';
  const SIDX = { not_started: 0, preparing: 1, ready: 2, submitted: 3, inspection: 4, correction: 4, approved: 5, rejected: 3, expired: 5 };
  const dateField = (id, label, v, hint) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" type="date" value="${esc(v || '')}">${hint ? `<small>${hint}</small>` : ''}</div>`;
  const permitOptions = sel => `<option value="">Other (not in the directory)</option>` + D.permits.map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('');

  /* =============== Applications =============== */
  PP.openApplicationModal = function (o) {
    o = o || {}; const S = PP.S; const ex = o.id ? S.applications.find(a => a.id === o.id) : null;
    const a = ex || { permitId: o.permitId || '', status: o.status || 'preparing', name: '', agencyName: '', ref: '', submittedDate: '', followUpDate: '', inspectionDate: '', approvedDate: '', expiryDate: '', notes: '' };
    const p0 = byId[a.permitId];
    PP.modal({
      eyebrow: ex ? 'Edit application' : o.existing ? 'Record an issued permit' : 'New application', title: ex ? (ex.name || 'Application') : o.existing ? 'Record your permit' : 'Track an application', wide: true, submit: ex ? 'Save changes' : 'Save', danger: ex ? 'Delete' : '',
      body: `<div class="notice info mb">${ic('info')}<p>This tracker is maintained by you. PermitPath is not connected to any government system and cannot see real application statuses.</p></div>
      ${o.existing ? `<div class="notice mb">${ic('info')}<p>Only record a permit you actually hold. Enter the issued date and expiry from the document itself.</p></div>` : ''}
      <div class="grid g2"><div class="field"><label for="permitId">Permit or registration</label><select id="permitId" name="permitId">${permitOptions(a.permitId)}</select></div>
      <div class="field"><label for="status">Status</label><select id="status" name="status">${L.STATUSES.filter(s => s[0] !== 'expired').map(s => `<option value="${s[0]}" ${a.status === s[0] ? 'selected' : ''}>${s[1]}</option>`).join('')}</select><small>Expired is set automatically when an approved permit passes its expiry date.</small></div></div>
      <div class="grid g2"><div class="field"><label for="name">Name</label><input id="name" name="name" type="text" required maxlength="120" value="${esc(a.name || (p0 ? p0.name : ''))}" placeholder="e.g. Sanitary Permit"><span class="err" id="errName" role="alert"></span></div>
      <div class="field"><label for="agencyName">Issuing agency or office</label><input id="agencyName" name="agencyName" type="text" maxlength="120" value="${esc(a.agencyName || (p0 ? p0.agencyName : ''))}"></div></div>
      <div class="field"><label for="ref">Reference or application number</label><input id="ref" name="ref" type="text" maxlength="80" value="${esc(a.ref)}"></div>
      <div class="grid g2">${dateField('submittedDate', 'Date submitted', a.submittedDate)}${dateField('followUpDate', 'Expected follow-up date', a.followUpDate)}${dateField('inspectionDate', 'Inspection date', a.inspectionDate)}${dateField('approvedDate', 'Approval or issue date', a.approvedDate)}</div>
      ${dateField('expiryDate', 'Permit expiry date', a.expiryDate, 'Optional. Enter it from the permit itself. This drives expiry reminders.')}<span class="err" id="errDates" role="alert"></span>
      <div class="field"><label for="notes">Notes</label><textarea id="notes" name="notes" maxlength="1000">${esc(a.notes)}</textarea></div>`,
      onOpen(box) { const sel = $('#permitId', box); sel.addEventListener('change', () => { const p = byId[sel.value]; if (p) { if (!$('#name', box).value) $('#name', box).value = p.name; $('#agencyName', box).value = p.agencyName; } }); },
      onSubmit(fd, form) {
        const get = k => String(fd.get(k) || '').trim(); const errs = [];
        const eName = $('#errName', form), eDates = $('#errDates', form); eName.textContent = ''; eDates.textContent = '';
        if (!get('name')) { eName.textContent = 'Enter a name for this application.'; $('#name', form).focus(); return false; }
        const ds = ['submittedDate', 'followUpDate', 'inspectionDate', 'approvedDate', 'expiryDate'];
        for (const d of ds) if (get(d) && !L.validDate(get(d))) errs.push('One of the dates is not valid.');
        if (get('approvedDate') && get('submittedDate') && get('approvedDate') < get('submittedDate')) errs.push('The approval date cannot be before the submission date.');
        if (get('expiryDate') && get('approvedDate') && get('expiryDate') < get('approvedDate')) errs.push('The expiry date cannot be before the approval date.');
        if (get('status') === 'approved' && !get('approvedDate')) errs.push('Add the approval or issue date to record this as approved.');
        if (errs.length) { eDates.textContent = errs[0]; return false; }
        const now = new Date().toISOString(); const pid = get('permitId');
        const vals = { permitId: pid, name: get('name'), agencyName: get('agencyName'), agencyId: pid ? byId[pid].agencyId : 'other', status: get('status'), ref: get('ref'), submittedDate: get('submittedDate'), followUpDate: get('followUpDate'), inspectionDate: get('inspectionDate'), approvedDate: get('approvedDate'), expiryDate: get('expiryDate'), notes: get('notes') };
        if (ex) { if (ex.status !== vals.status) ex.history.push({ ts: now, text: `Status changed to ${L.STATUS_LABEL[vals.status]}` }); Object.assign(ex, vals, { updatedAt: now }); PP.logAct(`Updated ${ex.name}: ${L.STATUS_LABEL[ex.status]}`); }
        else { S.applications.unshift(Object.assign({ id: PP.uid(), deficiencies: [], docIds: [], archived: false, createdAt: L.today(), updatedAt: now, history: [{ ts: now, text: 'Created with status ' + L.STATUS_LABEL[vals.status] }] }, vals)); PP.logAct(`${vals.status === 'approved' ? 'Recorded issued permit' : 'Started tracking'}: ${vals.name}`); }
        PP.save(); PP.refreshShell(); PP.toast(ex ? 'Application updated' : 'Application saved'); PP.rerender();
      },
      onDanger() { PP.confirmModal('Delete this application?', 'It will be removed from your tracker. Linked documents stay in your vault.', 'Delete', () => { S.applications = S.applications.filter(x => x.id !== ex.id); PP.logAct('Deleted application: ' + ex.name); PP.save(); PP.refreshShell(); PP.toast('Application deleted'); PP.rerender(); }); }
    });
  };
  function attachDocsModal(app) {
    const S = PP.S;
    if (!S.documents.length) return PP.toast('Add documents to your vault first.', 'warn');
    PP.modal({ eyebrow: 'Attach documents', title: app.name, submit: 'Save', body: `<p class="small muted">Choose vault files that support this application.</p>${S.documents.map(d => `<label class="check-row"><input type="checkbox" name="docs" value="${d.id}" ${app.docIds.includes(d.id) ? 'checked' : ''}><span><strong>${esc(d.name)}</strong><br><span class="small muted">${esc(catName(d.category))}</span></span></label>`).join('')}`, onSubmit(fd) { app.docIds = fd.getAll('docs'); app.updatedAt = new Date().toISOString(); PP.logAct(`Updated attached documents on ${app.name}`); PP.save(); PP.toast('Attachments updated'); PP.rerender(); } });
  }
  let appFilter = 'active', appQ = '';
  V.applications = {
    title: 'Applications',
    render() {
      const S = PP.S, now = L.today();
      const eff = a => L.effectiveStatus(a, now);
      const filt = { active: a => !a.archived && L.IN_FLIGHT.includes(eff(a)) || !a.archived && eff(a) === 'not_started', approved: a => !a.archived && eff(a) === 'approved', attention: a => !a.archived && ['correction', 'rejected', 'expired'].includes(eff(a)), archived: a => a.archived, all: a => !a.archived };
      const list = S.applications.filter(filt[appFilter]).filter(a => !appQ || (a.name + ' ' + a.agencyName + ' ' + a.ref).toLowerCase().includes(appQ.toLowerCase()));
      const cnt = k => S.applications.filter(filt[k]).length;
      const card = (a, i) => { const s = eff(a); const idx = SIDX[s]; const open = (a.deficiencies || []).filter(d => !d.resolved).length; const docs = a.docIds.map(id => S.documents.find(d => d.id === id)).filter(Boolean);
        return `<article class="card lift app-card" style="--i:${Math.min(i, 10)}" data-app="${a.id}">
        <div class="row between"><span class="small muted">${esc(a.agencyName || 'No agency set')}</span>${PP.statusBadge(s)}</div>${a.demo ? PP.badge('Demo record', 's-preparing') : ''}
        <h3>${a.permitId ? `<a href="#/permit/${a.permitId}" style="color:inherit;text-decoration:none">${esc(a.name)}</a>` : esc(a.name)}</h3>
        <div class="pipeline s-${s}" aria-hidden="true">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= idx ? 'on' : ''}"></i>`).join('')}</div>
        <ul class="defs small">${a.ref ? `<li><b>Ref</b> ${esc(a.ref)}</li>` : ''}${a.submittedDate ? `<li><b>Submitted</b> ${esc(PP.fmtDate(a.submittedDate))}</li>` : ''}${a.followUpDate ? `<li><b>Follow up</b> ${esc(PP.fmtDate(a.followUpDate))}${a.followUpDate < now && !['approved', 'rejected'].includes(s) ? ' ' + PP.badge('Past due', 's-rejected') : ''}</li>` : ''}${a.inspectionDate ? `<li><b>Inspection</b> ${esc(PP.fmtDate(a.inspectionDate))}</li>` : ''}${a.approvedDate ? `<li><b>Approved</b> ${esc(PP.fmtDate(a.approvedDate))}</li>` : ''}${a.expiryDate ? `<li><b>Expires</b> ${esc(PP.fmtDate(a.expiryDate))}</li>` : ''}</ul>
        ${(a.deficiencies || []).length ? `<details class="acc" ${open ? 'open' : ''} style="margin:0"><summary class="small">Deficiencies (${open} open)</summary><div class="acc-body"><ul class="defs">${a.deficiencies.map(d => `<li class="${d.resolved ? 'res' : ''}"><input type="checkbox" data-def="${a.id}:${d.id}" ${d.resolved ? 'checked' : ''} aria-label="Resolved: ${esc(d.text)}"><span>${esc(d.text)}</span></li>`).join('')}</ul></div></details>` : ''}
        ${docs.length ? `<div class="small muted">${ic('file')} ${docs.length} document${docs.length > 1 ? 's' : ''} attached</div>` : ''}${a.notes ? `<p class="small muted" style="margin:0">${esc(a.notes.slice(0, 140))}${a.notes.length > 140 ? '…' : ''}</p>` : ''}
        <div class="row no-print" style="margin-top:auto"><button class="btn btn-sm" data-edit="${a.id}" type="button">Update</button><button class="btn btn-ghost btn-sm" data-def-add="${a.id}" type="button">Add deficiency</button><button class="btn btn-ghost btn-sm" data-attach="${a.id}" type="button">Attach docs</button><button class="btn btn-ghost btn-sm" data-arch="${a.id}" type="button">${a.archived ? 'Restore' : 'Archive'}</button></div></article>`; };
      return `<div class="page-head view-enter"><div class="eyebrow">Stay on top of every filing</div><h1 id="h1" tabindex="-1">Your applications, <em>in motion</em></h1><p>Record what you have filed, when to follow up, and what needs correcting.</p></div>
      <div class="notice mb">${ic('info')}<p><b>User-maintained.</b> PermitPath does not connect to government systems, so these statuses are only what you enter. Nothing is marked approved unless you record it.</p></div>
      <div class="row between mb"><div class="tabs" role="group" aria-label="Filter applications">${[['active', 'In progress'], ['approved', 'Approved'], ['attention', 'Needs attention'], ['all', 'All'], ['archived', 'Archived']].map(([k, l]) => `<button class="tab" data-af="${k}" aria-pressed="${appFilter === k}" type="button">${l} <span class="muted">${cnt(k)}</span></button>`).join('')}</div><div class="row"><label class="sr-only" for="appQ">Search applications</label><input id="appQ" type="search" placeholder="Search applications" value="${esc(appQ)}" style="width:220px"><button class="btn" id="newApp" type="button">${ic('plus')} New application</button></div></div>
      ${list.length ? `<div class="grid g3 stagger">${list.map(card).join('')}</div>` : PP.empty(S.applications.length ? 'Nothing in this view' : 'No applications yet', S.applications.length ? 'Try another filter.' : 'Start tracking a permit from your roadmap or the directory, or create one here.', '<button class="btn" id="newApp2" type="button">New application</button>')}`;
    },
    after(root) {
      const S = PP.S; PP.animateIn(root);
      $$('[data-af]', root).forEach(b => b.onclick = () => { appFilter = b.dataset.af; PP.rerender(); });
      let t; $('#appQ', root).oninput = e => { clearTimeout(t); t = setTimeout(() => { appQ = e.target.value; PP.rerender(); const i = $('#appQ'); i.focus(); i.setSelectionRange(appQ.length, appQ.length); }, 200); };
      ['#newApp', '#newApp2'].forEach(s => { const b = $(s, root); if (b) b.onclick = () => PP.openApplicationModal({}); });
      $$('[data-edit]', root).forEach(b => b.onclick = () => PP.openApplicationModal({ id: b.dataset.edit }));
      $$('[data-attach]', root).forEach(b => b.onclick = () => attachDocsModal(S.applications.find(a => a.id === b.dataset.attach)));
      $$('[data-arch]', root).forEach(b => b.onclick = () => { const a = S.applications.find(x => x.id === b.dataset.arch); a.archived = !a.archived; PP.logAct(`${a.archived ? 'Archived' : 'Restored'} ${a.name}`); PP.save(); PP.refreshShell(); PP.toast(a.archived ? 'Archived' : 'Restored'); PP.rerender(); });
      $$('[data-def]', root).forEach(c => c.onchange = () => { const [aid, did] = c.dataset.def.split(':'); const a = S.applications.find(x => x.id === aid); const d = a.deficiencies.find(x => x.id === did); d.resolved = c.checked; PP.logAct(`${d.resolved ? 'Resolved' : 'Reopened'} deficiency on ${a.name}`); PP.save(); PP.rerender(); });
      $$('[data-def-add]', root).forEach(b => b.onclick = () => { const a = S.applications.find(x => x.id === b.dataset.defAdd); PP.modal({ eyebrow: a.name, title: 'Add a deficiency', submit: 'Add', body: `<div class="field"><label for="dt">What does the office say needs fixing?</label><textarea id="dt" name="dt" required maxlength="300"></textarea></div>`, onSubmit(fd) { const t = String(fd.get('dt') || '').trim(); if (!t) return false; a.deficiencies.push({ id: PP.uid(), text: t, resolved: false }); if (a.status !== 'correction' && a.status !== 'approved') a.status = 'correction'; a.history.push({ ts: new Date().toISOString(), text: 'Deficiency added' }); PP.logAct(`Deficiency recorded on ${a.name}`); PP.save(); PP.refreshShell(); PP.rerender(); } }); });
    }
  };

  /* =============== Document vault =============== */
  const EXT = n => (n.split('.').pop() || '').slice(0, 4).toUpperCase();
  const MAX = 10 * 1048576;
  let dq = '', dcat = 'all', dperm = 'all';
  function metaFields(d, multi) {
    return `<div class="field"><label for="dcat">Category</label><select id="dcat" name="category">${CATS.map(c => `<option value="${c.id}" ${d.category === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="dtype">Document type (optional)</label><select id="dtype" name="docTypeId"><option value="">Not specified</option>${D.documents.documents.map(x => `<option value="${x.id}" ${d.docTypeId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><small>Linking to a type ticks it off your document checklist.</small></div>
    ${multi ? '' : dateField('expiry', 'Expiry date', d.expiry, 'Optional. Drives expiry reminders.')}
    <fieldset class="field" style="border:0;padding:0"><legend class="lbl">Associate with permits (optional)</legend><div style="max-height:160px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:6px 10px">${D.permits.map(p => `<label class="small" style="display:flex;gap:8px;padding:4px 0"><input type="checkbox" name="permitIds" value="${p.id}" ${(d.permitIds || []).includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div></fieldset>
    ${multi ? dateField('expiry', 'Expiry date (applies to all)', d.expiry) : ''}<div class="field"><label for="dnotes">Notes</label><textarea id="dnotes" name="notes" maxlength="500" style="min-height:64px">${esc(d.notes || '')}</textarea></div>`;
  }
  const readMeta = fd => ({ category: fd.get('category'), docTypeId: fd.get('docTypeId') || '', expiry: fd.get('expiry') || '', permitIds: fd.getAll('permitIds'), notes: String(fd.get('notes') || '').trim() });
  const tickChecklist = id => { if (id) { const S = PP.S; S.docChecklist[id] = Object.assign({}, S.docChecklist[id], { have: true, added: true }); } };
  async function addFiles(fl) {
    const S = PP.S; fl = [...fl]; const ok = [], bad = [];
    fl.forEach(f => (f.size > MAX ? bad : ok).push(f));
    if (bad.length) PP.toast(`${bad.map(b => b.name).join(', ')} is over 10 MB and was skipped.`, 'warn');
    if (!ok.length) return;
    const guess = /bir|tax|tin|1901|1903/i.test(ok[0].name) ? 'tax' : /barangay|lease|title|zoning|occupancy/i.test(ok[0].name) ? 'premises' : /dti|sec|cda|articles/i.test(ok[0].name) ? 'registration' : /fire|fsic/i.test(ok[0].name) ? 'fire' : /sanitary|health/i.test(ok[0].name) ? 'health' : /id|passport|license/i.test(ok[0].name) ? 'identification' : 'registration';
    PP.modal({ eyebrow: 'Add to your vault', title: ok.length === 1 ? ok[0].name : `${ok.length} files`, wide: true, submit: 'Add to vault',
      body: `<div class="notice info mb">${ic('shield')}<p>Files are stored privately in this browser only. They are not uploaded anywhere and not encrypted by PermitPath. Do not store sensitive IDs on a shared computer.</p></div>${ok.length === 1 ? `<div class="field"><label for="dname">Name</label><input id="dname" name="name" type="text" value="${esc(ok[0].name)}" maxlength="140"></div>` : ''}${metaFields({ category: guess }, ok.length > 1)}`,
      async onSubmit(fd) {
        const m = readMeta(fd); let stored = 0, failed = 0;
        for (const f of ok) {
          const id = PP.uid(); let hasBlob = true;
          try { await PP.files.put(id, f); } catch (e) { hasBlob = false; failed++; }
          S.documents.unshift(Object.assign({ id, name: ok.length === 1 ? (String(fd.get('name') || '').trim() || f.name) : f.name, size: f.size, mime: f.type, addedAt: L.today(), hasBlob }, m)); stored++;
          tickChecklist(m.docTypeId);
        }
        PP.logAct(`Added ${stored} document${stored > 1 ? 's' : ''} to the vault`); PP.save(); PP.refreshShell(); PP.toast(failed ? 'Saved details only. Your browser could not store the file contents.' : `${stored} file${stored > 1 ? 's' : ''} added`, failed ? 'warn' : ''); PP.rerender();
      } });
  }
  async function previewDoc(d) {
    let url = '', body = '';
    const blob = d.hasBlob ? await PP.files.get(d.id).catch(() => null) : null;
    if (!blob) body = `<p class="muted">The file contents are not available in this browser. Only the record is kept.</p>`;
    else if (/^image\//.test(blob.type)) { url = URL.createObjectURL(blob); body = `<img src="${url}" alt="Preview of ${esc(d.name)}" style="margin:auto;max-height:60vh;border-radius:12px">`; }
    else if (blob.type === 'application/pdf') { url = URL.createObjectURL(blob); body = `<iframe src="${url}" title="Preview of ${esc(d.name)}" style="width:100%;height:60vh;border:1px solid var(--line);border-radius:12px"></iframe>`; }
    else if (/^text\//.test(blob.type)) { const t = await blob.text(); body = `<pre style="white-space:pre-wrap;max-height:60vh;overflow:auto">${esc(t.slice(0, 20000))}</pre>`; }
    else body = `<p class="muted">Preview is not available for this file type. Use Download to open it.</p>`;
    const m = PP.modal({ eyebrow: catName(d.category), title: d.name, wide: true, cancel: 'Close', submit: 'Download', body, onSubmit() { downloadDoc(d); return false; } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.box)) { if (url) URL.revokeObjectURL(url); obs.disconnect(); } }); obs.observe(document.body, { childList: true });
  }
  async function downloadDoc(d) { const b = await PP.files.get(d.id).catch(() => null); if (!b) return PP.toast('No stored file to download.', 'warn'); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = d.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }

  V.documents = {
    title: 'Document vault',
    render() {
      const S = PP.S, now = L.today();
      const list = S.documents.filter(d => (dcat === 'all' || d.category === dcat) && (dperm === 'all' || (d.permitIds || []).includes(dperm)) && (!dq || (d.name + ' ' + (d.notes || '')).toLowerCase().includes(dq.toLowerCase())));
      const dh = L.docHealth(S.documents, now);
      const card = (d, i) => { const n = L.validDate(d.expiry) ? L.diffDays(d.expiry, now) : null; return `<article class="card lift doc-card" style="--i:${Math.min(i, 10)}"><div class="row between"><span class="doc-ic" aria-hidden="true">${esc(EXT(d.name) || 'FILE')}</span>${n == null ? '' : n < 0 ? PP.badge('Expired', 's-expired', true) : n <= 30 ? PP.badge(`Expires in ${n}d`, 's-preparing', true) : PP.badge('Valid', 's-approved', true)}</div><h3>${esc(d.name)}</h3><div class="small muted">${esc(catName(d.category))} · ${esc(PP.fmtSize(d.size || 0))} · added ${esc(PP.fmtDate(d.addedAt))}${d.expiry ? ` · expires ${esc(PP.fmtDate(d.expiry))}` : ''}</div>${(d.permitIds || []).length ? `<div class="chips" style="margin:0">${d.permitIds.slice(0, 3).map(id => `<a class="badge" style="text-decoration:none" href="#/permit/${id}">${esc(byId[id] ? (byId[id].abbr || byId[id].name) : id)}</a>`).join('')}${d.permitIds.length > 3 ? PP.badge('+' + (d.permitIds.length - 3)) : ''}</div>` : ''}${!d.hasBlob ? `<div class="small muted">Record only: no file stored.</div>` : ''}
        <div class="row no-print" style="margin-top:auto"><button class="btn btn-sm" data-prev="${d.id}" type="button" ${d.hasBlob ? '' : 'disabled'}>Preview</button><button class="btn btn-ghost btn-sm" data-dl="${d.id}" type="button" ${d.hasBlob ? '' : 'disabled'} aria-label="Download ${esc(d.name)}">${ic('down')}</button><button class="btn btn-ghost btn-sm" data-ed="${d.id}" type="button">Edit</button><button class="btn btn-danger btn-sm" data-rm="${d.id}" type="button" aria-label="Delete ${esc(d.name)}">Delete</button></div></article>`; };
      return `<div class="page-head view-enter"><div class="eyebrow">Your paperwork, with a place</div><h1 id="h1" tabindex="-1">The document <em>vault</em></h1><p>Keep scans of registrations and issued permits organized, tagged to the permits they support, with expiry tracking.</p></div>
      <div class="notice mb">${ic('shield')}<p><b>Private to this browser.</b> Files are kept in your browser's own storage on this device. They are not uploaded, synced or encrypted by PermitPath, so clearing site data deletes them and anyone using this browser profile could open them. Keep original copies somewhere safe. ${PP.files.available() ? '' : '<b>This browser cannot store file contents; only records are kept.</b>'}</p></div>
      ${dh.expired.length || dh.soon.length ? `<div class="notice mb" style="border-color:var(--c-correction)">${ic('info')}<p><b>Needs attention:</b> ${dh.expired.length} expired and ${dh.soon.length} expiring within 30 days.</p></div>` : ''}
      <div class="drop mb no-print" id="drop"><p style="margin:0 0 10px">${ic('up')}<br><b>Drop files here</b> or choose them. PDF, images and text files can be previewed. Up to 10 MB each.</p><label class="btn">${ic('plus')} Choose files<input id="file" type="file" multiple hidden></label> <a class="btn btn-ghost" href="#/doc-center">Document checklist</a></div>
      <div class="row between mb"><div class="row"><label class="sr-only" for="dq">Search documents</label><input id="dq" type="search" placeholder="Search documents" value="${esc(dq)}" style="width:230px"><label class="sr-only" for="dcat">Category</label><label class="sr-only" for="dcatF">Category</label><select id="dcatF" style="width:200px"><option value="all">All categories</option>${CATS.map(c => `<option value="${c.id}" ${dcat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><label class="sr-only" for="dpermF">Permit</label><select id="dpermF" style="width:220px"><option value="all">All permits</option>${D.permits.map(p => `<option value="${p.id}" ${dperm === p.id ? 'selected' : ''}>${esc(p.abbr || p.name)}</option>`).join('')}</select></div><span class="small muted">${list.length} of ${S.documents.length}</span></div>
      ${list.length ? `<div class="doc-grid stagger">${list.map(card).join('')}</div>` : PP.empty(S.documents.length ? 'No documents match' : 'Your vault is empty', S.documents.length ? 'Try clearing the filters.' : 'Add your first scan, such as a DTI certificate or a lease contract.')}`;
    },
    after(root) {
      const S = PP.S; PP.animateIn(root);
      const inp = $('#file', root); inp.onchange = () => { addFiles(inp.files); inp.value = ''; };
      const drop = $('#drop', root);
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
      let t; $('#dq', root).oninput = e => { clearTimeout(t); t = setTimeout(() => { dq = e.target.value; PP.rerender(); const i = $('#dq'); i.focus(); i.setSelectionRange(dq.length, dq.length); }, 200); };
      $('#dcatF', root).onchange = e => { dcat = e.target.value; PP.rerender(); }; $('#dpermF', root).onchange = e => { dperm = e.target.value; PP.rerender(); };
      const doc = id => S.documents.find(d => d.id === id);
      $$('[data-prev]', root).forEach(b => b.onclick = () => previewDoc(doc(b.dataset.prev)));
      $$('[data-dl]', root).forEach(b => b.onclick = () => downloadDoc(doc(b.dataset.dl)));
      $$('[data-rm]', root).forEach(b => b.onclick = () => { const d = doc(b.dataset.rm); PP.confirmModal('Delete this document?', `"${d.name}" will be removed from this browser. This cannot be undone.`, 'Delete', async () => { await PP.files.del(d.id).catch(() => { }); S.documents = S.documents.filter(x => x.id !== d.id); S.applications.forEach(a => a.docIds = a.docIds.filter(x => x !== d.id)); PP.logAct('Deleted document ' + d.name); PP.save(); PP.refreshShell(); PP.toast('Document deleted'); PP.rerender(); }); });
      $$('[data-ed]', root).forEach(b => b.onclick = () => { const d = doc(b.dataset.ed); PP.modal({ eyebrow: 'Edit document', title: d.name, submit: 'Save', body: `<div class="field"><label for="dname">Name</label><input id="dname" name="name" type="text" value="${esc(d.name)}" maxlength="140"></div>${metaFields(d)}`, onSubmit(fd) { Object.assign(d, readMeta(fd), { name: String(fd.get('name') || '').trim() || d.name }); tickChecklist(d.docTypeId); PP.logAct('Updated document ' + d.name); PP.save(); PP.refreshShell(); PP.toast('Document updated'); PP.rerender(); } }); });
    }
  };

  /* =============== Document Center =============== */
  let cq = '', ccat = 'all', ctab = 'catalog';
  const checklistIds = () => { const S = PP.S; const ids = new Set(Object.keys(S.docChecklist).filter(k => S.docChecklist[k].added)); return D.documents.documents.filter(d => ids.has(d.id)); };
  V['doc-center'] = {
    title: 'Document center',
    render(args, query) {
      const S = PP.S; if (query && query.roadmap) ctab = 'checklist';
      const docs = D.documents.documents.filter(d => (ccat === 'all' || d.category === ccat) && (!cq || (d.name + ' ' + d.proves + ' ' + d.obtain).toLowerCase().includes(cq.toLowerCase())));
      const mine = checklistIds(); const rm = PP.getRoadmap(); const haveN = mine.filter(d => (S.docChecklist[d.id] || {}).have).length;
      const permLinks = d => d.requestedBy.slice(0, 4).map(id => byId[id] ? `<a href="#/permit/${id}">${esc(byId[id].abbr || byId[id].name)}</a>` : '').filter(Boolean).join(', ');
      const row = d => { const on = (S.docChecklist[d.id] || {}).added; return `<article class="card"><div class="row between" style="align-items:flex-start"><div style="flex:1;min-width:0"><div class="eyebrow plain">${esc(catName(d.category))}</div><h3 style="font:600 17px var(--font-sans);margin:4px 0 6px">${esc(d.name)}</h3></div><button class="btn btn-sm ${on ? 'btn-ghost' : ''}" data-add="${d.id}" aria-pressed="${!!on}" type="button">${on ? 'On my checklist' : ic('plus') + ' Add to checklist'}</button></div>
        <dl class="kv small"><div><dt>What it proves</dt><dd>${esc(d.proves)}</dd></div><div><dt>Where to get it</dt><dd>${esc(d.obtain)}</dd></div><div><dt>Commonly requested for</dt><dd>${permLinks(d) || 'Various'}</dd></div><div><dt>Originals or copies</dt><dd>${esc(d.copies)}</dd></div><div><dt>Validity</dt><dd>${esc(d.validity)}</dd></div></dl></article>`; };
      const chk = d => { const c = S.docChecklist[d.id] || {}; const files = S.documents.filter(x => x.docTypeId === d.id); return `<div class="check-row ${c.have ? 'have' : ''}"><input type="checkbox" data-have="${d.id}" ${c.have ? 'checked' : ''} id="h_${d.id}"><label for="h_${d.id}" style="flex:1"><strong>${esc(d.name)}</strong><br><span class="small muted">${esc(catName(d.category))} · ${esc(d.obtain)}</span>${files.length ? `<br><span class="small">${ic('file')} ${files.length} file${files.length > 1 ? 's' : ''} in your vault</span>` : ''}</label><button class="btn btn-ghost btn-sm no-print" data-rmchk="${d.id}" type="button" aria-label="Remove ${esc(d.name)} from checklist">Remove</button></div>`; };
      return `<div class="page-head view-enter"><div class="eyebrow">Prepare with confidence</div><h1 id="h1" tabindex="-1">Document <em>center</em></h1><p>What each document proves, where to get it and which applications commonly ask for it. Requirements differ by office, so treat this as preparation, not an official list.</p></div>
      <div class="tabs mb" role="group" aria-label="Views"><button class="tab" data-ct="catalog" aria-pressed="${ctab === 'catalog'}" type="button">Document catalog <span class="muted">${D.documents.documents.length}</span></button><button class="tab" data-ct="checklist" aria-pressed="${ctab === 'checklist'}" type="button">My checklist <span class="muted">${mine.length}</span></button></div>
      ${ctab === 'catalog' ? `<div class="notice info mb">${ic('info')}<p>${esc(D.documents.copyNote)}</p></div><div class="row mb"><label class="sr-only" for="cq">Search</label><input id="cq" type="search" placeholder="Search documents" value="${esc(cq)}" style="max-width:300px"><select id="ccat" aria-label="Category" style="max-width:240px"><option value="all">All categories</option>${CATS.map(c => `<option value="${c.id}" ${ccat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><div class="grid g2 stagger">${docs.map(row).join('') || PP.empty('No matching documents', 'Try a different word.')}</div>`
        : `<div class="row between mb"><div><b>${haveN}</b> of <b>${mine.length}</b> gathered</div><div class="row no-print">${rm ? `<button class="btn btn-sm" id="addRoadmap" type="button">${ic('plus')} Add documents from my roadmap (${rm.documents.length})</button>` : ''}<button class="btn btn-ghost btn-sm" id="dlChk" type="button" ${mine.length ? '' : 'disabled'}>${ic('down')} Download</button><button class="btn btn-ghost btn-sm" id="prChk" type="button">Print</button></div></div>${mine.length ? PP.bar(Math.round(haveN / mine.length * 100)) + '<div class="mt">' + mine.map(chk).join('') + '</div>' : PP.empty('Your checklist is empty', 'Add documents from the catalog or from your roadmap to build a reusable checklist.', '<button class="btn" data-ct="catalog" type="button">Open the catalog</button>')}`}`;
    },
    after(root) {
      const S = PP.S; PP.animateIn(root);
      $$('[data-ct]', root).forEach(b => b.onclick = () => { ctab = b.dataset.ct; PP.rerender(); });
      const q = $('#cq', root); if (q) { let t; q.oninput = e => { clearTimeout(t); t = setTimeout(() => { cq = e.target.value; PP.rerender(); const i = $('#cq'); i.focus(); i.setSelectionRange(cq.length, cq.length); }, 200); }; $('#ccat', root).onchange = e => { ccat = e.target.value; PP.rerender(); }; }
      $$('[data-add]', root).forEach(b => b.onclick = () => { const id = b.dataset.add; const c = S.docChecklist[id] || {}; if (c.added) { c.added = false; } else S.docChecklist[id] = Object.assign(c, { added: true }); S.docChecklist[id] = Object.assign({}, S.docChecklist[id], c); PP.save(); PP.toast(c.added === false ? 'Removed from checklist' : 'Added to checklist'); PP.rerender(); });
      $$('[data-have]', root).forEach(c => c.onchange = () => { S.docChecklist[c.dataset.have] = Object.assign({}, S.docChecklist[c.dataset.have], { have: c.checked, added: true }); PP.save(); PP.rerender(); });
      $$('[data-rmchk]', root).forEach(b => b.onclick = () => { S.docChecklist[b.dataset.rmchk] = Object.assign({}, S.docChecklist[b.dataset.rmchk], { added: false }); PP.save(); PP.rerender(); });
      const ar = $('#addRoadmap', root); if (ar) ar.onclick = () => { PP.getRoadmap().documents.forEach(id => { S.docChecklist[id] = Object.assign({}, S.docChecklist[id], { added: true }); }); PP.save(); PP.toast('Roadmap documents added'); PP.rerender(); };
      const dl = $('#dlChk', root); if (dl) dl.onclick = () => PP.download('permitpath-document-checklist.txt', `PermitPath document checklist (${L.today()})\n\n` + checklistIds().map(d => `[${(S.docChecklist[d.id] || {}).have ? 'x' : ' '}] ${d.name}\n    Where: ${d.obtain}\n    Copies: ${d.copies}`).join('\n') + '\n\nPreparation guide only. Confirm requirements with each office.\n');
      const pr = $('#prChk', root); if (pr) pr.onclick = () => window.print();
    }
  };

  /* =============== Reminders =============== */
  PP.openReminderModal = function (o) {
    o = o || {}; const S = PP.S; const ex = o.id ? S.reminders.find(r => r.id === o.id) : null; const r = ex || { title: o.title || '', date: '', kind: o.kind || 'custom', detail: o.detail || '', lead: [7, 1] };
    PP.modal({ eyebrow: ex ? 'Edit reminder' : 'New reminder', title: ex ? 'Edit reminder' : 'Add a reminder', submit: 'Save', danger: ex ? 'Delete' : '',
      body: `<div class="field"><label for="rt">Title</label><input id="rt" name="title" type="text" required maxlength="120" value="${esc(r.title)}"><span class="err" id="rtE" role="alert"></span></div>${dateField('rd', 'Date', r.date)}<span class="err" id="rdE" role="alert"></span>
      <div class="field"><label for="rk">Type</label><select id="rk" name="kind"><option value="custom" ${r.kind === 'custom' ? 'selected' : ''}>My own reminder</option><option value="official" ${r.kind === 'official' ? 'selected' : ''}>Official deadline I confirmed with the agency</option></select><small>Only mark a date official if the agency or an official notice gave it to you. PermitPath does not know official deadlines for you.</small></div>
      <fieldset class="field" style="border:0;padding:0"><legend class="lbl">Remind me before the date</legend><div class="row">${[30, 14, 7, 3, 1, 0].map(n => `<label class="choice" style="padding:8px 12px"><input type="checkbox" name="lead" value="${n}" ${r.lead.includes(n) ? 'checked' : ''}><span>${n === 0 ? 'On the day' : n + ' day' + (n > 1 ? 's' : '') + ' before'}</span></label>`).join('')}</div></fieldset>
      <div class="field"><label for="rn">Notes</label><textarea id="rn" name="detail" maxlength="400">${esc(r.detail)}</textarea></div>`,
      onSubmit(fd, form) {
        const t = String(fd.get('title') || '').trim(), d = String(fd.get('rd') || ''); $('#rtE', form).textContent = ''; $('#rdE', form).textContent = '';
        if (!t) { $('#rtE', form).textContent = 'Enter a title.'; return false; } if (!L.validDate(d)) { $('#rdE', form).textContent = 'Choose a valid date.'; return false; }
        const v = { title: t, date: d, kind: fd.get('kind'), detail: String(fd.get('detail') || '').trim(), lead: fd.getAll('lead').map(Number) };
        if (ex) Object.assign(ex, v); else S.reminders.push(Object.assign({ id: PP.uid(), done: false }, v));
        PP.logAct('Saved reminder: ' + t); PP.save(); PP.refreshShell(); PP.toast('Reminder saved'); PP.rerender();
      },
      onDanger() { S.reminders = S.reminders.filter(x => x.id !== ex.id); PP.logAct('Deleted reminder'); PP.save(); PP.refreshShell(); PP.toast('Reminder deleted'); PP.rerender(); } });
  };
  PP.checkNotifications = function () {
    const S = PP.S; if (!S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const list = L.buildReminders(S, byId); const due = L.dueNotifications(list, S.notified);
    due.forEach(d => { try { new Notification('PermitPath: ' + d.item.title, { body: d.lead === 0 ? 'Due today.' : `Due in ${d.lead} day${d.lead > 1 ? 's' : ''} (${PP.fmtDate(d.item.date)}).`, tag: d.nk }); } catch (e) { } S.notified[d.nk] = true; });
    if (due.length) PP.save();
  };
  const KIND = { official: ['Official deadline (you confirmed)', 's-rejected'], custom: ['Your reminder', 's-submitted'], 'permit-expiry': ['From your permit expiry', 's-preparing'], 'permit-prep': ['Renewal prep (your lead time)', 's-preparing'], 'doc-expiry': ['Document expiry', 's-inspection'] };
  let rf = 'upcoming', rview = 'list', calM = null;
  V.reminders = {
    title: 'Renewals and reminders',
    render() {
      const S = PP.S, now = L.today(); const all = L.buildReminders(S, byId, now);
      const filt = { upcoming: r => !r.done && r.daysLeft >= 0, overdue: r => !r.done && r.daysLeft < 0, official: r => r.kind === 'official', mine: r => r.origin === 'user', done: r => r.done, all: () => true };
      const list = all.filter(filt[rf]); const sugg = L.suggestedReminders(PP.getRoadmap(), S.applications, byId);
      const ncap = 'Notification' in window; const perm = ncap ? Notification.permission : 'unsupported';
      if (!calM) calM = now.slice(0, 7);
      const [cy, cm] = calM.split('-').map(Number); const first = new Date(cy, cm - 1, 1); const dim = new Date(cy, cm, 0).getDate(); const lead = first.getDay();
      const calHtml = () => { const cells = []; for (let i = 0; i < lead; i++) cells.push('<div class="day out"></div>'); for (let d = 1; d <= dim; d++) { const ds = `${calM}-${String(d).padStart(2, '0')}`; const ev = all.filter(r => r.date === ds); cells.push(`<div class="day ${ds === now ? 'today' : ''}"><b>${d}</b>${ev.slice(0, 3).map(e => `<span class="ev kind-${e.kind}" title="${esc(e.title)}">${esc(e.title)}</span>`).join('')}${ev.length > 3 ? `<span class="small muted">+${ev.length - 3}</span>` : ''}</div>`); } return `<div class="row between mb"><button class="btn btn-ghost btn-sm" data-cal="-1" type="button" aria-label="Previous month">‹</button><h3 style="font-size:20px" aria-live="polite">${new Date(cy, cm - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</h3><button class="btn btn-ghost btn-sm" data-cal="1" type="button" aria-label="Next month">›</button></div><div class="cal" role="grid">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<div class="dow">${x}</div>`).join('')}${cells.join('')}</div>`; };
      const row = r => `<div class="rem ${r.state === 'overdue' ? 'overdue' : ''}"><div class="date-tile"><b>${L.parse(r.date).getDate()}</b><small>${L.parse(r.date).toLocaleDateString('en-PH', { month: 'short' })}</small></div><div style="flex:1;min-width:0"><strong ${r.done ? 'style="text-decoration:line-through"' : ''}>${esc(r.title)}</strong><div class="row" style="gap:6px;margin-top:4px"><span class="badge kind-${r.kind}">${esc(KIND[r.kind][0])}</span>${r.state === 'overdue' ? PP.badge('Overdue', 's-rejected') : r.state === 'today' ? PP.badge('Today', 's-preparing') : r.done ? PP.badge('Done', 's-approved') : PP.badge(r.daysLeft + ' days', 's-not_started')}</div>${r.detail ? `<div class="small muted" style="margin-top:4px">${esc(r.detail)}</div>` : ''}</div><div class="row no-print">${r.origin === 'user' ? `<button class="btn btn-ghost btn-sm" data-done="${r.id}" type="button">${r.done ? 'Reopen' : 'Done'}</button><button class="btn btn-ghost btn-sm" data-redit="${r.id}" type="button">Edit</button>` : `<a class="btn btn-ghost btn-sm" href="${r.kind === 'doc-expiry' ? '#/documents' : '#/applications'}">View</a>`}</div></div>`;
      return `<div class="page-head view-enter"><div class="eyebrow">Never miss a date</div><h1 id="h1" tabindex="-1">Renewals and <em>reminders</em></h1><p>Track expiries, renewal prep and your own deadlines. PermitPath does not assume every permit renews annually, so dates come from you or from your recorded permits.</p></div>
      <div class="notice mb">${ic('info')}<p><b>Official deadlines vs your reminders.</b> Labels show where each date comes from. A date is only "official" if you confirm it with the agency. Renewal prep dates use your own lead time (${S.settings.prepDays} days), not a government rule.</p></div>
      <div class="row between mb"><div class="tabs" role="group" aria-label="Filter">${[['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['official', 'Official'], ['mine', 'My reminders'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<button class="tab" data-rf="${k}" aria-pressed="${rf === k}" type="button">${l}</button>`).join('')}</div>
        <div class="row no-print"><button class="tab" data-rv="list" aria-pressed="${rview === 'list'}" type="button">List</button><button class="tab" data-rv="cal" aria-pressed="${rview === 'cal'}" type="button">Calendar</button><button class="btn" id="addRem" type="button">${ic('plus')} Add reminder</button></div></div>
      <div class="grid g-main"><section>${rview === 'cal' ? `<div class="card">${calHtml()}</div>` : (list.length ? list.map(row).join('') : PP.empty('Nothing here', rf === 'upcoming' ? 'No upcoming dates. Add a reminder, or record an expiry date on an approved permit.' : 'No items match this filter.', '<button class="btn" id="addRem2" type="button">Add reminder</button>'))}</section>
        <aside class="stack"><section class="card"><h3 style="font-size:19px">Calendar and alerts</h3><p class="small muted">Export to Google Calendar, Apple Calendar or Outlook. Alerts are set before each date using your chosen lead times.</p><div class="stack" style="gap:10px"><button class="btn btn-ghost" id="exIcs" type="button" ${all.length ? '' : 'disabled'}>${ic('cal')} Export .ics (${all.filter(r => !r.done).length})</button>
          <button class="btn btn-ghost" id="notif" type="button" ${perm === 'unsupported' || perm === 'denied' ? 'disabled' : ''}>${ic('bell')} ${S.settings.notify && perm === 'granted' ? 'Browser notifications on' : 'Enable browser notifications'}</button><small class="muted">${perm === 'denied' ? 'Notifications are blocked in your browser settings.' : perm === 'unsupported' ? 'This browser does not support notifications.' : 'Asks for permission first. Alerts only appear while PermitPath is open in a tab.'}</small></div>
          <div class="field mt"><label for="prep">Renewal prep lead time (days)</label><input id="prep" type="number" min="0" max="365" value="${S.settings.prepDays}"><small>Adds a "start renewal prep" date before each recorded expiry.</small></div></section>
        ${sugg.length ? `<section class="card"><h3 style="font-size:19px">Suggestions</h3><ul class="plain-list small">${sugg.map(s => `<li>${esc(s.text)} <button class="linkbtn" data-sedit="${s.app.id}" type="button">Add date</button></li>`).join('')}</ul></section>` : ''}</aside></div>`;
    },
    after(root) {
      const S = PP.S; PP.animateIn(root);
      $$('[data-rf]', root).forEach(b => b.onclick = () => { rf = b.dataset.rf; PP.rerender(); });
      $$('[data-rv]', root).forEach(b => b.onclick = () => { rview = b.dataset.rv; PP.rerender(); });
      $$('[data-cal]', root).forEach(b => b.onclick = () => { const [y, m] = calM.split('-').map(Number); const d = new Date(y, m - 1 + Number(b.dataset.cal), 1); calM = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); PP.rerender(); });
      ['#addRem', '#addRem2'].forEach(s => { const b = $(s, root); if (b) b.onclick = () => PP.openReminderModal({}); });
      $$('[data-redit]', root).forEach(b => b.onclick = () => PP.openReminderModal({ id: b.dataset.redit }));
      $$('[data-done]', root).forEach(b => b.onclick = () => { const r = S.reminders.find(x => x.id === b.dataset.done); r.done = !r.done; PP.logAct(`${r.done ? 'Completed' : 'Reopened'} reminder: ${r.title}`); PP.save(); PP.refreshShell(); PP.rerender(); });
      $$('[data-sedit]', root).forEach(b => b.onclick = () => PP.openApplicationModal({ id: b.dataset.sedit }));
      $('#prep', root).onchange = e => { const v = Math.max(0, Math.min(365, parseInt(e.target.value, 10) || 0)); S.settings.prepDays = v; PP.save(); PP.refreshShell(); PP.rerender(); };
      $('#exIcs', root).onclick = () => { const ev = L.buildReminders(S, byId).filter(r => !r.done).map(r => ({ uid: r.key, title: r.title, date: r.date, description: `${KIND[r.kind][0]}. ${r.detail || ''}`, lead: r.lead })); PP.download('permitpath-reminders.ics', PP.ics.build(ev), 'text/calendar'); PP.toast('Calendar file downloaded'); };
      $('#notif', root).onclick = async () => { if (S.settings.notify && Notification.permission === 'granted') { S.settings.notify = false; PP.save(); PP.toast('Notifications turned off'); return PP.rerender(); } const p = await Notification.requestPermission(); S.settings.notify = p === 'granted'; PP.save(); PP.toast(p === 'granted' ? 'Notifications enabled' : 'Permission was not granted', p === 'granted' ? '' : 'warn'); PP.checkNotifications(); PP.rerender(); };
    }
  };
})();
