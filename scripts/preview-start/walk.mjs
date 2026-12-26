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
    await tap(page.locator('.es-pick').filter({ hasText: /^Class 12/ }));
    await tap(page.locator('.es-pick').filter({ hasText: /^Engineering/ }));
    await type(page.locator('.es-input'), 'Aarav');
  } else if (/Your state and category/i.test(title)) {
    await shot(`${title} (as it opens)`, false);
    await type(page.locator('.state-picker input'), 'Maha');
    await tap(page.locator('.state').filter({ hasText: 'Maharashtra' }));
    await tap(page.locator('.es-pick').filter({ hasText: /^General/ }));
  }
  if (/send your alerts/i.test(title) && !(await page.locator('.pitch').count())) await type(page.locator('.phone-input input'), '9000000101');
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  await shot(title);
  // The last screen also takes a number, then goes on without it: nothing of it may be saved.
  if (/You're all set/i.test(title)) {
    if (await page.locator('.pitch-wa').count()) await page.locator('.pitch-wa').click();
    await page.locator('.phone-input input').fill('9000000101');
    if (await page.locator('.consent input').isChecked()) errors.push('WhatsApp is ticked before the student chose it');
    await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
    await shot(`${title} (with a number)`, false);
    const skip = page.locator('.wizard-foot .btn-ghost');
    if (await skip.count()) { await tap(skip); continue; }
    await page.locator('.phone-input input').fill('');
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
if (/easy|after/.test(name) && saved.profile?.phone) errors.push('A number the student skipped was saved');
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
writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ name, ...start, shots, errors }, null, 1));
console.log(name, JSON.stringify(start), errors.length ? `ERRORS ${errors.join(' | ')}` : 'no errors');
for (const s of shots) console.log(' ', s.file, s.label, `${s.screens_tall} phone heights`);
await browser.close();
if (errors.length) process.exitCode = 1;
