// Opens the preview as each made-up student at a phone size and goes along with the counsellor: every step must lead to
// alerts or the next set, Back must return to it, nothing may be wider than the phone, and no page error.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const [file, out] = process.argv.slice(2);
const browser = await chromium.launch(), errors = [], log = {}, bad = (m) => errors.push(m);
await Promise.all(['isha', 'neel', 'kavya', 'zoya', 'arjun', 'meera', 'dev', 'riya', 'omar', 'tara', 'kabir'].map(async (key) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => bad(`${key}: ${e}`));
  ctx.on('page', (x) => { x.close().catch(() => {}); });
  const shot = async (name, full = false) => {
    await page.waitForTimeout(350); await page.screenshot({ path: path.join(out, `${key}-${name}.png`), fullPage: full });
    const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (wide > 0) bad(`${key} ${name}: ${wide}px too wide`);
  };
  const text = async (sel) => (await page.locator(sel).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  const back = async () => { await page.locator('button[aria-label="Back"]').click(); await page.waitForTimeout(400); };
  const steps = log[key] = [];
  try {
    await page.goto(`file://${path.resolve(file)}#${key}`); await page.waitForSelector('.gd-home', { timeout: 60000 }); await page.evaluate(() => document.fonts?.ready);
    // It opens on Home; the switch on top goes to the student's college and back, keeping what they said.
    steps.push(['HOME FIRST', ...(await text('.gd-home, .gd .aidc, .gd-item'))]); await shot('0-home'); await shot('0-home-full', true); await page.locator('.pv-tabs button').nth(1).click(); await page.waitForSelector('.cp-hero');
    steps.push(await text('.gd-top')); await shot('1-college'); await shot('1-college-full', true); { const f = page.locator('.ca-fold > .ca-q button'); if (await f.count() < 4) bad(`${key}: the answers are missing`); await f.first().click(); if (await page.locator('.gd-more').count()) await page.locator('.gd-more').click(); await shot('1-open', true); await f.first().click(); }
    // Scholarships stand open under the advice, and one tap keeps the college and the scholarship.
    { const a = page.locator('.aidc'); if (!(await a.count())) bad(`${key}: no scholarship card`); else {
      steps.push(['AID', ...(await text('.aidc'))]);
      if (['neel', 'kavya', 'arjun', 'dev'].includes(key)) { const save = a.locator('.aidc-acts .btn'); await save.click(); await page.waitForTimeout(300); if (!(await page.locator('.aidc-kept').count())) bad(`${key}: the save did not stick`); await shot('1-saved');
        await save.click(); await page.waitForTimeout(500); steps.push(['LIST', ...(await text('.slim-main'))]); await shot('1-list', true); await back(); await page.waitForSelector('.aidc-kept'); }
      // A score is asked as ranges until the result is out; closing the sheet saves nothing.
      if (key === 'neel') { const f = page.locator('.ca-fold > .ca-q button').first(); await f.click(); await page.locator('.ca-fold .btn-block').filter({ hasText: 'Add my' }).first().click(); await page.waitForSelector('.sheet .sr'); await shot('1-range');
        await page.locator('.sheet .sr .chip').nth(1).click(); await page.waitForTimeout(200); if (!(await page.locator('.sheet .sr .chip.on').count())) bad('neel: the range did not stay'); steps.push(['RANGE', ...(await text('.sheet .sr'))]); await shot('1-range-on'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.locator('.sheet').count()) await page.locator('.sheet-x, .sheet [aria-label="Close"]').first().click(); await page.waitForTimeout(200); await f.click(); }
      if (key === 'isha') { await a.locator('.aidc-main').click(); await page.waitForTimeout(400); if (!(await page.locator('.aid-cost').isVisible())) bad('isha: the scholarships did not open'); await shot('1-aid'); await back(); } } }
    for (let i = 0; i < 9; i++) {
      const items = await text('.gd-item'); if (!items.length) { steps.push(['END', ...(await text('.gd-body'))]); break; }
      const pick = page.locator('.gd-item').nth(i % Math.min(2, items.length)); // now the first, now the second
      if (await pick.getAttribute('aria-expanded') === 'false') { await pick.click(); await page.waitForTimeout(150); }
      const open = page.locator('.gd-item.is-open'), t = (await text('.gd-item.is-open'))[0]; steps.push([`TAP ${t}`]);
      if (await open.locator('.cn-choices .chip').count()) { const chips = open.locator('.cn-choices .chip:not(.cn-unsure)'); await chips.first().click(); await page.waitForTimeout(150); const ok = open.locator('.cn-live .btn'); if (await ok.count()) { if (await chips.count() > 1) await chips.nth(1).click(); await page.waitForTimeout(150); steps.push(await text('.cn-live')); await shot(`2-${i}-picked`); await ok.click(); } } else await open.locator('.btn-primary').click();
      await page.waitForTimeout(500);
      if (await page.locator('.sheet').count()) { await shot(`2-${i}-sheet`); await page.locator('.sheet button').filter({ hasText: /^Save$/ }).click().catch(() => {}); await page.waitForTimeout(300); if (await page.locator('.sheet').count()) await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (!(await page.locator('.gd').count())) await back(); const later = page.locator('.gd-item.is-open .link'); if (await later.count()) await later.click(); continue; }
      if (!(await page.locator('.gd').count()) || (await page.locator('.cp-hero').count() && !(await page.locator('.gd-offer, .gd-item, .gd-q, .gd-end').count()))) { await shot(`2-${i}-opened`); await back(); }
      else if ((await text('.detail-title, .topbar h1')).join() !== steps.title && steps.title) { await shot(`2-${i}-opened`); await back(); }
      steps.title ??= (await text('.detail-title, .topbar h1')).join();
      if (await page.locator('.ca-subhead').count()) await back();
      if (await page.locator('.gd-q').count() && !(await page.locator('.gd-offer').count())) { steps.push(await text('.gd-body')); await shot(`2-${i}-said`); { const still = page.locator('.gd-acts .btn-soft').filter({ hasText: /^(Still a concern|They are still unsure)$/ }); if (['omar', 'kavya', 'zoya', 'tara'].includes(key) && await still.count()) await still.click(); else await page.locator('.gd-acts .btn-primary').first().click(); } await page.waitForTimeout(300); }
      if (await page.locator('.gd-offer').count()) { steps.push(await text('.gd-offer')); await shot(`2-${i}-offer`); await page.locator('.gd-offer .btn').nth(i % 3 === 2 ? 1 : 0).click(); await page.waitForTimeout(300); }
      steps.push(['NEXT', ...(await text('.gd-note, .gd-item'))]); await shot(`2-${i}-next`);
    }
    delete steps.title;
    for (let k = 0; k < 4 && !(await page.locator('.gd-home').count()); k++) await back();
    if (!(await page.locator('.gd, .pg-check').count())) bad(`${key}: nothing from the counsellor on Home`);
    steps.push(['HOME', ...(await text('.gd-item'))]); await shot('3-home', true);
    // "Check if I qualify" asks right here and says what it found; Home stays under it.
    { const q = page.locator('.aidc-link').filter({ hasText: 'Check if I qualify' }); if (await q.count()) { await q.click(); await page.waitForSelector('.ah'); await shot('4-ask-1'); let k = 0;
      for (; k < 9 && !(await page.locator('.ah-end').count()); k++) { const num = page.locator('.ah .sc-num input'); if (await num.count()) { await num.fill('88'); await page.locator('.ah .sc-num button').click(); } else if (await page.locator('.ah .sc-income').count()) await page.locator('.ah .sc-opt').nth(1).click(); else if (await page.locator('.ah .sc-opt').count()) await page.locator('.ah .sc-opt').last().click(); else await page.locator('.ah .btn-primary').first().click(); await page.waitForTimeout(250); if (k === 0) await shot('4-ask-2'); }
      steps.push(['CHECKED', ...(await text('.ah-end'))]); if (!(await page.locator('.ah-end').count())) bad(`${key}: no answer after the questions`); await shot('4-ask-3'); await page.locator('.ah .btn-primary').click(); await page.waitForTimeout(300);
      if (await page.locator('.sheet').count() || !(await page.locator('.gd-home, .gd').count())) bad(`${key}: the questions did not return to Home`); steps.push(['AFTER', ...(await text('.aidc'))]); await shot('4-ask-after'); } } { const go = page.locator('.gd-item .btn-primary').filter({ hasText: 'Open it' }); if (await go.count()) { await go.first().click(); await page.waitForTimeout(700); steps.push(['THEN', ...(await text('.gd-top'))]); await shot('5-then'); await back(); } }
    await page.locator('.tabbar button').filter({ hasText: 'Exams' }).click(); await page.waitForTimeout(300); await page.locator('.exam-row').first().click(); await page.waitForTimeout(400); steps.push(['EXAM', ...(await text('.gd-top, .gd-item'))]); await shot('4-exam', true);
  } catch (e) { bad(`${key}: ${String(e).slice(0, 300)}`); await page.screenshot({ path: path.join(out, `${key}-stuck.png`) }); }
  await ctx.close();
}));
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify(log, null, 1)); console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close(); if (errors.length) process.exitCode = 1;
