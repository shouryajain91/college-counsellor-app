// The closing percentile of every college on the map, for its percentile pills (Shourya, 2 Jan 2027: "in ranges of
// percentile.. but for colleges where cutoff is not available, we should show those colleges too (albeit with a marker)").
// General seats, published cutoffs only, for the branch the student picked or a typical one: the same figures the app
// compares colleges by (lib/collegeVersus.ts), so the map never says something else.
import { placesOf } from './collegeVersus';
import { cutoffsByCollege, dataVersion, examByName, ROUTE_EXAM } from './data';
import { hasNumber, jeeMainPercentile } from './scores';
import { collegeRows } from './similar';
import { routeInStream, streamOf } from './streams';
import type { College, Profile } from './types';

/** pct: null when there is no closing percentile to go by, and why not. */
export interface Closing { pct: number | null; exam?: string; /** home: published only for the college's own state. other: a score or a rank nobody gives a total for. */ why?: 'none' | 'home' | 'other' }

// A new preference makes a new profile, but these figures rest only on what is in the key.
const keyOf = (p: Profile) => JSON.stringify([p.stream, Object.keys(p.scores), p.category, p.homeState, p.alsoHome, p.branches]);
let kept: { p: Profile; k: string; v: number; by: Map<number, Closing> } | null = null;
export function closingOf(p: Profile, c: College): Closing {
  if (kept?.p !== p || kept.v !== dataVersion) { const k = keyOf(p); kept = { p, k, v: dataVersion, by: kept && kept.k === k && kept.v === dataVersion ? kept.by : new Map() }; }
  const had = kept.by.get(c.id);
  if (had) return had;
  const out = read(p, c);
  kept.by.set(c.id, out);
  return out;
}
/** JEE Advanced counts as theirs when they are writing JEE Main, the paper before it. */
const theirs = (e: string, p: Profile) => e in p.scores || (e === 'JEE Advanced' && 'JEE Main' in p.scores);
function read(p: Profile, c: College): Closing {
  // A college's own test (MET, VITEEE) gives a rank but not how many wrote it, so a percentile from it would be a guess.
  const all = placesOf(p, c.id).filter((x) => !/own test/.test(x.route)), own = all.filter((x) => theirs(x.exam, p)), use = own.length ? own : all;
  // Their own exam's cutoff where there is one, and the easiest of several.
  if (use.length) { const x = [...use].sort((a, b) => b.share - a.share)[0]; return { pct: Math.round((100 - x.share * 100) * 100) / 100, exam: x.exam }; }
  const stream = streamOf(p), rows = (cutoffsByCollege.get(c.id) ?? []).filter((r) => !r.e && routeInStream(r.r, stream));
  if (!rows.length) return { pct: null, why: 'none' };
  const mine = collegeRows(c.id, p).filter((r) => !r.e);
  return mine.length ? { pct: null, why: 'other', exam: ROUTE_EXAM.get(mine[0].r) } : { pct: null, why: 'home' };
}

export interface Range { k: string; label: string; /** At least this. */ from: number; to: number; n: number; /** The student's own percentile is in it. */ mine: boolean }
/** The app's own ranges; medical and law seats nearly all close above 95, so theirs are finer up there. */
const EDGES: Record<string, number[]> = { Medical: [99.5, 99, 98, 95], Law: [99.5, 99, 98, 95] };
const USUAL = [99, 95, 85, 70];
export const isRange = (k: string) => k.startsWith('pct:');
const has = (k: string, pct: number) => { const [from, to] = k.slice(4).split('-').map(Number); return pct >= from && pct < to; };
export const inRange = (keys: string[], x: Closing) => x.pct != null && keys.some((k) => has(k, x.pct!));

/** What they have or expect, as a percentile. */
export function myPercentile(p: Profile): number | null {
  for (const [exam, s] of Object.entries(p.scores)) {
    if (!hasNumber(s)) continue;
    if (s.percentile) return s.percentile;
    const pool = examByName.get(exam)?.pool;
    if (s.rank && exam === 'JEE Main') return jeeMainPercentile(s.rank);
    if (s.rank && pool && s.rank <= pool) return 100 - (s.rank / pool) * 100;
  }
  return null;
}
/** The percentile pills, hardest first, each with how many colleges on the map closed in it. */
export function ranges(p: Profile, list: College[]): Range[] {
  const edges = EDGES[streamOf(p)] ?? USUAL, me = myPercentile(p), at = list.map((c) => closingOf(p, c).pct).filter((x): x is number => x != null);
  const out = [...edges, 0].map((from, i) => { const to = i ? edges[i - 1] : 101, k = `pct:${from}-${to}`; return { k, label: !i ? `${from} and above` : from ? `${from} to ${to}` : `Below ${to}`, from, to, n: at.filter((x) => has(k, x)).length, mine: me != null && has(k, me) }; }).filter((r) => r.n);
  return out.length > 1 ? out : [];
}
/** What the card says about it. */
export function closingLine(c: College, x: Closing): string {
  const near = x.pct == null ? '' : x.pct >= 99.95 ? 'above 99.9' : `near ${Math.round(x.pct * 10) / 10}`;
  // IIT ranks are set against everyone who wrote JEE Main, the paper that leads to JEE Advanced.
  if (x.pct != null) return x.exam === 'JEE Advanced' ? `General seats closed ${near} percentile last year, on the JEE Main scale.` : `General seats closed ${near} percentile in ${x.exam} last year.`;
  return x.why === 'home' ? `Cutoff NA: last year's is only for students from ${c.state}.` : x.why === 'other' ? `Cutoff NA: ${x.exam ?? 'its exam'} gives marks or a rank, not a percentile.` : 'Cutoff NA: no closing rank or percentile is published for it, so I can\'t tell you your chance yet.';
}
