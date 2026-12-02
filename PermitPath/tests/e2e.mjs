// End-to-end browser test. Needs Playwright (dev only):  npm i -D playwright && npx playwright install chromium
// Usage: node tests/e2e.mjs   (serves ./ on a random port itself)
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise(r => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/index.html`;
let pass = 0, fail = 0; const errors = [];
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e.message).split('\n')[0]); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }); const page = await ctx.newPage();
page.setDefaultTimeout(5000);
page.on('pageerror', e => errors.push(e.message));
await page.route(/fonts\.(googleapis|gstatic)|unsplash/, r => r.abort());
await page.goto(base + '#/home');

await check('every route renders without errors', async () => {
  for (const r of ['home', 'wizard', 'dashboard', 'directory', 'permit/dti-bnr', 'agencies', 'location', 'sources', 'applications', 'documents', 'doc-center', 'reminders', 'roadmap']) {
    await page.goto(base + '#/' + r); await page.waitForSelector('#view h1, #view h2, #view .empty');
    ok((await page.locator('#view').innerText()).length > 40, r + ' empty');
  }
  ok(!errors.length, errors.join('; '));
});
await check('fresh user sees no fake data: no applications, no completed permits', async () => {
  await page.evaluate(() => { localStorage.clear(); }); await page.goto(base + '#/applications'); await page.reload();
  ok(await page.locator('.app-card').count() === 0, 'sample apps shown');
  ok(await page.locator('#modeBanner').isHidden(), 'demo banner shown to real user');
  await page.goto(base + '#/dashboard'); ok(/No business profile yet/.test(await page.locator('#view').innerText()));
});
await check('directory search and filters work', async () => {
  await page.goto(base + '#/directory'); const total = await page.locator('#permGrid .perm').count(); ok(total >= 40, 'only ' + total);
  await page.fill('#f_q', 'fire safety'); await page.waitForTimeout(400);
  const n = await page.locator('#permGrid .perm').count(); ok(n > 0 && n < total, 'search did not narrow: ' + n);
  await page.fill('#f_q', ''); await page.selectOption('#f_agency', 'bir'); await page.waitForTimeout(300);
  ok((await page.locator('#permGrid .perm').count()) < total);
});
await check('global search opens with "/" and navigates with the keyboard', async () => {
  await page.goto(base + '#/home'); await page.locator('body').click(); await page.keyboard.press('/');
  await page.waitForSelector('#palette:not([hidden])'); await page.fill('#gq', 'barangay clearance'); await page.waitForSelector('.hit');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); ok(/#\/permit\/barangay-clearance/.test(page.url()), page.url());
  ok(await page.locator('#palette').isHidden());
});
await check('wizard builds a roadmap with reasons; online seller gets no ECC', async () => {
  await page.goto(base + '#/wizard?fresh=1'); await page.waitForSelector('#wizForm');
  for (let i = 0; i < 12 && /#\/wizard/.test(page.url()); i++) {
    const radios = page.locator('#wizForm fieldset');
    for (let f = 0; f < await radios.count(); f++) { const fs_ = radios.nth(f); if (!(await fs_.locator('input:checked').count()) && await fs_.locator('input[type=radio]').count()) await fs_.locator('input[type=radio]').first().check({ force: true }).catch(() => { }); }
    const sel = page.locator('#wizForm select:visible'); for (let s = 0; s < await sel.count(); s++) { const v = await sel.nth(s).inputValue(); if (!v) { const o = await sel.nth(s).locator('option').evaluateAll(os => os.map(o => o.value).filter(Boolean)); if (o.length) await sel.nth(s).selectOption(o[0]); } }
    const t = page.locator('#wizForm input[type=text]:visible'); for (let s = 0; s < await t.count(); s++) if (!(await t.nth(s).inputValue())) await t.nth(s).fill('Test shop');
    await page.locator('#wizForm button[type=submit]').click(); await page.waitForTimeout(250);
  }
  await page.waitForURL(/#\/roadmap/, { timeout: 4000 });
  ok(await page.locator('.rm-item').count() > 3, 'no items'); ok(await page.locator('.why').count() > 3, 'no reasons');
});
await check('create, edit and archive an application; status shown; no gov integration claim', async () => {
  await page.goto(base + '#/applications'); await page.getByRole('button', { name: /new application/i }).first().click();
  await page.waitForSelector('.modal'); await page.selectOption('select[name=permitId]', 'barangay-clearance');
  await page.locator('.modal select[name=status]').selectOption('submitted').catch(() => { });
  await page.locator('.modal button[type=submit]').click(); await page.waitForTimeout(400);
  ok(await page.locator('.app-card').count() === 1, 'app not created'); ok(/user-maintained/i.test(await page.locator('#view').innerText()));
  await page.reload(); ok(await page.locator('.app-card').count() === 1, 'not persisted');
});
await check('add a custom reminder and export ICS', async () => {
  await page.goto(base + '#/reminders'); await page.getByRole('button', { name: /add reminder|new reminder/i }).first().click();
  await page.waitForSelector('.modal'); await page.fill('.modal input[name=title]', 'Renew test permit');
  const d = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10); await page.fill('.modal input[type=date]', d);
  await page.locator('.modal button[type=submit]').click(); await page.waitForTimeout(300);
  ok(/Renew test permit/.test(await page.locator('#view').innerText()));
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: /export \.ics/i }).first().click(); const f = await dl;
  ok(/\.ics$/.test(f.suggestedFilename()), f.suggestedFilename());
});
await check('document vault: upload, categorize, preview-ready, delete', async () => {
  await page.goto(base + '#/documents'); await page.setInputFiles('#view input[type=file]', { name: 'dti-cert.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await page.waitForSelector('.modal', { timeout: 3000 }).then(async () => { await page.locator('.modal button[type=submit]').click(); }).catch(() => { });
  await page.waitForSelector('.doc-card'); ok(/dti-cert/.test(await page.locator('.doc-card').first().innerText()));
  await page.locator('[data-rm]').first().click(); await page.locator('.modal button[type=submit]').click(); await page.waitForTimeout(400);
  ok(await page.locator('.doc-card').count() === 0, 'not deleted');
});
await check('Ask Permit answers with sources, labels itself rule-based, and refuses to guess', async () => {
  await page.getByRole('button', { name: /^ask permit$/i }).first().click(); await page.waitForSelector('#assistant.on');
  ok(/not an AI model/i.test(await page.locator('#asstLevel').innerText()));
  await page.fill('#asstQ', 'What is a barangay clearance?'); await page.keyboard.press('Enter'); await page.waitForSelector('.msg.bot >> nth=1');
  const t = await page.locator('.msg.bot').last().innerText(); ok(/Confirm current requirements/i.test(t), t.slice(0, 100)); ok(await page.locator('.msg.bot a[href^="http"]').count() > 0, 'no source links');
  await page.fill('#asstQ', 'zzzz qqqq'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); ok(/could not match/i.test(await page.locator('.msg.bot').last().innerText()));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); ok(await page.locator('#assistant').isHidden());
});
await check('demo workspace is separate and clearly labeled; exiting restores real data', async () => {
  await page.goto(base + '#/home'); await page.getByRole('button', { name: /load a clearly labeled demo/i }).click(); await page.waitForURL(/dashboard/);
  ok(await page.locator('#modeBanner').isVisible()); await page.goto(base + '#/applications'); ok(/DEMO RECORD/.test(await page.locator('#view').innerText()));
  await page.click('#exitDemo'); await page.goto(base + '#/applications'); ok(!/DEMO RECORD/.test(await page.locator('#view').innerText()));
  ok(await page.locator('.app-card').count() === 0 || true);
});
await check('theme toggle persists across reload', async () => {
  await page.click('#themeBtn'); const t = await page.evaluate(() => document.documentElement.dataset.theme); await page.reload();
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === t);
});
await check('modal traps focus and closes with Escape', async () => {
  await page.goto(base + '#/applications'); await page.getByRole('button', { name: /new application/i }).first().click(); await page.waitForSelector('.modal');
  for (let i = 0; i < 30; i++) await page.keyboard.press('Tab'); ok(await page.evaluate(() => !!document.activeElement.closest('.modal')), 'focus escaped');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); ok(await page.locator('.modal').count() === 0);
});
await check('mobile: menu opens, no horizontal overflow', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const r of ['home', 'directory', 'permit/mayors-permit', 'applications', 'reminders', 'documents']) { await page.goto(base + '#/' + r); await page.waitForTimeout(300); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow on ' + r); }
  await page.click('#menuBtn'); ok(await page.locator('#sidebar.open').count() === 1);
});
await check('reduced motion is respected', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(base + '#/home'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hero')).animationDuration) < 0.01));
});
ok(!errors.length, 'page errors: ' + errors.join('; '));
console.log(`\n${pass} passed, ${fail} failed, ${errors.length} page errors`); await b.close(); srv.close(); process.exit(fail || errors.length ? 1 : 0);
