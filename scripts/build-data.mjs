// Turns the raw snapshot files in data/raw into src/data/dataset.json.
// The raw files were pulled read-only from the college-finder database on 2026-12-11.
import { readFileSync, writeFileSync } from 'node:fs';

const raw = (f) => readFileSync(new URL(`../data/raw/${f}`, import.meta.url), 'utf8').split('\n').filter(Boolean);
const num = (s) => (s === '' || s == null ? null : Number(s));

function kindOf(name, type) {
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

const colleges = raw('colleges.txt').map((l) => {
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
const routes = [...new Set(cutoffs.map((c) => c.r))].map((r) => ({ name: r, unit: units[r] || 'rank', year: years[r] || 2026 }));

const exams = raw('exams.txt').map((l) => {
  const [name, apply, examDate, resultDate, conf, pool, note] = l.split('|');
  return { name, apply: JSON.parse(apply), examDate: examDate || null, resultDate: resultDate || null, conf, pool: num(pool), note: note || '' };
});

const events = raw('calendar.txt').map((l) => {
  const [id, kind, date, conf, label, ex] = l.split('|');
  return { id: Number(id), kind, date, conf, label, exams: ex ? ex.split(';') : [] };
});

const scholarships = JSON.parse(readFileSync(new URL('../data/raw/scholarships.json', import.meta.url), 'utf8'));

const out = { snapshot: '2026-12-11', source: 'college-finder (sample)', colleges, routes, cutoffs, exams, events, scholarships };
writeFileSync(new URL('../src/data/dataset.json', import.meta.url), JSON.stringify(out));
console.log(`dataset: ${colleges.length} colleges, ${cutoffs.length} cutoffs, ${exams.length} exams, ${events.length} events, ${scholarships.length} scholarships`);
