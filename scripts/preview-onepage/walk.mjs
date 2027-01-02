// Presses every college, section and view in the preview and checks each against the same view opened fresh.
import { chromium } from 'playwright';
const url = `file://${process.argv[2]}`, b = await chromium.launch({ channel: 'chrome' }), bad = [];
const open = async (h = '') => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', (e) => bad.push(`error ${h}: ${e.message}`)); await p.goto(url + h); await p.waitForSelector('.ca-list'); return p; };
const text = async (p) => { let t = '', n; for (let i = 0; i < 12; i++) { await p.waitForTimeout(150); n = (await p.textContent('.app')) ?? ''; if (n === t) break; t = n; } return t.replace(/\s+/g, ' '); };
const p = await open(), groups = await p.$$eval('.pv-bar select option', (o) => o.map((x) => x.value));
let n = 0;
for (let g = 0; g < groups.length; g++) {
  await p.selectOption('.pv-bar select', groups[g]);
  const secs = await p.$$eval('.pv-row:not(.pv-mode) button', (x) => x.map((y) => y.textContent));
  for (let s = 0; s < secs.length; s++) for (const m of [0, 1, 0]) {
    await p.click(`.pv-row:not(.pv-mode) button:nth-child(${s + 1})`);
    await p.click(`.pv-mode button:nth-child(${m + 1})`);
    const got = await text(p), q = await open(`#${m ? 'now' : 'one'}-${g}-${secs[s] === 'Science' ? 'sciences' : secs[s].toLowerCase()}`), want = await text(q);
    await q.context().close(); n++;
    if (got !== want) { let i = 0; while (got[i] === want[i]) i++; bad.push(`differs ${g} ${secs[s]} ${m ? 'now' : 'one'}: …${got.slice(i - 40, i + 90)}… fresh …${want.slice(i - 40, i + 90)}…`); }
  }
}
const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(`${n} views pressed, ${bad.length} problems, ${wide} px too wide`); bad.slice(0, 20).forEach((x) => console.log(x));
await b.close();
