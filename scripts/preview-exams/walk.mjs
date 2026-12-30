// Opens the preview as each made-up student at a phone size and checks what must hold: the score shows with its five parts,
// the seat switch changes it, "App today" shows none of it, Back returns to the list, nothing is wider than the phone, and
// no page error. node scripts/preview-exams/walk.mjs <page.html> <out dir>
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const [file, out] = process.argv.slice(2);
const browser = await chromium.launch(), errors = [], log = {};
const bad = (m) => errors.push(m);
await Promise.all([['neel', 390], ['asha', 390], ['ishaan', 390], ['meera', 390], ['arjun', 390], ['tara', 390], ['neel', 320]].map(async ([key, width]) => {
  const id = width === 390 ? key : `${key}-${width}`;
  const page = await (await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' })).newPage();
  page.setDefaultTimeout(8000);
  try {
    page.on('pageerror', (e) => bad(`${id}: ${e}`));
    const shot = async (name, full = false) => {
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(out, `${id}-${name}.png`), fullPage: full });
      const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
      if (wide > 0) bad(`${id} ${name}: ${wide}px wider than the phone`);
    };
    const text = async (sel) => (await page.locator(sel).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await page.goto(`file://${path.resolve(file)}#${key}`);
    await page.waitForSelector('.xd', { timeout: 60000 });
    await page.evaluate(() => document.fonts?.ready);
    const row = log[id] = { top: await text('.xd-top'), parts: await text('.xd-parts li'), courses: await text('.xd-course'), near: await text('.xd-near'), note: await text('.xd-note') };
    if (row.parts.length !== 5) bad(`${id}: ${row.parts.length} parts`);
    await shot('1-exam', true);
    await page.locator('.xd').scrollIntoViewIfNeeded(); await shot('2-card');
    const seg = page.locator('.xd-seg button');
    if (await seg.count()) {
      const before = await text('.xd-score'); await seg.nth(1).click(); await page.waitForTimeout(300); row.typical = await text('.xd-score');
      if (before[0] === row.typical[0]) bad(`${id}: an ordinary seat scores the same`);
      await shot('3-ordinary');
    }
    const near = page.locator('.xd-near .chip');
    if (await near.count()) { await near.first().click(); await page.waitForTimeout(400); row.went = await text('h1'); await shot('4-near'); await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400); if (!(await page.locator('.xd').count())) bad(`${id}: Back lost the exam`); }
    await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400);
    row.tags = (await text('.xd-tag')).length; if (!row.tags) bad(`${id}: no tags on the list`);
    await shot('5-list', key === 'neel');
    await page.locator('.pv-seg button').nth(0).click(); await page.waitForTimeout(500);
    if (await page.locator('.xd, .xd-tag').count()) bad(`${id}: App today shows a score`);
    await shot('6-today');
  } catch (e) { bad(`${id}: ${e}`); }
}));
writeFileSync(path.join(out, 'walk.json'), JSON.stringify({ errors, log }, null, 1));
await browser.close();
console.log(JSON.stringify({ errors, log }, null, 1));
if (errors.length) process.exit(1);
