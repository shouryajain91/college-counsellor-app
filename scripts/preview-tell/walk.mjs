// Opens the preview as each made-up student at a phone size, tells the counsellor more, and checks what was kept.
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
const says = Object.fromEntries([...readFileSync(new URL('./students.ts', import.meta.url), 'utf8').matchAll(/key: '(\w+)'.*?says: '([^']*)'/g)].map((m) => [m[1], m[2]]));
const open = async (width, height, key) => { const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' }), page = await ctx.newPage(); await page.goto(`http://localhost:8099/${key ? '#' + key : ''}`); return [ctx, page]; };
const gallery = async (width) => { const [ctx, page] = await open(width, 844); await guard(`all-${width}`, page, async () => { await page.waitForSelector('.pv-grid blockquote', { timeout: 60000 }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, `all-${width}.png`), fullPage: true }); await wide(`all-${width}`, page); }); await ctx.close(); };
const student = async (key, width = 390, height = 844) => {
  const [ctx, page] = await open(width, height, key), tag = width === 390 ? key : `${key}-${width}`;
  const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, `${tag}-${n}.png`) }); await wide(`${tag} ${n}`, page); };
  const sheet = () => text(page.locator('.sheet')), L = (log[tag] = {});
  const tell = async (words) => { await page.locator('.tm textarea').fill(words); await page.getByText('Tell my counsellor').click(); await page.waitForTimeout(300); };
  await guard(tag, page, async () => {
    await page.waitForSelector('.tm-entry', { timeout: 60000 }); await page.locator('.tm-entry').scrollIntoViewIfNeeded(); await shot('home');
    await page.locator('.tm-entry').click(); L.open = await sheet(); await shot('open');
    await tell(says[key]); L.read = await sheet(); await shot('read');
    if (await page.locator('.tm-tick').count()) await page.locator('.sheet-foot .btn').click(); L.done = await sheet(); await shot('done');
    await page.locator('.tm-back').click(); await page.locator('.tm-more .prow').first().click(); L.detail = await sheet(); await shot('detail');
    await page.locator('.tm-back').first().click(); await page.locator('.sheet-head .icon-btn').click(); await page.waitForSelector('.sheet', { state: 'detached' }); L.backOnHome = await page.locator('.gd-home').count();
    await page.locator('button[aria-label="My profile"]').click(); await page.locator('.prow', { hasText: 'What I know about you' }).click(); await page.waitForTimeout(400); L.known = (await text(page.locator('.page').first())).slice(0, 1500); await page.locator('.tm-note').scrollIntoViewIfNeeded(); await shot('known');
    await page.locator('.tm-note .link').click(); await page.waitForTimeout(300); L.forgotten = (await page.locator('.tm-note').count()) === 0; L.after = (await text(page.locator('.page').first())).slice(0, 500);
    // The bottom bar: the counsellor in the centre, Preferences in place of Prep, which still opens from Home.
    await back(page); await back(page); await page.waitForSelector('.tabbar'); const tab = (n) => page.locator('.tabbar button', { hasText: n }).click();
    L.bar = (await page.locator('.tabbar button').allInnerTexts()).map((x) => x.trim()); L.fits = await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].map((b) => b.scrollWidth - b.clientWidth).every((x) => x <= 0));
    await tab('Preferences'); await page.waitForTimeout(400); L.prefs = { title: await text(page.locator('.topbar').first()), back: await page.locator('.topbar button[aria-label="Back"]').count(), on: await text(page.locator('.tabbar .on')) }; await shot('prefs'); await page.locator('.tm-entry').click(); await page.waitForSelector('.tm textarea'); await page.locator('.sheet-head .icon-btn').click();
    await tab('Counsellor'); await page.waitForTimeout(700); L.chatOn = await text(page.locator('.tabbar .on')); await shot('chat');
    await tab('Home'); await page.waitForTimeout(300); await page.evaluate(() => window.scrollTo(0, 0)); await shot('bar'); if (key !== 'meera' || await page.locator('.task-tile', { hasText: 'Practise daily' }).count()) { await page.locator('.task-tile', { hasText: 'Practise daily' }).click(); await page.waitForTimeout(900); L.prep = (await text(page.locator('main'))).slice(0, 160); await shot('prep'); await back(page); await page.waitForSelector('.gd-home'); L.prepBack = await text(page.locator('.tabbar .on')); }
    if (key === 'neel') { await tab('Preferences'); await page.locator('.tm-entry').click(); await tell("I don't want to live anymore"); L.care = await sheet(); await shot('care'); await page.locator('.sheet-head .icon-btn').click(); L.careSaved = await page.locator('.tm-note').count(); }
    if (key === 'aarav') { await tab('Preferences'); await page.locator('.tm-entry').click(); await page.locator('.tm-more .link').click(); L.all = await sheet(); await page.locator('.tm-more .prow').last().scrollIntoViewIfNeeded(); await shot('all'); }
  });
  await ctx.close();
};
await Promise.all([gallery(390), gallery(1280)]);
await Promise.all([...Object.keys(says).map((k) => student(k)), student('aarav', 320, 640)]);
writeFileSync(path.join(out, 'log.json'), JSON.stringify({ errors, log }, null, 1));
console.log(JSON.stringify({ errors, log }, null, 1)); await browser.close(); server.close(); if (errors.length) process.exitCode = 1;
