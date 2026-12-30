// Opens the preview as each made-up student at a phone size and checks what must hold: the steps show with five reasons and
// no score anywhere, exams and colleges are compared in words, "App today" shows none of it, Back returns to the list,
// nothing is wider than the phone, and no page error. node scripts/preview-exams/walk.mjs <page.html> <out dir>
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const [file, out] = process.argv.slice(2);
const browser = await chromium.launch(), errors = [], log = {};
const bad = (m) => errors.push(m);
await Promise.all([['neel', 390], ['asha', 390], ['ishaan', 390], ['meera', 390], ['arjun', 390], ['tara', 390], ['neel', 320], ['cmp-nits', 390], ['cmp-three', 390], ['cmp-law', 390], ['cmp-three', 320]].map(async ([key, width]) => {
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
    const row = log[id] = { card: await text('.xd'), alone: await text('.xd-alone') };
    if (row.card.some((x) => /out of 25|\d of 5\b|\b[12]\d\.\d\b(?!%| minutes)/.test(x))) bad(`${id}: a score shows`);
    await shot('1-top', true);
    await page.evaluate(() => window.scrollTo(0, document.querySelector('.xd').getBoundingClientRect().top + scrollY - 90)); await shot('1-card'); await page.evaluate(() => window.scrollTo(0, 0));
    if (!key.startsWith('cmp')) {
      if (await page.locator('.xd-parts li').count() !== 5) bad(`${id}: not five parts`);
      if (!(await page.locator('.xd-vs').count())) { if (key !== 'asha') bad(`${id}: nothing compared`); }
      else { await page.locator('.xd-vs').first().scrollIntoViewIfNeeded(); await shot('2-vs'); await page.locator('.xd-vs').first().click(); await page.waitForTimeout(400); row.went = await text('h1'); await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400); if (!(await page.locator('.xd').count())) bad(`${id}: Back lost the exam`); }
      await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400);
      if (!(await page.locator('.xd-tag').count())) bad(`${id}: no tags on the list`);
      await shot('3-list');
    }
    await page.locator('.pv-seg button').nth(0).click(); await page.waitForTimeout(500);
    if (await page.locator('.xd, .xd-tag, .xd-alone').count()) bad(`${id}: App today shows it`);
  } catch (e) { bad(`${id}: ${e}`); }
}));
writeFileSync(path.join(out, 'walk.json'), JSON.stringify({ errors, log }, null, 1));
await browser.close();
console.log(JSON.stringify({ errors, log }, null, 1));
if (errors.length) process.exit(1);
