// The opportunity map (Shourya, 2 Jan 2027: "map should feel like a graph of dots... colleges the path there lights up with
// giving relevant exams and in meantime if user shares preferences then other colleges also light up"). The student stands in
// the middle, their exams around them, colleges around those. Which colleges get a name, where each one sits and how bright it
// is are all worked out here from the same lists the rest of the app uses; components/CollegeMap.tsx only draws it.
import acceptedRaw from '../data/accepted-exams.json';
import { abroadRoute } from './abroad';
import { kindName, streamMarks, traitsFor } from './affinity';
import { statedExams } from './data';
import { examDifficulty } from './difficulty';
import { acronym, shortName } from './names';
import { nirfOf, nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { runByGovt } from './owner';
import { openTo } from './options';
import { placementsMatter } from './clusters';
import { hasStreamCutoff, streamPool } from './pool';
import { hasAnyScore, homeStates, predictCollege } from './predict';
import { sectionPage } from './sections';
import { examsOf, examStreams, streamOf, type Stream } from './streams';
import type { Chance, College, Profile } from './types';
import { closingOf, inRange, isRange } from './percentile';
import { notForThem } from './women';
import { formOpen, stateOfExam } from './worth';

// ---- exams -----------------------------------------------------------------------------------------------------------

/** An exam that can only be taken after another one. */
export const AFTER: Record<string, string> = { 'JEE Advanced': 'JEE Main' };
/** Papers for architecture alone: no way into the courses this map is about, unless the student is writing one. */
const ARCH = new Set(['NATA', 'JEE Main Paper 2', 'AAT']);
const fits = (e: string, stream: Stream) => examsOf(stream).includes(e) || examStreams(e).includes(stream);
/** What colleges with no cutoff in our data say they take (Thapar, Shiv Nadar, IIIT Hyderabad), from their own pages. */
const accepted = new Map<number, string[]>();
const CUET = new Set<number>(acceptedRaw.cuet);
/** One exam, two spellings in our sources. */
const SAME: Record<string, string> = { 'Uni-Gauge-E': 'Uni-GAUGE E' };
for (const [exams, ids] of Object.entries(acceptedRaw.takes)) for (const part of ids.split(',')) { const [a, b] = part.split('-').map(Number); for (let id = a; id <= (b ?? a); id++) accepted.set(id, exams.split('+')); }
/** Every exam we hold for a college that is a way in for this stream. `more` are those its own pages named (read live). */
export function doorsOf(id: number, stream: Stream, more: string[] = []): string[] {
  // One page can stand for several records (lib/sections.ts): the exams are the student's own section's.
  const page = sectionPage(id), eng = stream === 'Engineering';
  return [...new Set([...[...examsForCollege(id), ...(statedExams(id) ?? []), ...(eng ? accepted.get(page) ?? [] : [])].map((e) => SAME[e] ?? e).filter((e) => fits(e, stream)), ...(eng && CUET.has(page) ? ['CUET UG'] : []), ...more.map((e) => SAME[e] ?? e)])];
}
/** Whether a student can still go for an exam: not another state's own, not turned down, form not closed. */
const canTake = (e: string, p: Profile, homes: string[]) => e in p.scores || (!(p.notTaking ?? []).includes(e) && (!stateOfExam(e) || homes.includes(stateOfExam(e)!)) && formOpen(AFTER[e] ?? e, p));

// ---- who is on it ----------------------------------------------------------------------------------------------------

export interface Spot { c: College; exams: string[]; /** In reach or open with the exams they are writing. */ open: boolean; chance: Chance | null; /** They have a number, but the college has no cutoff to hold it against. */ unknown?: boolean; /** Private, with no NIRF rank and no cutoff, and strong all the same. */ star?: boolean }
export interface MapPool { spots: Map<number, Spot>; /** Best first. */ order: number[]; exams: string[]; open: number; more: number }

/** Every college the map can show: those open to this student, and the well ranked ones one more exam would open. */
export function mapPool(p: Profile, more: Record<number, string[]> = {}, /** Looked up by name: on the map wherever it ranks. */ found: number[] = []): MapPool {
  const stream = streamOf(p), homes = homeStates(p), now = new Set(openTo(p).map((c) => c.id)), spots = new Map<number, Spot>(), scored = hasAnyScore(p);
  // A dental college's rank is among dental colleges, so it stands behind the medical ones.
  const rank = (id: number) => nirfSortKey(id, stream) + (stream === 'Medical' && nirfOf(id, stream)?.list === 'Dental' ? 70 : 0);
  // NIRF leaves out most newer private universities and they publish no cutoff, so going by those alone they never got a
  // name (Shourya, 2 Jan 2027: "why does plaksha type colleges dont show"). Pay in the best quarter stands in for a rank,
  // and for the wide last bands too: LNMIIT Jaipur and DAIICT are in 201 to 300.
  const pay = streamMarks(stream).pay, star = (c: College) => rank(c.id) > 200 && c.salaryLpa != null && c.salaryLpa >= pay && !hasStreamCutoff(c, stream) && !runByGovt(c);
  const unranked: Spot[] = [];
  for (const c of streamPool(stream)) {
    if (notForThem(c, p)) continue;
    const exams = doorsOf(c.id, stream, more[c.id]).filter((e) => canTake(e, p, homes) && (!ARCH.has(e) || e in p.scores)), open = now.has(c.id) && (exams.some((e) => e in p.scores) || !Object.keys(p.scores).length);
    if (!exams.length) continue;
    const have = exams.some((e) => e in p.scores), chance = scored && have ? predictCollege(p, c.id)?.chance ?? null : null;
    const spot: Spot = { c, exams, open, chance, star: star(c), unknown: !open && scored && have && !chance };
    if (open || rank(c.id) <= 120 || abroadRoute(c.id) || spot.star || found.includes(c.id)) spots.set(c.id, spot); else unranked.push(spot);
  }
  // Few colleges are ranked in some streams (design): a map this empty takes in what other exams open.
  if (spots.size < 16) unranked.sort((a, b) => Number(homes.includes(b.c.state)) - Number(homes.includes(a.c.state)) || Number(!stateOfExam(b.exams[0])) - Number(!stateOfExam(a.exams[0])) || rank(a.c.id) - rank(b.c.id) || a.c.id - b.c.id).slice(0, 60).forEach((x) => spots.set(x.c.id, x));
  const worth = (s: Spot) => {
    const r = rank(s.c.id);
    return (s.star ? 30 + 2 * Math.min(20, s.c.salaryLpa!) : r < 999 ? Math.max(0, 110 - r) : 0) + (s.open ? 18 : 0) + (homes.includes(s.c.state) ? 22 : 0) + ({ Good: 16, Reach: 12, Safe: 6, Unlikely: -40 } as const)[s.chance ?? 'Safe'] + (abroadRoute(s.c.id) ? 12 : 0) + Math.min(14, (s.c.salaryLpa ?? 0) / 2);
  };
  const v = new Map([...spots.values()].map((s) => [s.c.id, worth(s)]));
  const order = [...spots.keys()].sort((a, b) => v.get(b)! - v.get(a)! || a - b);
  // The exams around the student: their own first, then the ones that open the best of the rest.
  const mine = Object.keys(p.scores).filter((e) => fits(e, stream) && [...spots.values()].some((s) => s.exams.includes(e)) || Object.entries(AFTER).some(([x, y]) => y === e && order.some((id) => spots.get(id)!.exams.includes(x))));
  // An exam is worth as much as the best college it adds, and a little for each of the others.
  const gain = new Map<string, number>();
  order.slice(0, 160).forEach((id) => { const x = spots.get(id)!, own = x.exams.some((e) => mine.includes(e)); for (const e of x.exams) { const was = gain.get(e) ?? 0, w = v.get(id)! * (own ? 0.25 : 1); gain.set(e, was ? Math.max(was, w) + w * 0.02 : w); } });
  const rest = [...gain].filter(([e]) => !mine.includes(e)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([e]) => e);
  const exams = [...new Set([...mine.slice(0, 4), ...rest])].slice(0, 6);
  // The one before it comes along (JEE Main before JEE Advanced).
  for (const e of [...exams]) if (AFTER[e] && !exams.includes(AFTER[e])) { exams.splice(exams.indexOf(e), 0, AFTER[e]); if (exams.length > 6) exams.pop(); }
  const open = [...spots.values()].filter((s) => s.open).length;
  // Only a college whose exams they haven't picked is one exam away; the rest their own number doesn't reach.
  return { spots, order, exams, open, more: [...spots.values()].filter((s) => !s.open && !s.exams.some((e) => e in p.scores)).length };
}

// ---- what makes them light up ----------------------------------------------------------------------------------------

export interface Lens { k: string; label: string; n: number; /** What it means, where the name alone doesn't say. */ note?: string }
const ofKind = (k: string) => /^(kind|run|region):/.test(k);
/** The preferences on the map, each with how many of its colleges have it. */
export function lenses(p: Profile, pool: MapPool): Lens[] {
  const stream = streamOf(p), traits = traitsFor(p), n = new Map<string, number>();
  for (const s of pool.spots.values()) for (const k of new Set(Object.values(traits(s.c)))) if (k) n.set(k, (n.get(k) ?? 0) + 1);
  const at = (k: string) => n.get(k) ?? 0;
  const kinds = [...n.keys()].filter((k) => k.startsWith('kind:')).sort((a, b) => at(b) - at(a)).slice(0, 3).sort((a) => (a === 'kind:IIT' ? -1 : 1));
  const all: Lens[] = [
    ...(placementsMatter(stream) ? [{ k: 'jobs:high', label: 'Placements', n: at('jobs:high') }] : []),
    { k: 'abroad:yes', label: stream === 'Engineering' ? 'MS abroad' : 'Study abroad', n: at('abroad:yes') },
    ...(p.homeState ? [{ k: `state:${p.homeState}`, label: 'Near home', n: at(`state:${p.homeState}`), note: `in ${p.homeState}` }] : []),
    ...kinds.map((k) => ({ k, label: kindName(k.slice(5)) ?? k.slice(5), n: at(k) })),
    { k: 'region:state', label: 'Regional', n: at('region:state'), note: "with seats through a state's own exam" },
    { k: 'run:private', label: 'Private', n: at('run:private') },
    { k: 'run:govt', label: 'Government', n: at('run:govt') },
    { k: 'fee:low', label: 'Lower fees', n: at('fee:low') },
  ];
  return all.filter((x) => x.n > 0);
}
/** How much of what they picked a college has, 0 to 1. Kinds of college are either or, and so are percentile ranges;
 *  everything else adds up. A college with no cutoff stays in every range, and the map marks it (cutoffNA). */
export function litBy(p: Profile, on: string[]): (c: College) => number {
  const traits = traitsFor(p), pct = on.filter(isRange), kinds = on.filter(ofKind), rest = on.filter((k) => !ofKind(k) && !isRange(k)), of = rest.length + (kinds.length ? 1 : 0) + (pct.length ? 1 : 0), had = new Map<number, number>();
  return (c) => {
    if (!of) return 0;
    let v = had.get(c.id);
    if (v == null) {
      const t = new Set(Object.values(traits(c))), x = pct.length ? closingOf(p, c) : null;
      v = (rest.filter((k) => t.has(k)).length + (kinds.some((k) => t.has(k)) ? 1 : 0) + (x && (x.pct == null || inRange(pct, x)) ? 1 : 0)) / of;
      had.set(c.id, v);
    }
    return v;
  };
}
/** Whether a percentile range is picked and this college has no cutoff to hold against it. */
export const cutoffNA = (p: Profile, on: string[], c: College) => on.some(isRange) && closingOf(p, c).pct == null;

// ---- Home: groups instead of single colleges --------------------------------------------------------------------------

export interface Group extends Lens { x: number; y: number; r: number; /** One of theirs can be reached with the exams they are writing. */ open: boolean; /** They asked for it. */ told: boolean }
/** Home's map is this big, with the student in the middle. */
export const HOME = { w: 358, h: 276, x: 179, y: 130 };
const GROUP_AT = [[66, 44], [179, 40], [292, 44], [48, 128], [310, 128], [70, 212], [179, 220], [288, 212]] as const;
const USE = [[], [1], [3, 4], [1, 5, 7], [0, 2, 5, 7], [0, 1, 2, 5, 7], [0, 1, 2, 5, 6, 7], [0, 1, 2, 3, 4, 5, 7], [0, 1, 2, 3, 4, 5, 6, 7]];
/** Groups a student knows by name (Shourya, 2 Jan 2027: "group of colleges in dots rather than just plain dots"), each as
 *  big as it has colleges. What they asked for comes first. */
export function homeGroups(p: Profile, pool: MapPool): Group[] {
  const first = (k: string) => (p.likes?.includes(k) ? 0 : k.startsWith('kind:') ? 1 : ({ 'jobs:high': 2, 'abroad:yes': 3 } as Record<string, number>)[k] ?? (k.startsWith('state:') ? 2 : k === 'run:private' ? 4 : k === 'region:state' ? 5 : 6));
  const traits = traitsFor(p), list = lenses(p, pool).filter((l) => l.n > 1 || p.likes?.includes(l.k)).map((l, i) => ({ l, i })).sort((a, b) => first(a.l.k) - first(b.l.k) || a.i - b.i).slice(0, 8).map((x) => x.l), most = Math.max(1, ...list.map((l) => l.n)), at = USE[list.length];
  const has = new Map<string, boolean>(); for (const s of pool.spots.values()) if (s.open) for (const k of Object.values(traits(s.c))) if (k) has.set(k, true);
  return list.map((l, i) => ({ ...l, x: GROUP_AT[at[i]][0], y: GROUP_AT[at[i]][1], r: Math.round(16 + 10 * Math.sqrt(l.n / most)), open: has.get(l.k) ?? false, told: !!p.likes?.includes(l.k) }));
}

// ---- which ones get a name, and where ---------------------------------------------------------------------------------

/** The drawing is this big; every place below is in it. */
export const W = 358, H = 410, YOU = { x: 179, y: 208 };
/** Places for a named college, far enough apart that no two names meet. */
export const SEATS = [[46, 26], [134, 20], [224, 20], [312, 26], [90, 76], [179, 70], [268, 76], [38, 134], [320, 134], [38, 204], [320, 204], [38, 274], [320, 274], [90, 330], [179, 338], [268, 330], [134, 384], [224, 384]] as const;
const EXAM_AT = [[120, 148], [238, 148], [104, 212], [254, 212], [126, 274], [232, 274]] as const;
/** Six around the student in a ring; fewer spread out evenly. */
export function examPlaces(exams: string[]): Map<string, { x: number; y: number }> {
  if (exams.length === 1) return new Map([[exams[0], { x: YOU.x, y: 142 }]]);
  const use = exams.length >= 5 ? [0, 1, 2, 3, 4, 5] : exams.length === 4 ? [0, 1, 4, 5] : exams.length === 3 ? [0, 1, 4] : [0, 5];
  return new Map(exams.slice(0, 6).map((e, i) => [e, { x: EXAM_AT[use[i]][0], y: EXAM_AT[use[i]][1] }]));
}
export type Seated = Record<number, number>; // place in SEATS to college id

/** Two or three of the strong private ones NIRF leaves out come first, or the ranked ones would take every place. */
const starsFirst = (pool: MapPool, ids: number[], n: number) => { const s = ids.filter((id) => pool.spots.get(id)!.star).slice(0, n); return [...s, ...ids.filter((id) => !s.includes(id))]; };
/** The lit ones in the order they get a name. With a percentile range, two that closed in it for each one with no cutoff. */
function litFirst(p: Profile, pool: MapPool, ids: number[], on: string[], stars: number): number[] {
  if (!on.some(isRange)) return starsFirst(pool, ids, stars);
  const na = starsFirst(pool, ids.filter((id) => cutoffNA(p, on, pool.spots.get(id)!.c)), 2), yes = ids.filter((id) => !na.includes(id)), out: number[] = [];
  while (yes.length || na.length) out.push(...yes.splice(0, 2), ...na.splice(0, 1));
  return out;
}
const reachable = (pool: MapPool) => pool.order.filter((id) => pool.spots.get(id)!.exams.some((e) => pool.exams.includes(e)));
/** The first set of names: a couple for each thing a student may ask for, then the best of the rest, no kind taking over.
 *  Each later set takes colleges not named yet, as long as there are any. */
export function firstNames(p: Profile, pool: MapPool, on: string[] = [], page = 0, keep: number[] = []): number[] {
  const list = reachable(pool), size = Math.min(SEATS.length - 2, list.length), traits = traitsFor(p), lit = litBy(p, on), has = new Map(list.map((id) => [id, new Set(Object.values(traits(pool.spots.get(id)!.c)))])), asks = lenses(p, pool);
  let seen = new Set<number>(), got = new Set<number>();
  for (let turn = 0; turn <= page; turn++) {
    const from = [...list.filter((id) => !seen.has(id)), ...list.filter((id) => seen.has(id))], kinds = new Map<string, number>(), exam = new Map<string, number>(), each = turn ? 1 : 2;
    got = new Set(turn === page ? keep : []);
    const take = (id: number) => { const s = pool.spots.get(id)!; got.add(id); kinds.set(s.c.kind, (kinds.get(s.c.kind) ?? 0) + 1); for (const e of s.exams) exam.set(e, (exam.get(e) ?? 0) + 1); };
    if (on.length) for (const id of litFirst(p, pool, from.filter((i) => lit(pool.spots.get(i)!.c) === 1), on, 3).slice(0, 9)) take(id);
    else for (const id of from.filter((i) => pool.spots.get(i)!.star && !got.has(i) && !seen.has(i)).slice(0, 4)) take(id);
    // Every exam on the map leads somewhere.
    for (const e of pool.exams) for (const id of from) { if ((exam.get(e) ?? 0) >= each || got.size >= size) break; if (!got.has(id) && pool.spots.get(id)!.exams.includes(e)) take(id); }
    for (const l of asks) { let n = [...got].filter((id) => has.get(id)?.has(l.k)).length; for (const id of from) { if (n >= each || got.size >= size) break; if (!got.has(id) && has.get(id)!.has(l.k)) { take(id); n++; } } }
    for (const cap of [3, 99]) for (const id of from) { if (got.size >= size) break; const k = pool.spots.get(id)!.c.kind; if (!got.has(id) && (kinds.get(k) ?? 0) < (k === 'IIT' ? Math.min(2, cap) : k === 'Private' || k === 'Government' ? cap + 3 : cap)) take(id); }
    got.forEach((id) => seen.add(id));
    if (seen.size >= list.length) seen = new Set();
  }
  return [...got].slice(0, size);
}
/** Seats each college near the exams that open it, so paths are short and cross as little as they can. */
export function seat(pool: MapPool, ids: number[], had: Seated = {}): Seated {
  const at = examPlaces(pool.exams), out: Seated = {}, left = new Set(ids);
  for (const [k, id] of Object.entries(had)) if (left.has(id)) { out[+k] = id; left.delete(id); }
  const cost = (id: number, k: number) => { const [x, y] = SEATS[k], e = pool.spots.get(id)!.exams.filter((v) => at.has(v)); return e.reduce((n, v) => n + Math.hypot(x - at.get(v)!.x, y - at.get(v)!.y), 0) / Math.max(1, e.length) + (pool.spots.get(id)!.open ? 0 : 0.5); };
  const fixed = new Set(Object.keys(out).map(Number)), free = SEATS.map((_, k) => k).filter((k) => !fixed.has(k));
  for (const id of left) { const k = free.sort((a, b) => cost(id, a) - cost(id, b))[0]; if (k == null) break; free.splice(free.indexOf(k), 1); out[k] = id; }
  const all = SEATS.map((_, k) => k).filter((k) => !fixed.has(k));
  for (let turn = 0; turn < 8; turn++) { let moved = false; for (const a of all) for (const b of all) if (a < b) { const x = out[a], y = out[b], now = (x != null ? cost(x, a) : 0) + (y != null ? cost(y, b) : 0), then = (x != null ? cost(x, b) : 0) + (y != null ? cost(y, a) : 0); if (then < now - 0.01) { if (y != null) out[a] = y; else delete out[a]; if (x != null) out[b] = x; else delete out[b]; moved = true; } } if (!moved) break; }
  return out;
}
/** When a preference is picked, colleges that have it take the places of ones that don't, so the map fills with light.
 *  Those already lit, saved or tapped stay exactly where they are, and a few quiet ones stay for contrast. */
export function relight(p: Profile, pool: MapPool, had: Seated, on: string[], hold: number[] = []): Seated {
  if (!on.length) return had;
  const lit = litBy(p, on), here = Object.values(had), fits = here.filter((id) => pool.spots.has(id) && lit(pool.spots.get(id)!.c) === 1), more = reachable(pool).filter((id) => !here.includes(id) && lit(pool.spots.get(id)!.c) === 1);
  let good = fits, fresh: number[];
  if (on.some(isRange)) {
    // Mostly colleges that closed in the range, with a few that have no cutoff beside them.
    const na = (id: number) => cutoffNA(p, on, pool.spots.get(id)!.c), yes = more.filter((id) => !na(id)).slice(0, Math.max(0, 9 - fits.filter((id) => !na(id)).length));
    good = [...fits.filter((id) => !na(id)), ...fits.filter(na).slice(0, 4)];
    fresh = [...yes, ...starsFirst(pool, more.filter(na), 2).slice(0, Math.max(0, 4 - fits.filter(na).length))];
  } else {
    const stars = good.filter((id) => pool.spots.get(id)!.star).length, want = Math.max(11 - good.length, 2 - stars), most = on.includes('run:private') ? 5 : 3;
    if (want <= 0) return had;
    fresh = starsFirst(pool, more, Math.max(0, most - stars)).slice(0, want);
  }
  const spare = fits.filter((id) => !good.includes(id));
  if (!fresh.length) return had;
  const rank = new Map(pool.order.map((id, i) => [id, i]));
  const drop = new Set(here.filter((id) => !good.includes(id) && !hold.includes(id)).sort((a, b) => Number(spare.includes(b)) - Number(spare.includes(a)) || (pool.spots.has(a) ? lit(pool.spots.get(a)!.c) : -1) - (pool.spots.has(b) ? lit(pool.spots.get(b)!.c) : -1) || (rank.get(b) ?? 1e9) - (rank.get(a) ?? 1e9)).slice(0, Math.max(0, fresh.length - (SEATS.length - here.length))));
  return seat(pool, [...here.filter((id) => !drop.has(id)), ...fresh].slice(0, SEATS.length), had);
}

/** Puts one college on the map by name. It takes a free place, or the place of the least known one not held. */
export function putOn(pool: MapPool, had: Seated, id: number, hold: number[] = []): Seated {
  if (Object.values(had).includes(id) || !pool.spots.has(id)) return had;
  const rank = new Map(pool.order.map((x, i) => [x, i])), here = Object.entries(had).filter(([, x]) => pool.spots.has(x));
  if (here.length >= SEATS.length) { const out = here.filter(([, x]) => !hold.includes(x)).sort((a, b) => rank.get(b[1])! - rank.get(a[1])!)[0] ?? here[0]; here.splice(here.indexOf(out), 1); }
  const kept = Object.fromEntries(here) as Seated;
  return seat(pool, [...Object.values(kept), id], kept);
}

/** The exams on the map while one college is open: every one that leads there, taking the places of exams that don't
 *  (Shourya, 2 Jan 2027: "colleges which take more than one exam, the map should show the other path"). */
export function examsFor(shown: string[], theirs: string[], mine: (e: string) => boolean): string[] {
  const all = [...new Set(theirs.flatMap((e) => (AFTER[e] ? [AFTER[e], e] : [e])))], need = all.filter((e) => !shown.includes(e)).sort((a, b) => Number(mine(b)) - Number(mine(a))), out = [...shown];
  for (const e of need) { let i = out.length - 1; while (i >= 0 && (all.includes(out[i]) || mine(out[i]))) i--; if (i >= 0) out[i] = e; else if (out.length < 6) out.push(e); else break; }
  return out;
}

/** The rest of the colleges as small lights between the named ones, each standing for a real one. */
export function dust(pool: MapPool, named: number[], n = 110): { id: number; x: number; y: number; r: number }[] {
  const rest = pool.order.filter((id) => !named.includes(id)), step = Math.max(1, rest.length / n), at = [...examPlaces(pool.exams).values(), YOU], out: { id: number; x: number; y: number; r: number }[] = [];
  for (let i = 1, k = 0; k < Math.min(n, rest.length) && i < 1400; i++) {
    // Evenly scattered and the same every time.
    const x = ((i * 0.7548776662) % 1) * (W - 8) + 4, y = ((i * 0.5698402909) % 1) * (H - 8) + 4;
    if (at.some((o) => Math.hypot(o.x - x, o.y - y) < 24) || SEATS.some(([sx, sy]) => Math.abs(sx - x) < 34 && y > sy - 9 && y < sy + 36)) continue;
    out.push({ id: rest[Math.floor(k * step)], x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: [0.9, 1.2, 1.6][i % 3] }); k++;
  }
  return out;
}

// ---- words -----------------------------------------------------------------------------------------------------------

/** Names the source has all in capitals: words in small letters again, short forms left alone. */
const tidy = (t: string) => (/[a-z]/.test(t) || !/\s/.test(t) ? t : t.replace(/[A-Z]{5,}/g, (w) => w[0] + w.slice(1).toLowerCase()));
/** A name that fits under its dot in two short lines. A general name ("Govt Medical College") goes by its city as well. */
export function dotName(c: College): string {
  const city = c.city || c.state, full = shortName(c), at = (t: string) => (t.includes(city) || `${t} ${city}`.length > 26 ? t : `${t} ${city}`);
  const govt = /^(?:Government|Govt\.?) (Medical|Dental) College/.exec(full);
  if (govt) return at(`Govt ${govt[1]}`);
  const s = tidy(full).replace(/^Indian Institute of Technology/, 'IIT').replace(/Institute of Engineering (and|&) Technology/, 'IET').replace(/Institute of Science (and|&) Technology/, 'IST').replace(/Institute of Technology/, 'IT').replace(/,? \(?(Deemed|Autonomous).*$/, '');
  if (s.length <= 26) return s;
  if (/^(Institute|College|Centre|School|Indian) /.test(s)) return at(acronym(s.split(',')[0]));
  let t = '';
  for (const w of s.split(/,?\s+/)) { if (`${t} ${w}`.trim().length > 24) break; t = `${t} ${w}`.trim(); }
  t = t.replace(/(\s+(of|and|for|the|&|in))+$/i, '') || s.slice(0, 24);
  return t.length < 15 ? at(t) : t;
}
const or = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} or ${x[x.length - 1]}`);
/** Their own exams first, and the easier one first among the rest. */
export const byEase = (exams: string[], p: Profile) => { const d = (e: string) => examDifficulty(e, streamOf(p))?.score ?? 50; return [...exams].sort((a, b) => Number(b in p.scores) - Number(a in p.scores) || d(a) - d(b)); };
/** "Through JEE Main, then JEE Advanced". Their own exams first, and the easier one first among the rest. */
export function routeLine(exams: string[], p: Profile): string {
  const list = byEase(exams, p).map((e) => (AFTER[e] ? `${AFTER[e]}, then ${e}` : e));
  return list.length > 4 ? `Through ${list.slice(0, 3).join(', ')} or ${list.length - 3} more` : `Through ${or(list)}`;
}
/** The one line that makes a student want to know more about it. */
export function hook(c: College, p: Profile, on: string[]): string {
  const away = abroadRoute(c.id), badge = nirfOf(c.id, streamOf(p))?.badge, pay = c.salaryLpa != null ? `median package of ₹${c.salaryLpa.toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh a year` : null;
  if (away && (on.includes('abroad:yes') || !badge)) return `${away.t}.`;
  return badge && pay ? `${badge}, with a ${pay}.` : badge ? `${badge}.` : pay ? `It has a ${pay}.` : `In ${c.city || c.state}.`;
}
