// Before/after phone screenshots of Colleges > For you (26 Dec 2026). Usage: node foryou.mjs <base-url> <out-dir>
// Saves no-score and with-score screens, and checks that a touch swipe moves the first row sideways.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const profiles = {
  noscore: { name: 'Test', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: {}, branches: ['Computer Science'] },
  score: { name: 'Test', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { percentile: 92 } }, branches: ['Computer Science'] },
};
const notes = {};
for (const [id, profile] of Object.entries(profiles)) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-IN' });
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort(); });
  await ctx.addInitScript((p) => {
    if (!localStorage.getItem('college-counsellor:v1')) localStorage.setItem('college-counsellor:v1', JSON.stringify({ profile: p }));
    localStorage.setItem('college-counsellor:ui:v1', JSON.stringify({ collegesTab: 'foryou' }));
  }, profile);
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const tab = page.getByRole('button', { name: /^Colleges$/ }).last();
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${id}.png` });
  const row = page.locator('.card-row').first();
  const has = await row.count();
  let before = null, after = null;
  if (has) {
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    before = await row.evaluate((el) => el.scrollLeft);
    // a real touch swipe, right to left
    const cdp = await ctx.newCDPSession(page);
    const y = box.y + box.height / 2, x0 = box.x + box.width * 0.85, x1 = box.x + box.width * 0.15;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 10, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
    after = await row.evaluate((el) => el.scrollLeft);
    await page.screenshot({ path: `${out}/${id}-swiped.png` });
  }
  notes[id] = { rows: await page.locator('.card-row').count(), stacked: await page.locator('.cluster .row-card:not(.row-compact)').count(), swipe: { before, after } };
  await ctx.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify(notes, null, 1));
console.log(JSON.stringify(notes));
await browser.close();
