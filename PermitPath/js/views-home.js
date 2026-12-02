/* Home (welcome) and Dashboard views */
(function () {
  const PP = window.PP, { $, $$, esc, ic, D, byId, L = PP.logic } = Object.assign({}, PP, { L: PP.logic });
  const V = PP.views = PP.views || {};
  const img = (src, alt) => `<img src="${src}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`;
  const heroArt = `<svg class="hero-art" viewBox="0 0 380 300" fill="none" aria-hidden="true"><path d="M20 270c70-10 90-70 150-80s70 30 130-10 50-110 70-150" stroke="#d9b878" stroke-width="2.5" stroke-dasharray="3 9" stroke-linecap="round"/><g fill="#f4efe2"><circle cx="20" cy="270" r="9"/><circle cx="170" cy="190" r="9" fill="#d9b878"/><circle cx="300" cy="180" r="9"/><circle cx="370" cy="30" r="12" fill="#d9b878"/></g><path d="M338 50l32-30 14 30" stroke="#d9b878" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  V.home = {
    title: 'Welcome',
    render() {
      const hasProfile = !!PP.answers();
      const counts = D.permits.reduce((m, p) => (m[p.verification] = (m[p.verification] || 0) + 1, m), {});
      const feats = [
        ['compass', 'Permit Finder', 'Answer a few questions and get a tailored roadmap with the reason behind every item.', '#/wizard'],
        ['book', 'Permit directory', `${D.permits.length} registrations, permits and compliance obligations with steps, documents and official sources.`, '#/directory'],
        ['pin', 'Local guidance', 'National rules first, then city-specific guidance. Cagayan de Oro City is the first local guide.', '#/location'],
        ['clip', 'Application tracker', 'Track what you have filed, with reference numbers, follow-ups and deficiencies. You keep the records.', '#/applications'],
        ['folder', 'Document vault', 'Prepare, organize and attach documents to permits. Files stay private in your browser.', '#/documents'],
        ['bell', 'Renewals and reminders', 'Never lose track of an expiry. Export to your calendar or get browser notifications.', '#/reminders']
      ];
      return `
      <section class="hero view-enter" aria-labelledby="h1">
        ${heroArt}
        <div class="eyebrow">For Filipino entrepreneurs</div>
        <h1 id="h1" tabindex="-1">Start your business on a <em>clear path.</em></h1>
        <p>PermitPath explains which permits and registrations may apply to your business, why, and how to get them, step by step and with official sources. It never pretends to be a government agency.</p>
        <div class="hero-cta">
          <a class="btn btn-gold" href="#/wizard">${ic('compass')} ${hasProfile ? 'Update my roadmap' : 'Find my permits'}</a>
          ${hasProfile ? `<a class="btn btn-ghost" href="#/dashboard">Open my dashboard</a>` : `<a class="btn btn-ghost" href="#/directory">Browse the directory</a>`}
        </div>
        <div class="pillars" aria-label="Our approach"><span>PLAN</span><span>PREPARE</span><span>REGISTER</span><span>COMPLY</span><span>GROW</span></div>
      </section>

      <div class="section-title reveal"><div><div class="eyebrow">Everything in one place</div><h2>Built around how registration really works</h2></div></div>
      <div class="grid g3 stagger">${feats.map((f, i) => `<a class="card lift" style="--i:${i};text-decoration:none;color:inherit;display:block" href="${f[3]}"><div class="doc-ic" style="margin-bottom:14px">${ic(f[0])}</div><h3 style="font-size:20px;margin-bottom:6px">${f[1]}</h3><p class="muted small" style="margin:0">${f[2]}</p></a>`).join('')}</div>

      <div class="section-title reveal"><div><div class="eyebrow">How it works</div><h2>From idea to registered, in four moves</h2></div></div>
      <div class="grid g4 how">
        ${[['Describe your business', 'Location, structure, industry and how you will operate.'], ['Get your roadmap', 'See what is commonly required, what may apply and what to confirm.'], ['Prepare and apply', 'Follow step-by-step guides and gather the documents each office asks for.'], ['Track and renew', 'Log applications, store issued permits and get reminded before they expire.']].map((s, i) => `<div class="card reveal" style="transition-delay:${i * 80}ms"><h3>${s[0]}</h3><p class="muted small" style="margin:0">${s[1]}</p></div>`).join('')}
      </div>

      <div class="section-title reveal"><div><div class="eyebrow">Made for people building something</div><h2>Every great business starts <em>somewhere.</em></h2></div></div>
      <div class="photo-strip reveal">
        <figure class="photo" style="margin:0">${img('https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=800&q=70', 'Warm independent cafe interior')}<div><small>HOSPITALITY</small><strong>Make room for what is next.</strong></div></figure>
        <figure class="photo" style="margin:0">${img('https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=800&q=70', 'Bright modern workspace')}<div><small>CREATIVE AND SERVICES</small><strong>Build a business that feels like you.</strong></div></figure>
        <figure class="photo" style="margin:0">${img('https://images.unsplash.com/photo-1604719312566-8912e9c8a213?auto=format&fit=crop&w=800&q=70', 'Thoughtfully arranged retail store')}<div><small>RETAIL AND COMMERCE</small><strong>Turn your idea into a place.</strong></div></figure>
      </div>

      <div class="section-title reveal"><div><div class="eyebrow">Accuracy first</div><h2>Honest about what we know</h2></div><a class="btn btn-ghost btn-sm" href="#/sources">How we verify</a></div>
      <div class="card reveal grid g3" style="align-items:center">
        <div class="stat"><span class="k">Permit records</span><span class="v">${D.permits.length}</span><span class="f">${counts.verified || 0} verified, ${counts.partial || 0} partly verified, ${counts.unverified || 0} flagged unverified</span></div>
        <div class="stat"><span class="k">Government agencies covered</span><span class="v">${new Set(D.permits.map(p => p.agencyId)).size}</span><span class="f">Every record lists its official sources</span></div>
        <p class="small muted" style="margin:0">Fees and processing times appear only when an official source states them. Where we could not confirm something, you will see <b>"Confirm current requirements with the issuing agency."</b></p>
      </div>
      ${PP.mode === 'real' ? `<p class="small muted mt">Want to look around first? <button class="linkbtn" data-act="demo-on" type="button">Load a clearly labeled demo workspace</button>. Your real data is never mixed with it.</p>` : ''}`;
    },
    after(root) {
      PP.animateIn(root);
      $('[data-act="demo-on"]', root) && $('[data-act="demo-on"]', root).addEventListener('click', () => { PP.setMode('demo'); PP.save(); PP.toast('Demo workspace loaded. It is sample data.'); location.hash = '#/dashboard'; PP.refreshShell(); });
    }
  };

  V.dashboard = {
    title: 'Dashboard',
    render() {
      const a = PP.answers(); const rm = PP.getRoadmap();
      if (!a) return `<div class="page-head view-enter"><div class="eyebrow">Command center</div><h1 id="h1" tabindex="-1">Your compliance <em>dashboard</em></h1><p>Your dashboard fills in once PermitPath knows about your business.</p></div>${PP.empty('No business profile yet', 'Answer a few questions in the Permit Finder to generate your roadmap and fill this dashboard.', '<a class="btn" href="#/wizard">Start the Permit Finder</a>')}`;
      const S = PP.S, now = L.today();
      const pr = L.progress(rm, S.applications, now);
      const items = rm.items.filter(i => !i.later && !i.info);
      const st = i => L.permitStatus(i.permitId, S.applications, now);
      const rems = L.buildReminders(S, byId, now).filter(r => !r.done);
      const soon = rems.filter(r => r.daysLeft >= 0 && r.daysLeft <= 60);
      const overdue = rems.filter(r => r.daysLeft < 0);
      const expired = S.applications.filter(x => !x.archived && L.effectiveStatus(x, now) === 'expired');
      const approved = S.applications.filter(x => !x.archived && L.effectiveStatus(x, now) === 'approved');
      const dh = L.docHealth(S.documents, now);
      const checklistIds = rm.documents; const have = checklistIds.filter(id => (S.docChecklist[id] || {}).have).length;
      // next steps: corrections first, then in the roadmap order by status
      const order = { correction: 0, rejected: 1, preparing: 2, ready: 3, not_started: 4 };
      const next = items.map(i => ({ i, s: st(i).status })).filter(x => x.s in order && (x.i.confidence !== 'check' || x.s !== 'not_started')).sort((x, y) => order[x.s] - order[y.s] || 0).slice(0, 4);
      const stageRows = rm.stages.filter(s => s.id !== 9).map(s => { const its = s.items.filter(i => !i.info); const done = its.filter(i => st(i).status === 'approved').length; const act = its.some(i => L.IN_FLIGHT.includes(st(i).status)); return { s, n: its.length, done, act }; }).filter(r => r.n);
      const firstOpen = stageRows.findIndex(r => r.done < r.n);
      const where = PP.lguName() || a.city || 'your location';
      const greetHour = new Date().getHours(); const greet = greetHour < 12 ? 'Good morning' : greetHour < 18 ? 'Good afternoon' : 'Good evening';
      return `
      <div class="page-head view-enter"><div class="eyebrow">Your command center</div><h1 id="h1" tabindex="-1">${greet}. Here is where <em>you stand.</em></h1><p>Status here comes from the records you keep in PermitPath. Nothing is marked complete until you confirm it.</p></div>
      <div class="grid g-main stagger">
        <section class="card" style="--i:0;background:linear-gradient(120deg,var(--forest),var(--forest-2));color:var(--on-forest);border:0">
          <div class="row between" style="align-items:flex-start"><div><div class="eyebrow" style="color:var(--gold-2)">Business profile${PP.mode === 'demo' ? ' · demo' : ''}</div><h3 style="font-size:26px;margin:8px 0 4px;color:#fff">${esc(PP.roadmap.summarize ? PP.roadmap.summarize(a) : '')}</h3><p style="color:rgba(244,239,226,.8);margin:0">${esc(a.activity || 'No description added')} · ${esc(where)}</p></div><a class="btn btn-gold btn-sm" href="#/wizard">Edit profile</a></div>
          <div class="row" style="margin-top:18px;gap:8px">${[{ physical: 'Physical premises', home: 'Home-based', online: 'Online-only', mobile: 'Mobile' }[a.mode], a.employs === 'yes' ? 'Has employees' : a.employs === 'later' ? 'Will hire later' : 'Owner-operated', a.sellsFood === 'yes' ? 'Food and beverage' : ''].filter(Boolean).map(t => `<span class="badge" style="color:#f4efe2;border-color:rgba(255,255,255,.3);background:rgba(255,255,255,.08)">${esc(t)}</span>`).join('')}</div>
        </section>
        <section class="card" style="--i:1"><div class="row" style="gap:22px;flex-wrap:nowrap">${PP.ring(pr.percent)}<div><div class="eyebrow plain">Compliance journey</div><h3 style="font-size:22px;margin:4px 0">${pr.approved} of ${pr.total} approved</h3><p class="small muted" style="margin:0">Counts only items you have confirmed as approved. Items marked "May apply" or "Confirm" count too, so some may turn out not to apply to you.</p></div></div></section>
      </div>

      <div class="grid g4 mt stagger">
        ${[['Needs your attention', overdue.length + expired.length + dh.expired.length, `${overdue.length} overdue, ${expired.length} expired permits`, overdue.length + expired.length ? 'var(--c-rejected)' : ''], ['In progress', Object.entries(pr.byStatus).filter(([k]) => L.IN_FLIGHT.includes(k)).reduce((x, [, v]) => x + v, 0), 'Applications moving through the process', ''], ['Approved', approved.length, 'Permits and registrations you have recorded', 'var(--c-approved)'], ['Renewals soon', soon.length, 'Dated items in the next 60 days', '']].map((s, i) => `<article class="card lift stat" style="--i:${i + 2}"><span class="k">${s[0]}</span><span class="v" ${s[3] ? `style="color:${s[3]}"` : ''}>${String(s[1]).padStart(2, '0')}</span><span class="f">${s[2]}</span></article>`).join('')}
      </div>

      <div class="grid g-main mt">
        <section class="card reveal"><div class="card-h"><div><div class="eyebrow plain">Visual timeline</div><h3>Your compliance trail</h3></div><a class="btn btn-ghost btn-sm" href="#/roadmap">Open roadmap</a></div>
          <ol class="trail">${stageRows.map((r, idx) => { const done = r.done === r.n; const cur = idx === firstOpen; return `<li><span class="node ${done ? 'done' : ''}" style="${cur && !done ? '--c:var(--gold)' : ''}" aria-hidden="true">${done ? ic('check') : idx + 1}</span><h4>${esc(r.s.name)} ${done ? PP.badge('Complete', 's-approved') : cur ? PP.badge('Up next', 't-possible') : ''}</h4><div class="sub">${r.done} of ${r.n} approved${r.act ? ' · in progress' : ''}</div></li>`; }).join('')}</ol></section>
        <div class="stack">
          <section class="card reveal"><div class="card-h"><div><div class="eyebrow plain">Recommended</div><h3>Next steps</h3></div></div>
            ${next.length ? next.map((x, i) => `<a class="next" href="#/permit/${x.i.permitId}"><span class="n">${i + 1}</span><span style="flex:1"><strong>${esc(byId[x.i.permitId].name)}</strong><br><span class="small muted">${x.s === 'correction' ? 'Fix the deficiencies recorded on this application' : x.s === 'not_started' ? 'Read the guide and start preparing' : 'Continue where you left off'}</span></span>${PP.statusBadge(x.s)}</a>`).join('') : `<p class="muted">${pr.approved === pr.total && pr.total ? 'Everything on your roadmap is approved. Keep an eye on renewals.' : 'Nothing urgent. Open the roadmap to choose what to start.'}</p>`}</section>
          <section class="card reveal"><div class="card-h"><div><div class="eyebrow plain">By status</div><h3>Application overview</h3></div></div>
            <div class="bars">${L.STATUSES.map(([k, lab]) => { const v = pr.byStatus[k] || 0; return `<div class="bar-row s-${k}"><span>${lab}</span><div class="bar"><i data-w="${pr.total ? Math.round(v / pr.total * 100) : 0}"></i></div><b>${v}</b></div>`; }).join('')}</div></section>
        </div>
      </div>

      <div class="grid g3 mt">
        <section class="card reveal"><div class="card-h"><h3>Upcoming dates</h3><a class="linkbtn small" href="#/reminders">All</a></div>
          ${[...overdue, ...soon].slice(0, 5).map(r => `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><span><strong class="small">${esc(r.title)}</strong><br><span class="small muted">${esc(PP.fmtDate(r.date))}</span></span>${r.daysLeft < 0 ? PP.badge('Overdue', 's-rejected') : PP.badge(r.daysLeft === 0 ? 'Today' : r.daysLeft + ' days', 's-preparing')}</div>`).join('') || '<p class="muted small">No dated items in the next 60 days. Add expiry dates to approved permits to get reminders.</p>'}</section>
        <section class="card reveal"><div class="card-h"><h3>Expired permits</h3></div>
          ${expired.length ? expired.map(x => `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><strong class="small">${esc(x.name)}</strong><br><span class="small muted">Expired ${esc(PP.fmtDate(x.expiryDate))}. Check the renewal steps.</span></div>`).join('') : '<p class="muted small">None recorded. Expiry is only known if you enter it on an approved application.</p>'}</section>
        <section class="card reveal"><div class="card-h"><h3>Documents</h3><a class="linkbtn small" href="#/documents">Vault</a></div>
          <p class="small" style="margin:0 0 8px"><b>${have}</b> of <b>${checklistIds.length}</b> documents on your roadmap checklist gathered.</p>${PP.bar(checklistIds.length ? Math.round(have / checklistIds.length * 100) : 0)}
          <p class="small muted mt" style="margin-bottom:0">${dh.expired.length ? `${dh.expired.length} expired file${dh.expired.length > 1 ? 's' : ''}. ` : ''}${dh.soon.length ? `${dh.soon.length} expiring within 30 days.` : (!dh.expired.length ? 'No vault documents expiring soon.' : '')}</p></section>
      </div>

      <div class="grid g2 mt">
        <section class="card reveal"><div class="card-h"><h3>Recent activity</h3></div>
          ${S.activity.length ? `<ul class="activity">${S.activity.slice(0, 6).map(x => `<li><span class="ic">${ic('check')}</span><span>${esc(x.text)}<br><span class="small muted">${esc(new Date(x.ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }))}</span></span></li>`).join('')}</ul>` : '<p class="muted">Your activity appears here as you update applications, documents and reminders.</p>'}</section>
        <section class="card reveal"><div class="card-h"><h3>Official announcements</h3></div>
          <p class="small muted">PermitPath is not connected to a live government news feed, so it will not show announcements it cannot verify. Check the official pages directly:</p>
          <ul class="plain-list small">${['bir', 'sec', 'dti', 'bfp', 'dole'].map(id => { const g = PP.agencyById[id]; return `<li>${PP.link(g.url, g.abbr + ': ' + g.name)}</li>`; }).join('')}<li>${PP.link('https://business.gov.ph/', 'Philippine Business Hub')}</li></ul></section>
      </div>
      <p class="small muted mt">${esc(rm.disclaimer)}</p>`;
    },
    after(root) { PP.animateIn(root); }
  };
})();
