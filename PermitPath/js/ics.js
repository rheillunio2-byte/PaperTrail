/* iCalendar (.ics) export (pure). All-day events with optional alarms. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.ics = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const esc = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function fold(line) {
    const bytes = new TextEncoder().encode(line); if (bytes.length <= 75) return line;
    const out = []; let cur = '', n = 0;
    for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ch; n = b; } else { cur += ch; n += b; } }
    out.push(cur); return out.join('\r\n ');
  }
  const ymd = s => s.replace(/-/g, '');
  function nextDay(s) { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + 1)); return t.getUTCFullYear() + String(t.getUTCMonth() + 1).padStart(2, '0') + String(t.getUTCDate()).padStart(2, '0'); }
  /** events: [{uid,title,date:'YYYY-MM-DD',description,lead:[days]}] */
  function build(events, now) {
    const stamp = (now || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PermitPath//Compliance Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:PermitPath reminders'];
    for (const e of events) {
      L.push('BEGIN:VEVENT', 'UID:' + String(e.uid).replace(/[^A-Za-z0-9@.-]/g, '-') + '@permitpath', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd(e.date), 'DTEND;VALUE=DATE:' + nextDay(e.date), 'SUMMARY:' + esc(e.title), 'DESCRIPTION:' + esc((e.description || '') + (e.description ? '\n' : '') + 'Created in PermitPath. Confirm dates with the issuing agency.'), 'TRANSP:TRANSPARENT');
      for (const d of e.lead || []) { if (d < 0) continue; L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title), 'TRIGGER:-P' + d + 'D', 'END:VALARM'); }
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  return { build, esc, fold };
});
