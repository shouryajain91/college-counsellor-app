// Uses the scholarship check preview the way each made-up student would, at a phone size: answers every question it asks,
// opens a scheme, a college and a search, and takes pictures. Fails on a page error, a sideways scroll, a question that
// comes back after its answer, or a list whose numbers don't match the top.
// node scripts/preview-scholarships/walk.mjs <page.html> <out dir>
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [file, out] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [], log = {};
// The students side by side, each in a phone of their own.
const walk = async (key) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${key}: ${e}`));
  const shot = async (name, full = false) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(out, `${key}-${name}.png`), fullPage: full });
    const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
    if (wide > 0) errors.push(`${key} ${name}: ${wide}px wider than the phone`);
  };
  const hero = async () => (await page.locator('.sc-hero').innerText()).replace(/\s+/g, ' ');
  /** Opens one of a scheme sheet's lines, if it isn't open. */
  const part = async (id) => { const b = page.locator(`.sk-${id} > .sk-head`); if (await b.count() && await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await page.waitForTimeout(350); } };
  const row = log[key] = { asked: [] };
  await page.goto(`file://${path.resolve(file)}#${key}`);
  await page.waitForSelector('.sc-hero', { timeout: 60000 });
  await page.evaluate(() => document.fonts?.ready);
  row.start = await hero(); row.lead = await page.locator('.sc-lead').first().innerText();
  // How long a tap takes to redraw the whole check, on this machine slowed six times to stand in for a cheap phone.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  row.tapMs = await page.evaluate(async () => { const b = document.querySelectorAll('.sc-seg button'); const t = performance.now(); b[1].click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); b[0].click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return Math.round((performance.now() - t) / 2); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await shot('1-start');
  await shot('1-start-full', true);
  const seen = new Set();
  for (let i = 0; i < 25 && await page.locator('.sc-ask, .sc-more-ask').count(); i++) {
    if (await page.locator('.sc-more-ask').count()) { row.folded = (row.folded ?? 0) + 1; if (row.folded === 1) await shot('3-folded'); await page.locator('.sc-more-ask').click(); }
    const ask = page.locator('.sc-ask');
    const title = (await ask.locator('h2').innerText()).trim(), n = (await ask.locator('.sc-ask-n').innerText()).trim();
    if (seen.has(title)) { errors.push(`${key}: asked twice: ${title}`); break; }
    seen.add(title);
    if (i === 1) await shot('2-question');
    if (/yearly income/.test(title)) {
      // One card: a range to tap, or the amount typed with commas and said in words. Asha types it, the others tap.
      if (key === 'asha') {
        await ask.locator('.sc-inc-box input').pressSequentially('390000');
        const got = [await ask.locator('.sc-inc-box input').inputValue(), await ask.locator('.sc-inc-words').innerText()].join(' | ');
        if (got !== '3,90,000 | ₹3.9 lakh a year') errors.push(`${key}: income typed reads ${got}`);
        await shot('2-income');
        await ask.locator('.sc-income button[type=submit]').click();
      } else await ask.locator('.sc-opt').filter({ hasText: '₹2.5 to 4.5 lakh' }).click();
    } else if (await ask.locator('.sc-set').count()) {
      const said = await ask.locator('.sc-set-row em').allInnerTexts();
      if (said.some((x) => !/^No( card)?$/.test(x.trim()))) errors.push(`${key}: a quick one didn't start at No: ${said}`);
      await shot('3-quick');
      if (key === 'asha') { await ask.locator('.sc-set-row > button').first().click(); await shot('3-quick-open'); await ask.locator('.sc-set-row .sc-opt').nth(1).click(); await shot('3-quick-changed'); }
      await ask.locator('.btn-primary').click();
    } else if (/any of these fit/.test(title)) { await shot('3-ticks'); await ask.locator('.btn-primary').click(); }
    else if (await ask.locator('.sc-num').count()) { await ask.locator('input').fill('86'); await ask.locator('button[type=submit]').click(); }
    else if (await ask.locator('.sc-opt').count()) {
      const want = /girl or a boy/.test(title) ? 'Girl' : /government school/.test(title) && key === 'fatima' ? 'Yes' : /hostel/.test(title) ? 'Yes' : null;
      const opt = want ? ask.locator('.sc-opt').filter({ hasText: want }) : ask.locator('.sc-opt').filter({ hasText: /^(No|No card|None of these|CBSE)$/ });
      await ((await opt.count()) ? opt.first() : ask.locator('.sc-opt').last()).click();
    } else await ask.locator('.link').filter({ hasText: 'Skip' }).click();
    await page.waitForTimeout(120);
    row.asked.push(`${n}: ${title} -> ${(await page.locator('.sc-hero p').innerText()).trim()}`);
  }
  row.end = await hero();
  await page.evaluate(() => scrollTo(0, 0));
  await shot('4-done');
  await shot('4-done-full', true);
  // The groups on "Anywhere" add up to the number on its tab.
  const tabN = Number(await page.locator('.sc-seg button').nth(0).locator('em').innerText());
  let sum = 0;
  for (const g of ['sure', 'likely', 'apply']) if (await page.locator(`#sc-${g} h2 em`).count()) sum += Number(await page.locator(`#sc-${g} h2 em`).innerText());
  if (tabN !== sum) errors.push(`${key}: the tab says ${tabN}, the groups add up to ${sum}`);
  // A scheme opens over the list and closes back to it.
  if (await page.locator('.sc-card').count()) {
    await page.locator('.sc-card').first().click();
    await shot('5-scheme');
    row.scheme = (await page.locator('.sheet').innerText()).slice(0, 1500);
    await page.locator('.sheet-foot .btn').click();
    if (await page.locator('.sheet').count()) errors.push(`${key}: the scheme did not close`);
  }
  await page.locator('.sc-seg button').nth(1).click();
  await shot('6-colleges');
  if (await page.locator('.sc-card, .aid-list-row').count()) {
    await page.locator('.sc-card, .aid-list-row').first().click();
    await shot('7-college');
    row.college = (await page.locator('.sheet').innerText()).slice(0, 900);
    row.collegeCards = await page.locator('.sheet .sc-card').count();
    if (await page.locator('.sheet .sc-card').count()) {
      await page.locator('.sheet .sc-card').first().click();
      await page.waitForTimeout(200);
      if (await page.locator('.sheet').count() !== 2) errors.push(`${key}: the scheme did not open over the college`);
      await page.locator('.sheet').last().locator('.sheet-foot .btn').click();
      if (await page.locator('.sheet').count() !== 1) errors.push(`${key}: closing the scheme left the college too`);
    }
    await page.locator('.sheet-foot .btn').click();
  }
  await page.locator('.sc-seg button').nth(2).click();
  await page.locator('.search-box input').fill('amity');
  await shot('8-find');
  row.find = (await page.locator('.sc-page').innerText()).slice(-900);
  await page.locator('.sc-seg button').nth(0).click();
  if (await page.locator('.sc-no-head').count()) { await page.locator('.sc-no-head').click(); await page.locator('.sc-no-head').scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 420)); await shot('9-not-for-you'); }
  if (await page.locator('#sc-later').count()) { row.later = await page.locator('#sc-later').innerText(); await page.locator('#sc-later').scrollIntoViewIfNeeded(); await shot('9-closed'); }
  row.tags = {};
  for (const x of await page.locator('.rb-band').allInnerTexts()) row.tags[x] = (row.tags[x] ?? 0) + 1;
  if (await page.locator('.sc-card:not(.g-no)').count() !== await page.locator('.sc-card:not(.g-no) > .rb').count()) errors.push(`${key}: a card without its ribbon`);
  // One of each kind of tag, in its own sheet.
  for (const k of ['soon', 'far', 'open', 'opens', 'closed', 'maybe', 'later', 'admission', 'own', 'unknown']) {
    for (const g of ['sure', 'likely', 'apply', 'ask', 'open', 'later']) { const b = page.locator(`#sc-${g} .btn-soft.btn-block`); if (await b.count()) await b.click(); }
    const card = page.locator(`.sc-card:has(> .rb-${k})`);
    if (!(await card.count())) continue;
    await card.first().scrollIntoViewIfNeeded();
    await shot(`12-card-${k}`);
    await card.first().click();
    // Closed, the five tiles and nothing else: what, who, courses, colleges, application process, all on one phone screen.
    row[`lines-${k}`] = await page.locator('.sk-head').allInnerTexts();
    if (row[`lines-${k}`].length !== 5) errors.push(`${key}: ${row[`lines-${k}`].length} lines on a sheet`);
    if (await page.locator('.sheet-body').evaluate((el) => { const last = [...el.querySelectorAll('.sk-head')].pop(); return last.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom; }) > 4) errors.push(`${key}: a closed sheet (${k}) does not fit one screen`);
    await shot(`12-lines-${k}`);
    await part('dates');
    row[`sheet-${k}`] = await page.locator('.rd-box').innerText();
    if (k === 'soon' || k === 'far') { if (!(await page.locator('.rd-box .sd-big').filter({ hasText: 'Last date to apply' }).count())) errors.push(`${key}: no last date on an open scheme's sheet`); }
    await shot(`12-sheet-${k}`);
    if (await page.locator('.ha').count()) { row[`how-${k}`] = await page.locator('.ha').innerText(); await page.locator('.ha').scrollIntoViewIfNeeded(); await shot(`12-how-${k}`); }
    await page.locator('.sheet-foot .btn').click();
  }
  // Nothing is said twice on a scheme's own sheet: no line of it reads the same as another.
  for (const n of [0, 1, 2]) {
    const c = page.locator('.sc-card:not(.g-no)').nth(n);
    if (!(await c.count())) break;
    await c.click();
    for (const id of ['gives', 'who', 'courses', 'colleges', 'dates']) { await part(id); if (n === 0) await shot(`14-open-${id}`); }
    await page.locator('.sk-body').evaluateAll((xs) => xs.forEach((x) => { x.hidden = false; }));
    const said = (await page.locator('.aid-sheet').evaluate((el) => { const hide = [...el.querySelectorAll('.sg-row')]; hide.forEach((x) => { x.style.display = 'none'; }); const t = el.innerText; hide.forEach((x) => { x.style.display = ''; }); return t; })).split('\n').map((x) => x.trim()).filter((x) => x.length > 24);
    const twice = said.filter((x, i) => said.indexOf(x) !== i);
    if (twice.length) errors.push(`${key}: said twice on one sheet: ${twice[0]}`);
    if (n === 0) row.sheet = said;
    await page.locator('.sheet-foot .btn').click();
  }
  // Follow one from its card, read its sheet part by part, look through its colleges, open one and come back to the same sheet,
  // then find it on the Alerts screen and come back from there.
  // One with a date to come, where there is one.
  const dated = page.locator('.sc-with-bell:has(.rb-later .rb-day)').filter({ hasText: 'Likely' });
  const card = (await dated.count()) ? dated.first() : page.locator('.sc-with-bell').first();
  const bell = card.locator('.fs-bell');
  if (await bell.count()) {
    await page.evaluate(() => scrollTo(0, 0));
    const box = await bell.boundingBox();
    if (box.width < 44 || box.height < 44) errors.push(`${key}: the bell is ${box.width} by ${box.height}`);
    await bell.click();
    if (await page.locator('.sheet').count()) errors.push(`${key}: the bell opened the scheme`);
    if (await bell.getAttribute('aria-pressed') !== 'true') errors.push(`${key}: the bell did not turn on`);
    await bell.scrollIntoViewIfNeeded();
    await shot('15-bell');
    await card.locator('.sc-card').click();
    const name = await page.locator('.sheet-head h2').innerText();
    await part('dates');
    if (!/Alerts on/.test(await page.locator('.fs-btn').innerText())) errors.push(`${key}: the sheet doesn't know the alerts are on`);
    row.dates = await page.locator('.rd-box').innerText();
    await part('gives');
    row.count = await page.locator('.sa, .sa-said').count() ? await page.locator('.sa, .sa-said').first().innerText() : null;
    await shot('15-count');
    await part('colleges');
    row.covers = await page.locator('.sk-colleges').innerText();
    await shot('15-covers');
    const all = page.locator('.aid-sheet .sg-open');
    if (await all.count()) {
      await all.click();
      await shot('15-all');
      await page.locator('.sheet').last().locator('input').fill('institute');
      await page.waitForTimeout(150);
      row.found = (await page.locator('.sheet').last().locator('.sg-more').first().innerText()).slice(-30);
      await page.locator('.sheet').last().locator('input').fill('');
      await page.waitForTimeout(150);
      await page.locator('.sheet').last().locator('button.sg-row').first().click();
      await page.waitForTimeout(500);
      if (await page.locator('.sheet').count()) errors.push(`${key}: the college page did not open`);
      await page.locator('.topbar .icon-btn').first().click();
      await page.waitForTimeout(400);
      if (await page.locator('.sheet').count() !== 2 || await page.locator('.sheet-head h2').first().innerText() !== name) errors.push(`${key}: Back from the college lost the scholarship`);
      await page.locator('.sheet').last().locator('.sheet-foot .btn').click();
      if (await page.locator('.sheet').count() !== 1) errors.push(`${key}: closing the college list left the wrong sheets`);
    }
    await page.locator('.sheet-foot .btn').click();
    // Home, then Alerts.
    await page.locator('.tabbar button').first().click();
    await page.waitForTimeout(300);
    await page.locator('button.link').filter({ hasText: 'All dates' }).click();
    await page.waitForTimeout(300);
    const mine = page.locator('.follow-row .link').filter({ hasText: name });
    if (!(await mine.count())) errors.push(`${key}: the followed scholarship is not on the Alerts screen`);
    else {
      row.alerts = await page.locator('.page').innerText();
      if (/Last date to apply/.test(row.dates) && !/Not known yet\s*$/.test(row.dates) && !(await page.locator('.tl-scheme').count())) errors.push(`${key}: its dates are not under Coming up`);
      await shot('16-alerts', true);
      await mine.first().click();
      await page.waitForTimeout(400);
      if (await page.locator('.sheet-head h2').innerText() !== name) errors.push(`${key}: Alerts opened another scheme`);
      await page.locator('.sheet-foot .btn').click();
      await page.waitForTimeout(300);
      if (!(await page.locator('.follow-row').count())) errors.push(`${key}: closing it did not go back to Alerts`);
    }
    await page.locator('.topbar .icon-btn').first().click();
    await page.waitForTimeout(200);
    if (await page.locator('.tabbar button').filter({ hasText: 'Scholarships' }).count()) await page.locator('.tabbar button').filter({ hasText: 'Scholarships' }).click();
    else await page.locator('button').filter({ hasText: 'Scholarships' }).first().click();
    await page.waitForSelector('.sc-hero');
    if (await page.locator('.sheet').count()) errors.push(`${key}: a sheet opened by itself`);
    await page.locator('.sc-seg button').nth(0).click();
    if (await page.locator('.sc-no-head').count()) await page.locator('.sc-no-head').click();
  }
  // Another admission year brings that year's dates, and the student stays on the list.
  row.season = await page.locator('.sc-season').innerText();
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('.sc-season').click();
  await shot('14-season');
  await page.locator('.sheet .choice').nth(2).click();
  await page.locator('.sheet-foot .btn').click();
  await page.waitForTimeout(400);
  row.joined = { season: await page.locator('.sc-season').innerText(), lead: await page.locator('.sc-lead').first().innerText(), tags: {} };
  for (const x of await page.locator('.rb-band').allInnerTexts()) row.joined.tags[x] = (row.joined.tags[x] ?? 0) + 1;
  await shot('14-joined-full', true);
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('.sc-season').click();
  await page.locator('.sheet .choice').nth(key === 'meera' ? 1 : 0).click();
  await page.locator('.sheet-foot .btn').click();
  await page.waitForTimeout(300);
  if (await page.locator('.sc-card.g-no').count()) { await page.locator('.sc-card.g-no').first().click(); await shot('13-why-no'); await page.locator('.sheet-foot .btn').click(); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('.sc-used').click();
  await shot('10-used');
  // The income opens from the answers, already filled in, and closes back to the same list.
  await page.locator('.sc-used-list .chip').filter({ hasText: /lakh/ }).first().click();
  await shot('10-income-again');
  if (await page.locator('.sheet .sc-inc-box').count() !== 1 || (key === 'asha' ? await page.locator('.sheet .sc-inc-box input').inputValue() !== '3,90,000' : await page.locator('.sheet .sc-opt.on').count() !== 1)) errors.push(`${key}: the income sheet doesn't show the saved answer`);
  await page.locator('.sheet .sc-opt').nth(2).click();
  await page.waitForTimeout(200);
  if (await page.locator('.sheet').count()) errors.push(`${key}: the income sheet did not close`);
  if ((await page.locator('.sc-ask h2').allInnerTexts()).some((x) => /income/.test(x))) errors.push(`${key}: income asked again`);
  // The college page, where the same scholarships come off the cost, and back to the same list.
  await page.locator('.sc-seg button').nth(1).click();
  if (await page.locator('.aid-list-row').count()) {
    await page.locator('.aid-list-row').first().click();
    await page.locator('.sheet .link').filter({ hasText: 'Open the college page' }).click();
    await page.waitForTimeout(600);
    if (await page.locator('.aid-cost').count()) {
      await page.locator('.aid-cost').scrollIntoViewIfNeeded();
      row.page = await page.locator('.aid-cost').innerText();
      await shot('11-college-page');
    } else errors.push(`${key}: no cost card on the college page`);
  }
  await ctx.close();
};
await Promise.all(['asha', 'ravi', 'fatima', 'arjun', 'meera'].map(walk));
writeFileSync(path.join(out, 'walk.json'), JSON.stringify({ log, errors }, null, 1));
for (const [k, r] of Object.entries(log)) { console.log(`\n${k}\n  start: ${r.start}`); r.asked.forEach((x) => console.log('   ', x)); console.log('  end:', r.end); }
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
if (errors.length) process.exitCode = 1;
