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
for (const key of ['kabir', 'tara', 'neel', 'zoya', 'ishan']) {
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
  await shot('1-colleges'); await shot('1-colleges-full', true);
  if (key === 'neel' ? row.cards.length : !row.cards.length) bad(`${key}: ${row.cards.length} cards in the row`);
  // How long the page takes to work it out, slowed six times to stand in for a cheap phone.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const nav = page.locator('.tabbar button');
  for (const [name, tab] of [['homeMs', 'Home'], ['collegesMs', 'Colleges']]) {
    const t = Date.now(); await nav.filter({ hasText: tab }).click(); await page.waitForTimeout(0); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))); row[name] = Date.now() - t;
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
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
  }
  if (key === 'kabir') { // the ask is answered in place
    await page.selectOption('#pv', 'kabir'); await page.locator('.pv-seg button').nth(1).click(); await page.waitForTimeout(400);
    if (await page.locator('.lean-ask').count()) { await page.locator('.lean-ask .btn-primary').click(); await page.waitForTimeout(400); row.toast = await text('.toast'); await shot('6-ask-added'); if (!(await page.locator('.seg').count())) bad('The ask left the page'); }
  }
  await page.locator('.pv-seg button').first().click(); await page.waitForTimeout(400);
  if (await page.locator('.lean-row, .lean-ask').count()) bad(`${key}: something shows with the learning off`);
  row.today = await text('.bucket-title h2'); await shot('0-today');
  await ctx.close();
}
if (JSON.stringify(log.kabir.cards) === JSON.stringify(log.tara.cards)) bad('Kabir and Tara see the same');
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify(log, null, 1)); console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
if (errors.length) process.exitCode = 1;
