// Opens the preview as each made-up student at a phone size, with and without the learning, and checks what must hold:
// the new student sees today's app, leanings differ between students with the same answers, "That's not me" takes a
// leaning off, Back returns to the list, nothing is wider than the phone, and no page error.
// node scripts/preview-affinity/walk.mjs <page.html> <out dir>
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const [file, out] = process.argv.slice(2);
const browser = await chromium.launch(), errors = [], log = {};
const bad = (m) => errors.push(m);
// How long Colleges takes to open, today and with the learning, slowed four times to stand in for a cheap phone.
for (const key of ['tara', 'zoya']) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await page.goto(`file://${path.resolve(file)}#${key}`); await page.waitForSelector('main.screen', { timeout: 60000 });
  const cdp = await page.context().newCDPSession(page);
  for (const [name, i] of [['today', 0], ['learning', 1]]) {
    await page.locator('.pv-seg button').nth(i).click(); await page.waitForTimeout(300);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const ms = [];
    for (let k = 0; k < 3; k++) ms.push(await page.evaluate(async () => {
      const tab = (t) => [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes(t)), drawn = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      tab('Home').click(); await drawn(); const t = performance.now(); tab('Colleges').click(); await drawn(); return Math.round(performance.now() - t);
    }));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    log[`ms ${key} ${name}`] = ms;
  }
  await page.context().close();
}
await Promise.all(['kabir', 'tara', 'meera', 'riya', 'ishan', 'dev', 'neel', 'zoya'].map(async (key) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`${key}: ${e}`));
  const shot = async (name, full = false) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `${key}-${name}.png`), fullPage: full });
    const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
    if (wide > 0) bad(`${key} ${name}: ${wide}px wider than the phone`);
  };
  const text = async (sel) => (await page.locator(sel).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  const cards = async () => (await page.locator('.lean-card').evaluateAll((l) => l.map((x) => `${x.querySelector('.lean-why').textContent} > ${x.querySelector('.college-top strong, .mc-name').textContent} ${x.querySelector('.chance')?.textContent ?? ''}`)));
  await page.goto(`file://${path.resolve(file)}#${key}`);
  await page.waitForSelector('main.screen', { timeout: 60000 });
  await page.evaluate(() => document.fonts?.ready);
  const row = log[key] = { sub: await text('.lean-row .bucket-title small'), cards: await cards(), ask: await text('.lean-ask .es-later-text'), groups: await text('.bucket-title h2') };
  const twice = await page.evaluate(() => { const n = (q) => [...document.querySelectorAll(q)].map((x) => x.textContent); const a = new Set(n('.lean-row .mc-name')); return n('.bucket:not(.lean-row) .mc-name').filter((x) => a.has(x)); });
  if (twice.length) bad(`${key}: shown twice: ${twice}`);
  await shot('1-colleges'); await shot('1-colleges-full', true);
  const over = await page.locator('.lean-row .row-slide').evaluateAll((l) => l.filter((x) => x.firstElementChild.scrollWidth > x.clientWidth + 1 || x.firstElementChild.getBoundingClientRect().width > x.getBoundingClientRect().width + 1).length);
  if (over) bad(`${key}: ${over} cards wider than their place`);
  if (key === 'neel' ? row.cards.length : !row.cards.length) bad(`${key}: ${row.cards.length} cards in the row`);
  const nav = page.locator('.tabbar button');
  await nav.filter({ hasText: 'Home' }).click(); await shot('2-home', true);
  if (key !== 'neel') {
    await nav.filter({ hasText: 'Colleges' }).click();
    await page.locator('.lean-row').scrollIntoViewIfNeeded(); await shot('3-row');
    await page.locator('.lean-row .bucket-head .link').click(); await shot('4-noticed', true);
    row.noticed = await text('.lean-item');
    const before = await page.locator('.lean-item').count();
    await page.locator('.lean-item .btn').first().click(); await page.waitForTimeout(200);
    if (await page.locator('.lean-item').count() >= before) bad(`${key}: "That's not me" took nothing off`);
    await shot('5-taken-off', true);
    await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(500);
    if (!(await page.locator('.seg .on').filter({ hasText: 'For you' }).count())) bad(`${key}: Back does not land on the list`);
    row.after = await cards();
  } else {
    await nav.filter({ hasText: 'Home' }).click(); await page.locator('button[aria-label="My profile"]').click();
    await page.locator('.prow').filter({ hasText: 'noticed you like' }).click(); await shot('4-noticed', true);
    // The whole way through: say yes to the question, search, open colleges, tap their fees, and the lists change.
    await page.selectOption('#pv', 'neel'); await page.locator('.pv-seg button').nth(1).click(); await page.waitForTimeout(400);
    await page.locator('.lean-ask .btn-primary').click(); await page.waitForTimeout(400); row.yes = await text('.toast');
    await page.locator('.seg button').nth(1).click(); await page.locator('.search-box input').fill('Pune'); await page.waitForTimeout(1400);
    for (let i = 0; i < 3; i++) {
      await page.locator('.row-card').nth(i).click(); await page.waitForTimeout(500);
      if (!i) await shot('7-college');
      const more = page.locator('.ca-more').filter({ hasText: /^See (each part|the fees)/ });
      if (await more.count()) { await more.first().click(); await page.waitForTimeout(300); await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(300); }
      await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400);
      if (await page.locator('.search-box input').inputValue() !== 'Pune') bad('Back lost the search');
    }
    // Filters: government colleges, then lowest fees and an exam; each counts once however the others change.
    await page.locator('.search-box input').fill(''); await page.waitForTimeout(1100);
    await page.locator('.chips.scroll .chip').filter({ hasText: 'Government' }).click(); await page.waitForTimeout(1100);
    await page.locator('button[aria-label="Filters"]').click(); await page.waitForTimeout(400);
    await page.locator('.sheet .chip').filter({ hasText: /fee/i }).first().click(); await page.locator('.sheet .chip').filter({ hasText: 'BITSAT' }).click(); await page.waitForTimeout(1200);
    await page.locator('.sheet .btn-primary').click(); await page.waitForTimeout(400); await shot('7-filtered');
    row.kept = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('college-counsellor:signals:v1')); return { opens: s.opens.length, searches: s.searches.map((x) => `${x.f ? 'filter' : 'search'} ${x.t ?? x.c}`), taps: s.taps.map((x) => x.k) }; });
    if (JSON.stringify(row.kept.searches) !== JSON.stringify(['search state:Maharashtra', 'filter run:govt', 'filter fee:low']) || !row.kept.taps.includes('exam:BITSAT')) bad(`Filters kept wrongly: ${JSON.stringify(row.kept)}`);
    await page.locator('.seg button').first().click(); await shot('8-learned');
    row.learned = { sub: await text('.lean-row .bucket-title small'), cards: await cards() };
    if (!row.learned.cards.length) bad('Neel searched and opened colleges and nothing changed');
    await page.locator('.lean-row .bucket-head .link').click(); await shot('9-learned-why', true); row.learned.why = await text('.lean-item');
    await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(300);
  }
  if (key === 'kabir') { // the ask is answered in place
    await page.selectOption('#pv', 'kabir'); await page.locator('.pv-seg button').nth(1).click(); await page.waitForTimeout(400);
    if (await page.locator('.lean-ask').count()) { await page.locator('.lean-ask .btn-primary').click(); await page.waitForTimeout(400); row.toast = await text('.toast'); await shot('6-ask-added'); if (!(await page.locator('.seg').count())) bad('The ask left the page'); }
  }
  await page.locator('.pv-seg button').first().click(); await page.waitForTimeout(400);
  if (await page.locator('.lean-row, .lean-ask').count()) bad(`${key}: something shows with the learning off`);
  row.today = await text('.bucket-title h2'); await shot('0-today');
  await ctx.close();
}));
if (JSON.stringify(log.kabir.cards) === JSON.stringify(log.tara.cards)) bad('Kabir and Tara see the same');
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify(log, null, 1)); console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
if (errors.length) process.exitCode = 1;
