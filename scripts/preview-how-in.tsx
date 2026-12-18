// Builds one self-contained HTML page that shows the college page's "How to get in" section for a few real colleges,
// with live data from college_admission_routes, so the section can be looked at before it ships. Run by
// .github/workflows/preview-how-in.yml on the how-to-get-in branch; prints the page to stdout. Nothing is published.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { LIVE_KEY, LIVE_URL } from '../src/lib/live';
import { parseRoutes, routesFor } from '../src/lib/howIn';
import { RouteCard } from '../src/screens/HowToGetIn';

const COLLEGES: [number, string][] = [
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
    const head = routes.length > 1 ? `How to get in (${routes.length} ways)` : 'How to get in';
    const lead = routes.length > 1 ? `<p class="small muted how-lead">This college fills seats in ${routes.length} ways. You can try more than one.</p>` : '';
    const cards = routes.map((r) => renderToStaticMarkup(<RouteCard r={r} open />)).join('');
    parts.push(`<div class="phone"><p class="college">${name}</p><section class="section"><div class="section-head"><h2>${head}</h2></div>${lead}${cards}</section></div>`);
  }
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  process.stdout.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>How to get in: preview</title>
<meta name="claude:search" content="A preview of the How to get in section of a college page in a student college app. Each college shows its admission routes as cards with the exams it takes, the steps to follow, who can apply and the documents to keep ready.">
<style>${css}
body{background:#e9edf3;margin:0}
.wrap{display:flex;flex-wrap:wrap;gap:20px;justify-content:center;padding:20px 12px 40px}
.intro{max-width:820px;margin:0 auto;padding:24px 16px 0;font:15px/1.5 system-ui,sans-serif;color:#13233a}
.intro h1{font-size:28px;line-height:1.1;margin:0 0 8px}
.phone{width:min(390px,100%);background:var(--bg);border-radius:22px;padding:14px 14px 4px;box-shadow:0 6px 24px rgba(19,35,58,.12)}
.college{font-weight:700;font-size:16px;margin:4px 0 10px}
</style></head><body>
<div class="intro"><h1>How to get in, on the college page</h1><p>Real data for five colleges, as each would show on its page for an engineering student. On the phone each route's steps fold behind a "See the steps" button; here every route is shown open. It sits under "Exams that lead here".</p></div>
<div class="wrap">${parts.join('')}</div></body></html>`);
}
void main();
