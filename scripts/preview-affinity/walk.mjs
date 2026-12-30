// Opens the preview as each made-up student at a phone size, with and without the learning, and checks what must hold:
// new students each get their own first list, leanings differ between students with the same answers, "That's not me" takes a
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
await Promise.all(['neel', 'asha', 'rohan', 'dev', 'kabir', 'tara', 'zoya'].map(async (key) => {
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
  const isNew = ['neel', 'asha', 'rohan'].includes(key), back = () => page.locator('button[aria-label="Back"]').click();
  if (row.cards.length < 3) bad(`${key}: ${row.cards.length} cards in the row`);
  if (isNew && !(await page.locator('.start-row').count())) bad(`${key}: no first list`);
  const nav = page.locator('.tabbar button');
  await nav.filter({ hasText: 'Home' }).click(); await shot('2-home', true);
  if (await page.locator('.lean-row').count() !== (key === 'zoya' ? 0 : 1)) bad(`${key}: ${await page.locator('.lean-row').count()} rows on Home`);
  await nav.filter({ hasText: 'Colleges' }).click(); await page.waitForTimeout(300);
  if (!isNew) {
    await page.locator('.lean-row .bucket-head .link').first().click(); await shot('4-preferences', true);
    row.noticed = await text('.lean-item'); row.likes = await text('.pref-chip.on');
    if (key !== 'dev') {
      const before = await page.locator('.lean-item').count();
      await page.locator('.lean-item .btn').first().click(); await page.waitForTimeout(200);
      if (await page.locator('.lean-item').count() >= before) bad(`${key}: "That's not me" took nothing off`);
    }
    await back(); await page.waitForTimeout(500);
    if (!(await page.locator('.seg .on').filter({ hasText: 'For you' }).count())) bad(`${key}: Back does not land on the list`);
  }
  if (key === 'neel') { // every place the app asks, each answered where it is asked
    const likes = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v?.profile) return v.profile.likes ?? []; } catch { /* not JSON */ } } return null; });
    await page.locator('.pref-card .pref-chip').filter({ hasText: 'Strong placements' }).click(); await page.waitForTimeout(400); await shot('5-picked');
    if (!(await page.locator('.lean-row:not(.start-row) .lean-card').count())) bad('Picking what matters changed nothing');
    await page.locator('.pref-card .btn-primary').click(); await page.waitForTimeout(300);
    if (await page.locator('.pref-card').count()) bad('The card stays after Done');
    await page.locator('.seg button').nth(1).click(); await page.locator('.search-box input').fill('Pune'); await page.waitForTimeout(1200); row.filter = await text('.pref-here'); await shot('6-explore');
    await page.locator('.pref-here .pref-chip').first().click(); await page.waitForTimeout(300); row.toast = await text('.toast');
    await page.locator('.row-card').nth(1).click(); await page.waitForTimeout(700); row.college = await text('.pref-here'); await page.locator('.pref-here').scrollIntoViewIfNeeded(); await shot('7-college');
    await page.locator('.pref-here .pref-chip:not(.on)').first().click(); await page.waitForTimeout(300);
    if (!(await page.locator('.cp-hero').count())) bad('Adding a preference left the college page');
    await back(); await page.waitForTimeout(400);
    if (await page.locator('.search-box input').inputValue() !== 'Pune') bad('Back lost the search');
    row.likes = await likes(); if (row.likes?.length !== 3) bad(`Preferences saved wrongly: ${JSON.stringify(row.likes)}`);
    await nav.filter({ hasText: 'Exams' }).click(); await page.locator('.search-box input').fill('VITEEE'); await page.waitForTimeout(300);
    await page.locator('.exam-row').first().click(); await page.waitForTimeout(400); row.exam = await text('.pref-here'); await shot('8-exam');
    await page.locator('.pref-here .btn-primary').click(); await page.waitForTimeout(400);
    if (await page.locator('.pref-here').count()) bad('Still asks about VITEEE after yes');
    await nav.filter({ hasText: 'Colleges' }).click().catch(() => {});
    // Nothing about pages, searches or taps is written anywhere by this feature.
    row.stored = await page.evaluate(() => localStorage.getItem('college-counsellor:signals:v1'));
    if (/opens|searches|taps/.test(row.stored ?? '')) bad('Something viewed was stored');
    await page.selectOption('#pv', 'neel'); await page.waitForTimeout(400);
  }
  if (key === 'kabir') { // the ask is answered in place
    await page.selectOption('#pv', 'kabir'); await page.locator('.pv-seg button').nth(1).click(); await page.waitForTimeout(400);
    if (await page.locator('.lean-ask').count()) { await page.locator('.lean-ask .btn-primary').click(); await page.waitForTimeout(400); row.toast = await text('.toast'); await shot('6-ask-added'); if (!(await page.locator('.seg').count())) bad('The ask left the page'); }
  }
  await page.locator('.pv-seg button').first().click(); await page.waitForTimeout(400);
  if (await page.locator('.lean-row, .lean-ask, .pref-card').count()) bad(`${key}: something shows with the learning off`);
  row.today = await text('.bucket-title h2'); await shot('0-today');
  await ctx.close();
}));
if (new Set(['neel', 'asha', 'rohan', 'dev', 'kabir', 'tara'].map((k) => JSON.stringify(log[k].cards))).size < 6) bad('Two students see the same');
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify(log, null, 1)); console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
if (errors.length) process.exitCode = 1;
