// Opens the built app as a student whose trial ended, a new one and one with test-mode premium, with the server's
// switch on, off and out of reach, and uses what used to be limited. Every request off this machine is stubbed.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const OUT = '/tmp/out'; mkdirSync(OUT, { recursive: true });
const srv = spawn('npx', ['vite', 'preview', '--port', '4599', '--outDir', 'dist'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const DAY = 864e5, ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const PLANS = {
  ended: { installedAt: ago(30), premiumUntil: null, premiumKind: null, usage: { date: '2000-01-01', searches: 0, chats: 0 } },
  fresh: { installedAt: ago(0), premiumUntil: null, premiumKind: null, usage: { date: '2000-01-01', searches: 0, chats: 0 } },
  premium: { installedAt: ago(30), premiumUntil: ago(-20), premiumKind: 'monthly', usage: { date: '2000-01-01', searches: 0, chats: 0 } },
};
const state = (plan) => ({
  profile: { name: 'Asha', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female', stream: 'Engineering', scores: { 'JEE Main': { rank: 20000 } }, branches: ['Computer Science'], goals: ['placements'], budgetLakh: 20, incomeInr: 200000, class12Pct: 91 },
  follows: { exams: ['JEE Main', 'BITSAT', 'COMEDK'], colleges: [] }, shortlist: [], inbox: [], chat: [], plan, settings: {},
});
const SELLS = /See Premium|Unlock with Premium|Premium (shows|checks|gives|compares)|Start Premium|Upgrade|Free plan|Free trial|free (searches|questions?|chats)|₹199|₹999/i;
const browser = await chromium.launch();
const lines = []; let bad = 0;
const log = (ok, s) => { if (!ok) bad++; lines.push(`${ok ? 'ok  ' : 'FAIL'} ${s}`); console.log(lines.at(-1)); };
async function open(flag, plan, keep) {
  const ctx = keep ?? await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  await ctx.unroute('**/*').catch(() => {});
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:4599')) return r.continue();
    if (u.includes('/app_flags')) return flag === 'down' ? r.abort() : flag === 'missing' ? r.fulfill({ status: 404, json: { message: 'no table' } }) : r.fulfill({ json: [{ value: flag }] });
    return r.abort();
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  if (plan) { await page.goto('http://localhost:4599/'); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('college-counsellor:v1', JSON.stringify(s)); }, state(plan)); }
  await page.goto('http://localhost:4599/'); await page.waitForSelector('main.screen'); await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
const tab = async (p, n) => { await p.locator('.tabbar button', { hasText: n }).click(); await p.waitForTimeout(500); };
const text = (p) => p.locator('.app').innerText();
async function use(name, page, openNow) {
  const seen = async (where) => { const m = (await text(page)).match(SELLS)?.[0]; log(openNow ? !m : true, `${name}: ${where}${m ? ` shows "${m}"` : ' sells and limits nothing'}`); return m; };
  await page.screenshot({ path: `${OUT}/${name}-home.png` }); let any = !!(await seen('Home'));
  await tab(page, 'Colleges'); await page.screenshot({ path: `${OUT}/${name}-colleges.png` }); any = !!(await seen('Colleges, For you')) || any;
  await page.locator('button', { hasText: /^(Explore|All colleges)/ }).first().click(); await page.waitForTimeout(400);
  const box = page.locator('input[type=search]');
  for (const w of ['Delhi', 'Pune', 'Mumbai', 'Chennai', 'NIT', 'IIIT', 'Jaipur']) { await box.fill(w); await page.waitForTimeout(1050); }
  any = !!(await seen('Colleges, after 7 searches')) || any; await page.screenshot({ path: `${OUT}/${name}-search.png` });
  await tab(page, 'Home'); await page.locator('button', { hasText: /Scholarships/ }).first().click(); await page.waitForTimeout(500);
  any = !!(await seen('Scholarships')) || any; await page.screenshot({ path: `${OUT}/${name}-scholarships.png` });
  await page.goto('http://localhost:4599/'); await page.waitForSelector('main.screen'); await page.waitForTimeout(500);
  if (await page.locator('.tabbar').count() === 0) { await page.locator('[aria-label="Back"]').first().click(); await page.waitForTimeout(400); }
  await tab(page, 'Counsellor'); let sent = 0;
  for (let i = 0; i < 5; i++) {
    const inp = page.locator('.composer input'); if (await inp.isDisabled()) break;
    await inp.fill('Which colleges suit me?'); await page.locator('.composer .send').click(); sent++;
    await page.waitForTimeout(3500);
  }
  log(openNow ? sent === 5 : sent === 3, `${name}: ${sent} of 5 chat questions went through`);
  any = !!(await seen('Chat')) || any; await page.screenshot({ path: `${OUT}/${name}-chat.png` });
  await tab(page, 'Home'); await page.locator('.topbar button, header button').last().click().catch(() => {}); await page.waitForTimeout(400);
  any = !!(await seen('screen from the top bar')) || any;
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('college-counsellor:v1')));
  return { any, st };
}
try {
  for (const who of ['ended', 'fresh', 'premium']) {
    const { page, errs, ctx } = await open(true, PLANS[who]);
    const { st } = await use(`open-${who}`, page, true);
    log(JSON.stringify(st.plan) === JSON.stringify(PLANS[who]), `open-${who}: the student's own plan is untouched`);
    log(!errs.length, `open-${who}: no page errors ${errs.join(' | ')}`); await ctx.close();
  }
  for (const flag of ['down', 'missing']) { const { page, ctx } = await open(flag, PLANS.ended); const m = (await text(page)).match(SELLS); log(!m, `switch ${flag}, trial over, first launch: still open`); await ctx.close(); }
  { // lock again: the same phone, next launch, then offline
    const a = await open(true, PLANS.ended); await a.page.close();
    const b = await open(false, null, a.ctx); const h = await text(b.page);
    log(/Free plan|Upgrade/.test(h), 'locked again: the next launch shows the free plan');
    const { any } = await use('locked-ended', b.page, false); log(any, 'locked again: the limits and Premium offers are back'); await b.page.close();
    const c = await open('down', null, a.ctx); log(/Free plan|Upgrade|free questions|Premium/.test(await text(c.page)) || await c.page.evaluate(() => localStorage.getItem('cc-premium-open') === '0'), 'locked, then offline: stays locked'); await c.page.close();
    const d = await open(true, null, a.ctx); log(await d.page.evaluate(() => localStorage.getItem('cc-premium-open') === '1'), 'unlocked again: opens on the next launch'); await a.ctx.close();
  }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } }); await ctx.route('**/*', (r) => r.request().url().startsWith('http://localhost:4599') ? r.continue() : r.abort()); const p = await ctx.newPage(); await p.goto('http://localhost:4599/'); await p.waitForSelector('.welcome'); log(/Everything is free right now/.test(await text(p)), 'welcome page says everything is free right now'); await p.screenshot({ path: `${OUT}/welcome.png` }); }
} catch (e) { log(false, `the run stopped: ${e}`); }
writeFileSync(`${OUT}/result.txt`, lines.join('\n') + `\n${bad} failed\n`);
await browser.close(); srv.kill(); process.exit(bad ? 1 : 0);
