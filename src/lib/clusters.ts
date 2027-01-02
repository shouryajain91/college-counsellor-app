// Ready-made groups of colleges for a student (Top in Delhi, Around Delhi, Best placements, Under ₹15 lakh...),
// used when there is no score to rank by yet. Some are always there; the rest follow the student's state, budget and plans.
import { nirfSortKey } from './nirf';
import { cutoffsByCollege, routeByName, ROUTE_EXAM, dataVersion } from './data';
import { fmtNum } from './format';
import { kmFrom, NEAR_KM, placePoints } from './geo';
import { runByGovt, runPrivately } from './owner';
import { streamPool } from './pool';
import { routeInStream, streamInfo, streamOf, type Stream } from './streams';
import { rowView } from './cutoffs';
import { homeStates } from './predict';
import type { College, Cutoff, Profile } from './types';
import { seatState } from './sections';

export interface Cluster { key: string; title: string; note?: string; colleges: College[]; km?: Map<number, number> }

const isGovt = (c: College) => runByGovt(c) || ['IIT', 'NIT', 'IIIT', 'IISc', 'IISER', 'NID', 'NIFT', 'NLU', 'AIIMS', 'Government'].includes(c.kind);
const isPrivate = runPrivately;

/** Streams where students choose on placements. For law, design and sciences, other things matter more. */
export const placementsMatter = (stream: Stream) => stream === 'Engineering' || stream === 'Commerce';

export function clusters(p: Profile): Cluster[] {
  const stream = streamOf(p);
  const pool = streamPool(stream);
  const byNirf = (a: College, b: College) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream);
  const out: Cluster[] = [];
  const home = p.homeState;
  if (home) {
    out.push({ key: 'home', title: `Top in ${home}`, colleges: pool.filter((c) => c.state === home).sort(byNirf) });
    // Colleges in other states that are still close to the student's state, like Noida and Gurugram for Delhi.
    const pts = placePoints(home, pool);
    const km = new Map<number, number>();
    for (const c of pool) {
      if (c.state === home) continue;
      const d = kmFrom(c, pts);
      if (d != null && d <= NEAR_KM) km.set(c.id, Math.round(d));
    }
    out.push({ key: 'near', title: `Around ${home}`, note: `Within ${NEAR_KM} km of ${home}, in other states`, colleges: pool.filter((c) => km.has(c.id)).sort(byNirf), km });
  }
  const goals = p.goals ?? [];
  const placements = placementsMatter(stream)
    ? { key: 'placements', title: 'Best placements', note: 'Highest median salary', colleges: pool.filter((c) => c.salaryLpa != null).sort((a, b) => b.salaryLpa! - a.salaryLpa!) }
    : null;
  // Where placements aren't the point (law, design), the colleges students compete hardest for come first.
  const closing = (c: College) => {
    const rows = (cutoffsByCollege.get(c.id) ?? []).filter((k) => routeInStream(k.r, stream) && k.k === 'OPEN' && (routeByName.get(k.r)?.unit ?? 'rank') === 'rank');
    return rows.length ? Math.min(...rows.map((k) => k.s ?? k.a)) : null;
  };
  const demand = placementsMatter(stream) ? null : { key: 'demand', title: 'Hardest to get into', note: 'Lowest closing rank last year (General)', colleges: pool.filter((c) => closing(c) != null).sort((a, b) => closing(a)! - closing(b)!) };
  const research = stream === 'Law' || stream === 'Design' || stream === 'Medical' ? null : { key: 'research', title: 'Strong for higher studies', note: 'National institutes and top NIRF ranks', colleges: pool.filter((c) => ['IIT', 'IISc', 'IISER', 'NIT'].includes(c.kind) || nirfSortKey(c.id, stream) <= 50).sort(byNirf) };
  const govt = { key: 'govt', title: 'Government colleges', note: 'Usually lower fees', colleges: pool.filter(isGovt).sort(byNirf) };
  const priv = { key: 'private', title: 'Private colleges', colleges: pool.filter(isPrivate).sort(byNirf) };
  const limit = p.budgetLakh ?? 15;
  const budget = { key: 'budget', title: `Under ₹${fmtNum(limit)} lakh`, note: p.budgetLakh ? 'Within your budget, for the whole course' : 'Total fees for the whole course', colleges: pool.filter((c) => c.fee4yLakh != null && c.fee4yLakh <= limit).sort(byNirf) };
  // The student's plans after college decide which group comes first.
  const wantsStudy = goals.some((g) => ['ms', 'research', 'mba', 'llm'].includes(g));
  const ordered = [
    demand,
    ...(goals.includes('placements') || goals.includes('corporate') ? [placements] : []),
    ...(wantsStudy ? [research] : []),
    budget,
    ...(goals.includes('placements') || goals.includes('corporate') ? [] : [placements]),
    govt,
    ...(wantsStudy ? [] : [research]),
    priv,
  ];
  for (const c of ordered) if (c) out.push(c);
  // A group needs at least 2 colleges, and isn't worth showing if it's just every college again.
  return out.filter((c) => c.colleges.length >= 2 && (c.key === 'home' || c.key === 'demand' || c.colleges.length < pool.length));
}

const made = new WeakMap<Profile, { v: number; out: Cluster[] }>();
/** The same groups, worked out once for a profile and the data it was read with. */
export function clustersOf(p: Profile): Cluster[] {
  const had = made.get(p);
  if (had?.v === dataVersion) return had.out;
  const out = clusters(p);
  made.set(p, { v: dataVersion, out });
  return out;
}

/** The admission number that matters most on a college card: the closing for the student's main route, with its exact course when known. */
export function entryLine(c: College, p: Profile): string | null {
  const stream = streamOf(p);
  const rows = (cutoffsByCollege.get(c.id) ?? []).filter((k) => routeInStream(k.r, stream));
  if (!rows.length) return null;
  const cat = (k: Cutoff) => (k.k === p.category ? 0 : k.k === 'OPEN' ? 1 : 2);
  // A student from the college's own state gets the number for its home seats, the one that applies to them.
  const quota = (k: Cutoff) => (k.q === 'H' && homeStates(p).includes(seatState(c)) ? -1 : k.q === 'A' || k.q === 'O' ? 0 : 1);
  const taking = (k: Cutoff) => (p.scores[ROUTE_EXAM.get(k.r) ?? ''] ? 0 : 1);
  const row = rows.filter((k) => cat(k) < 2).sort((a, b) => taking(a) - taking(b) || quota(a) - quota(b) || cat(a) - cat(b))[0];
  if (!row) return null;
  const v = rowView(row);
  const unit = routeByName.get(row.r)?.unit ?? 'rank';
  // Without course names (they load on the phone when a college page opens), say which kind of number it is.
  const course = v.s != null ? v.sn ?? streamInfo(stream).headline.short : v.an ?? (stream === 'Engineering' ? 'any branch' : 'any course');
  const value = v.s ?? v.a;
  const what = unit === 'rank' ? `rank ${fmtNum(value)}` : unit === 'pct' ? `${fmtNum(value)} percentile` : unit === 'mark' ? `${fmtNum(value)} marks` : `score ${fmtNum(value)}`;
  // JoSAA reads better as the exam (JEE Advanced); a state or university route by its own name (JAC Delhi, BITSAT).
  const exam = row.r.startsWith('JoSAA') ? ROUTE_EXAM.get(row.r) ?? row.r : row.r.replace(/ \(.*\)$/, '');
  const who = row.k === 'OPEN' ? '' : ` (${row.k})`;
  return `${exam}${course ? `, ${course}` : ''}: closed at ${what}${who}`;
}
