// The first list for a student who has only just signed up: colleges that are a good place to start for them, each with the
// reason, worked out from their sign-up answers alone (Shourya, 30 Dec 2026: "For just signed up too we need to have
// something personalized .. otherwise it looks very vanilla lists"). Two students with a different state, category or
// exams get a different row. Once there is a score, the matches say more than this, so it stops.
import { tooDear, tooFar } from './affinity';
import { clustersOf } from './clusters';
import { cutoffsByCollege, dataVersion, routeByName } from './data';
import { fmtNum } from './format';
import { hasAnyScore, homeStates } from './predict';
import { nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { streamPool } from './pool';
import { STATE_ROUTE } from './stateSeats';
import { routeInStream, streamInfo, streamOf } from './streams';
import type { College, Profile } from './types';
import { notForThem, womenOnly } from './women';
import { worthFor } from './worth';
import { seatState } from './sections';

export interface Start { c: College; why: string; kind: 'edge' | 'worth' | 'home' | 'exam' | 'near' | 'women' | 'top' }
/** How much later home-state seats must close before it is worth saying. */
const EDGE = 1.25;

/** Seats at c that close much later for this student, as a home-state student, than for others in the same category. */
function edgeAt(c: College, p: Profile): { times: number; why: string } | null {
  const stream = streamOf(p), rows = (cutoffsByCollege.get(c.id) ?? []).filter((r) => !r.e && r.k === p.category && routeInStream(r.r, stream) && routeByName.get(r.r)?.unit === 'rank');
  let best: { times: number; why: string } | null = null;
  for (const h of rows) {
    const o = h.q === 'H' ? rows.find((r) => r.r === h.r && r.q === 'O') : undefined;
    if (!o) continue;
    const cse = stream === 'Engineering' && h.s != null && o.s != null, mine = cse ? h.s! : h.a, theirs = cse ? o.s! : o.a, times = mine / theirs;
    const who = p.category === 'OPEN' ? `${seatState(c)} students` : `${p.category} students from ${seatState(c)}`;
    if (times >= EDGE && times > (best?.times ?? 0)) best = { times, why: `Last ${cse ? 'computer science ' : ''}seat in ${h.y ?? routeByName.get(h.r)?.year}: rank ${fmtNum(mine)} for ${who}, ${fmtNum(theirs)} for others` };
  }
  return best;
}

// Home and Colleges both ask for it, and it reads every college once, so the last answer is kept.
let last: { p: Profile; v: number; skip: string; out: Start[] } | null = null;
export function starterFor(p: Profile, skip = new Set<number>(), max = 8): Start[] {
  const key = `${max}:${[...skip].join()}`;
  if (last?.p !== p || last.v !== dataVersion || last.skip !== key) last = { p, v: dataVersion, skip: key, out: build(p, skip, max) };
  return last.out;
}
function build(p: Profile, skip: Set<number>, max: number): Start[] {
  if (hasAnyScore(p)) return [];
  const stream = streamOf(p), homes = homeStates(p), mine = Object.keys(p.scores), no = new Set(p.notTaking ?? []);
  const pool = streamPool(stream).filter((c) => !skip.has(c.id) && !notForThem(c, p) && (c.fee4yLakh == null || !tooDear(c, p)) && !tooFar(c, p)
    && (!examsForCollege(c.id).length || examsForCollege(c.id).some((e) => !no.has(e)))).sort((a, b) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream));
  const takes = (c: College) => { const ex = examsForCollege(c.id); return !ex.length || ex.some((e) => mine.includes(e)); };
  const home = pool.filter((c) => homes.includes(c.state)), seats = pool.filter((c) => homes.includes(seatState(c))), edge: Start[] = [], state: Start[] = [];
  for (const c of seats) {
    if (!takes(c)) continue;
    const e = edgeAt(c, p);
    if (e) { edge.push({ c, why: e.why, kind: 'edge' }); continue; }
    if ((cutoffsByCollege.get(c.id) ?? []).some((r) => !r.e && routeInStream(r.r, stream) && (r.q === 'H' || STATE_ROUTE[r.r] === seatState(c)))) state.push({ c, why: `Keeps seats for ${seatState(c)} students`, kind: 'home' });
  }
  // The best ranked in their state, whatever its seats.
  const ranked = (c: College) => nirfSortKey(c.id, stream) < 999, first = streamPool(stream).filter((c) => homes.includes(c.state) && ranked(c)).sort((a, b) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream))[0];
  const top: Start[] = home.filter((c) => ranked(c) && takes(c)).map((c) => ({ c, why: c === first ? `Highest NIRF rank in ${c.state}` : `NIRF ranked, and in ${c.state}`, kind: 'top' }));
  const women: Start[] = p.gender === 'female' ? home.filter((c) => womenOnly(c) && ranked(c) && takes(c)).map((c) => ({ c, why: 'Only for women students, in your state', kind: 'women' })) : [];
  // One college for each exam they picked besides the stream's biggest, which leads everywhere anyway, then the best that
  // take the biggest one.
  const big = mine.includes(streamInfo(stream).main[0]) ? streamInfo(stream).main[0] : mine[0];
  const best: Start[] = pool.filter((c) => ranked(c) && examsForCollege(c.id).includes(big)).slice(0, 3).map((c) => ({ c, why: `Among the best ranked that take ${big}`, kind: 'exam' }));
  const exam: Start[] = mine.filter((e) => e !== big).flatMap((e) => { const c = pool.find((x) => examsForCollege(x.id).includes(e)); return c ? [{ c, why: `Takes ${e}, which you picked`, kind: 'exam' as const }] : []; });
  const g = clustersOf(p).find((x) => x.key === 'near'), near: Start[] = (g?.colleges ?? []).filter((c) => pool.includes(c) && takes(c)).map((c) => ({ c, why: `Just outside ${p.homeState}, about ${g!.km!.get(c.id)} km away`, kind: 'near' }));
  // Good colleges behind an exam they haven't picked: their state's own first, then one open to all of India.
  const worth: Start[] = worthFor(p, skip).slice(0, 2).map((x) => ({ c: x.c, why: x.why, kind: 'worth' }));
  const lists = [edge.slice(0, 4), worth, exam, state.slice(0, 3), women.slice(0, 1), near.slice(0, 2), top.slice(0, 3)], at = new Map<Start[], number>(), out: Start[] = [], used = new Set<number>();
  for (let more = true; more && out.length < max;) {
    more = false;
    for (const l of lists) {
      let i = at.get(l) ?? 0;
      while (i < l.length && used.has(l[i].c.id)) i++;
      if (i < l.length && out.length < max) { out.push(l[i]); used.add(l[i].c.id); more = true; i++; }
      at.set(l, i);
    }
  }
  for (const x of best) if (out.length < max && !used.has(x.c.id)) out.push(x);
  return out.length >= 3 ? out : [];
}
