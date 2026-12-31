// Opens Home and Colleges as made-up students, and reads the colleges picked for them.
import { writeFileSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const [dir, out] = process.argv.slice(2), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); try { r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); } catch { r.end(); } }).listen(0);
const browser = await chromium.launch(), errors = [], log = {};
for (const [who, width] of [['kabir', 390], ['kabir', 320], ['tara', 390], ['zoya', 390], ['om', 390], ['meera', 390], ['ravi', 390], ['isha', 390]]) {
  const tag = `${who}-${width}`, ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage(), L = (log[tag] = {});
  page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  const wide = async (at) => { const w = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (w > 0) errors.push(`${tag} ${at}: ${w}px too wide`); };
  try {
    await page.goto(`http://localhost:${server.address().port}/#${who}`); await page.waitForSelector('.tabbar, nav', { timeout: 60000 }); await page.waitForTimeout(1500);
    L.home = (await page.locator('body').innerText()).slice(0, 3000); await page.screenshot({ path: path.join(out, `${tag}-home.png`), fullPage: true }); await wide('home');
    await page.locator('nav button, .tabbar button', { hasText: 'Colleges' }).first().click(); await page.waitForTimeout(1200);
    L.colleges = (await page.locator('body').innerText()).slice(0, 5000); await page.screenshot({ path: path.join(out, `${tag}-colleges.png`), fullPage: true }); await wide('colleges');
    const own = page.locator('.lean-card', { hasText: who === 'zoya' ? 'NLSIU' : who === 'om' ? 'CEPT' : 'Plaksha' }).first();
    if (await own.count()) { await own.evaluate((e) => e.scrollIntoView({ inline: 'start', block: 'center' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `${tag}-pick.png`) }); }
    const change = page.locator('.lean-row .link.small').first(); if (await change.count()) { await change.click(); await page.waitForTimeout(700); L.change = (await page.locator('body').innerText()).slice(0, 1500); await page.screenshot({ path: path.join(out, `${tag}-change.png`), fullPage: true }); await wide('change'); }
    if (who === 'kabir' && !/Plaksha/.test(L.colleges)) errors.push(`${tag}: no Plaksha`);
  } catch (e) { errors.push(`${tag}: ${String(e).slice(0, 300)}`); await page.screenshot({ path: path.join(out, `${tag}-err.png`) }).catch(() => {}); }
  await ctx.close();
}
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1)); await browser.close(); server.close(); if (errors.length) process.exitCode = 1;
