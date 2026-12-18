// Builds one self-contained HTML page that shows the college page's "How to get in" section for a few real colleges,
// with live data from college_admission_routes, so the section can be looked at before it ships. Run by
// .github/workflows/preview-how-in.yml on the how-to-get-in branch; prints the page to stdout. Nothing is published.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { LIVE_KEY, LIVE_URL, parseApplyWindows } from '../src/lib/live';
import { parseRoutes, routesFor } from '../src/lib/howIn';
import { HowInBody } from '../src/screens/HowToGetIn';

const COLLEGES: [number, string][] = [
  [138, 'Delhi Technological University'],
  [142, 'IIIT-Delhi'],
  [2272, 'Plaksha University'],
  [2331, 'KIIT, Bhubaneswar'],
  [1629, 'Chaitanya Bharathi Institute of Technology, Hyderabad'],
  [901, 'R.V. College of Engineering, Bengaluru'],
  [51, 'NIT Warangal'],
  [1690, 'Mahindra University, Hyderabad'],
  [1879, 'Gayatri Vidya Parishad College of Engineering, Visakhapatnam'],
];

async function main() {
  const parts: string[] = [];
  for (const [id, name] of COLLEGES) {
    const res = await fetch(`${LIVE_URL}/rpc/college_admission_routes?cid=${id}`, { headers: { apikey: LIVE_KEY, Accept: 'application/json' } });
    const routes = routesFor(parseRoutes(await res.json()), 'Engineering');
    const ap = await fetch(`${LIVE_URL}/rpc/college_application_dates?cid=${id}`, { headers: { apikey: LIVE_KEY, Accept: 'application/json' } });
    const apply = parseApplyWindows(await ap.json());
    const body = renderToStaticMarkup(<HowInBody cid={id} routes={routes} apply={apply} category="OPEN" mine={["JEE Main"]} staticAll />);
    parts.push(`<div class="phone"><p class="college">${name}</p>${body}</div>`);
  }
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  process.stdout.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>How to get in: preview</title>
<meta name="claude:search" content="A preview of the How to get in section of a college page in a student college app: who can apply, then a pill for each exam or other way in; a picked pill shows its cutoff at the college, a timeline of steps, then fees, documents and tips.">
<style>${css}
body{background:#e9edf3;margin:0}
.wrap{display:flex;flex-wrap:wrap;gap:20px;justify-content:center;padding:20px 12px 40px}
.intro{max-width:820px;margin:0 auto;padding:24px 16px 0;font:15px/1.5 system-ui,sans-serif;color:#13233a}
.intro h1{font-size:28px;line-height:1.1;margin:0 0 8px}
.phone{width:min(390px,100%);background:var(--bg);border-radius:22px;padding:14px 14px 4px;box-shadow:0 6px 24px rgba(19,35,58,.12)}
.college{font-weight:700;font-size:16px;margin:4px 0 10px}
</style></head><body>
<div class="intro"><h1>How to get in, on the college page</h1><p>Real data for seven colleges, as each would show on its page for a General category engineering student who told the app they are taking JEE Main (ticked pill). Who can apply comes first. Tap an exam pill to see its cutoff at that college, the timeline, then fees and other details. Dashed pills are ways in without an entrance exam. Where exams lead to different courses (DTU, IIIT-Delhi), a course list sits above the pills: pick a course to see only its exams, and each exam says which courses it leads to. A college's own application dates come first in the timeline. In the timeline, dates that are over fade, dates open now or in the next 7 days stand out, and dates marked Tentative are last cycle's because this cycle's are not out yet. Exams the student has not mentioned end with a question about alerts and the shortlist. The section sits under "Exams that lead here".</p></div>
<div class="wrap">${parts.join('')}</div>
<script>document.querySelectorAll('.phone').forEach(function(ph){var sel=ph.querySelector('.how-course-select');if(sel){sel.addEventListener('change',function(){var c=sel.value;var first=null;ph.querySelectorAll('.how-pills .chip').forEach(function(b){var l=b.getAttribute('data-courses')||'*';var ok=!c||l==='*'||l.split('|').indexOf(c)>=0;b.hidden=!ok;if(ok&&!first)first=b;});var on=ph.querySelector('.how-pills .chip-on');if((!on||on.hidden)&&first)first.click();});}ph.querySelectorAll('.how-pills .chip').forEach(function(b){b.addEventListener('click',function(){var k=b.getAttribute('data-way');ph.querySelectorAll('.how-pills .chip').forEach(function(x){x.classList.toggle('chip-on',x===b);x.setAttribute('aria-selected',String(x===b));});ph.querySelectorAll('.way-panel').forEach(function(p){p.hidden=p.getAttribute('data-way')!==k;});});});});</script></body></html>`);
}
void main();
