import { notForThem } from './women';
import { nirfSortKey } from './nirf';
import { collegeById, cutoffsByCollege, data, EXAM_INPUTS, routeByName, ROUTE_EXAM } from './data';
import { rowView } from './cutoffs';
import { isExpected, rankFor } from './scores';
import { routeInStream, streamOf } from './streams';
import type { Chance, College, Cutoff, Profile, Unit } from './types';
import { seatState } from './sections';

export const CHANCE_ORDER: Chance[] = ['Safe', 'Good', 'Reach', 'Unlikely'];

/** Margins for scores where higher is better: [safe, good, reach]. */
const MARGINS: Record<Exclude<Unit, 'rank'>, [number, number, number]> = {
  pct: [1, 0, -1],
  mark: [4, 0, -3],
  score390: [10, 0, -8],
  score250: [8, 0, -6],
  score400: [12, 0, -10],
};

export function chanceFor(unit: Unit, mine: number, closing: number): Chance {
  if (unit === 'rank') {
    const ratio = mine / closing;
    if (ratio <= 0.8) return 'Safe';
    if (ratio <= 1.0) return 'Good';
    if (ratio <= 1.15) return 'Reach';
    return 'Unlikely';
  }
  const [safe, good, reach] = MARGINS[unit];
  const diff = mine - closing;
  if (diff >= safe) return 'Safe';
  if (diff >= good) return 'Good';
  if (diff >= reach) return 'Reach';
  return 'Unlikely';
}

/** An estimated cutoff (lib/estimate.ts) can be well off, so the chance shown is one step lower: a quota estimate is
 *  never Safe, and a worked-out estimate drops Safe to Good and Good to Reach. */
export function softenChance(chance: Chance, e: Cutoff['e']): Chance {
  if (!e) return chance;
  if (chance === 'Safe') return 'Good';
  if (chance === 'Good' && e === 'model') return 'Reach';
  return chance;
}

/** chanceFor on a cutoff row, lowered when the row is estimated. */
export function chanceForRow(unit: Unit, mine: number, closing: number, row: Pick<Cutoff, 'e'>): Chance {
  return softenChance(chanceFor(unit, mine, closing), row.e);
}

const better = (a: Chance, b: Chance) => CHANCE_ORDER.indexOf(a) < CHANCE_ORDER.indexOf(b);

/** Which quotas a student can use at a college: A always, H in their home state, O outside it. */
/** Every state the student counts as a student of: their home state and any they added. */
export function homeStates(p: Pick<Profile, 'homeState' | 'alsoHome'>): string[] {
  return [...new Set([p.homeState, ...(p.alsoHome ?? [])].filter(Boolean))];
}

/** Whether seats on a quota at a college are open to the student: home-state seats in any of their states,
 *  other-state seats only outside all of them. */
export function quotaApplies(q: Cutoff['q'], home: string | string[], college: College): boolean {
  if (q === 'A') return true;
  const mine = Array.isArray(home) ? home : [home];
  return (q === 'H') === mine.includes(seatState(college));
}

/** The student's number for a route, or undefined if they haven't entered that exam. */
export function scoreForRoute(profile: Profile, route: string, useCategoryRank: boolean): number | undefined {
  const exam = ROUTE_EXAM.get(route);
  if (!exam) return undefined;
  const s = profile.scores[exam];
  if (!s) return undefined;
  const unit = routeByName.get(route)?.unit ?? 'rank';
  if (unit === 'rank') return useCategoryRank && s.categoryRank ? s.categoryRank : rankFor(exam, s);
  if (unit === 'pct') return s.percentile;
  return s.score;
}

export interface Prediction {
  college: College;
  chance: Chance;
  route: string;
  unit: Unit;
  /** Typical-branch closing, which sets the chance. */
  closing: number;
  /** Most lenient course closing and the chance of getting some course. */
  anyClosing: number;
  anyChance: Chance;
  cseClosing: number | null;
  cseChance: Chance | null;
  /** The exact courses behind cseClosing and anyClosing, when known. */
  cseName: string | null;
  anyName: string | null;
  category: string;
  quota: string;
  /** The student's number used, and whether it is their own estimate. */
  mine: number;
  expected: boolean;
  exam: string;
  /** Set when the cutoff behind this chance is the app's estimate, not a published number. */
  estimated?: 'quota' | 'model';
  /** Only some course is in reach, not the usual branch: the chance is that course's (as on the choice-filling list). */
  someCourse?: boolean;
}

/** Best chance at one college across every route and category the student can use, within their stream. */
export function predictCollege(profile: Profile, collegeId: number): Prediction | null {
  const college = collegeById.get(collegeId);
  const rows = cutoffsByCollege.get(collegeId);
  if (!college || !rows || notForThem(college, profile)) return null;
  const stream = streamOf(profile);
  let best: Prediction | null = null;
  for (const row of rows) {
    if (!routeInStream(row.r, stream)) continue;
    if (!quotaApplies(row.q, homeStates(profile), college)) continue;
    const isMine = row.k === profile.category;
    if (!isMine && row.k !== 'OPEN') continue;
    const mine = scoreForRoute(profile, row.r, isMine && row.k !== 'OPEN');
    if (mine == null || !Number.isFinite(mine) || mine <= 0) continue;
    const unit = routeByName.get(row.r)?.unit ?? 'rank';
    const v = rowView(row);
    const chance = chanceForRow(unit, mine, row.m, row);
    const anyChance = chanceForRow(unit, mine, v.a, row);
    const cseChance = v.s != null ? chanceForRow(unit, mine, v.s, row) : null;
    const exam = ROUTE_EXAM.get(row.r) ?? '';
    const cand: Prediction = {
      college, chance, route: row.r, unit, closing: row.m, anyClosing: v.a, anyChance, cseClosing: v.s, cseChance, cseName: v.sn, anyName: v.an, category: row.k, quota: row.q,
      mine, expected: isExpected(profile.scores[exam]), exam, ...(row.e ? { estimated: row.e } : {}),
    };
    // A published cutoff wins over an estimate that gives the same chance, and an estimate never displaces one.
    const sameChance = best != null && chance === best.chance;
    const keepPublished = sameChance && !!row.e && !best!.estimated;
    if (!best || better(chance, best.chance) || (sameChance && best.estimated && !row.e)
      || (!keepPublished && sameChance && cseChance && (!best.cseChance || better(cseChance, best.cseChance)))
      // when no route gets the usual branch, keep the route where some course is easiest to get
      || (!keepPublished && chance === 'Unlikely' && best.chance === 'Unlikely' && better(anyChance, best.anyChance))) {
      best = cand;
    }
  }
  return best;
}

export function predictAll(profile: Profile): Prediction[] {
  const out: Prediction[] = [];
  for (const c of data.colleges) {
    const p = predictCollege(profile, c.id);
    if (p) out.push(p);
  }
  return out.sort(
    (a, b) => CHANCE_ORDER.indexOf(a.chance) - CHANCE_ORDER.indexOf(b.chance) || Number(!!a.estimated) - Number(!!b.estimated)
      || nirfSortKey(a.college.id, streamOf(profile)) - nirfSortKey(b.college.id, streamOf(profile)),
  );
}

export function hasAnyScore(profile: Profile | null): boolean {
  if (!profile) return false;
  const stream = streamOf(profile);
  return EXAM_INPUTS.some((e) => {
    if (!e.routes.some((r) => routeInStream(r, stream))) return false;
    const s = profile.scores[e.exam];
    return !!s && !!(s.rank || s.percentile || s.score);
  });
}
