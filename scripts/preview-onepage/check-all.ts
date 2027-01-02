// Every joined college, as a student of each of its sections sees it: the separate page today against the one page. Read only.
// Run after scripts/pull-full.ts and npm run data: npx vite-node scripts/preview-onepage/check-all.ts
import raw from '../../src/data/sections.json';
import { checkAt } from '../../src/lib/check';
import { admissionGuide } from '../../src/lib/admission';
import { collegeById, cutoffsByCollege, data, reindex } from '../../src/lib/data';
import { noCutoffNote } from '../../src/lib/estimate';
import { collegeFacts } from '../../src/lib/info';
import { nirfOf } from '../../src/lib/nirf';
import { examsForCollege } from '../../src/lib/notify';
import { streamPool, streamTop } from '../../src/lib/pool';
import { openTo } from '../../src/lib/options';
import { predictAll, predictCollege } from '../../src/lib/predict';
import { bundledGroups, homeId, recordsIn, setGroups, setSection } from '../../src/lib/sections';
import { collegeStanding } from '../../src/lib/standing';
import type { Stream } from '../../src/lib/streams';
import type { Profile, Scholarship } from '../../src/lib/types';
import { fitsWithoutCutoff } from '../../src/lib/why';
import { STUDENT } from './shared';

const PAGES = raw.pages as unknown as Record<string, Record<string, number>>;
const on = (joined: boolean, s: string) => { if (joined) bundledGroups(); else setGroups(null); setSection(s); reindex(); };
// The one page of a record, whether or not the join is in use.
const HOME = new Map(Object.entries(PAGES).flatMap(([h, by]) => Object.values(by).map((id) => [id, Number(h)] as [number, number])));
const homeId0 = (id: number) => HOME.get(id) ?? id;
const str = (x: unknown) => JSON.stringify(x ?? null);
const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function look(id: number, p: Profile, s: Stream): Record<string, string> {
  const c = collegeById.get(id);
  if (!c) return { missing: 'yes' };
  const rows = (cutoffsByCollege.get(id) ?? []).map(({ c: _c, ...r }) => str(r)).sort(), pr = predictCollege(p, id), ex = examsForCollege(id), nirf = nirfOf(id, s), facts = collegeFacts(id, s);
  const fit = rows.length ? null : fitsWithoutCutoff(p, c, ex);
  return {
    fee: str([c.fee4yLakh, c.feeConf, c.feeYears, c.feeSrc, c.feeNote, c.tuitionYear]), salary: str([c.salaryLpa, c.placementPct]), owner: str([c.own, c.ownership]), kind: str([c.tech, c.q, c.kind, c.tier]),
    cutoffs: str(rows), chance: str(pr && [pr.chance, pr.estimated]), rank: str(nirf?.badge), exams: str([...ex].sort()), guide: str(admissionGuide(id)), note: rows.length ? '' : noCutoffNote(id, ex),
    facts: str(facts && { ...facts, nirfLabel: null, streamRank: null }), fit: str(fit), standing: rows.length ? str(collegeStanding(id, s, facts, c.kind).hardness) : '',
    place: str([c.city, c.state]), name: c.name,
  };
}
const schemes = (id: number, p: Profile) => checkAt(collegeById.get(id)!, p).map((r) => ({ id: r.s.id, name: r.s.name, own: r.s.level === 'college', group: r.group, tier: r.tier.label }));

const diff: Record<string, string[]> = {}, put = (k: string, v: string) => (diff[k] ??= []).push(v);
let views = 0; const gone = new Set(Object.entries(PAGES).flatMap(([h, by]) => Object.values(by).filter((x) => x !== Number(h))));
for (const s of Object.keys(STUDENT)) {
  const p = STUDENT[s].p, mine = Object.entries(PAGES).filter(([, by]) => by[s] != null);
  on(false, s);
  const before = mine.map(([, by]) => look(by[s], p, s as Stream)), had = mine.map(([, by]) => (collegeById.has(by[s]) ? schemes(by[s], p) : []));
  const pool = new Set(streamPool(s).map((c) => homeId0(c.id))), top = streamTop(s).map((c) => homeId0(c.id)), best = predictAll(p).map((x) => `${homeId0(x.college.id)}:${x.chance}`), open = new Set(openTo(p).map((c) => homeId0(c.id)));
  const rest = new Map(data.colleges.map((c) => [c.id, str(c)])), cuts = new Map([...cutoffsByCollege].map(([id, l]) => [id, l.length]));
  const t0 = performance.now(); on(true, s); const ms = performance.now() - t0;
  mine.forEach(([h], i) => {
    const a = before[i], b = look(Number(h), p, s as Stream); views++;
    for (const k of Object.keys(a)) if (a[k] !== b[k]) put(k, `${s} ${h} ${b.name}: ${a[k].slice(0, 260)} => ${(b[k] ?? '').slice(0, 260)}`);
    if (!collegeById.has(Number(h))) return;
    const now = schemes(Number(h), p), key = (x: { name: string }) => same(x.name);
    for (const x of had[i]) { const y = now.find((z) => z.id === x.id || (z.own && key(z) === key(x))); if (!y) put(x.own ? 'scheme lost' : 'govt scheme lost', `${s} ${h} ${b.name}: ${x.id} ${x.name} (${x.group})`); else if (y.group !== x.group || y.tier !== x.tier) put('scheme reads differently', `${s} ${h} ${b.name}: ${x.id} ${x.name} ${x.group} ${x.tier} => ${y.id} ${y.group} ${y.tier}`); }
    for (const y of now) if (!had[i].some((x) => x.id === y.id || key(x) === key(y))) put(y.own ? (had[i].some((x) => x.own) ? 'scheme new beside others' : 'scheme new here') : 'govt scheme new', `${s} ${h} ${b.name}: ${y.id} ${y.name} | ${y.tier} (${y.group})`);
  });
  for (const id of gone) if (collegeById.has(id)) put('gone page still there', `${s} ${id}`);
  const pool2 = new Set(streamPool(s).map((c) => c.id));
  for (const x of pool) if (!pool2.has(x)) put('left the list', `${s} ${x} ${collegeById.get(x)?.name}`);
  for (const x of pool2) if (!pool.has(x)) put('new in the list', `${s} ${x} ${collegeById.get(x)?.name}`);
  const open2 = new Set(openTo(p).map((c) => c.id));
  console.log(`${s}: open to the student ${open.size} -> ${open2.size}; only before ${[...open].filter((x) => !open2.has(x)).slice(0, 12).join(' ')}; only now ${[...open2].filter((x) => !open.has(x)).slice(0, 12).join(' ')}`);
  const top2 = streamTop(s).map((c) => c.id), best2 = predictAll(p).map((x) => `${x.college.id}:${x.chance}`), uniq = (l: (string | number)[]) => [...new Set(l)];
  let others = 0; for (const c of data.colleges) if (!PAGES[c.id] && (rest.get(c.id) !== str(c) || (cuts.get(c.id) ?? 0) !== (cutoffsByCollege.get(c.id)?.length ?? 0))) { others++; put('another college changed', `${s} ${c.id} ${c.name}`); }
  console.log(`${s}: ${mine.length} joined colleges, list ${pool.size} -> ${pool2.size}, top 60 by rank ${str(uniq(top).slice(0, 60)) === str(top2.slice(0, 60)) ? 'same' : 'differs: ' + top2.slice(0, 60).filter((x, i) => uniq(top)[i] !== x).length}, by chance ${best.length} -> ${best2.length} ${str(uniq(best)) === str(best2) ? 'same' : 'differs: only before ' + uniq(best).filter((x) => !best2.includes(String(x))).slice(0, 8).join(' ') + ' only now ' + best2.filter((x) => !best.includes(x)).slice(0, 8).join(' ')}, put together in ${Math.round(ms)} ms, other colleges changed ${others}`);
}
on(true, 'Commerce');
console.log(`colleges in the app ${recordsIn(data.colleges).length} -> ${data.colleges.length}; ${views} section views compared`);
// Same name on two records, different levels: which is shown matters.
const by = new Map<string, Scholarship[]>();
for (const x of recordsIn(data.scholarships)) if (x.level === 'college' && x.college_ids?.length && homeId(x.college_ids[0]) in PAGES) { const k = `${homeId(x.college_ids[0])}|${same(x.name)}`; by.set(k, [...(by.get(k) ?? []), x]); }
const twins = [...by.values()].filter((l) => l.length > 1), odd = twins.filter((l) => new Set(l.map((x) => str(x.tiers))).size > 1);
console.log(`scholarships stored on more than one record ${twins.length}, with different levels ${odd.length}`);
odd.forEach((l) => console.log('  ' + l.map((x) => `${x.id}@${x.college_ids![0]} ${x.tiers.length} levels`).join(' / ') + ' ' + l[0].name));
for (const [k, l] of Object.entries(diff).sort((a, b) => b[1].length - a[1].length)) { console.log(`\n== ${k}: ${l.length}`); l.slice(0, /^name|^place|scheme new/.test(k) ? 250 : 40).forEach((x) => console.log('  ' + x)); }
