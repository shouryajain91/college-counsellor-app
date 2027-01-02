import { notForThem } from './women';
import { nirfOf } from './nirf';
import { admissionGuide, modeShort } from './admission';
// Side-by-side compare of 2 or 3 colleges, and the ordered choice list for counselling. Both reuse the
// prediction and cutoff helpers: nothing here has its own idea of what a cutoff or a chance is.
import { feeWords, fmtYears } from './fees';
import { collegeById, cutoffsByCollege, estimatedRows, routeByName } from './data';
import { collegeFacts } from './info';
import { kmFrom, placePoints } from './geo';
import { chanceFor, chanceForRow, CHANCE_ORDER, homeStates, predictCollege, quotaApplies, scoreForRoute } from './predict';
import { branchCut, branchName, cutsFromCourses, cutsFromRows, inSameGroup, pickedBranches } from './similar';
import { routeInStream, routeStream, streamInfo, streamOf } from './streams';
import { data } from './data';
import type { Chance, Course, Profile, Unit } from './types';
import { ownerWords } from './owner';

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

export interface ClosingFor { route: string; unit: Unit; v: number; course: string; /** The number is the app's estimate. */ estimated?: boolean }

/** The closing number for the student's first picked branch on the route that gives them their best chance there,
 *  falling back to the typical branch when the college has no number for that branch. */
export function closingFor(p: Profile, id: number): ClosingFor | null {
  const pred = predictCollege(p, id);
  if (!pred) return null;
  const row = (cutoffsByCollege.get(id) ?? []).find((r) => r.r === pred.route && r.k === pred.category && r.q === pred.quota);
  const key = pickedBranches(p)[0];
  if (pred.estimated) return { route: pred.route, unit: pred.unit, v: pred.closing, course: 'no published cutoff', estimated: true };
  if (row && key) {
    const b = branchCut(row, key);
    if (b.v != null) return { route: pred.route, unit: pred.unit, v: b.v, course: b.course ?? branchName(streamOf(p), key) };
  }
  return { route: pred.route, unit: pred.unit, v: pred.closing, course: 'typical branch' };
}

/** The compare table. Chance is shown only when the student's plan includes the predictor, as on a college page. */
/** A college with no cutoff: say how it picks when we know, so the cell isn't a bare "No data". */
function noCutCell(id: number): string {
  const g = (cutoffsByCollege.get(id) ?? []).length ? null : admissionGuide(id);
  return g ? `No cutoff. ${modeShort(g)}` : 'No data';
}

export function compareColleges(p: Profile, ids: number[], predictorOn: boolean): CompareRow[] {
  const cols = ids.map((id) => collegeById.get(id)).filter((c) => !!c).slice(0, MAX_COMPARE);
  const stream = streamOf(p);
  const rows: CompareRow[] = [];

  const preds = cols.map((c) => predictCollege(p, c!.id));
  if (predictorOn) {
    const rank = preds.map((x) => (x ? CHANCE_ORDER.indexOf(x.chance) : null));
    rows.push({ key: 'chance', label: 'Your chance', cells: preds.map((x) => (x ? `${x.chance}${x.estimated ? ' (estimated)' : ''}` : 'No data')), best: bestOf(rank, 'low') });
  } else {
    rows.push({ key: 'chance', label: 'Your chance', cells: cols.map(() => 'Premium'), best: [], note: 'locked' });
  }

  const closes = cols.map((c) => closingFor(p, c!.id));
  const oneRoute = closes.every((x) => x && x.route === closes[0]!.route);
  const unit = closes[0]?.unit ?? 'rank';
  rows.push({
    key: 'closing', label: 'Last year closing',
    cells: closes.map((x, i) => (x ? `${x.estimated ? 'Estimated: about ' : ''}${unit === 'rank' && x.unit === 'rank' ? fmt(Math.round(x.v)) : fmt(x.v)} (${x.route}, ${x.course})` : noCutCell(cols[i]!.id))),
    // Easiest to get into is best: the highest closing rank, or the lowest closing score. Only like with like.
    best: oneRoute ? bestOf(closes.map((x) => x?.v ?? null), unit === 'rank' ? 'high' : 'low') : [],
  });

  const fees = cols.map((c) => c!.fee4yLakh);
  const feeCell = (c: NonNullable<(typeof cols)[number]>) => {
    if (c.fee4yLakh == null) return 'Not known';
    const yrs = c.feeYears && c.feeYears !== 4 ? ` for ${fmtYears(c.feeYears)} years` : '';
    return `${c.feeConf === 'estimate' ? 'Estimated: about ' : ''}${feeWords(c.fee4yLakh)}${yrs}`;
  };
  rows.push({ key: 'fees', label: 'Fees, whole course', cells: cols.map((c) => feeCell(c!)), best: bestOf(fees, 'low') });

  const sal = cols.map((c) => c!.salaryLpa);
  rows.push({ key: 'salary', label: 'Median salary', cells: sal.map((s) => (s != null ? `${fmt(s)} LPA` : 'Not known')), best: bestOf(sal, 'high') });

  const facts = cols.map((c) => collegeFacts(c!.id, stream));
  // Each college's rank in the NIRF list that fits this stream. Ranks in different lists aren't compared.
  const nr = cols.map((c) => nirfOf(c!.id, stream));
  const lists = new Set(nr.filter((r) => r?.rank != null).map((r) => r!.list));
  const nirf = nr.map((r) => (lists.size === 1 ? r?.rank ?? null : null));
  const cellOf = (r: (typeof nr)[number]) => (!r ? 'Not ranked' : `${r.rank != null ? `#${r.rank}` : r.band}${r.otherList ? ` (${r.list.toLowerCase()} list)` : ''}`);
  rows.push({ key: 'nirf', label: `NIRF rank ${nr.find((r) => r)?.year ?? ''}`.trim(), cells: nr.map(cellOf), best: bestOf(nirf, 'low') });

  const seats = facts.map((f) => f?.intake ?? null);
  rows.push({ key: 'seats', label: 'Seats a year', cells: seats.map((s) => (s != null ? fmt(s) : 'Not known')), best: bestOf(seats, 'high') });

  rows.push({ key: 'place', label: 'City, state', cells: cols.map((c) => `${c!.city}, ${c!.state}`), best: [] });
  rows.push({ key: 'owner', label: 'Ownership', cells: cols.map((c) => ownerWords(c!) ?? c!.kind ?? 'Not known'), best: [] });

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

/** o is set when the option is in a branch the student didn't pick, because none of their picked branches is within reach there. */
export interface Choice { c: number; course: string; v: number | null; chance: Chance | null; o?: 1; /** v is the app's estimate (lib/estimate.ts). */ e?: 'quota' | 'model' }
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

/** The counselling to open the list on: the one where their number gives the most options, JoSAA when it is even. */
export function startRoute(p: Profile, routes: string[] = routesWithScore(p)): string | null {
  const n = new Map(routes.map((r) => { const rc = routeCuts(p, r); return [r, [suggestChoices(rc, []).length, Number(r.startsWith('JoSAA')), rc.cuts.size]] as const; }));
  return [...routes].sort((a, b) => { const x = n.get(a)!, y = n.get(b)!; return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; })[0] ?? null;
}

/** Reach first, then Good, then Safe (Unlikely, if kept, before Reach). Within a band, hardest to get first. */
export function orderChoices(items: Choice[], unit: Unit): Choice[] {
  const band = (c: Choice) => (c.chance ? ['Unlikely', 'Reach', 'Good', 'Safe'].indexOf(c.chance) : 4);
  const hard = (c: Choice) => (c.v == null ? Infinity : unit === 'rank' ? c.v : -c.v);
  return [...items].sort((a, b) => band(a) - band(b) || hard(a) - hard(b));
}

export interface Cut { v: number; course: string; /** Only another branch is within reach at this college. */ o?: true; /** Estimated, not published. */ e?: 'quota' | 'model' }
export interface RouteCuts { k: string; mine: number | null; unit: Unit; cuts: Map<number, Cut>; branch: string | null }

/** One number per college on a route, in the student's own category when it has rows (else General), on the quota that
 *  applies at each college. A picked branch the student can reach comes first. Where none of the picked branches is
 *  within reach but another branch is, that branch's number is used and marked, so the student sees there is a seat for
 *  them there. Course lists are used when given, else summary rows, which only know the stream's headline branch. */
export function routeCuts(p: Profile, route: string, courses: Course[] = []): RouteCuts {
  const unit = routeByName.get(route)?.unit ?? 'rank';
  const stream = routeStream(route);
  const keys = pickedBranches(p);
  const has = (k: string) => data.cutoffs.some((r) => r.r === route && r.k === k);
  const k = has(p.category) ? p.category : 'OPEN';
  const mineRaw = scoreForRoute(p, route, k !== 'OPEN') ?? null;
  const mine = mineRaw != null && Number.isFinite(mineRaw) && mineRaw > 0 ? mineRaw : null;
  const reach = (v: number) => mine == null || chanceFor(unit, mine, v) !== 'Unlikely';
  const cuts = new Map<number, Cut>();
  for (const q of ['H', 'O', 'A'] as const) {
    const listed = courses.filter((x) => x.r === route && x.k === k && x.q === q);
    const from = (key: string | null) => (listed.length ? cutsFromCourses(listed, unit, stream, key) : cutsFromRows(route, k, q, key));
    // Summary rows only know the headline branch; for any other picked branch there, whether the college has it is unknown.
    const known = listed.length > 0 || keys.includes(streamInfo(stream).headline.key);
    const mapped = keys.map(from);
    const easy = from(null);
    const ids = new Set<number>([...easy.keys(), ...mapped.flatMap((m) => [...m.keys()])]);
    for (const id of ids) {
      const c = collegeById.get(id);
      if (!c || notForThem(c, p) || cuts.has(id) || !quotaApplies(q, homeStates(p), c)) continue;
      const mineCuts = mapped.map((m) => m.get(id)).filter((x): x is { v: number; course: string } => !!x);
      const inReach = mineCuts.find((x) => reach(x.v));
      const e = easy.get(id);
      if (!keys.length) { if (e) cuts.set(id, e); continue; }
      if (inReach) cuts.set(id, inReach);
      else if (e && known && (mine == null ? !mineCuts.length : reach(e.v))) cuts.set(id, keys.some((key) => inSameGroup(e.course, stream, key)) ? e : { v: e.v, course: e.course === 'easiest course' ? 'Another branch' : e.course, o: true });
      else if (mineCuts.length) cuts.set(id, mineCuts[0]);
      else if (e && !known) cuts.set(id, e);
    }
    // Colleges with no published number on this route and quota get the app's estimate, marked as one.
    for (const r of estimatedRows) {
      if (r.r !== route || r.k !== k || r.q !== q || cuts.has(r.c)) continue;
      if (!(cutoffsByCollege.get(r.c) ?? []).includes(r)) continue; // a published row took its place
      const c = collegeById.get(r.c);
      if (!c || notForThem(c, p) || !quotaApplies(q, homeStates(p), c)) continue;
      cuts.set(r.c, { v: r.e === 'model' ? r.m : r.a, course: r.e === 'model' ? 'typical branch' : 'easiest course', e: r.e });
    }
  }
  return { k, mine, unit, cuts, branch: keys[0] ? branchName(stream, keys[0]) : null };
}

/** A first list for one route: the shortlisted colleges on that route, then a few Reach, Good and Safe options the
 *  student didn't save, the ones nearest their number in each band. */
export function suggestChoices(
  rc: RouteCuts, shortlist: number[], per: Partial<Record<Chance, number>> = { Reach: 8, Good: 8, Safe: 6 }, otherBranches = true,
): Choice[] {
  const { unit, cuts } = rc;
  const toChoice = (id: number): Choice | null => {
    const cut = cuts.get(id);
    return cut ? cutToChoice(rc, id, cut) : null;
  };
  const out: Choice[] = [];
  for (const id of shortlist) { const ch = toChoice(id); if (ch) out.push(ch); }
  const taken = new Set(out.map((x) => x.c));
  const left: Record<string, number> = { ...per };
  const extra = [...cuts.keys()].filter((id) => !taken.has(id)).map(toChoice)
    .filter((x): x is Choice => !!x && !!x.chance && x.chance !== 'Unlikely' && (otherBranches || !x.o));
  // Hardest first within each band: a Safe option just under Good, a Good just under Reach, sits nearest the student's number.
  // Other-branch options compete for places like the rest; they are marked, and the student can leave them out.
  for (const ch of orderChoices(extra, unit)) {
    if ((left[ch.chance!] ?? 0) <= 0) continue;
    left[ch.chance!]--;
    out.push(ch);
  }
  return orderChoices(out, unit);
}

/** A college's cut on a route as a list option, with the student's chance and the other-branch mark. */
export function cutToChoice(rc: RouteCuts, id: number, cut: Cut): Choice {
  return {
    c: id, course: cut.course, v: cut.v, chance: rc.mine != null ? chanceForRow(rc.unit, rc.mine, cut.v, cut) : null,
    ...(cut.o ? { o: 1 as const } : {}), ...(cut.e ? { e: cut.e } : {}),
  };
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
  const lines = list.items.map((x, i) => `${i + 1}. ${name(x.c)}, ${x.course}${x.chance ? ` (${x.chance}${x.e ? ', estimated cutoff' : ''})` : ''}`);
  return `My ${list.route} choice list:\n${lines.join('\n')}`;
}
