// The scholarship check (Shourya, 27 Dec: "a more user friendly tool for a user to check scholarships that he is
// eligible for"). It sorts every scheme by what the student can do about it, in the same words and by the same rules as
// the college page (lib/aid.ts), and works out which single question settles the most of what is left, so the app asks
// only what changes the answer.
import { answered, oddsOf, saving, schemesAt, type AidLine, type OddsView } from './aid';
import { collegeById, data, stateName } from './data';
import { predictAll } from './predict';
import { checkCond, coverageAt, ctxFor, dayScholarLevel, fitsStream, roundOf, worth } from './scholarships';
import { joinYear } from './season';
import { homeId, pagesOf } from './sections';
import type { AppState, College, Profile, Scholarship, Tier } from './types';

/** sure: meets every rule. likely: one thing still has to come true. apply: meets the rules, but they pick among those who
 *  apply. ask: an answer the student hasn't given decides it. open: something the app can't know. later: the student fits, but this
 *  round for their own admission year has closed. no: a rule rules it out. */
export type Group = 'sure' | 'likely' | 'apply' | 'ask' | 'open' | 'later' | 'no';
export interface Row extends AidLine {
  group: Group; c?: College;
  /** Questions in the app that would settle it, and rules none of them can. */
  asks: string[]; open: string[];
  /** Why it is ruled out, in the rule's own words. */
  no?: string[];
  /** The round for their admission year has closed ("2027-28"), or the last date it is open to. */
  closed?: string; last?: Date;
}
const ORDER: Record<Group, number> = { sure: 0, likely: 1, apply: 2, ask: 3, open: 4, later: 5, no: 6 };
export const OPEN_TO_YOU: Group[] = ['sure', 'likely', 'apply'];

const groupOf = (o: OddsView): Group => (o.odds === 'Sure' ? 'sure' : o.odds === 'Likely' ? 'likely' : o.odds === 'Apply' ? 'apply' : o.asks.length ? 'ask' : 'open');

/** A list of colleges may name each section's record: the college counts once. */
const howMany = (ids: number[]) => new Set(ids.map(homeId)).size;

/** What rules a level out, or [] when nothing does. */
function against(s: Scholarship, t: Tier, p: Profile, c?: College): string[] {
  if (s.level === 'state' && s.state && stateName(s.state) !== stateName(p.homeState)) return [`${s.state} domicile`];
  const ctx = { ...ctxFor(s, c), tier: t, ask: true };
  const out = t.conds.map((x) => checkCond(x, p, ctx)).filter((r) => r.ok === false).map((r) => r.why);
  if (p.hosteller && dayScholarLevel(t, s)) out.push('for day scholars');
  return [...new Set(out)];
}

/** One scheme for this student: its best level, or why none fits. Read at a college when one is given. */
export function checkScheme(s: Scholarship, p: Profile, c?: College): Row | null {
  const at = c ?? (s.level === 'college' && s.college_ids?.length ? collegeById.get(s.college_ids[0]) : undefined);
  if (!s.tiers.length) return null;
  let best: Row | null = null;
  const waiting: { asks: string[]; worth: number }[] = [];
  let closest: { t: Tier; no: string[] } | null = null;
  for (const t of s.tiers) {
    const no = against(s, t, p, at);
    if (no.length) { if (!closest || no.length < closest.no.length) closest = { t, no }; continue; }
    // A government scheme is judged on its own rules here; which colleges it covers is said beside it.
    const o = oddsOf(s, t, p, at, true);
    if (!o) continue;
    const sv = at ? saving(t, at) : { save: null, upTo: false };
    const w = worth(t, at);
    const row: Row = { s, tier: t, odds: o.odds, why: o.why, save: sv.save, upTo: sv.upTo, govt: s.level !== 'college', counted: false, group: groupOf(o), asks: o.asks, open: o.open, ...(o.seat ? { seat: true } : {}), ...(at ? { c: at } : {}) };
    if (o.asks.length) waiting.push({ asks: o.asks, worth: w });
    if (!best || ORDER[row.group] < ORDER[best.group] || (row.group === best.group && w > worth(best.tier, at))) best = row;
  }
  if (!best) {
    if (!closest) return null;
    return { s, tier: closest.t, odds: 'Check', why: null, save: null, upTo: false, govt: s.level !== 'college', counted: false, group: 'no', asks: [], open: [], no: closest.no, ...(at ? { c: at } : {}) };
  }
  // A better level may still hang on an answer, even where a smaller one is already settled.
  const round = roundOf(s, new Date(), joinYear(p));
  if (OPEN_TO_YOU.includes(best.group)) best.asks = [...new Set(waiting.filter((x) => x.worth > worth(best!.tier, at)).flatMap((x) => x.asks))];
  if (round.last) best.last = round.last;
  if (round.closed) { best.closed = round.closed; if (OPEN_TO_YOU.includes(best.group)) { best.group = 'later'; best.asks = []; } }
  return best;
}

/** Best chance first, then the bigger amount over the course; one whose amount isn't known goes last among its equals. */
export const byUse = (a: Row, b: Row) => ORDER[a.group] - ORDER[b.group] || worth(b.tier, b.c) - worth(a.tier, a.c) || a.s.name.localeCompare(b.s.name);

export interface CollegeRows { c: College; /** On the student's own list, not only within reach. */ mine: boolean; rows: Row[] }
export interface Next { id: string; /** Schemes the answer helps settle. */ n: number; /** For QUICK_ID: the questions on the card. */ ids?: string[] }
export interface Check {
  /** Government and trust schemes, which work at any college they cover. */
  anywhere: Row[];
  /** Colleges with a scholarship of their own that isn't ruled out. */
  colleges: CollegeRows[];
  next: Next[];
  /** Everything open to the student: government schemes, and the colleges' own on their list or within reach. */
  openCount: number;
}

/** Asked after the everyday ones, because they are more personal. */
const PERSONAL = new Set(['community', 'fits', 'disability', 'bclist']);
/** Mostly "no" for most students, so they are asked together on one card, with No already picked (Shourya's notes, 28 Dec). */
export const QUICK = ['ration', 'fits', 'defence', 'disability', 'sports', 'community'];
export const QUICK_ID = 'quick';
export function nextQuestions(rows: Row[], p: Profile): Next[] {
  const n = new Map<string, { n: number; w: number }>();
  const left = QUICK.filter((q) => !answered(q, p) && !p.local?.skipped?.includes(q));
  for (const r of rows) for (const q of r.asks) {
    if (answered(q, p) || p.local?.skipped?.includes(q)) continue;
    const x = n.get(q) ?? { n: 0, w: 0 };
    // A government scheme counts at every college, so settling one is worth more than settling one college's own.
    n.set(q, { n: x.n + 1, w: x.w + (r.govt ? 3 : 1) });
  }
  const all: (Next & { w: number })[] = [...n.entries()].map(([id, x]) => ({ id, n: x.n, w: x.w * (PERSONAL.has(id) ? 0.4 : 1) }));
  const quick = all.filter((x) => QUICK.includes(x.id));
  // Two or more go on the card, and the rest of the set with them, so it comes up once.
  const out = quick.length < 2 ? all : [...all.filter((x) => !quick.includes(x)),
    { id: QUICK_ID, ids: left, n: rows.filter((r) => r.asks.some((q) => left.includes(q))).length, w: Math.max(...quick.map((x) => x.w)) }];
  return out.sort((a, b) => b.w - a.w || a.id.localeCompare(b.id)).map(({ w: _, ...x }) => x);
}

/** The whole check. `own` are the colleges on the student's list, `reach` the ones their scores reach, best first. */
export function runCheck(p: Profile, own: number[], reach: number[], all: Scholarship[] = data.scholarships): Check {
  const anywhere = all.filter((s) => s.level !== 'college' && fitsStream(s, p) && (s.level !== 'state' || stateName(s.state ?? '') === stateName(p.homeState)))
    .map((s) => checkScheme(s, p)).filter((r): r is Row => !!r).sort(byUse);
  // A scheme only for a named list of colleges is no use yet to a student none of whose colleges is on it.
  const near = [...own, ...reach];
  if (near.length) for (const r of anywhere) {
    const v = r.s.cover;
    if (!OPEN_TO_YOU.includes(r.group) || v?.scope !== 'list' || near.some((id) => pagesOf(id).some((x) => v.yes.includes(x) || v.ask?.includes(x)))) continue;
    const n = howMany([...v.yes, ...(v.ask ?? [])]);
    r.group = 'open'; r.odds = 'Check'; r.asks = [];
    r.why = `whether you join a college on its list: it has ${n.toLocaleString('en-IN')}, and none is on your list or in your reach yet`;
  }
  anywhere.sort(byUse);
  const byCollege = new Map<number, Scholarship[]>();
  for (const s of all) if (s.level === 'college') for (const id of s.college_ids ?? []) byCollege.set(id, [...(byCollege.get(id) ?? []), s]);
  const mine = new Set(own);
  const colleges: CollegeRows[] = [];
  for (const id of new Set([...own, ...reach])) {
    const c = collegeById.get(id);
    const list = byCollege.get(id);
    if (!c || !list) continue;
    const rows = list.map((s) => checkScheme(s, p, c)).filter((r): r is Row => !!r).sort(byUse);
    if (rows.some((r) => r.group !== 'no')) colleges.push({ c, mine: mine.has(id), rows });
  }
  colleges.sort((a, b) => Number(b.mine) - Number(a.mine) || byUse(a.rows[0], b.rows[0]));
  const collegeRows = colleges.flatMap((x) => x.rows);
  return { anywhere, colleges, next: nextQuestions([...anywhere, ...collegeRows], p), openCount: [...anywhere, ...collegeRows].filter((r) => OPEN_TO_YOU.includes(r.group)).length };
}

/** Everything that can apply at one college: its own schemes and the government ones that cover it. */
export function checkAt(c: College, p: Profile): Row[] {
  return schemesAt(c, p).map((s) => checkScheme(s, p, c)).filter((r): r is Row => !!r).sort(byUse);
}

/** Why a scheme is not for this student, as a sentence: "Only for ST students. Needs family income up to 2.5 lakh." */
export function whyNot(no: string[]): string {
  return no.map((w) => (/^for /.test(w) ? `Only ${w}` : /^income /.test(w) ? `Needs family ${w}` : / domicile$/.test(w) ? `Only for students from ${w.replace(/ domicile$/, '')}`
    : /^this college /.test(w) ? 'This college is not covered' : /^whether /.test(w) ? `It depends on ${w}` : /^disability (\d+)%\+$/.test(w) ? `Needs a disability of ${w.replace(/\D/g, '')}% or more`
      : /^first graduate/.test(w) ? 'Only for the first in a family to go to college' : `Needs ${/^[A-Z][a-z]/.test(w) && !/^(JEE|NEET|Class)/.test(w) ? w.charAt(0).toLowerCase() + w.slice(1) : w}`)).join('. ');
}

/** Where a government or trust scheme can be used, in a few words, and whether that takes in the student's own colleges. */
export function whereWords(s: Scholarship, own: College[]): string | null {
  const v = s.cover;
  if (!v) return null;
  // Said only where it tells one card from the next: a list, or the student's own colleges.
  const base = v.scope === 'list' && v.yes.length ? `Only at ${howMany(v.yes).toLocaleString('en-IN')} listed colleges` : null;
  const fits = own.map((c) => coverageAt(s, c));
  const yes = fits.filter((f) => f === 'yes').length, n = own.length;
  if (!n) return base;
  const yours = yes === n ? (n === 1 ? 'covers your college' : `covers all ${n} of your colleges`) : yes ? `covers ${yes} of your ${n} colleges`
    : fits.every((f) => f === 'no') ? (n === 1 ? 'not at your college' : 'at none of your colleges') : null;
  const words = [base, yours].filter(Boolean).join(', ');
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : null;
}

/** The colleges the check reads for a student: the ones on their own list, and the ones their scores reach. */
export const ownColleges = (s: Pick<AppState, 'shortlist' | 'follows'>, p: Profile): number[] => [...new Set([...s.shortlist, ...s.follows.colleges, ...(p.applications ?? []).map((a) => a.c)])];
export const reachColleges = (p: Profile): number[] => predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id);
