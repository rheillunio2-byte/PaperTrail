/* PermitPath tracker, reminder and calendar logic (pure). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.logic = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const STATUSES = [
    ['not_started', 'Not started'], ['preparing', 'Preparing documents'], ['ready', 'Ready to submit'], ['submitted', 'Submitted'],
    ['inspection', 'For inspection'], ['correction', 'For correction'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['expired', 'Expired']
  ];
  const STATUS_LABEL = Object.fromEntries(STATUSES);
  const IN_FLIGHT = ['preparing', 'ready', 'submitted', 'inspection', 'correction'];
  const iso = d => { const x = d instanceof Date ? d : new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const today = () => iso(new Date());
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(parse(s));

  /** Approved permits past their recorded expiry count as expired. Never auto-approves. */
  function effectiveStatus(app, now) {
    now = now || today();
    if (app.status === 'approved' && validDate(app.expiryDate) && app.expiryDate < now) return 'expired';
    return app.status;
  }
  /** Status of a permit in the roadmap = the best/latest non-archived application for it. */
  function permitStatus(permitId, apps, now) {
    const mine = apps.filter(a => a.permitId === permitId && !a.archived);
    if (!mine.length) return { status: 'not_started', app: null };
    const rank = { approved: 6, correction: 5, inspection: 5, submitted: 4, ready: 3, preparing: 2, rejected: 1, expired: 0, not_started: -1 };
    mine.sort((x, y) => (rank[effectiveStatus(y, now)] - rank[effectiveStatus(x, now)]) || String(y.updatedAt).localeCompare(String(x.updatedAt)));
    return { status: effectiveStatus(mine[0], now), app: mine[0] };
  }
  function progress(roadmap, apps, now) {
    const counted = roadmap.items.filter(i => !i.later && !i.info);
    const by = {};
    STATUSES.forEach(s => by[s[0]] = 0);
    let approved = 0;
    counted.forEach(i => { const s = permitStatus(i.permitId, apps, now).status; by[s]++; if (s === 'approved') approved++; });
    return { total: counted.length, approved, byStatus: by, percent: counted.length ? Math.round(approved / counted.length * 100) : 0 };
  }

  /** Builds the list of dated items shown in Renewals. `official` is only used for deadlines the user confirmed with an agency. */
  function buildReminders(state, permitsById, now) {
    now = now || today();
    const prep = Number((state.settings && state.settings.prepDays) || 30);
    const out = [];
    const push = r => { r.daysLeft = diffDays(r.date, now); r.state = r.done ? 'done' : r.daysLeft < 0 ? 'overdue' : r.daysLeft === 0 ? 'today' : r.daysLeft <= 60 ? 'soon' : 'later'; out.push(r); };
    for (const r of state.reminders || []) if (validDate(r.date)) push({ key: 'r:' + r.id, id: r.id, title: r.title, date: r.date, kind: r.kind === 'official' ? 'official' : 'custom', origin: 'user', detail: r.detail || '', lead: r.lead && r.lead.length ? r.lead : [7, 1], done: !!r.done, category: r.category || '' });
    for (const a of state.applications || []) {
      if (a.archived || a.status !== 'approved' || !validDate(a.expiryDate)) continue;
      const p = permitsById[a.permitId];
      const nm = a.name || (p && p.name) || 'Permit';
      push({ key: 'exp:' + a.id, id: a.id, title: `${nm} expires`, date: a.expiryDate, kind: 'permit-expiry', origin: 'derived', detail: 'Based on the expiry date you recorded on your approved application. Confirm the renewal window with the issuing office.', lead: [prep, 7], category: p ? p.category : '' });
      const pd = addDays(a.expiryDate, -prep);
      push({ key: 'prep:' + a.id, id: a.id, title: `Start renewal prep: ${nm}`, date: pd, kind: 'permit-prep', origin: 'derived', detail: `A ${prep}-day head start set by you in Settings. Not an official deadline.`, lead: [0], category: p ? p.category : '' });
    }
    for (const d of state.documents || []) if (validDate(d.expiry)) push({ key: 'doc:' + d.id, id: d.id, title: `${d.name} expires`, date: d.expiry, kind: 'doc-expiry', origin: 'derived', detail: 'Document expiry date you recorded in the vault.', lead: [30, 7], category: 'document' });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  /** Items that should trigger a browser notification today (lead day reached, not yet notified). */
  function dueNotifications(list, notified, now) {
    now = now || today(); const out = [];
    for (const r of list) {
      if (r.done) continue;
      for (const l of r.lead || []) { const nk = r.key + '@' + l + '@' + r.date; if (r.daysLeft === l && !(notified || {})[nk]) out.push({ nk, item: r, lead: l }); }
    }
    return out;
  }
  function suggestedReminders(roadmap, apps, permitsById) {
    // Suggest setting an expiry on approved permits whose record says they renew on a cycle.
    const out = [];
    for (const a of apps) {
      if (a.archived || a.status !== 'approved' || validDate(a.expiryDate)) continue;
      const p = permitsById[a.permitId]; const c = p && p.renewalCycle;
      out.push({ app: a, text: `Add an expiry date to ${a.name || (p && p.name)} so PermitPath can remind you.${c && c.note ? ' ' + c.note : ''}` });
    }
    return out;
  }
  function docHealth(docs, now) {
    now = now || today();
    const r = { expired: [], soon: [] };
    for (const d of docs) if (validDate(d.expiry)) { const n = diffDays(d.expiry, now); if (n < 0) r.expired.push(d); else if (n <= 30) r.soon.push(d); }
    return r;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return { STATUSES, STATUS_LABEL, IN_FLIGHT, iso, today, parse, diffDays, addDays, validDate, effectiveStatus, permitStatus, progress, buildReminders, dueNotifications, suggestedReminders, docHealth, esc };
});
