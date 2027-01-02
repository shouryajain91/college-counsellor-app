// The cutoffs card on a college page: which rows it shows, one number per picked branch, the other
// branches in the same group, and other colleges whose cutoff for the same branch is close.
import { notForThem } from './women';
import { collegeById, cutoffsByCollege, data, routeByName } from './data';
import { branchGroup, branchHeadline, courseLabel, engineeringGroup, harder, inBranch, parseCourse } from './courses';
import { rowView } from './cutoffs';
import { homeStates, quotaApplies } from './predict';
import { routeInStream, routeStream, streamInfo, streamOf, type Stream } from './streams';
import type { College, Course, Cutoff, Profile, Unit } from './types';

/** This stream's cutoff rows at a college, for the student's category or General, quotas they can use. */
export function collegeRows(id: number, p: Profile): Cutoff[] {
  const c = collegeById.get(id);
  if (!c) return [];
  const stream = streamOf(p);
  const all = cutoffsByCollege.get(id) ?? [];
  const mine = all.filter((r) => routeInStream(r.r, stream));
  return (mine.length ? mine : all)
    .filter((r) => r.k === p.category || r.k === 'OPEN')
    .filter((r) => quotaApplies(r.q, homeStates(p), c))
    .sort((a, b) => a.r.localeCompare(b.r) || (a.k === 'OPEN' ? 1 : -1));
}

/** One row per route and quota: the student's own category when it has seats, else General. */
export function mainRows(rows: Cutoff[], category: string): Cutoff[] {
  const pick = new Map<string, Cutoff>();
  for (const r of rows) {
    const key = `${r.r}|${r.q}`;
    const had = pick.get(key);
    if (!had || (r.k === category && had.k !== category)) pick.set(key, r);
  }
  return [...pick.values()];
}

export const pickedBranches = (p: Profile): string[] => p.branches.filter((b) => b !== 'Any');

export function branchName(stream: Stream, key: string): string {
  return streamInfo(stream).specialisations.find((x) => x.key === key)?.label ?? key;
}

export interface BranchCut {
  key: string;
  label: string;
  /** The number, or null when the college has no course in that branch. */
  v: number | null;
  /** The exact course the number is for. */
  course: string | null;
}

/** The number for one picked branch at one row. Without course names only the stream's headline branch has one. */
export function branchCut(row: Cutoff, key: string): BranchCut {
  const v = rowView(row);
  const stream = routeStream(row.r);
  const label = branchName(stream, key);
  if (v.courses.length) {
    const c = branchHeadline(v.courses, v.unit, stream, key);
    return { key, label, v: c?.v ?? null, course: c ? courseLabel(c.n) : null };
  }
  if (key === streamInfo(stream).headline.key && v.s != null) return { key, label, v: v.s, course: v.sn ?? label };
  return { key, label, v: null, course: null };
}

/** Whether a course sits in the same group as a picked branch (AI and IT sit with Computer Science). */
export function inSameGroup(raw: string, stream: Stream, key: string): boolean {
  if (stream === 'Engineering') return engineeringGroup(raw) === branchGroup(key);
  return inBranch(raw, stream, key);
}

/** Every course at the row in the same group as the picked branches, hardest first. */
export function groupMates(row: Cutoff, keys: string[]): { group: string; courses: Course[] }[] {
  const v = rowView(row);
  if (!v.courses.length) return [];
  const stream = routeStream(row.r);
  const seen = new Set<string>();
  const out: { group: string; courses: Course[] }[] = [];
  for (const key of keys) {
    const group = stream === 'Engineering' ? branchGroup(key) : key;
    if (seen.has(group)) continue;
    seen.add(group);
    const list = v.courses.filter((c) => inSameGroup(c.n, stream, key)).sort(harder(v.unit));
    if (list.length) out.push({ group: stream === 'Engineering' ? branchName(stream, group) : branchName(stream, key), courses: list });
  }
  return out;
}

// ---- colleges with a similar cutoff -----------------------------------------------------------

/** How close is close: ranks within half again either way, percentiles within 2.5 points, marks and scores within 6%. */
export function nearBand(unit: Unit, target: number): [number, number] {
  if (unit === 'rank') return [Math.floor(target / 1.5), Math.ceil(target * 1.5)];
  if (unit === 'pct') return [target - 2.5, target + 2.5];
  return [target * 0.94, target * 1.06];
}
const distance = (unit: Unit, a: number, b: number) => (unit === 'rank' ? Math.abs(Math.log(a / b)) : Math.abs(a - b) / Math.max(1, Math.abs(b)));

export interface SimilarHit { college: College; v: number; course: string }

/** One number per college for one branch (null key: the easiest course), from course lists across colleges. */
export function cutsFromCourses(courses: Course[], unit: Unit, stream: Stream, key: string | null): Map<number, { v: number; course: string }> {
  const by = new Map<number, Course[]>();
  for (const c of courses) by.set(c.c, [...(by.get(c.c) ?? []), c]);
  const out = new Map<number, { v: number; course: string }>();
  for (const [id, list] of by) {
    const pick = key ? branchHeadline(list, unit, stream, key) : (() => { const l = list.filter((c) => !parseCourse(c.n).variant).sort(harder(unit)); return l[l.length - 1] ?? null; })();
    if (pick) out.set(id, { v: pick.v, course: courseLabel(pick.n) });
  }
  return out;
}

/** The same from the summary rows the app already holds, for when course lists can't be read. */
export function cutsFromRows(route: string, k: string, q: string, key: string | null): Map<number, { v: number; course: string }> {
  const out = new Map<number, { v: number; course: string }>();
  const stream = routeStream(route);
  for (const r of data.cutoffs) {
    if (r.r !== route || r.k !== k || r.q !== q) continue;
    if (key) {
      const b = branchCut(r, key);
      if (b.v != null) out.set(r.c, { v: b.v, course: b.course ?? branchName(stream, key) });
    } else {
      const v = rowView(r);
      out.set(r.c, { v: v.a, course: v.an ?? 'easiest course' });
    }
  }
  return out;
}

/** Other colleges whose number sits near the target, closest first. Home-state seats only at the student's home-state colleges. */
export function similarColleges(
  cuts: Map<number, { v: number; course: string }>, unit: Unit, target: number, opts: { exclude: number; q: string; profile: Profile; limit?: number },
): SimilarHit[] {
  const [lo, hi] = nearBand(unit, target);
  const out: SimilarHit[] = [];
  for (const [id, cut] of cuts) {
    if (id === opts.exclude || cut.v < lo || cut.v > hi) continue;
    const college = collegeById.get(id);
    if (!college || notForThem(college, opts.profile) || !quotaApplies(opts.q as Cutoff['q'], homeStates(opts.profile), college)) continue;
    out.push({ college, v: cut.v, course: cut.course });
  }
  return out.sort((a, b) => distance(unit, a.v, target) - distance(unit, b.v, target)).slice(0, opts.limit ?? 25);
}

export const unitOfRoute = (route: string): Unit => routeByName.get(route)?.unit ?? 'rank';
