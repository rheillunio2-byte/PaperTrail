// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const D = JSON.parse(fs.readFileSync(new URL('../data/permits.json', import.meta.url)));
const L = require('../js/logic.js'), S = require('../js/search.js'), R = require('../js/roadmap.js'), A = require('../js/assistant.js'), ICS = require('../js/ics.js');
const ids = new Set(D.permits.map(p => p.id));
const base = { lgu: 'cdo', city: 'Cagayan de Oro City', province: 'Misamis Oriental', region: 'Region X (Northern Mindanao)', structure: 'sole', industry: 'services', activity: 'x', mode: 'online', premises: 'none', construction: 'none', sellsFood: 'no', products: ['none'], env: ['none'], employs: 'no', incentives: [] };
const roadmapIds = a => R.generate(a, D).items.map(i => i.permitId);

test('data: every permit has sources, a confirm note and valid related ids', () => {
  for (const p of D.permits) {
    assert.ok(p.sources && p.sources.length, `${p.id} has no sources`);
    assert.ok(p.confirmNote, `${p.id} has no confirmNote`);
    assert.ok(['verified', 'partial', 'unverified'].includes(p.verification), p.id);
    for (const r of p.related || []) assert.ok(ids.has(r), `${p.id} -> ${r}`);
    for (const s of p.sources) assert.match(s.url || 'https://', /^https:\/\//, `${p.id} source url`);
  }
});
test('data: fees are only present with sources and never look invented for unverified records', () => {
  for (const p of D.permits) if (p.fees) assert.ok(p.verification !== 'unverified', `${p.id} has fees but is unverified`);
});
test('data: required permit directory entries exist', () => {
  for (const id of ['dti-bnr', 'sec-registration', 'cda-registration', 'barangay-clearance', 'mayors-permit', 'zoning-clearance', 'occupancy-permit', 'building-permit', 'signage-permit', 'business-retirement', 'bir-registration', 'bir-books-of-accounts', 'bir-invoicing', 'bfp-fsic', 'bfp-fsec', 'sanitary-permit', 'health-certificate', 'food-safety-sanitation', 'ecc', 'cnc', 'wastewater-discharge-permit', 'poa-permit', 'hazwaste-generator', 'pco-accreditation', 'sss-employer', 'philhealth-employer', 'pagibig-employer', 'dole-establishment', 'osh-compliance', 'bmbe-registration', 'boi-registration', 'peza-registration', 'fda-lto'])
    assert.ok(ids.has(id), `missing ${id}`);
});
test('roadmap: online-only service seller is not told it needs ECC, wastewater, FDA or building permits', () => {
  const r = roadmapIds(base);
  for (const bad of ['ecc', 'wastewater-discharge-permit', 'poa-permit', 'hazwaste-generator', 'fda-lto', 'building-permit', 'sss-employer'])
    assert.ok(!r.includes(bad), `${bad} should not appear`);
});
test('roadmap: employer registrations appear only when the business employs workers', () => {
  assert.ok(!roadmapIds(base).includes('sss-employer'));
  assert.ok(roadmapIds({ ...base, employs: 'yes' }).includes('sss-employer'));
});
test('roadmap: food business with a physical store gets sanitary and fire items', () => {
  const r = roadmapIds({ ...base, industry: 'food', mode: 'physical', premises: 'leased', sellsFood: 'yes' });
  assert.ok(r.includes('sanitary-permit')); assert.ok(r.includes('bfp-fsic')); assert.ok(r.includes('mayors-permit'));
});
test('roadmap: structure picks the right registering agency', () => {
  assert.ok(roadmapIds({ ...base, structure: 'sole' }).includes('dti-bnr'));
  assert.ok(roadmapIds({ ...base, structure: 'corp' }).includes('sec-registration'));
  assert.ok(roadmapIds({ ...base, structure: 'coop' }).includes('cda-registration'));
});
test('roadmap: every item explains why it appears', () => {
  const rm = R.generate({ ...base, employs: 'yes', industry: 'food', sellsFood: 'yes', mode: 'physical', premises: 'leased' }, D);
  for (const i of rm.items) assert.ok(i.reasons && i.reasons.length, i.permitId);
});
test('logic: nothing is auto-completed; approved status is only what the user recorded', () => {
  const rm = R.generate(base, D);
  const pr = L.progress(rm, [], L.today());
  assert.equal(pr.approved, 0); assert.equal(pr.percent, 0);
});
test('logic: expired approved permits are reported as expired', () => {
  assert.equal(L.effectiveStatus({ status: 'approved', expiryDate: '2000-01-01' }, '2026-12-02'), 'expired');
  assert.equal(L.effectiveStatus({ status: 'approved', expiryDate: '2099-01-01' }, '2026-12-02'), 'approved');
});
test('logic: reminders flag overdue vs upcoming', () => {
  const st = { reminders: [{ id: 1, title: 'a', date: '2026-12-01' }, { id: 2, title: 'b', date: '2026-12-20' }], applications: [], documents: [], settings: {} };
  const out = L.buildReminders(st, {}, '2026-12-02');
  assert.equal(out.find(r => r.id === 1).state, 'overdue'); assert.equal(out.find(r => r.id === 2).state, 'soon');
});
test('logic: esc neutralises HTML', () => assert.equal(L.esc('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;'));
test('search: finds permits by name, abbreviation and synonym', () => {
  const idx = S.buildIndex(D);
  assert.equal(S.search(idx, 'barangay clearance')[0].entry.id, 'barangay-clearance');
  assert.ok(S.search(idx, 'FSIC').some(h => h.entry.id === 'bfp-fsic'));
  assert.ok(S.search(idx, "mayor's permit").some(h => h.entry.id === 'mayors-permit'));
  assert.equal(S.search(idx, 'zzzzqqq').length, 0);
});
test('search: filters combine', () => {
  const r = S.filterPermits(D.permits, { agency: 'bir' }); assert.ok(r.length && r.every(p => p.agencyId === 'bir'));
  const l = S.filterPermits(D.permits, { scope: 'local' }); assert.ok(l.every(p => p.scope === 'local'));
});
test('assistant: answers cite sources, say what it is, and decline to guess', () => {
  const a = A.answer('What is a barangay clearance?', D, { lgu: 'cdo' });
  assert.ok(a.sources.length || a.permitIds.length); assert.match(a.level, /not an AI/i); assert.match(a.confirm, /Confirm current requirements/);
  const u = A.answer('qwertyuiop asdf', D, {}); assert.match(u.title, /could not match/i);
  const f = A.answer('How much does a mayor\'s permit cost?', D, { lgu: 'cdo' });
  assert.ok(!f.blocks.some(b => b.text && /₱\s?\d/.test(b.text)) || D.permits.find(p => p.id === 'mayors-permit').fees);
});
test('assistant: CDO guidance is labeled local and not applied to other LGUs', () => {
  const a = A.answer('How do I renew my business permit in Cagayan de Oro?', D, { lgu: 'cdo' });
  assert.equal(a.scope, 'local'); assert.ok(a.blocks.some(b => /only/i.test(b.text || '')));
});
test('ics: builds a valid calendar with escaped text', () => {
  const s = ICS.build([{ uid: 'a1', title: 'Renew; permit, now', date: '2026-12-20', lead: [7, 1] }]);
  assert.match(s, /^BEGIN:VCALENDAR/); assert.match(s, /END:VCALENDAR\r\n$/); assert.ok(s.includes('SUMMARY:Renew\\; permit\\, now')); assert.equal((s.match(/BEGIN:VALARM/g) || []).length, 2);
  for (const line of s.split('\r\n')) assert.ok(line.length <= 75, 'line too long');
});
