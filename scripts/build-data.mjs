// Turns the raw snapshot files in data/raw into src/data/dataset.json.
// The raw files were pulled read-only from the college-finder database on 2026-12-11.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const raw = (f) => readFileSync(new URL(`../data/raw/${f}`, import.meta.url), 'utf8').split('\n').filter(Boolean);
const num = (s) => (s === '' || s == null ? null : Number(s));

function kindOf(name, type) {
  if (/All India Institute of Medical Sciences|^AIIMS\b/i.test(name)) return 'AIIMS';
  if (/Medical|Dental|Health Sciences/i.test(name) && /\bGovernment\b|\bGovt\.?\b|^GMC\b/i.test(name)) return 'Government';
  if (/National Institute of Design/i.test(name)) return 'NID';
  if (/National Institute of Fashion Technology|^NIFT\b/i.test(name)) return 'NIFT';
  if (/National Law (University|School)|NALSAR|Law University|University of Law/i.test(name)) return 'NLU';
  if (/Indian Institute of Science Education/i.test(name)) return 'IISER';
  if (/^Indian Institute of Science\b/i.test(name)) return 'IISc';
  if (type) {
    if (type.startsWith('IIT')) return 'IIT';
    if (type.startsWith('NIT')) return 'NIT';
    if (type.startsWith('IIIT')) return 'IIIT';
    if (type === 'Private') return 'Private';
    return 'Government';
  }
  if (/Indian Institute of Technology/.test(name)) return 'IIT';
  if (/National Institute of Technology/.test(name)) return 'NIT';
  if (/Indian Institute of Information Technology|Information Technology Design/.test(name)) return 'IIIT';
  if (/University|Institute|College/.test(name) && /Deemed|Private|Vidyapeeth|Amity|Manipal|Symbiosis/.test(name)) return 'Private';
  return 'Other';
}

const colleges = [...raw('colleges.txt'), ...raw('stream-colleges.txt')].map((l) => {
  const [id, name, city, state, tier, nirf, salary, placement, fee, own, type] = l.split('|');
  return {
    id: Number(id), name: name.replace(/\s+/g, ' ').replace(/`/g, "'").trim(), city, state, tier,
    nirf: num(nirf), nirfBand: Number(nirf) >= 150 ? '101-150' : null,
    salaryLpa: num(salary), placementPct: num(placement) != null ? Math.min(100, num(placement)) : null,
    fee4yLakh: num(fee), ownership: own || null, kind: kindOf(name, type),
  };
});

const units = {
  'BITSAT (own test)': 'score390', 'Maharashtra CAP': 'pct', 'Maharashtra CAP (AI, JEE Main)': 'pct', TNEA: 'mark',
  'DU CSAS (CUET UG)': 'score250', 'DU CSAS B.Com (CUET UG)': 'score250', JIPMAT: 'score400',
};
const years = { 'AEEE (own test)': 2025, 'KCET (KEA)': 2025, MMMUT: 2025, 'SRMJEEE (own test)': 2025, 'TG EAPCET': 2025 };
// Typical-branch (median) closing per row, in the same order as cutoffs.txt, grouped by college id.
const medians = new Map();
for (const l of readFileSync(new URL('../data/raw/cutoff-medians.txt', import.meta.url), 'utf8').split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue;
  const [id, vals] = l.split(': ');
  medians.set(Number(id), vals.trim().split(/\s+/).map(Number));
}
const seen = new Map();
const cutoffs = raw('cutoffs.txt').map((l) => {
  const [college, route, cat, quota, any, cse] = l.split('|');
  const c = Number(college);
  const i = seen.get(c) ?? 0;
  seen.set(c, i + 1);
  const m = medians.get(c)?.[i];
  if (m == null) throw new Error(`no median for college ${c} row ${i}`);
  return { c, r: route, k: cat, q: quota, a: Number(any), m, s: num(cse) };
});
for (const [c, vals] of medians) if (vals.length !== (seen.get(c) ?? 0)) throw new Error(`median count mismatch for college ${c}`);
// Design, Law, Sciences and Commerce cutoffs, already aggregated (latest year, all-India quota, five categories).
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
cutoffs.push(...JSON.parse(readFileSync(new URL('../data/raw/stream-cutoffs.json', import.meta.url), 'utf8')).map((c) => ({ ...c, a: r2(c.a), m: r2(c.m), s: r2(c.s) })));
const known = new Set(colleges.map((c) => c.id));
for (const c of cutoffs) if (!known.has(c.c)) throw new Error(`cutoff for unknown college ${c.c}`);
const routes = [...new Set(cutoffs.map((c) => c.r))].map((r) => ({ name: r, unit: units[r] || 'rank', year: years[r] || 2026 }));

const exams = raw('exams.txt').map((l) => {
  const [name, apply, examDate, resultDate, conf, pool, note] = l.split('|');
  return { name, apply: JSON.parse(apply), examDate: examDate || null, resultDate: resultDate || null, conf, pool: num(pool), note: note || '' };
});

const events = raw('calendar.txt').map((l) => {
  const [id, kind, date, conf, label, ex] = l.split('|');
  return { id: Number(id), kind, date, conf, label, exams: ex ? ex.split(';') : [] };
});

// Source page for each exam's and event's dates (exams.source and calendar_events.source in college-finder).
const sources = JSON.parse(readFileSync(new URL('../data/raw/sources.json', import.meta.url), 'utf8'));
for (const e of exams) if (sources.exams[e.name]) e.source = sources.exams[e.name];
for (const e of events) if (sources.events[String(e.id)]) e.source = sources.events[String(e.id)];

const scholarships = JSON.parse(readFileSync(new URL('../data/raw/scholarships.json', import.meta.url), 'utf8'));

let out = { snapshot: '2026-12-11', source: 'college-finder (sample)', colleges, routes, cutoffs, exams, events, scholarships };

// The whole data set, when scripts/pull-full.ts has fetched it (the APK build does). The sample's hand-checked rows
// (college type, ownership, design/law/science cutoffs) stay where the full pull has nothing better.
const fullFile = new URL('../data/full/snapshot.json', import.meta.url);
if (existsSync(fullFile)) {
  const full = JSON.parse(readFileSync(fullFile, 'utf8'));
  const byId = new Map(full.colleges.map((c) => [c.id, c]));
  // The sample's hand-checked rows win, but a fee the sample lacks keeps the full pull's fee and its labels.
  const FEE_KEYS = ['fee4yLakh', 'feeConf', 'feeYears', 'feeSrc', 'feeNote'];
  // A sample college the full pull no longer has was joined to another page or taken off, so it is left out.
  for (const c of colleges) {
    const prev = byId.get(c.id);
    if (!prev) continue;
    const keepFee = prev && c.fee4yLakh == null && prev.fee4yLakh != null;
    byId.set(c.id, { ...prev, ...c, ...(keepFee ? Object.fromEntries(FEE_KEYS.filter((k) => k in prev).map((k) => [k, prev[k]])) : {}) });
  }
  const fullRoutes = new Set(full.routes.map((r) => r.name));
  const ids = new Set(byId.keys());
  const exSrc = new Map(exams.filter((e) => e.source).map((e) => [e.name, e.source]));
  const evSrc = new Map(events.filter((e) => e.source).map((e) => [e.id, e.source]));
  out = {
    snapshot: full.at,
    source: 'college-finder (full)',
    colleges: [...byId.values()],
    routes: [...routes.filter((r) => !fullRoutes.has(r.name)), ...full.routes],
    cutoffs: [...cutoffs.filter((c) => !fullRoutes.has(c.r)), ...full.cutoffs].filter((c) => ids.has(c.c)),
    exams: full.exams.length ? full.exams.map((e) => (e.source || !exSrc.has(e.name) ? e : { ...e, source: exSrc.get(e.name) })) : exams,
    events: full.events.length ? full.events.map((e) => (e.source || !evSrc.has(e.id) ? e : { ...e, source: evSrc.get(e.id) })) : events,
    scholarships: full.scholarships.length ? full.scholarships : scholarships,
  };
  for (const c of out.colleges) known.add(c.id);
}
// Every college by stream (colleges.extra.stream in college-finder, read-only on 15 Dec 2026), so each stream lists
// all of them, and those with no cutoff the app tracks are marked "No cutoff yet". Kept as id ranges; ownership fills in
// where the college has none.
const listed = {};
const streamFile = JSON.parse(readFileSync(new URL('../data/raw/college-streams.json', import.meta.url), 'utf8'));
const byIdOut = new Map(out.colleges.map((c) => [c.id, c]));
for (const [stream, owners] of Object.entries(streamFile)) {
  if (stream.startsWith('_')) continue;
  for (const [own, ranges] of Object.entries(owners)) {
    for (const part of ranges.split(',')) {
      const [a, b] = part.split('-').map(Number);
      for (let id = a; id <= (b || a); id++) {
        const c = byIdOut.get(id);
        if (!c) continue;
        listed[id] = stream;
        if (own && !c.ownership) c.ownership = own;
      }
    }
  }
}
writeFileSync(new URL('../src/data/college-streams.json', import.meta.url), JSON.stringify(listed));
writeFileSync(new URL('../src/data/dataset.json', import.meta.url), JSON.stringify(out));
// Course facts beyond placements (programmes, seats, rating, what stands out), kept apart so live data never overwrites them.
const info = JSON.parse(readFileSync(new URL('../data/raw/college-extra.json', import.meta.url), 'utf8'));
for (const id of Object.keys(info)) if (!known.has(Number(id))) delete info[id];
writeFileSync(new URL('../src/data/college-info.json', import.meta.url), JSON.stringify(info));
// Exams each college with no published cutoff says it admits through (colleges.extra.exams in college-finder, read-only
// on 15 Dec 2026), so the app can estimate a cutoff on a state exam it tracks.
const examsOf = JSON.parse(readFileSync(new URL('../data/raw/college-exams.json', import.meta.url), 'utf8'));
for (const id of Object.keys(examsOf)) if (!known.has(Number(id))) delete examsOf[id];
writeFileSync(new URL('../src/data/college-exams.json', import.meta.url), JSON.stringify(examsOf));
// How colleges with no rank cutoff pick students, and a rough guide to what admitted students usually have, researched
// from each college's own pages and education sites on 15 Dec 2026. The app copy keeps source names, not links.
const guide = JSON.parse(readFileSync(new URL('../data/raw/admission-guide.json', import.meta.url), 'utf8'))
  .filter((g) => known.has(g.id))
  .map(({ sources, ...g }) => ({ ...g, src: [...new Set(sources.map((x) => x.name))] }));
writeFileSync(new URL('../src/data/admission-guide.json', import.meta.url), JSON.stringify(guide));
console.log(`dataset (${out.source}): ${out.colleges.length} colleges (${Object.keys(listed).length} with a stream), ${out.cutoffs.length} cutoffs, ${out.exams.length} exams, ${out.events.length} events, ${out.scholarships.length} scholarships`);
// Who counts as a home-state student in each state and UT, per stream, researched from state admission rules and
// education sites on 16-17 Dec 2026 (admission-process/domicile in the project files). The app copy keeps source names, not links.
const domicile = JSON.parse(readFileSync(new URL('../data/raw/domicile.json', import.meta.url), 'utf8'));
const domOut = {};
for (const [state, d] of Object.entries(domicile)) {
  const streams = {};
  for (const [k, r] of Object.entries(d.streams ?? {})) {
    if (!r || r.conf === 'not_found' || !r.ways?.length) continue;
    streams[k] = {
      term: r.term ?? null, ways: r.ways.map((w) => w.text), proof: r.certificate ?? null, trap: r.not_eligible ?? null,
      outsiders: r.outsiders ?? null, year: r.year ?? null, conf: r.conf,
      src: [...new Set((r.sources ?? []).map((s) => s.title))].slice(0, 2),
    };
  }
  domOut[state] = { summary: d.summary, streams };
}
writeFileSync(new URL('../src/data/domicile.json', import.meta.url), JSON.stringify(domOut));
console.log(`domicile: ${Object.keys(domOut).length} states`);
