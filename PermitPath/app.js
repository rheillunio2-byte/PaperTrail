/* PermitPath app shell: router, navigation, global search, Ask Permit drawer, theme, notifications.
   Business logic lives in js/*.js; permit data lives in data/. This file only wires them to the page. */
(function () {
  const PP = window.PP, { $, $$, esc, ic, D } = PP, L = PP.logic, V = PP.views;
  const view = $('#view');
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- theme ---------------- */
  function applyTheme(t, persist) {
    document.documentElement.dataset.theme = t;
    const b = $('#themeBtn');
    b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    b.setAttribute('aria-pressed', String(t === 'dark'));
    b.innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === 'dark' ? '#0b1a16' : '#10251f';
    if (persist) PP.raw.set('theme', t);
  }
  $('#themeBtn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
  applyTheme(document.documentElement.dataset.theme || 'light', false);

  /* ---------------- router ---------------- */
  function parseHash() {
    const h = (location.hash || '#/home').replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    const query = {}; if (qs) new URLSearchParams(qs).forEach((v, k) => query[k] = v);
    return { name: parts[0] || 'home', args: parts.slice(1), query };
  }
  let current = null;
  function render(opts) {
    opts = opts || {};
    const r = current = parseHash();
    const v = V[r.name];
    const prevY = window.scrollY;
    if (!v) {
      view.innerHTML = `<div class="page-head view-enter"><div class="eyebrow">Not found</div><h1 id="h1" tabindex="-1">That page <em>does not exist</em></h1></div>${PP.empty('Page not found', 'The link may be old or mistyped.', '<a class="btn" href="#/home">Go to the welcome page</a>')}`;
      document.title = 'Not found · PermitPath';
    } else {
      try {
        view.innerHTML = v.render(r.args, r.query);
        if (v.after) v.after(view, r.args, r.query);
      } catch (e) {
        console.error(e);
        view.innerHTML = `<div class="notice warn">${ic('alert')}<p>Something went wrong showing this page. Your data is safe. <a href="#/home">Go back to the welcome page</a>.</p></div>`;
      }
      const t = r.name === 'permit' && PP.byId[r.args[0]] ? PP.byId[r.args[0]].name : v.title;
      document.title = `${t} · PermitPath`;
    }
    markNav(r.name);
    if (opts.keepScroll) window.scrollTo(0, prevY);
    else { window.scrollTo(0, 0); const h1 = $('#h1', view); if (h1) h1.focus({ preventScroll: true }); else view.focus({ preventScroll: true }); }
    closeNav();
  }
  function markNav(name) {
    $$('#mainNav .nav-item').forEach(a => { const on = a.dataset.route.split(' ').includes(name); a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  }
  PP.rerender = () => render({ keepScroll: true });
  window.addEventListener('hashchange', () => render());

  /* ---------------- shell refresh: counts, location, demo banner ---------------- */
  function setCount(id, n, warn) { const el = $(id); if (!el) return; el.hidden = !n; el.textContent = n || ''; }
  PP.refreshShell = function () {
    const S = PP.S, now = L.today();
    const open = S.applications.filter(a => !a.archived && !['approved', 'rejected', 'expired'].includes(L.effectiveStatus(a, now))).length;
    setCount('#navApps', open);
    const dh = L.docHealth(S.documents, now); setCount('#navDocs', dh.expired.length + dh.soon.length);
    const rem = L.buildReminders(S, PP.byId, now).filter(r => !r.done && (r.state === 'overdue' || r.state === 'today' || r.daysLeft <= 14));
    setCount('#navRem', rem.length); $('#bellDot').hidden = !rem.length;
    $('#locText').textContent = PP.lguName() || 'Set location';
    const b = $('#modeBanner');
    if (PP.mode === 'demo') {
      b.hidden = false;
      b.innerHTML = `<span><strong>Demo workspace.</strong> Everything here is sample data, not a real application or permit.</span><button class="linkbtn" type="button" id="exitDemo">Exit demo and return to my data</button>`;
      $('#exitDemo').onclick = () => { PP.setMode('real'); PP.refreshShell(); PP.toast('Back to your own workspace'); if (current && current.name === 'dashboard') render(); else location.hash = '#/home'; };
    } else { b.hidden = true; b.innerHTML = ''; }
  };
  PP.on('state', () => PP.refreshShell());
  $('#locBtn').addEventListener('click', () => PP.openLocationModal());
  $('#bellBtn').addEventListener('click', () => { location.hash = '#/reminders'; });

  /* ---------------- mobile nav ---------------- */
  const sb = $('#sidebar'), scrimNav = $('#navScrim'), menuBtn = $('#menuBtn');
  function openNav() { sb.classList.add('open'); scrimNav.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); const f = $('a,button', sb); f && f.focus(); }
  function closeNav() { sb.classList.remove('open'); scrimNav.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => sb.classList.contains('open') ? closeNav() : openNav());
  scrimNav.addEventListener('click', closeNav);

  /* ---------------- global search palette ---------------- */
  const pal = $('#palette'), gq = $('#gq'), gres = $('#gres'), gtabs = $('#gtabs');
  let index = null, gType = 'all', gActive = 0, gHits = [], lastFocus = null;
  const TYPES = [['all', 'All'], ['permit', 'Permits'], ['agency', 'Agencies'], ['document', 'Documents'], ['industry', 'Industries'], ['local', 'Local guides']];
  const typeLabel = { permit: 'Permit', agency: 'Agency', document: 'Document', industry: 'Industry', local: 'Local guide' };
  const hrefFor = e => e.type === 'permit' ? `#/permit/${e.id}` : e.type === 'agency' ? `#/directory?agency=${e.id}` : e.type === 'document' ? '#/doc-center' : e.type === 'industry' ? `#/directory?industry=${e.id}` : '#/location';
  function openPalette() {
    if (!index) index = PP.search.buildIndex(D);
    lastFocus = document.activeElement; pal.hidden = false; document.body.classList.add('noscroll');
    $('#app').setAttribute('aria-hidden', 'true');
    gq.value = ''; gType = 'all'; paint(); requestAnimationFrame(() => { pal.classList.add('on'); gq.focus(); });
  }
  function closePalette() {
    pal.classList.remove('on'); setTimeout(() => { pal.hidden = true; }, reduceMotion() ? 0 : 160);
    document.body.classList.remove('noscroll'); $('#app').removeAttribute('aria-hidden');
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { }
  }
  function paint() {
    const q = gq.value.trim();
    gtabs.innerHTML = TYPES.map(t => `<button type="button" class="tab" data-gt="${t[0]}" aria-pressed="${gType === t[0]}">${t[1]}</button>`).join('');
    if (!q) {
      gHits = [];
      gres.innerHTML = `<div class="palette-empty"><p class="small muted">Try a suggested search:</p><div class="chips">${PP.search.SUGGESTED.map(s => `<button type="button" class="tab" data-gs="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
    } else {
      gHits = PP.search.search(index, q, { limit: 40, types: gType === 'all' ? null : [gType] });
      gActive = 0;
      gres.innerHTML = gHits.length ? gHits.map((h, i) => { const e = h.entry; return `<a class="hit" role="option" id="hit${i}" aria-selected="${i === gActive}" href="${hrefFor(e)}" data-i="${i}"><span class="hit-type">${typeLabel[e.type]}</span><span class="hit-main"><strong>${esc(e.title)}</strong><small>${esc(e.sub || '')}</small></span>${e.scope === 'local' ? PP.scopeBadge('local') : ''}</a>`; }).join('')
        : `<div class="palette-empty"><p><strong>No matches for "${esc(q)}".</strong></p><p class="small muted">Try a permit name, an agency like BIR or DTI, or ask Permit.</p><button class="btn btn-sm" type="button" data-asknow>Ask Permit instead</button></div>`;
    }
    $$('[data-gt]', gtabs).forEach(b => b.onclick = () => { gType = b.dataset.gt; paint(); gq.focus(); });
    $$('[data-gs]', gres).forEach(b => b.onclick = () => { gq.value = b.dataset.gs; paint(); gq.focus(); });
    $$('a.hit', gres).forEach(a => a.addEventListener('click', () => closePalette()));
    const an = $('[data-asknow]', gres); if (an) an.onclick = () => { const q2 = gq.value; closePalette(); setTimeout(() => PP.openAssistant(q2), 50); };
    gq.setAttribute('aria-activedescendant', gHits.length ? 'hit0' : '');
  }
  function moveActive(d) {
    if (!gHits.length) return; gActive = (gActive + d + gHits.length) % gHits.length;
    $$('a.hit', gres).forEach((a, i) => { a.setAttribute('aria-selected', String(i === gActive)); if (i === gActive) { a.scrollIntoView({ block: 'nearest' }); gq.setAttribute('aria-activedescendant', a.id); } });
  }
  gq.addEventListener('input', paint);
  gq.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Enter' && gHits[gActive]) { e.preventDefault(); const h = hrefFor(gHits[gActive].entry); closePalette(); location.hash = h; }
    else if (e.key === 'Tab') { /* keep focus inside the dialog */ const f = $$('button,input,a', pal).filter(x => x.offsetParent !== null); const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  pal.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePalette(); } });
  pal.addEventListener('mousedown', e => { if (e.target === pal) closePalette(); });
  $('#palClose').addEventListener('click', closePalette);
  $('#searchBtn').addEventListener('click', openPalette);
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    if ((e.key === '/' && !typing && pal.hidden && !document.querySelector('.scrim:not(.palette-scrim)')) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); }
  });

  /* ---------------- Ask Permit drawer (rule-based, labeled as such) ---------------- */
  const asst = $('#assistant'), log = $('#asstLog'), form = $('#asstForm'), aq = $('#asstQ');
  let asstOpen = false, asstFocus = null;
  const linkify = t => esc(t).replace(/https?:\/\/[^\s)]+[^\s).,;]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}<span class="sr-only"> (opens in a new tab)</span></a>`);
  function renderBlocks(bs) { return bs.map(b => b.t === 'ul' ? `<ul>${b.items.map(i => `<li>${linkify(i)}</li>`).join('')}</ul>` : `<p>${linkify(b.text)}</p>`).join(''); }
  function addUser(q) { const d = document.createElement('div'); d.className = 'msg user'; d.textContent = q; log.append(d); scrollLog(); }
  function scrollLog() { log.scrollTop = log.scrollHeight; }
  function addAnswer(a) {
    const d = document.createElement('div'); d.className = 'msg bot';
    const srcs = (a.sources || []).filter(s => s && s.url);
    d.innerHTML = `<div class="msg-top">${a.title ? `<strong>${esc(a.title)}</strong>` : ''}${a.title === 'Hello' || !a.blocks.length ? '' : PP.scopeBadge(a.scope)}</div>
      ${renderBlocks(a.blocks)}
      ${a.permitIds && a.permitIds.length ? `<div class="msg-links">${a.permitIds.slice(0, 3).map(id => `<a class="btn btn-ghost btn-sm" href="#/permit/${id}">Open guide: ${esc(PP.byId[id].abbr || PP.byId[id].name)}</a>`).join('')}</div>` : ''}
      ${a.action ? `<div class="msg-links"><a class="btn btn-sm" href="${esc(a.action.route)}">${esc(a.action.label)}</a></div>` : ''}
      ${srcs.length ? `<div class="msg-src"><span class="eyebrow plain">Official sources</span><ul>${srcs.map(s => `<li>${PP.link(s.url, s.title)}</li>`).join('')}</ul></div>` : ''}
      ${a.confirm ? `<p class="msg-confirm">${esc(a.confirm)}</p>` : ''}
      ${a.followUps && a.followUps.length ? `<div class="chips msg-fu">${a.followUps.map(f => `<button type="button" class="tab" data-fu="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}`;
    log.append(d);
    $$('[data-fu]', d).forEach(b => b.onclick = () => ask(b.dataset.fu));
    $$('a[href^="#/"]', d).forEach(a2 => a2.addEventListener('click', () => { if (window.innerWidth < 900) closeAssistant(); }));
    scrollLog();
  }
  function ask(q) {
    q = String(q || '').trim(); if (!q) return;
    addUser(q);
    let a; try { a = PP.assistant.answer(q, D, PP.ctx()); } catch (e) { console.error(e); a = { title: 'Something went wrong', blocks: [{ t: 'p', text: 'I could not answer that. Try rephrasing, or browse the directory.' }], followUps: [], sources: [], confirm: '' }; }
    addAnswer(a); aq.value = '';
  }
  function openAssistant(q) {
    if (!asstOpen) {
      asstFocus = document.activeElement; asst.hidden = false; asstOpen = true;
      requestAnimationFrame(() => asst.classList.add('on'));
      $('#asstLevel').textContent = PP.assistant.LEVEL + '. Answers come from PermitPath\'s permit records and cite official sources. It cannot see live government systems.';
      if (!log.children.length) {
        const d = document.createElement('div'); d.className = 'msg bot';
        d.innerHTML = `<p>Hi. I explain Philippine business permits and registrations in plain language. I am a <strong>rule-based guide, not an AI model</strong>, so I only answer from verified-status permit records and I will say when I cannot match a question.</p><p class="small muted">${esc(PP.lguName() ? 'Your location: ' + PP.lguName() + '.' : 'Set your location to get local guidance where available.')}</p>`;
        log.append(d);
      }
      $('#asstStarters').innerHTML = PP.assistant.STARTERS.map(s => `<button type="button" class="tab" data-st="${esc(s)}">${esc(s)}</button>`).join('');
      $$('[data-st]', $('#asstStarters')).forEach(b => b.onclick = () => ask(b.dataset.st));
    }
    if (q) ask(q); setTimeout(() => aq.focus(), 60);
  }
  function closeAssistant() {
    if (!asstOpen) return; asstOpen = false; asst.classList.remove('on');
    setTimeout(() => { if (!asstOpen) asst.hidden = true; }, reduceMotion() ? 0 : 240);
    if (asstFocus && asstFocus.focus) try { asstFocus.focus(); } catch (e) { }
  }
  PP.openAssistant = openAssistant;
  form.addEventListener('submit', e => { e.preventDefault(); ask(aq.value); });
  $('#asstClose').addEventListener('click', closeAssistant);
  asst.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeAssistant(); } });
  document.addEventListener('click', e => { const t = e.target.closest('[data-open-assistant]'); if (t) { e.preventDefault(); openAssistant(); } });

  /* ---------------- start ---------------- */
  PP.refreshShell();
  render();
  PP.checkNotifications && PP.checkNotifications();
  const prefersDark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
  if (prefersDark && prefersDark.addEventListener) prefersDark.addEventListener('change', e => { if (PP.raw.get('theme', null) == null) applyTheme(e.matches ? 'dark' : 'light', false); });
})();
