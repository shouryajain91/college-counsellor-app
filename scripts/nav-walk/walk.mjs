// Walks Back, links and the "Ask about" chat in headless Chrome at a phone size (Shourya's asks, 30 Dec 2026). Every
// call to a live server is answered here, so nothing leaves the run. node scripts/nav-walk/walk.mjs <dist> <out>
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const [dist, out] = process.argv.slice(2).map((x) => path.resolve(x));
mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${srv.address().port}/`;

const results = [], bad = [];
const check = (name, ok, got = '') => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  got: ${JSON.stringify(got)}`}`); if (!ok) bad.push(name); console.log(results[results.length - 1]); };

const DTU = 138;
const profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', phone: '9000000101', branches: ['Computer Science'],
  scores: { 'JEE Main': { status: 'taken', rank: 30000 } }, incomeInr: 800000, class12Pct: 88 };
const old = Array.from({ length: 14 }, (_, i) => ({ id: `m${i}`, from: i % 2 ? 'bot' : 'me', text: i % 2 ? `An older answer about VIT Vellore, number ${i}. It has a few lines so that the chat is taller than the phone and has to scroll.` : `Tell me about VIT Vellore ${i}`, at: new Date(Date.now() - (20 - i) * 6e4).toISOString(), ...(i === 5 ? { colleges: [3] } : {}) }));

const browser = await chromium.launch();
async function phone({ chat = 'down', plain = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const asked = [], opened = [];
  let linked = false;
  await ctx.exposeFunction('__opened', (u) => { opened.push(u); if (/wa\.me|whatsapp/.test(u)) setTimeout(() => { linked = true; }, 1500); });
  await ctx.addInitScript(([p, c]) => {
    window.open = (u) => { window.__opened(String(u)); return null; };
    if (localStorage.getItem('college-counsellor:v1')) return;
    localStorage.setItem('college-counsellor:v1', JSON.stringify({ profile: p, follows: { exams: ['JEE Main'], colleges: [] }, shortlist: [3], inbox: [], plan: { installedAt: new Date().toISOString(), premiumUntil: null, premiumKind: null, usage: { date: '2026-01-01', searches: 0, chats: 0 } }, chat: c, account: { id: 'walk', token: 'walk', phone: '+919000000101' } }));
  }, [profile, old]);
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'wa.me') { opened.push(u.href); setTimeout(() => { linked = true; }, 1500); return route.fulfill({ contentType: 'text/html', body: 'WhatsApp' }); }
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const json = (o, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.pathname !== '/api/app-chat') return route.abort();
    if (req.method() === 'GET') return json({ ready: chat !== 'down' });
    const b = JSON.parse(req.postData() || '{}');
    if (b.action === 'history') return json({ messages: linked ? [{ role: 'user', text: 'Hi, this is from WhatsApp', via: 'whatsapp', at: new Date(Date.now() - 3e5).toISOString() }] : [], linked, canLink: !linked });
    if (b.action === 'link') return json({ text: plain && b.plain ? 'Hi College Counsellor, please verify that this is my number, so I can see all my chats with you in one place.' : 'LINK ABC234', number: '919000000199' });
    if (b.action === 'chat') { asked.push(b); return chat === 'down' ? json({ error: 'chat unavailable' }, 503) : json({ text: 'A stub answer.', chips: [] }); }
    return json({ ok: true, items: [] });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(`no page error (${String(e).slice(0, 160)})`, false));
  await page.goto(base);
  await page.waitForSelector('main.screen');
  await page.waitForTimeout(500);
  const y = () => page.evaluate(() => Math.round(window.scrollY));
  const title = () => page.locator('main .topbar h1').first().innerText();
  const wait = (ms = 500) => page.waitForTimeout(ms);
  const back = async () => { await page.locator('main .topbar button[aria-label="Back"]').first().click(); await wait(); };
  const tab = async (n) => { await page.locator('.tabbar button', { hasText: n }).click(); await wait(); };
  const scroll = async (to) => { await page.mouse.wheel(0, 1); await page.evaluate((v) => window.scrollTo(0, v), to); await wait(200); return y(); };
  const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) });
  return { ctx, page, asked, opened, y, title, wait, back, tab, scroll, shot };
}
const near = (a, b, d = 12) => Math.abs(a - b) <= d;

const walks = [];
const walk = (name, f) => walks.push(f().catch((e) => check(`${name} ran to its end`, false, String(e).slice(0, 400))));

walk('Back and links', async () => { // 1 and 2
  const { ctx, page, y, title, wait, back, tab, scroll, shot } = await phone();
  await tab('Exams');
  const left = await scroll(500);
  const row = page.locator('.exam-row').nth(9); const examName = (await row.locator('strong').last().innerText());
  await row.click(); await wait();
  check('an exam opens at its top', (await y()) === 0, await y());
  check('the exam page has an Ask button', await page.locator('.ef-bottom button').count() === 1);
  await shot('exam-page');
  await back();
  check('Back from an exam returns to the Exams tab', (await title()) === 'Exams', await title());
  check('Back finds the spot in the list', near(await y(), left), { left, now: await y() });
  await page.locator('main input[type=search]').fill('jee main'); await wait(300);
  await page.locator('.exam-row').first().click(); await wait();
  await page.locator('button', { hasText: 'My colleges' }).click(); await wait();
  check('"My colleges" opens Colleges at the top', (await title()) === 'Colleges' && (await y()) === 0, [await title(), await y()]);
  check('a tab opened by a link has a Back arrow', await page.locator('main .topbar button[aria-label="Back"]').count() === 1);
  await back();
  check('Back from it returns to the exam, not Home', (await title()) === 'JEE Main', await title());
  await back();
  check('Back again returns to the search the student typed', (await page.locator('main input[type=search]').inputValue()) === 'jee main', '');

  await tab('Colleges');
  await page.locator('.seg button', { hasText: 'Explore all' }).click(); await wait();
  await page.locator('main input[type=search]').fill('Delhi Technological'); await wait(500);
  await page.locator('.row-card').first().click(); await wait(800);
  check('a college opens at its top, on Overview', (await y()) === 0 && (await page.locator('.cp-tabs [aria-selected=true]').innerText()) === 'Overview', await y());
  await shot('college-top');
  await page.screenshot({ path: path.join(out, 'college-full.png'), fullPage: true });
  const see = page.locator('.cp-hero button', { hasText: /^See (it|them all|how)/ }).first();
  if (await see.count()) {
    const box = await page.locator('.cp-high-aid').first().boundingBox();
    await page.mouse.click(box.x + 40, box.y + 14); await wait(1500); // the box, away from its link
    const feesTop = await page.evaluate(() => Math.round(document.querySelector('.cp-anchor[id^=cp-fees]').getBoundingClientRect().top));
    check('a tap anywhere on the scholarship box goes to the fees and scholarships', feesTop >= 0 && feesTop < 140, feesTop);
    await back();
    check('Back from there returns to the top of the page, on the same college', (await title()) === 'DTU' && (await y()) === 0, [await title(), await y()]);
    await page.locator('.cp-scheme').first().click(); await wait(400);
    check('a college scholarship opens in full', await page.locator('.sheet').count() === 1);
    await shot('scheme-open');
    await page.locator('.sheet button[aria-label="Close"]').click(); await wait(300);
    check('closing it stays on the college page', (await title()) === 'DTU' && await page.locator('.sheet').count() === 0, await title());
    await scroll(0);
  } else check('the scholarship box has its link', false);
  const link = page.locator('.cp-panel:not([hidden]) button', { hasText: /See the cutoffs|cutoff/i }).first();
  await link.scrollIntoViewIfNeeded(); await scroll(await y()); const at = await y();
  await link.click(); await wait();
  const tabTop = () => page.evaluate(() => Math.round(document.querySelector('.cp-tabs').getBoundingClientRect().top));
  check('"See the cutoffs" opens the Cutoffs tab', (await page.locator('.cp-tabs [aria-selected=true]').innerText()) === 'Cutoffs');
  check('at the start of that tab', (await tabTop()) <= 80, await tabTop());
  await back();
  check('Back returns to the Overview tab and the spot', (await page.locator('.cp-tabs [aria-selected=true]').innerText()) === 'Overview' && near(await y(), at), { at, now: await y() });
  await page.locator('.cp-tabs button', { hasText: 'Admissions' }).click(); await wait();
  await page.locator('.cp-tabs button', { hasText: 'Overview' }).click(); await wait();
  const chip = page.locator('.cp-panel:not([hidden]) .chips button.chip', { hasText: 'JEE Main' }).first();
  await chip.scrollIntoViewIfNeeded(); await scroll(await y()); const deep = await y();
  await chip.click(); await wait();
  check('an exam opened from far down a college page opens at its top', (await y()) === 0, await y());
  await back(); await wait(300);
  check('Back returns to the spot on the college page', near(await y(), deep), { deep, now: await y() });
  // a tap made while the page is still being put back must not drag the next page down
  await page.locator('.cp-tabs button', { hasText: 'Cutoffs' }).click(); await wait(300);
  const sim = page.locator('.cp-panel:not([hidden]) .similar-btn').first();
  if (await sim.count()) {
    await sim.scrollIntoViewIfNeeded(); await sim.click(); await wait();
    check('Similar cutoffs opens at its top', (await y()) === 0, await y());
    await page.locator('main .topbar button[aria-label="Back"]').first().click();
    await page.waitForTimeout(60);
    check('Back lands on the Cutoffs tab it was opened from', (await page.locator('.cp-tabs [aria-selected=true]').innerText()) === 'Cutoffs');
    await page.locator('.cp-bottom button', { hasText: 'Ask about' }).click(); await wait();
    await back();
  }
  // a sheet closes before the page does
  await page.locator('.cp-tabs button', { hasText: 'Overview' }).click(); await scroll(0);
  const kpi = page.locator('.cp-kpi-btn').first();
  if (await kpi.count()) {
    await kpi.click(); await wait(300);
    await page.evaluate(() => window.dispatchEvent(new Event('x')));
    check('the fee sheet is open', await page.locator('.sheet').count() === 1);
    await page.locator('.sheet button[aria-label="Close"]').click(); await wait(200);
  }
  await back();
  check('Back from the college returns to the search', (await page.locator('main input[type=search]').inputValue()) === 'Delhi Technological');
  await tab('Exams'); await tab('Home');
  await page.reload(); await page.waitForSelector('main.screen'); await wait();
  check('the app reopens where the student was', (await page.locator('.tabbar .on').innerText()).trim() === 'Home');
  await ctx.close();
});

for (const chat of ['down', 'up']) walk(`chat ${chat}`, async () => { // 4: Ask about, with the online counsellor off and on
  const { ctx, page, asked, y, title, wait, back, tab, shot } = await phone({ chat });
  await tab('Colleges'); await page.locator('.seg button', { hasText: 'Explore all' }).click();
  await page.locator('main input[type=search]').fill('Delhi Technological'); await wait(500);
  await page.locator('.row-card').first().click(); await wait();
  await page.locator('.cp-bottom button', { hasText: 'Ask about' }).click(); await wait(700);
  const atEnd = await page.evaluate(() => document.documentElement.scrollHeight - scrollY - innerHeight);
  check(`${chat}: the chat opens on its newest message`, atEnd < 40, atEnd);
  check(`${chat}: it says what it is about`, /Asking about DTU/.test(await page.locator('.chat-about').innerText()), await page.locator('.chat-about').innerText());
  const say = async (t) => { await page.locator('.composer input').fill(t); await page.locator('.composer .send').click(); await page.waitForFunction((n) => document.querySelectorAll('.msg.bot .bubble').length > n && !document.querySelector('.typing-dots, .caret'), await page.locator('.msg.bot .bubble').count(), { timeout: 15000 }).catch(() => {}); await wait(300); return (await page.locator('.msg.bot .bubble').last().innerText()).replace(/\s+/g, ' '); };
  const a = await say('placement');
  if (chat === 'down') check('down: "placement" is answered for DTU', /Placements at DTU/.test(a), a);
  else check('up: "placement" goes out with the college', asked.at(-1)?.college?.id === DTU, asked.at(-1));
  await shot(`chat-dtu-${chat}`);
  if (chat === 'down') {
    for (const [q, re] of [['fees', /DTU costs/], ['cutoff', /cutoffs at DTU/], ['Is it a good choice for me?', /DTU/]]) { const r = await say(q); check(`down: "${q}" is answered for DTU`, re.test(r), r); }
    await shot('chat-dtu-more');
  }
  await back();
  check(`${chat}: Back from the chat returns to the college`, (await title()) === 'DTU', await title());
  await back(); await tab('Counsellor');
  check(`${chat}: the chat opened from a tab has no college`, await page.locator('.chat-about').count() === 0);
  await say('placement');
  check(`${chat}: a question there goes out without a college`, !asked.at(-1)?.college, asked.at(-1)?.college);
  // the exam's button
  await tab('Exams'); await page.locator('main input[type=search]').fill('jee main'); await wait(300);
  await page.locator('.exam-row').first().click(); await wait();
  await page.locator('.ef-bottom button').click(); await wait();
  const d = await say(chat === 'down' ? 'dates' : 'when');
  if (chat === 'down') check('down: "dates" is answered for JEE Main', /JEE Main/.test(d), d);
  else check('up: the exam goes out with the question', asked.at(-1)?.exam?.name === 'JEE Main', asked.at(-1));
  await shot(`chat-exam-${chat}`);
  // a card opened far up the chat: Back returns to it, not to the end
  check(`${chat}: the newest answer is in view`, await page.evaluate(() => document.querySelector('.composer').getBoundingClientRect().top - [...document.querySelectorAll('.msg.bot .bubble')].pop().getBoundingClientRect().bottom) >= -2);
  await back(); await back(); await tab('Counsellor'); await wait(500);
  const card = page.locator('.mini-college').first();
  await card.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 1); await wait(200); const spot = await y();
  await card.click(); await wait(600);
  check(`${chat}: a college opened from the chat opens at its top`, (await y()) === 0, await y());
  await back(); await wait(700);
  check(`${chat}: Back returns to that spot in the chat`, near(await y(), spot, 30), { spot, now: await y() });
  await ctx.close();
});

walk('WhatsApp', async () => { // 3: WhatsApp chats without a code
  const { ctx, page, opened, wait, tab, shot } = await phone({ chat: 'up' });
  await tab('Counsellor'); await wait(700);
  await page.evaluate(() => window.scrollTo(0, 0)); await wait(200);
  await shot('whatsapp-card');
  await page.locator('.chat-link button', { hasText: 'Verify on WhatsApp' }).click(); await wait(600);
  check('WhatsApp opens with a message that explains itself, no code', opened.some((u) => /verify that this is my number/.test(decodeURIComponent(u)) && !/LINK/.test(u)), opened);
  await page.bringToFront();
  await page.waitForSelector('.bubble.via-whatsapp', { timeout: 12000 }).catch(() => {});
  check('the WhatsApp chat appears by itself', await page.locator('.bubble.via-whatsapp').count() === 1);
  check('the card is gone', await page.locator('.chat-link').count() === 0);
  await page.locator('.bubble.via-whatsapp').first().scrollIntoViewIfNeeded().catch(() => {}); await wait(300);
  await shot('whatsapp-joined');
  await ctx.close();
});
await Promise.all(walks);
await browser.close(); srv.close();
writeFileSync(path.join(out, 'walk.txt'), `${results.join('\n')}\n\n${bad.length ? `${bad.length} failed` : 'all passed'}\n`);
process.exit(bad.length ? 1 : 0);
