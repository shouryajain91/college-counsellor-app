// Opens the pages of colleges that take SAT as a student with only JEE Main on their list, and reads the advice there.
import { writeFileSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const [dir, out] = process.argv.slice(2), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); try { r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); } catch { r.end(); } }).listen(0);
const UP = 361, browser = await chromium.launch(), errors = [], log = {};
for (const [id, width, who = 'neel'] of [[2272, 390], [2272, 320], [2284, 390], [2294, 390], [2334, 390], [2343, 390], [1690, 390], [801, 390, 'isha'], [801, 320, 'isha'], [801, 390, 'ravi'], [2320, 390], [2261, 390], ...(UP ? [[UP, 390]] : [])]) {
  const tag = `${id}-${width}${who === 'neel' ? '' : `-${who}`}`, ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage();
  page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  try {
    await page.goto(`http://localhost:${server.address().port}/#${who}@${id}`); await page.waitForSelector('.gd-top', { timeout: 60000 }); await page.waitForTimeout(1500);
    const top = page.locator('.gd-top').first(), L = (log[tag] = { closed: await top.innerText() });
    await page.screenshot({ path: path.join(out, `${tag}-closed.png`) }); if (await top.locator('.gd-more').count()) await top.locator('.gd-more').click();
    await page.waitForTimeout(300); L.open = await top.innerText(); await page.screenshot({ path: path.join(out, `${tag}.png`) });
    const w = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (w > 0) errors.push(`${tag}: ${w}px too wide`);
    const sat = top.locator('.gd-door', { hasText: 'SAT' }).first(); if (id > 1500 && ![2320, 2261].includes(id) && !(await sat.count())) errors.push(`${tag}: no SAT`);
    else if (tag === '2272-390') { await sat.click(); await page.waitForTimeout(800); L.exam = (await page.locator('.page').first().innerText()).slice(0, 900); await page.screenshot({ path: path.join(out, 'sat.png') }); await page.locator('button[aria-label="Back"]').first().click(); await page.waitForTimeout(500); L.back = (await page.locator('.gd-top').first().innerText()).slice(0, 80); }
  } catch (e) { errors.push(`${tag}: ${String(e).slice(0, 300)}`); await page.screenshot({ path: path.join(out, `${tag}-err.png`) }).catch(() => {}); }
  await ctx.close();
}
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1)); await browser.close(); server.close(); if (errors.length) process.exitCode = 1;
