// Pulls the whole public college-finder data set (every college, exam, date, scholarship and the latest cutoffs of
// every counselling route) into data/full/snapshot.json, so the app ships with all of it, not only the sample.
// Runs in the APK build (GitHub Actions), with the same read-only publishable key the app uses. If it fails,
// scripts/build-data.mjs bundles the sample as before. Run: npx vite-node scripts/pull-full.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { EXAM_INPUTS } from '../src/lib/data';
import { addAbout, addAwards, addCoverage, addHowTo, addOwn, addQuality, addRounds, aggregateCutoffs, applyFees, FEE_SELECT, LIVE_KEY, LIVE_URL, toCollege, toEvent, toExam, toScholarship, type CutoffRow, type FeeRow } from '../src/lib/live';
import type { CalEvent, Route, Scholarship, Unit } from '../src/lib/types';

const PAGE = 1000;
// Every route in college-finder's cutoffs table on 12 Dec 2026, plus any the app's exams feed.
const ROUTES = [
  'AEEE (own test)', 'AILET', 'AP EAPCET', 'BITSAT (own test)', 'CLAT', 'COMEDK', 'DU CSAS (CUET UG)', 'DU CSAS B.Com (CUET UG)',
  'GGSIPU', 'Gujarat ACPC', 'HBTU', 'IISc BS (IAT)', 'IISER IAT', 'JAC Chandigarh', 'JAC Delhi', 'JIPMAT', 'JoSAA (IIT)',
  'JoSAA (NIT/IIIT/GFTI)', 'KCET (KEA)', 'KEAM', 'Maharashtra CAP', 'Maharashtra CAP (AI, JEE Main)', 'MET (own test)', 'MMMUT',
  'MCC (NEET UG)', 'MP DTE', 'NID DAT', 'NIFT', 'SRMJEEE (own test)', 'TG EAPCET', 'TNEA', 'UCEED', 'UPTAC', 'VITEEE (own test)', 'WBJEE',
  'WBJEE (JEE Main seats)',
];
const CATS = ['OPEN', 'OBC', 'SC', 'ST', 'EWS'];

async function get<T>(path: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${LIVE_URL}/${path}`, { headers: { apikey: LIVE_KEY, Accept: 'application/json' } });
    if (res.ok) return (await res.json()) as T;
    if (attempt >= 3) throw new Error(`college-finder answered ${res.status} for ${path.split('?')[0]}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}
async function getAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await get<T[]>(`${path}&limit=${PAGE}&offset=${offset}`);
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}
const q = encodeURIComponent;
const inList = (v: string[]) => `in.(${v.map((s) => `"${s}"`).join(',')})`;

function unitOf(u: string): Unit | null {
  const x = u.replace(':', '');
  return (['rank', 'pct', 'mark', 'score390', 'score250', 'score400'] as string[]).includes(x) ? (x as Unit) : null;
}

const exams = (await getAll<Parameters<typeof toExam>[0]>('exams?select=name,apply,exam_date,result_date,conf,note,pool,source&order=name')).map(toExam);
const events = (await getAll<Parameters<typeof toEvent>[0]>('calendar_events?select=id,kind,date,conf,label,exams,source&order=date,id'))
  .map(toEvent).filter((e): e is CalEvent => e != null);
const scholarships = (await getAll<Parameters<typeof toScholarship>[0]>('scholarships?select=id,name,level,state,college_id,tiers,url&order=id'))
  .map(toScholarship).filter((s): s is Scholarship => s != null);
// Which colleges each government scheme covers, so a first open before live data arrives doesn't show closed schemes.
await addCoverage(fetch, scholarships);
// This year's application dates, for the open, closing soon and closed tags.
await addRounds(fetch, scholarships);
await addHowTo(fetch, scholarships);
await addAwards(fetch, scholarships);
await addAbout(fetch, scholarships);
const colleges = (await getAll<Parameters<typeof toCollege>[0]>(
  'colleges?select=id,name,city,state,tier,nirf,nirf_rank,median_salary_lpa,placement_pct,fee_4yr_lakh&order=id',
)).map(toCollege).filter((c) => c.name);
// Fee labels (how sure, years, source) and estimates for colleges with no published fee. Optional: an older server
// without them leaves fees as they were.
try {
  applyFees(colleges, await getAll<FeeRow>(`colleges?select=${FEE_SELECT}&order=id`));
} catch {
  console.log('no fee labels on the server yet; fees stay as they were');
}

// Who runs each college, for the schemes that cover only some kinds of college.
await addOwn(fetch, colleges);
await addQuality(fetch, colleges);

const catFilter = inList(CATS.flatMap((k) => [k, `${k}|H`, `${k}|O`, `${k}|S`]));
const routes: Route[] = [];
const rows: CutoffRow[] = [];
for (const route of [...new Set([...ROUTES, ...EXAM_INPUTS.flatMap((e) => e.routes)])].sort()) {
  const latest = await get<{ year: number; unit: string }[]>(`cutoffs?select=year,unit&route=eq.${q(route)}&order=year.desc&limit=1`);
  const unit = latest.length ? unitOf(latest[0].unit) : null;
  if (!unit) continue;
  const year = latest[0].year;
  const got = await getAll<CutoffRow>(
    `cutoffs?select=route,college_id,program,quota,category,closing,unit&route=eq.${q(route)}&year=eq.${year}&female=not.is.true&category=${q(catFilter)}&order=college_id,program`,
  );
  rows.push(...got);
  routes.push({ name: route, unit, year });
}
const known = new Set(colleges.map((c) => c.id));
const cutoffs = aggregateCutoffs(rows).filter((c) => known.has(c.c));

if (exams.length < 40 || colleges.length < 1000 || cutoffs.length < 1000) throw new Error('the pull looks too small; keeping the sample');
mkdirSync(new URL('../data/full/', import.meta.url), { recursive: true });
const at = new Date().toISOString().slice(0, 10);
writeFileSync(new URL('../data/full/snapshot.json', import.meta.url), JSON.stringify({ at, colleges, routes, cutoffs, exams, events, scholarships }));
console.log(`pulled ${colleges.length} colleges, ${routes.length} routes, ${cutoffs.length} cutoffs, ${exams.length} exams, ${events.length} dates, ${scholarships.length} scholarships`);

// NIRF ranks per list, refreshed into the bundled copy (src/data/nirf.json). Optional: on any problem the committed copy stays.
try {
  const nirf = await getAll<{ college_id: number; list: string; year: number; rank: number | null; band: string | null }>('nirf_ranks?select=college_id,list,year,rank,band&order=college_id');
  const year = Math.max(...nirf.map((r) => r.year));
  const ranks: Record<string, [string, number | string][]> = {};
  for (const r of nirf) if (r.year === year && (r.rank ?? r.band) != null) (ranks[String(r.college_id)] ??= []).push([r.list, (r.rank ?? r.band)!]);
  if (Object.keys(ranks).length < 500) throw new Error('too few NIRF ranks');
  writeFileSync(new URL('../src/data/nirf.json', import.meta.url), JSON.stringify({ year, ranks }));
  console.log(`pulled NIRF ${year} ranks for ${Object.keys(ranks).length} colleges`);
} catch (e) {
  console.log(`kept the bundled NIRF ranks: ${(e as Error).message}`);
}
