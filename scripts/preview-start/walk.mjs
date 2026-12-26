// Walks the start of a preview page the way a new student would, by its main buttons, and takes a phone-size picture of
// every screen until Home settles. Works on the old and the short start alike, so the two can be compared.
// node scripts/preview-start/walk.mjs <page.html> <out dir> <name>
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [file, out, name] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const shots = [];
let taps = 0, typed = 0;
const shot = async (label, count = true) => {
  await page.waitForTimeout(450);
  const f = `${name}-${String(shots.length + 1).padStart(2, '0')}.png`;
  await page.screenshot({ path: path.join(out, f) });
  const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  const tall = await page.evaluate(() => Math.round((document.scrollingElement.scrollHeight / innerHeight) * 10) / 10);
  if (wide > 0) errors.push(`${label}: ${wide}px wider than the phone`);
  shots.push({ file: f, label, count, screens_tall: tall });
};
const tap = async (loc) => { await loc.first().click({ timeout: 8000 }); taps++; await page.waitForTimeout(120); };
const type = async (loc, v) => { await loc.first().fill(v); typed++; await page.waitForTimeout(120); };
const btn = (re) => page.locator('button').filter({ hasText: re });
const cont = page.locator('.wizard-foot .btn-primary');

await page.goto(`file://${path.resolve(file)}`);
await page.waitForSelector('.welcome', { timeout: 60000 });
await page.evaluate(() => document.fonts?.ready);
await shot('Welcome');
await tap(page.locator('.welcome-cta .btn-primary'));
for (let i = 0; i < 30; i++) {
  if (await page.locator('main.screen').count()) break;
  if (await page.locator('.finding').count()) { await page.waitForSelector('main.screen', { timeout: 15000 }); break; }
  const title = (await page.locator('.q-title').first().innerText()).trim();
  if (await page.locator('.demo').count()) { await shot(`Example: ${title}`); await tap(cont); continue; }
  if (/what should we call you/i.test(title)) await type(page.locator('.big-input'), 'Aarav');
  else if (/Where are you in school/i.test(title)) await tap(btn(/^Class 12/));
  else if (/What do you want to study/i.test(title)) await tap(btn(/^Engineering/));
  else if (/Which state are you from/i.test(title)) { await type(page.locator('.state-picker input'), 'Maha'); await tap(page.locator('.state').filter({ hasText: 'Maharashtra' })); }
  else if (/Which category/i.test(title)) await tap(btn(/^General/));
  else if (/Which branch/i.test(title)) await tap(btn(/^Computer Science/));
  else if (/after college/i.test(title)) await tap(btn(/^Good placements/));
  else if (/family spend/i.test(title)) await tap(btn(/^₹5 to 10/));
  else if (/entrance exams|Which exams are you/i.test(title)) await tap(page.locator('.ep-tile').filter({ hasText: 'MHT CET' }));
  else if (/Tell us about you/i.test(title)) {
    await shot(`${title} (as it opens)`, false);
    await type(page.locator('.es-input'), 'Aarav');
    await tap(page.locator('.es-pick').filter({ hasText: /^Class 12/ }));
    await tap(page.locator('.es-pick').filter({ hasText: /^Engineering/ }));
  } else if (/Your state and category/i.test(title)) {
    await shot(`${title} (as it opens)`, false);
    await type(page.locator('.state-picker input'), 'Maha');
    await tap(page.locator('.state').filter({ hasText: 'Maharashtra' }));
    await tap(page.locator('.es-pick').filter({ hasText: /^General/ }));
  }
  if (/send your alerts/i.test(title) && !(await page.locator('.pitch').count())) await type(page.locator('.phone-input input'), '9000000101');
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  await shot(title);
  // The last screen needs the number, and takes one WhatsApp choice.
  if (/You're all set/i.test(title)) {
    await cont.click();
    if (!(await page.locator('.wizard .phone-input').count())) errors.push('The start ended without a number');
    if (!(await page.locator('.phone-input input').evaluate((e) => e === document.activeElement))) errors.push('The button does not lead to the number');
    await type(page.locator('.phone-input input'), '+91 90000 00101');
    const box = await page.locator('.phone-input input').inputValue();
    if (box !== '9000000101') errors.push(`A pasted +91 number became "${box}"`);
    if (await page.locator('.wizard input[type="checkbox"]').count()) errors.push('A second consent is asked');
    await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
    const wa = await page.locator('.es-wa-card').boundingBox(), foot = await page.locator('.wizard-foot').boundingBox();
    if (wa.y + wa.height > foot.y) errors.push(`The WhatsApp choice is ${Math.round(wa.y + wa.height - foot.y)}px under the button`);
    await shot(`${title} (with a number)`, false);
  }
  // CC v2 before: "How should we keep you on track?" has two big choices in place of a button.
  if (!(await cont.count())) { await tap(page.locator('.pitch-app')); continue; }
  await tap(cont);
}
await page.waitForSelector('main.screen');
await page.waitForTimeout(700);
let guide = 0;
while (await page.locator('.tour').count()) { guide++; await shot(`Guide ${guide} over the app`); await tap(page.locator('.tour .btn-primary')); await page.waitForTimeout(400); }
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('college-counsellor:v1') ?? '{}'));
if (/easy|after/.test(name) && (saved.profile?.phone !== '9000000101' || saved.profile?.whatsapp)) errors.push(`Number or WhatsApp saved wrong: ${saved.profile?.phone} ${saved.profile?.whatsapp}`);
if (Object.keys(saved.profile?.scores ?? {}).join() !== 'JEE Main,MHT CET' || saved.profile?.homeState !== 'Maharashtra' || saved.profile?.classLevel !== '12') errors.push(`Answers not saved: ${JSON.stringify(saved.profile)}`);
const start = { screens: shots.filter((s) => s.count).length, taps, typed };
await shot('Home', false);
await page.locator('.tabbar button').filter({ hasText: 'Colleges' }).click();
await shot('Colleges, first visit', false);
if (await page.locator('.es-later').count()) {
  await page.locator('.tab-tip button').click();
  await page.waitForTimeout(300);
  if (await page.locator('.tab-tip').count()) errors.push('"Got it" does not close the tip');
  await page.locator('.es-later .btn-primary').click();
  await shot('Asked later, in place', false);
}
// The short start again, without pictures, for the other ways to end it.
const again = async (end) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const q = await c.newPage();
  q.on('pageerror', (e) => errors.push(String(e)));
  await q.goto(`file://${path.resolve(file)}`);
  await q.locator('.welcome-cta .btn-primary').click();
  const pick = (re) => q.locator('.es-pick').filter({ hasText: re }).click();
  const on = () => q.locator('.wizard-foot .btn-primary').click();
  await pick(/^Class 12/); await pick(/^Engineering/); await on();
  await q.locator('.state-picker input').fill('Maha'); await q.locator('.state').filter({ hasText: 'Maharashtra' }).click();
  await pick(/^General/); await on(); await on();
  await end(q);
  await q.waitForSelector('main.screen', { timeout: 15000 });
  await q.waitForTimeout(600);
  const kept = await q.evaluate(() => JSON.parse(localStorage.getItem('college-counsellor:v1') ?? '{}').profile ?? {});
  return { q, c, kept };
};
if (/easy|after/.test(name)) {
  const yes = await again(async (q) => {
    await q.locator('.es-wa-card').click();
    const box = q.locator('.phone-input input');
    await box.pressSequentially('919000000101');
    if (await box.inputValue() !== '9000000101') errors.push(`Typing 91 and the number gave "${await box.inputValue()}"`);
    await box.press('5');
    if (await box.inputValue() !== '9000000101') errors.push('An eleventh digit was kept');
    await box.fill('90000');
    await q.locator('.wizard-foot .btn-primary').click(); await q.waitForTimeout(300);
    if (!(await box.count())) errors.push('A half-typed number was saved');
    await box.fill('09000000101');
    await q.locator('.wizard-foot .btn-primary').click();
  });
  if (yes.kept.phone !== '9000000101' || yes.kept.whatsapp !== true || !yes.kept.whatsappAt) errors.push(`The WhatsApp yes was not recorded: ${JSON.stringify(yes.kept)}`);
  await yes.c.close();
  // CC v2: the scholarships tile, tapped before the number is in, leads to the number, then opens Scholarships, with Home behind it.
  const sch = await again(async (q) => {
    if (!(await q.locator('.sch-hook').count())) { await q.locator('.phone-input input').fill('9000000101'); await q.locator('.wizard-foot .btn-primary').click(); return; }
    q.told = await q.locator('.sch-hook-n strong').innerText();
    await q.locator('.sch-hook').click(); await q.waitForTimeout(200);
    if (!(await q.locator('.phone-input input').evaluate((e) => e === document.activeElement))) errors.push('The scholarships tile does not lead to the number');
    await q.locator('.phone-input input').fill('9000000101');
    await q.locator('.wizard-foot .btn-primary').click();
  });
  if (sch.kept.whatsapp) errors.push('WhatsApp was turned on without the student choosing it');
  if (sch.q.told) {
    const text = (await sch.q.locator('.hero-stat').innerText()).replace(/\s+/g, ' ');
<<<<<<< HEAD
    const [yes1, more] = [Number(/for you (\d+)/i.exec(text)?.[1]), Number(/and (\d+) more/i.exec(text)?.[1])];
=======
    const [yes1, more] = [Number(/for you (\d+)/i.exec(text)?.[1]), Number(/and (\d+) more/i.exec(text)?.[1] ?? 0)];
>>>>>>> easy-start
    if (yes1 + more !== Number(sch.q.told)) errors.push(`The tile says ${sch.q.told}, Scholarships says "${text}"`);
    await sch.q.screenshot({ path: path.join(out, `${name}-scholarships.png`) });
    await sch.q.locator('button[aria-label="Back"]').click(); await sch.q.waitForTimeout(500);
    if (!(await sch.q.locator('.tabbar button.on').filter({ hasText: 'Home' }).count())) errors.push('Back from Scholarships does not land on Home');
  }
  await sch.c.close();
}
writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ name, ...start, shots, errors }, null, 1));
console.log(name, JSON.stringify(start), errors.length ? `ERRORS ${errors.join(' | ')}` : 'no errors');
for (const s of shots) console.log(' ', s.file, s.label, `${s.screens_tall} phone heights`);
await browser.close();
if (errors.length) process.exitCode = 1;
