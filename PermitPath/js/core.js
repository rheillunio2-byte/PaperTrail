/* PermitPath core: helpers, storage, state, modal, toast, file store, demo data. */
(function () {
  const PP = window.PP = window.PP || {};
  const L = PP.logic, D = window.PP_DATA;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = L.esc;
  const ic = (n, cls) => `<svg aria-hidden="true"${cls ? ` class="${cls}"` : ''}><use href="#i-${n}"/></svg>`;
  const byId = Object.fromEntries(D.permits.map(p => [p.id, p]));
  const agencyById = Object.fromEntries(D.agencies.map(a => [a.id, a]));
  const docById = Object.fromEntries(D.documents.documents.map(d => [d.id, d]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = s => L.validDate(s) ? L.parse(s).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const lc = s => String(s || '').replace(/\s+/g, ' ').trim();

  /* ---------- storage (namespaced; demo workspace is fully separate from real data) ---------- */
  const NS = 'permitpath_v2_';
  const raw = {
    get(k, fb) { try { const v = localStorage.getItem(NS + k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) { } }
  };
  let mode = raw.get('mode', 'real'); if (mode !== 'demo') mode = 'real';
  const key = k => (mode === 'demo' ? 'demo_' : '') + k;
  const EMPTY = () => ({ profile: null, applications: [], documents: [], reminders: [], docChecklist: {}, activity: [], settings: { prepDays: 30, notify: false }, notified: {}, lgu: { id: '', city: '', province: '', region: '' } });
  let S = EMPTY();
  let storageOk = true;
  function load() {
    const e = EMPTY(); S = {};
    for (const k of Object.keys(e)) S[k] = raw.get(key(k), e[k]);
    S.settings = Object.assign(e.settings, S.settings || {});
    if (mode === 'demo' && !S.profile) S = demoState();
    if (mode === 'demo') raw.set('demo_seeded', true);
  }
  function save() {
    for (const k of Object.keys(S)) { if (!raw.set(key(k), S[k])) { if (storageOk) { storageOk = false; toast('Your browser blocked saving. Changes will be lost when you close this tab.', 'warn'); } } }
    PP.emit && PP.emit('state');
  }
  function setMode(m) { mode = m === 'demo' ? 'demo' : 'real'; raw.set('mode', mode); load(); }
  function resetWorkspace() { const e = EMPTY(); Object.keys(e).forEach(k => raw.del(key(k))); PP.files && PP.files.clear(); load(); if (mode === 'demo') save(); }
  const logAct = (text, link) => { S.activity.unshift({ id: uid(), ts: new Date().toISOString(), text, link: link || '' }); S.activity = S.activity.slice(0, 60); };

  function demoState() {
    const e = EMPTY(); const t = L.today();
    const a = { lgu: 'cdo', city: 'Cagayan de Oro City', province: 'Misamis Oriental', region: 'Region X (Northern Mindanao)', structure: 'sole', industry: 'food', activity: 'Demo: neighborhood coffee shop', mode: 'physical', premises: 'leased', construction: 'renovation', sellsFood: 'yes', products: ['none'], env: ['none'], employs: 'yes', incentives: [] };
    const mk = (permitId, status, extra) => Object.assign({ id: uid() + permitId.slice(0, 3), permitId, name: byId[permitId].name, agencyId: byId[permitId].agencyId, agencyName: byId[permitId].agencyName, status, ref: '', submittedDate: '', followUpDate: '', inspectionDate: '', approvedDate: '', expiryDate: '', notes: 'DEMO RECORD. Not a real application.', deficiencies: [], docIds: [], archived: false, demo: true, createdAt: t, updatedAt: new Date().toISOString(), history: [{ ts: new Date().toISOString(), text: 'Demo record created' }] }, extra || {});
    e.profile = { answers: a, createdAt: t, demo: true };
    e.lgu = { id: 'cdo', city: a.city, province: a.province, region: a.region };
    e.applications = [mk('dti-bnr', 'approved', { ref: 'DEMO-0001', approvedDate: L.addDays(t, -40), expiryDate: L.addDays(t, 1785) }), mk('barangay-clearance', 'submitted', { submittedDate: L.addDays(t, -6), followUpDate: L.addDays(t, 3) }), mk('mayors-permit', 'preparing', {}), mk('bfp-fsic', 'correction', { inspectionDate: L.addDays(t, -2), deficiencies: [{ id: uid(), text: 'Demo: fire extinguisher tag needs updating', resolved: false }] })];
    e.reminders = [{ id: uid(), title: 'Demo: ask BPLD about renewal window', date: L.addDays(t, 20), kind: 'custom', detail: 'Demo reminder', lead: [7, 1], done: false }];
    e.activity = [{ id: uid(), ts: new Date().toISOString(), text: 'Demo workspace loaded. Everything here is sample data.', link: '' }];
    return e;
  }

  /* ---------- file store (IndexedDB). Files stay in THIS browser; nothing is uploaded. ---------- */
  const files = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB unavailable'));
      const r = indexedDB.open('permitpath_files', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = (m, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('files', m); const rq = fn(t.objectStore('files')); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
    return {
      put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
      get: id => tx('readonly', s => s.get(id)),
      del: id => tx('readwrite', s => s.delete(id)),
      clear: () => tx('readwrite', s => s.clear()).catch(() => { }),
      available: () => !!window.indexedDB
    };
  })();

  /* ---------- toast ---------- */
  function toast(msg, kind) {
    const host = $('#toasts'); if (!host) return;
    const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = ic(kind === 'warn' ? 'info' : 'check') + `<span>${esc(msg)}</span>`;
    host.append(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, kind === 'warn' ? 6000 : 2800);
    while (host.children.length > 3) host.firstChild.remove();
  }

  /* ---------- modal: focus-trapped, keyboard accessible, animated ---------- */
  let openModals = 0;
  function modal(o) {
    const prev = document.activeElement;
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const id = 'm' + uid();
    scrim.innerHTML = `<div class="modal ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${id}t"><div class="modal-h"><div>${o.eyebrow ? `<div class="eyebrow">${esc(o.eyebrow)}</div>` : ''}<h3 id="${id}t">${esc(o.title)}</h3></div><button class="iconbtn" type="button" data-close aria-label="Close dialog">×</button></div><form class="modal-form" novalidate><div class="modal-b">${o.body || ''}</div>${o.noFooter ? '' : `<div class="modal-f"><button class="btn btn-ghost" type="button" data-close>${esc(o.cancel || 'Cancel')}</button>${o.danger ? `<button class="btn btn-danger" type="button" data-danger>${esc(o.danger)}</button>` : ''}<button class="btn" type="submit">${esc(o.submit || 'Save')}</button></div>`}</form></div>`;
    document.body.append(scrim); openModals++;
    const box = $('.modal', scrim), form = $('form', scrim);
    const bg = $('#app'); if (bg) bg.setAttribute('aria-hidden', 'true');
    const close = () => { scrim.classList.add('out'); setTimeout(() => { scrim.remove(); openModals--; if (!openModals && bg) bg.removeAttribute('aria-hidden'); if (prev && prev.focus) try { prev.focus(); } catch (e) { } }, 190); document.removeEventListener('keydown', onKey, true); };
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])', box).filter(x => x.offsetParent !== null);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(); });
    $$('[data-close]', scrim).forEach(b => b.addEventListener('click', close));
    const dg = $('[data-danger]', scrim); if (dg) dg.addEventListener('click', () => { if (o.onDanger && o.onDanger() === false) return; close(); });
    form.addEventListener('submit', e => { e.preventDefault(); if (!o.onSubmit) return close(); const r = o.onSubmit(new FormData(form), form, close); if (r !== false) close(); });
    if (o.onOpen) o.onOpen(box, close);
    setTimeout(() => { const f = $('[autofocus],input:not([type=hidden]),select,textarea', box) || $('[data-close]', box); if (f) f.focus(); }, 40);
    return { close, box };
  }
  const confirmModal = (title, msg, okLabel, onOk) => modal({ title, body: `<p>${esc(msg)}</p>`, submit: okLabel || 'Confirm', onSubmit: () => { onOk(); } });

  /* ---------- tiny event bus + misc UI helpers ---------- */
  const handlers = {};
  PP.on = (n, f) => (handlers[n] = handlers[n] || []).push(f);
  PP.emit = n => (handlers[n] || []).forEach(f => { try { f(); } catch (e) { console.error(e); } });

  const badge = (text, cls, dot) => `<span class="badge ${cls || ''} ${dot ? 'dotted' : ''}">${esc(text)}</span>`;
  const statusBadge = s => badge(L.STATUS_LABEL[s] || s, 's-' + s, true);
  const tierBadge = t => badge(PP.roadmap.TIER_LABEL[t] || t, 'l-' + t);
  const confBadge = c => badge(PP.roadmap.CONF_LABEL[c] || c, 't-' + c, true);
  const scopeBadge = s => badge(s === 'local' ? 'Local (LGU)' : 'National', 'scope-' + s);
  const verifBadge = v => badge({ verified: 'Verified', partial: 'Partly verified', unverified: 'Unverified' }[v] || v, 'v-' + v, true);
  const link = (url, text) => url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text || url)}<span class="sr-only"> (opens in a new tab)</span> ↗</a>` : '';
  const srcStatusText = { ok: 'Opened during research', unreachable: 'Could not be opened during research. Open it to check.', unverified: 'Not checked' };
  const sourceList = srcs => `<ul class="src-list">${(srcs || []).map(s => `<li><span class="src-dot ${esc(s.status)}" aria-hidden="true"></span><span>${s.url ? link(s.url, s.title) : esc(s.title)}<span class="src-state">${esc(s.agency || '')} · ${esc(srcStatusText[s.status] || s.status)}${s.verified ? ' · ' + esc(fmtDate(s.verified)) : ''}</span></span></li>`).join('')}</ul>`;
  const empty = (title, msg, action) => `<div class="empty">${ic('compass')}<h3>${esc(title)}</h3><p>${esc(msg)}</p>${action || ''}</div>`;
  const download = (name, text, type) => { const b = new Blob([text], { type: type || 'text/plain' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  const lguName = () => S.lgu.id === 'cdo' ? 'Cagayan de Oro City' : (S.lgu.city || '');
  const answers = () => (S.profile && S.profile.answers) || null;
  const getRoadmap = () => { const a = answers(); return a ? PP.roadmap.generate(a, D) : null; };
  const ctx = () => ({ lgu: S.lgu.id });

  // Animate bars/rings/progress after render (CSS transitions need a frame)
  function animateIn(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-w]', root).forEach(el => el.style.width = el.dataset.w + '%');
      $$('.ring', root).forEach(r => { const p = Number(r.dataset.p || 0); const fg = $('.fg', r); if (fg) fg.style.strokeDashoffset = String(326.7 * (1 - p / 100)); });
    }));
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .08 });
      $$('.reveal', root).forEach(el => io.observe(el));
    } else $$('.reveal', root).forEach(el => el.classList.add('in'));
  }
  const ring = p => `<div class="ring" data-p="${p}" role="img" aria-label="${p} percent complete"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52"/></svg><div class="num">${p}<small style="font-size:14px">%</small></div></div>`;
  const bar = (p, c) => `<div class="progress" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i data-w="${p}"></i></div>`;

  Object.assign(PP, { $, $$, esc, ic, D, byId, agencyById, docById, uid, fmtDate, fmtSize, lc, raw, load, save, setMode, resetWorkspace, logAct, files, toast, modal, confirmModal, badge, statusBadge, tierBadge, confBadge, scopeBadge, verifBadge, link, sourceList, empty, download, lguName, answers, getRoadmap, ctx, animateIn, ring, bar, srcStatusText });
  // Live accessors. (Object.assign would copy the getters' current values and freeze them.)
  Object.defineProperties(PP, { S: { get: () => S, enumerable: true, configurable: true }, mode: { get: () => mode, enumerable: true, configurable: true } });
  load();
})();
