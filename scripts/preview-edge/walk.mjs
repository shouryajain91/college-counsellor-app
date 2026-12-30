// Opens the preview as each made-up student at a phone size, reads the top card, taps it, and comes back.
import { writeFileSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const [dir, out] = process.argv.slice(2), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); try { r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); } catch { r.writeHead(404); r.end(); } }).listen(8099);
const browser = await chromium.launch(), errors = [], log = {}, bad = (m) => errors.push(m);
for (const width of [390, 1280]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage(); page.on('pageerror', (e) => bad(`all ${width}: ${e}`));
  await page.goto('http://localhost:8099/'); await page.waitForSelector('.pv-grid .edge', { timeout: 60000 }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `all-${width}.png`), fullPage: true });
  if (await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth) > 0) bad(`all ${width}: too wide`);
  await page.locator('.edge-go').first().click(); await page.waitForTimeout(600); log[`all-${width}`] = (await page.locator('.page').first().innerText()).replace(/\s+/g, ' ').slice(0, 160);
  await page.locator('button[aria-label="Back"]').first().click(); await page.waitForTimeout(300); if (!(await page.locator('.edge').count())) bad(`all ${width}: Back does not return to Home`);
  await page.getByText('All students').click(); if (!(await page.locator('.pv-grid').count())) bad(`all ${width}: no way back to all students`); await ctx.close();
}
for (const key of ['aarav', 'neel', 'divya', 'sana', 'farhan', 'nikhil', 'kunal', 'meera']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => bad(`${key}: ${e}`));
  const shot = async (n, full = false) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, `${key}-${n}.png`), fullPage: full }); const w = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (w > 0) bad(`${key} ${n}: ${w}px too wide`); };
  try {
    await page.goto(`http://localhost:8099/#${key}`); await page.waitForSelector('.edge, .hero-stat', { timeout: 60000 }); await page.evaluate(() => document.fonts?.ready);
    log[key] = { card: (await page.locator('.edge, .hero-stat').first().innerText()).replace(/\s+/g, ' '), rest: (await page.locator('.page').innerText()).replace(/\s+/g, ' ').slice(0, 900) };
    await shot('home'); await shot('home-full', true);
    if (await page.locator('.edge').count()) {
      if (await page.locator('.edge-more').count()) { await page.locator('.edge-more').click(); log[key].next = (await page.locator('.edge h2').innerText()); await shot('another'); }
      await page.locator('.edge-go').click(); await page.waitForTimeout(600); log[key].opened = (await page.locator('.page').first().innerText()).replace(/\s+/g, ' ').slice(0, 300); await shot('opened');
      await page.locator('button[aria-label="Back"]').first().click(); await page.waitForTimeout(400); if (!(await page.locator('.edge').count())) bad(`${key}: Back does not return to the card`);
    }
  } catch (e) { bad(`${key}: ${String(e).slice(0, 300)}`); await page.screenshot({ path: path.join(out, `${key}-stuck.png`) }); }
  await ctx.close();
}
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify({ errors, log }, null, 1)); await browser.close(); server.close(); if (errors.length) process.exitCode = 1;
