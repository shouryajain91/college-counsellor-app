// Side-by-side compare of 2 or 3 colleges, and the ordered choice list for counselling. Both reuse the
// prediction and cutoff helpers: nothing here has its own idea of what a cutoff or a chance is.
import { collegeById, cutoffsByCollege, routeByName } from './data';
import { collegeFacts } from './info';
import { kmFrom, placePoints } from './geo';
import { chanceFor, CHANCE_ORDER, predictCollege, quotaApplies, scoreForRoute } from './predict';
import { branchCut, branchName, cutsFromCourses, cutsFromRows, pickedBranches } from './similar';
import { routeInStream, routeStream, streamOf } from './streams';
import { data } from './data';
import type { Chance, Course, Profile, Unit } from './types';

export const MAX_COMPARE = 3;

/** One row of the compare table: a label, one cell per college, and which cells are best (none when the row has no better or worse). */
export interface CompareRow { key: string; label: string; cells: string[]; best: number[]; note?: string }

/** The indices holding the best number, or none when fewer than two colleges have one or all are equal. */
export function bestOf(values: (number | null)[], better: 'low' | 'high'): number[] {
  const known = values.map((v, i) => [v, i] as const).filter(([v]) => v != null) as [number, number][];
  if (known.length < 2) return [];
  const pick = better === 'low' ? Math.min(...known.map(([v]) => v)) : Math.max(...known.map(([v]) => v));
  if (known.every(([v]) => v === pick)) return [];
  return known.filter(([v]) => v === pick).map(([, i]) => i);
}

const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

export interface ClosingFor { route: string; unit: Unit; v: number; course: string }

/** The closing number for the student's first picked branch on the route that gives them their best chance there,
 *  falling back to the typical branch when the college has no number for that branch. */
export function closingFor(p: Profile, id: number): ClosingFor | null {
  const pred = predictCollege(p, id);
  if (!pred) return null;
  const row = (cutoffsByCollege.get(id) ?? []).find((r) => r.r === pred.route && r.k === pred.category && r.q === pred.quota);
  const key = pickedBranches(p)[0];
  if (row && key) {
    const b = branchCut(row, key);
    if (b.v != null) return { route: pred.route, unit: pred.unit, v: b.v, course: b.course ?? branchName(streamOf(p), key) };
  }
  return { route: pred.route, unit: pred.unit, v: pred.closing, course: 'typical branch' };
}

/** The compare table. Chance is shown only when the student's plan includes the predictor, as on a college page. */
export function compareColleges(p: Profile, ids: number[], predictorOn: boolean): CompareRow[] {
  const cols = ids.map((id) => collegeById.get(id)).filter((c) => !!c).slice(0, MAX_COMPARE);
  const stream = streamOf(p);
  const rows: CompareRow[] = [];

  const preds = cols.map((c) => predictCollege(p, c!.id));
  if (predictorOn) {
    const rank = preds.map((x) => (x ? CHANCE_ORDER.indexOf(x.chance) : null));
    rows.push({ key: 'chance', label: 'Your chance', cells: preds.map((x) => x?.chance ?? 'No data'), best: bestOf(rank, 'low') });
  } else {
    rows.push({ key: 'chance', label: 'Your chance', cells: cols.map(() => 'Premium'), best: [], note: 'locked' });
  }

  const closes = cols.map((c) => closingFor(p, c!.id));
  const oneRoute = closes.every((x) => x && x.route === closes[0]!.route);
  const unit = closes[0]?.unit ?? 'rank';
  rows.push({
    key: 'closing', label: 'Last year closing',
    cells: closes.map((x) => (x ? `${unit === 'rank' && x.unit === 'rank' ? fmt(Math.round(x.v)) : fmt(x.v)} (${x.route}, ${x.course})` : 'No data')),
    // Easiest to get into is best: the highest closing rank, or the lowest closing score. Only like with like.
    best: oneRoute ? bestOf(closes.map((x) => x?.v ?? null), unit === 'rank' ? 'high' : 'low') : [],
  });

  const fees = cols.map((c) => c!.fee4yLakh);
  rows.push({ key: 'fees', label: 'Fees, 4 years', cells: fees.map((f) => (f != null ? `₹${fmt(f)} lakh` : 'Not known')), best: bestOf(fees, 'low') });

  const sal = cols.map((c) => c!.salaryLpa);
  rows.push({ key: 'salary', label: 'Median salary', cells: sal.map((s) => (s != null ? `${fmt(s)} LPA` : 'Not known')), best: bestOf(sal, 'high') });

  const facts = cols.map((c) => collegeFacts(c!.id, stream));
  const nirf = cols.map((c, i) => ((stream === 'Law' || stream === 'Medical') && facts[i]?.streamRank) || c!.nirf || null);
  rows.push({ key: 'nirf', label: 'NIRF rank', cells: cols.map((c, i) => (nirf[i] != null ? `#${nirf[i]}` : c!.nirfBand ?? 'Not ranked')), best: bestOf(nirf, 'low') });

  const seats = facts.map((f) => f?.intake ?? null);
  rows.push({ key: 'seats', label: 'Seats a year', cells: seats.map((s) => (s != null ? fmt(s) : 'Not known')), best: bestOf(seats, 'high') });

  rows.push({ key: 'place', label: 'City, state', cells: cols.map((c) => `${c!.city}, ${c!.state}`), best: [] });
  rows.push({ key: 'owner', label: 'Ownership', cells: cols.map((c) => c!.ownership ?? c!.kind ?? 'Not known'), best: [] });

  // The profile has a home state but no home town, so distance is from the nearest listed city in that state.
  const pts = p.homeState ? placePoints(p.homeState, data.colleges) : [];
  const km = cols.map((c) => (c!.state === p.homeState ? 0 : kmFrom(c!, pts)));
  if (km.some((k) => k != null)) {
    rows.push({
      key: 'distance', label: `From ${p.homeState}`,
      cells: km.map((k) => (k == null ? 'Not known' : k === 0 ? 'In your state' : `About ${fmt(Math.round(k / 10) * 10)} km`)),
      best: bestOf(km, 'low'),
    });
  }
  return rows;
}

// ---- choice-filling list ---------------------------------------------------------------------

export interface Choice { c: number; course: string; v: number | null; chance: Chance | null }
export interface ChoiceList { route: string; items: Choice[]; at: string }

/** The counselling routes in the student's stream that they have a number for. */
export function routesWithScore(p: Profile): string[] {
  const stream = streamOf(p);
  const routes = new Set(data.cutoffs.map((r) => r.r));
  return [...routes].filter((r) => routeInStream(r, stream)).filter((r) => {
    const v = scoreForRoute(p, r, false);
    return v != null && Number.isFinite(v) && v > 0;
  }).sort();
}

/** Reach first, then Good, then Safe (Unlikely, if kept, before Reach). Within a band, hardest to get first. */
export function orderChoices(items: Choice[], unit: Unit): Choice[] {
  const band = (c: Choice) => (c.chance ? ['Unlikely', 'Reach', 'Good', 'Safe'].indexOf(c.chance) : 4);
  const hard = (c: Choice) => (c.v == null ? Infinity : unit === 'rank' ? c.v : -c.v);
  return [...items].sort((a, b) => band(a) - band(b) || hard(a) - hard(b));
}

export interface RouteCuts { k: string; mine: number | null; unit: Unit; cuts: Map<number, { v: number; course: string }> }

/** One number per college on a route for the student's first picked branch, in their own category when it has rows
 *  (else General), on the quota that applies at each college. Course lists are used when given, else summary rows. */
export function routeCuts(p: Profile, route: string, courses: Course[] = []): RouteCuts {
  const unit = routeByName.get(route)?.unit ?? 'rank';
  const stream = routeStream(route);
  const key = pickedBranches(p)[0] ?? null;
  const has = (k: string) => data.cutoffs.some((r) => r.r === route && r.k === k);
  const k = has(p.category) ? p.category : 'OPEN';
  const cuts = new Map<number, { v: number; course: string }>();
  for (const q of ['H', 'O', 'A'] as const) {
    const listed = courses.filter((x) => x.r === route && x.k === k && x.q === q);
    const m = listed.length ? cutsFromCourses(listed, unit, stream, key) : cutsFromRows(route, k, q, key);
    for (const [id, cut] of m) {
      const c = collegeById.get(id);
      if (!c || cuts.has(id) || !quotaApplies(q, p.homeState, c)) continue;
      cuts.set(id, cut);
    }
  }
  const mine = scoreForRoute(p, route, k !== 'OPEN') ?? null;
  return { k, mine: mine != null && Number.isFinite(mine) && mine > 0 ? mine : null, unit, cuts };
}

/** A first list for one route: the shortlisted colleges on that route, then a few Reach, Good and Safe options the
 *  student didn't save, the ones nearest their number in each band. */
export function suggestChoices(
  rc: RouteCuts, shortlist: number[], per: Partial<Record<Chance, number>> = { Reach: 8, Good: 8, Safe: 6 },
): Choice[] {
  const { unit, mine, cuts } = rc;
  const toChoice = (id: number): Choice | null => {
    const cut = cuts.get(id);
    if (!cut) return null;
    return { c: id, course: cut.course, v: cut.v, chance: mine != null ? chanceFor(unit, mine, cut.v) : null };
  };
  const out: Choice[] = [];
  for (const id of shortlist) { const ch = toChoice(id); if (ch) out.push(ch); }
  const taken = new Set(out.map((x) => x.c));
  const left: Record<string, number> = { ...per };
  const extra = [...cuts.keys()].filter((id) => !taken.has(id)).map(toChoice).filter((x): x is Choice => !!x && !!x.chance && x.chance !== 'Unlikely');
  // Hardest first within each band: a Safe option just under Good, a Good just under Reach, sits nearest the student's number.
  for (const ch of orderChoices(extra, unit)) {
    if ((left[ch.chance!] ?? 0) <= 0) continue;
    left[ch.chance!]--;
    out.push(ch);
  }
  return orderChoices(out, unit);
}

/** Adds one option where the usual order would put it, leaving the student's own order of the rest alone. */
export function insertChoice(items: Choice[], add: Choice, unit: Unit): Choice[] {
  if (items.some((x) => x.c === add.c)) return items;
  const at = items.findIndex((x) => orderChoices([add, x], unit)[0] === add);
  return at < 0 ? [...items, add] : [...items.slice(0, at), add, ...items.slice(at)];
}

/** Moves the option at i up (-1) or down (+1). */
export function moveChoice(items: Choice[], i: number, by: -1 | 1): Choice[] {
  const j = i + by;
  if (j < 0 || j >= items.length) return items;
  const out = [...items];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The list as plain text, to copy or send. */
export function choicesText(list: ChoiceList, name: (id: number) => string): string {
  const lines = list.items.map((x, i) => `${i + 1}. ${name(x.c)}, ${x.course}${x.chance ? ` (${x.chance})` : ''}`);
  return `My ${list.route} choice list:\n${lines.join('\n')}`;
}
