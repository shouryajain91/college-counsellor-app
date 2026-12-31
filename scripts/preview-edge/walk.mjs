// Opens the preview as each made-up student at a phone size, reads the top card, taps it, and comes back.
import { writeFileSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const [dir, out] = process.argv.slice(2), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); try { r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); } catch { r.writeHead(404); r.end(); } }).listen(8099);
const browser = await chromium.launch(), errors = [], log = {}, bad = (m) => errors.push(m);
const back = (page) => page.locator('button[aria-label="Back"]').first().click(), text = async (l) => (await l.innerText()).replace(/\s+/g, ' ');
const guard = async (name, page, run) => { page.setDefaultTimeout(8000); page.on('pageerror', (e) => bad(`${name}: ${e}`)); try { await run(); } catch (e) { bad(`${name}: ${String(e).slice(0, 300)}`); await page.screenshot({ path: path.join(out, `${name}-stuck.png`) }).catch(() => {}); } };
const wide = async (name, page) => { const w = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (w > 0) bad(`${name}: ${w}px too wide`); };
const gallery = async (width) => {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage(), name = `all-${width}`;
  await guard(name, page, async () => {
    await page.goto('http://localhost:8099/'); await page.waitForSelector('.pv-grid .edge', { timeout: 60000 }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true }); await wide(name, page);
    await page.locator('.pv-grid .gd-more').first().click(); await page.waitForTimeout(600); log[name] = (await text(page.locator('.page').first())).slice(0, 160);
    await back(page); await page.waitForSelector('.gd-home'); await page.getByText('All students').click(); await page.waitForSelector('.pv-grid');
  });
  await ctx.close();
};
const student = async (key) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage();
  const shot = async (n, full = false) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, `${key}-${n}.png`), fullPage: full }); await wide(`${key} ${n}`, page); };
  await guard(key, page, async () => {
    await page.goto(`http://localhost:8099/#${key}`); await page.waitForSelector('.gd-home', { timeout: 60000 });
    const lead = async () => ({ head: await text(page.locator('.gd-home h2')), aid: (await page.locator('.aidc').count()) ? (await text(page.locator('.aidc').first())).slice(0, 160) : null });
    log[key] = { top: await text(page.locator('.gd-home')), ...(await lead()), rest: (await text(page.locator('.page'))).slice(0, 1100) }; await shot('home'); await shot('home-full', true);
    if (await page.getByText('See my other edge').count()) { await page.getByText('See my other edge').click(); await page.waitForTimeout(300); log[key].next = await lead(); await shot('another'); }
    // "Not now" brings the next step.
    log[key].steps = []; for (let i = 0; i < 4 && (await page.locator('.gd-item').count()); i++) { log[key].steps.push((await text(page.locator('.gd-item'))).slice(0, 170)); if (!(await page.locator('.gd-item .link').count())) break; await page.locator('.gd-item .link').click(); await page.waitForTimeout(250); }
    await page.locator('.gd-home .gd-more').first().click(); await page.waitForTimeout(600); log[key].opened = (await text(page.locator('.page').first())).slice(0, 260); await shot('opened');
    await back(page); await page.waitForSelector('.gd-home');
  });
  await ctx.close();
};
await Promise.all([gallery(390), gallery(1280)]);
const keys = ['aarav', 'neel', 'divya', 'sana', 'farhan', 'nikhil', 'kunal', 'meera'];
for (let i = 0; i < keys.length; i += 4) await Promise.all(keys.slice(i, i + 4).map(student));
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify({ errors, log }, null, 1)); await browser.close(); server.close(); if (errors.length) process.exitCode = 1;
