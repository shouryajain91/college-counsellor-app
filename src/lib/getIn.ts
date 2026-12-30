// "Can I get in?" and "What rank do I need?" on a college page (Shourya chose the answers-first page, 30 Dec 2026).
// Counts the courses last year's closing would have given the student, and picks a few to show, hardest first.
import { courseLabel } from './courses';
import { preferredCourse, rowView } from './cutoffs';
import { chanceForRow } from './predict';
import type { Chance, Cutoff, Profile, Unit } from './types';

export interface Rung { name: string; v: number }
/** For ranks a lower number is better; for percentiles and marks a higher one. */
export const passes = (unit: Unit, mine: number, closing: number) => (unit === 'rank' ? mine <= closing : mine >= closing);

/** Every course behind a cutoff row by name, hardest to get first. A course listed twice keeps its easier closing. */
export function rungsOf(row: Cutoff): Rung[] {
  const { courses, unit } = rowView(row), by = new Map<string, number>();
  for (const c of courses) {
    const name = courseLabel(c.n), had = by.get(name);
    if (had == null || passes(unit, had, c.v)) by.set(name, c.v);
  }
  return [...by].map(([name, v]) => ({ name, v })).sort((a, b) => (unit === 'rank' ? a.v - b.v : b.v - a.v));
}

/** A few of them: the hardest, the easiest, the student's own branch, and an even spread between. */
export function pickRungs(all: Rung[], own: string | null, max = 5): Rung[] {
  if (all.length <= max) return all;
  const keep = new Set([0, all.length - 1]), at = own ? all.findIndex((r) => r.name === own) : -1;
  if (at >= 0) keep.add(at);
  for (let k = 1; keep.size < max && k < max * 3; k++) keep.add(Math.round((k * (all.length - 1)) / (max - 1)) % all.length);
  for (let i = 0; keep.size < max; i++) keep.add(i);
  return [...keep].sort((a, b) => a - b).map((i) => all[i]);
}
export const ownCourseName = (row: Cutoff, p: Profile): string | null => { const c = preferredCourse(row, p); return c ? courseLabel(c.course.n) : null; };

/** The slider a student with no score can move: a little past the hardest and the easiest closing. */
export function trySpec(rungs: Rung[], unit: Unit): { min: number; max: number; step: number; start: number } {
  const hard = rungs[0].v, easy = rungs[rungs.length - 1].v, mid = rungs[Math.floor(rungs.length / 2)].v;
  if (unit === 'rank') {
    const step = easy >= 50000 ? 1000 : easy >= 5000 ? 100 : easy >= 500 ? 10 : 1, up = (x: number) => Math.max(step, Math.ceil(x / step) * step);
    return { min: Math.min(up(hard / 3), up(hard)), max: up(easy * 1.2), step, start: up(mid * 0.95) };
  }
  const top = unit === 'pct' ? 100 : Math.max(hard * 1.1, hard + 5), step = unit === 'pct' && easy > 80 ? 0.1 : 0.5;
  const round = (x: number) => Number((Math.round(x / step) * step).toFixed(1));
  return { min: Math.max(0, round(easy - (hard - easy || 10) * 0.4 - 2)), max: unit === 'pct' ? 100 : round(top), step, start: round(mid) };
}

/** Each branch the student picked, by its exact course here, with that course's own chance (never the college's typical one). */
export function ownChances(row: Cutoff, p: Profile, mine: number, max = 3): { name: string; v: number; chance: Chance }[] {
  const { unit } = rowView(row), out: { name: string; v: number; chance: Chance }[] = [];
  for (const b of p.branches.filter((x) => x !== 'Any')) {
    const c = preferredCourse(row, { ...p, branches: [b] })?.course, name = c && courseLabel(c.n);
    if (c && name && !out.some((x) => x.name === name)) out.push({ name, v: c.v, chance: chanceForRow(unit, mine, c.v, row) });
    if (out.length === max) break;
  }
  return out;
}
