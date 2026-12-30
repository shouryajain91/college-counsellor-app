// Which of two colleges is easier to get into, in words with the reason (30 Dec 2026). Through the same exam it goes by last
// year's closings for the student's own seats; through different exams, by how hard each exam and its seats are
// (lib/difficulty). Published closings only: an estimate never decides it.
import { collegeById, ROUTE_EXAM, routeByName } from './data';
import { andList, bandOf, examDifficulty, examVersus, gapWord, partReasons, seatStep, shareAt, withSeats, type Band, type Versus } from './difficulty';
import { fmtNum } from './format';
import { shortName } from './names';
import { easiestCourse, inBranch, parseCourse } from './courses';
import { rowView } from './cutoffs';
import { branchName, collegeRows, pickedBranches } from './similar';
import { routeStream, streamInfo, streamOf } from './streams';
import type { Category, Cutoff, Profile, Unit } from './types';

const nameOf = (id: number) => { const c = collegeById.get(id); return c ? shortName(c) : ''; };
const unitOf = (r: string): Unit => routeByName.get(r)?.unit ?? 'rank';

/** Where a branch's last seat went at a college on one route (every college on the same footing, however many computer science
 *  courses it lists), or a typical seat when no branch is asked; the easiest of the student's quotas. */
function closeAt(p: Profile, id: number, route: string, k: Category, branch: string | null): { v: number; label: string } | null {
  const unit = unitOf(route), out: { v: number; label: string }[] = [];
  for (const r of collegeRows(id, p) as Cutoff[]) {
    if (r.e || r.r !== route || r.k !== k) continue;
    if (!branch) { out.push({ v: r.m, label: '' }); continue; }
    const stream = routeStream(route), label = branchName(stream, branch).replace(/ \(.*\)$/, '');
    const all = rowView(r).courses.filter((c) => inBranch(c.n, stream, branch)), plain = all.filter((c) => !parseCourse(c.n).variant);
    const last = easiestCourse(plain.length ? plain : all, unit)?.v ?? (branch === streamInfo(stream).headline.key ? r.s : null);
    if (last != null) out.push({ v: last, label });
  }
  return out.sort((a, b) => (unit === 'rank' ? b.v - a.v : a.v - b.v))[0] ?? null;
}
const routesAt = (p: Profile, id: number, k?: Category) => [...new Set((collegeRows(id, p) as Cutoff[]).filter((r) => !r.e && (!k || r.k === k)).map((r) => r.r))];
const at = (unit: Unit, v: number) => (unit === 'rank' ? `rank ${fmtNum(Math.round(v))}` : unit === 'pct' ? `${fmtNum(v)} percentile` : `a score of ${fmtNum(v)}`);

export interface Place { route: string; exam: string; parts: number[]; score: number; share: number; /** The branch the closing is for, '' for a typical one. */ label: string }
/** Where a college stands on the exam steps: its easiest way in, by General seats, for the student's branch or a typical one. */
export function placesOf(p: Profile, id: number): Place[] {
  const stream = streamOf(p), out: Place[] = [];
  for (const route of routesAt(p, id, 'OPEN')) {
    const exam = ROUTE_EXAM.get(route);
    if (!exam || !examDifficulty(exam, stream)) continue;
    const key = pickedBranches(p)[0] ?? null;
    const c = (key && closeAt(p, id, route, 'OPEN', key)) || closeAt(p, id, route, 'OPEN', null);
    const share = c ? shareAt(route, unitOf(route), c.v) : null;
    if (share == null) continue; // nobody published how many sat it, so this college's own competition isn't known
    const s = withSeats(exam, stream, seatStep(share));
    if (s) out.push({ route, exam, ...s, share, label: c!.label });
  }
  return out.sort((a, b) => a.score - b.score);
}
const placeOf = (p: Profile, id: number): Place | null => placesOf(p, id)[0] ?? null;
export function collegeBand(p: Profile, id: number): Band | null {
  const x = placeOf(p, id);
  return x && bandOf(x.score);
}

/** What sets one exam apart from another, said about it by name. */
export const examWords = (exam: string, seats: string): Parameters<typeof partReasons>[2] => ({
  seats: [`there is less competition for ${seats}`, `there is more competition for ${seats}`], questions: [`${exam} asks more direct questions`, `${exam} asks deeper questions`],
  length: [`${exam} needs less preparation`, `${exam} needs more preparation`], speed: [`${exam} is easier on time and marking`, `${exam} is tighter on time and marking`],
  chances: [`less rides on a single attempt at ${exam}`, `more rides on a single attempt at ${exam}`],
});

export interface CollegeVersus extends Versus {
  /** Below 0 when the first college is easier, 0 when about the same. */ dir: number;
  /** Only their exams could be compared, not the colleges' own seats. */ examOnly?: true;
}

/** College a against college b for this student, or null when last year's figures can't settle it. */
export function collegeVersus(p: Profile, a: number, b: number): CollegeVersus | null {
  const A = nameOf(a), B = nameOf(b);
  if (!A || !B || a === b) return null;
  const mine = new Set(Object.keys(p.scores));
  for (const k of [...new Set<Category>([p.category, 'OPEN'])]) {
    const common = routesAt(p, a, k).filter((r) => routesAt(p, b, k).includes(r)).sort((x, y) => Number(mine.has(ROUTE_EXAM.get(y) ?? '')) - Number(mine.has(ROUTE_EXAM.get(x) ?? '')));
    for (const route of common) for (const key of [...pickedBranches(p).slice(0, 2), null]) {
      const x = closeAt(p, a, route, k, key), y = closeAt(p, b, route, k, key);
      if (!x || !y) continue;
      const unit = unitOf(route), exam = ROUTE_EXAM.get(route) ?? route;
      // How many times as many students were still in reach at the easier college; for marks, how far apart they are.
      const left = (v: number) => (unit === 'rank' ? v : unit === 'pct' ? Math.max(0.01, 100 - v) : null);
      const [lx, ly] = [left(x.v), left(y.v)], easierA = unit === 'rank' ? x.v > y.v : x.v < y.v;
      const same = lx != null && ly != null ? Math.max(lx / ly, ly / lx) < 1.15 : Math.abs(x.v - y.v) / Math.max(x.v, y.v) < 0.01;
      // At the very top a few thousand ranks is a small step, so how far apart the two really are counts too.
      const [sx, sy] = [x, y].map((c) => { const s = k === 'OPEN' ? shareAt(route, unit, c.v) : null; return s == null ? null : seatStep(s); }), gap = sx != null && sy != null ? Math.abs(sx - sy) : 1;
      const little = lx != null && ly != null ? Math.max(lx / ly, ly / lx) < (gap === 0 ? 3 : 1.6) : Math.abs(x.v - y.v) / Math.max(x.v, y.v) < 0.04;
      const much = lx != null && ly != null && Math.max(lx / ly, ly / lx) >= 4 && gap >= 1;
      const still = sx != null && sy != null && Math.min(sx, sy) >= 4.5 ? ' Both are still hard to get into.' : '';
      const seat = key ? `last ${x.label} seat` : 'typical seat', whose = k === 'OPEN' ? '' : ` for ${k}`;
      if (same) return { dir: 0, head: `${A} is about as hard to get into as ${B}`, why: `Through ${exam}, their ${seat}s went at almost the same point last year: ${at(unit, x.v)} and ${at(unit, y.v)}${whose}.` };
      const [e, h] = easierA ? [x, y] : [y, x];
      const why = easierA
        ? `There is less competition for it. Through ${exam}, its ${seat}${whose} went at ${at(unit, e.v)} last year, against ${at(unit, h.v)} at ${B}.${still}`
        : `There is more competition for it. Through ${exam}, its ${seat}${whose} went at ${at(unit, h.v)} last year, against ${at(unit, e.v)} at ${B}.${still}`;
      return { dir: easierA ? -1 : 1, head: `${A} is ${little ? 'a little ' : much ? 'much ' : ''}${easierA ? 'easier' : 'harder'} to get into than ${B}`, why };
    }
  }
  const x = placeOf(p, a), y = placeOf(p, b);
  if (!x || !y) return examsOnly(p, a, b);
  if (x.exam === y.exam) return null;
  const word = gapWord(x.score - y.score);
  const r = partReasons(x.parts, y.parts, examWords(x.exam, 'its seats'));
  const exams = `${A} takes ${x.exam} and ${B} takes ${y.exam}.`, up = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (!word) return { dir: 0, head: `${A} is about as hard to get into as ${B}`, why: `${exams}${r.easier[0] && r.harder[0] ? ` ${up(r.easier[0])}, but ${r.harder[0]}.` : ''}` };
  const [main, but] = x.score < y.score ? [r.easier, r.harder] : [r.harder, r.easier];
  return { dir: x.score < y.score ? -1 : 1, head: `${A} is ${word} to get into than ${B}`, why: `${exams} ${up(andList(main))}.${but.length ? ` But ${but[0]}.` : ''}` };
}

/** When a college's own seats can't be placed (BITS: nobody says how many sit BITSAT), its exam against the other's still says something. */
function examsOnly(p: Profile, a: number, b: number): CollegeVersus | null {
  const exam = (id: number) => routesAt(p, id).map((r) => ROUTE_EXAM.get(r)).find((e) => e && examDifficulty(e, streamOf(p)));
  const x = exam(a), y = exam(b), v = x && y && x !== y ? examVersus(x, y, streamOf(p)) : null;
  return v ? { dir: 0, examOnly: true, head: v.head, why: `${v.why} ${nameOf(a)} takes ${x} and ${nameOf(b)} takes ${y}.` } : null;
}

/** Two or three colleges from easiest to hardest to get into, with a line for each step up. Null when any pair can't be settled. */
export function easiestFirst(p: Profile, ids: number[]): { ids: number[]; steps: CollegeVersus[]; bands: (Band | null)[] } | null {
  const pair = (a: number, b: number) => collegeVersus(p, a, b);
  const wins = ids.map((a) => ids.filter((b) => b !== a).map((b) => pair(a, b)));
  if (ids.length < 2 || wins.some((w) => w.some((v) => !v || v.examOnly))) return null;
  const by = new Map(ids.map((id, i) => [id, wins[i].reduce((s, v) => s + v!.dir, 0)]));
  const order = [...ids].sort((a, b) => by.get(a)! - by.get(b)!);
  const steps = order.slice(1).map((id, i) => pair(order[i], id)!);
  const bands = order.map((id) => collegeBand(p, id));
  const LEVEL: Record<Band, number> = { Easier: 1, Moderate: 2, Hard: 3, 'Very hard': 4, Extreme: 5 };
  // The steps are for General seats: where they'd say the opposite of the student's own closings, leave them out.
  const fit = bands.every((x, i) => x && (i === 0 || LEVEL[x] >= LEVEL[bands[i - 1]!]));
  return { ids: order, steps, bands: fit ? bands : order.map(() => null) };
}

/** Every pair that can be compared, for when the colleges can't all be put in one order. */
export function pairsOf(p: Profile, ids: number[]): CollegeVersus[] {
  return ids.flatMap((a, i) => ids.slice(i + 1).map((b) => collegeVersus(p, a, b))).filter((v): v is CollegeVersus => !!v);
}

/** Of the colleges shown on an exam's page, the easiest against the hardest to get into through that exam. */
export function hardestAndEasiest(p: Profile, ids: number[], exam: string): CollegeVersus | null {
  const known = ids.filter((id) => (collegeRows(id, p) as Cutoff[]).some((r) => !r.e && ROUTE_EXAM.get(r.r) === exam));
  let best: { v: CollegeVersus; gap: number } | null = null;
  for (const a of known) for (const b of known) {
    const v = a === b ? null : collegeVersus(p, a, b);
    if (!v || v.dir >= 0 || !v.why.includes(`Through ${exam},`)) continue;
    const gap = known.reduce((n, c) => n + (c !== a && (collegeVersus(p, a, c)?.dir ?? 0) < 0 ? 1 : 0) + (c !== b && (collegeVersus(p, b, c)?.dir ?? 0) > 0 ? 1 : 0), 0);
    if (!best || gap > best.gap) best = { v, gap };
  }
  return best?.v ?? null;
}
