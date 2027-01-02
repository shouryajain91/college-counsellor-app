// What a student leans towards, worked out on the phone from what they do (30 Dec 2026, "personalization affinity basis
// user's behaviour on App/Whatsapp/Website"), and what the lists do with it. Plain counting, no AI.
//
// 1. evidenceOf: every sign, with a weight. Applying, saving and what they told us (preferences they added, budget, plans
//    after college) say most, asking the counsellor and comparing less. Chats fade (half after 30 days); what is saved or
//    told now doesn't. Pages opened, searches, filters and taps are not recorded at all. Category, income, community,
//    family, marks and the other scholarship answers are never read here.
// 2. leaningsOf: for each trait (a state, NITs, government, lower fees, placements, a branch), its share of the student's
//    signs against its share of the colleges the app was already showing them. Without that, everyone who saves the first
//    cards of "Top in Delhi" would look like a Delhi fan. A trait needs three separate signs before it counts.
// 3. The lists use it only to choose between colleges that fit alike. What the student told us always wins: stream, exams
//    not taken, budget, branch, "not Bangalore" in a chat, "Not me" on the page that shows all this. A chance (Strong,
//    Good, Stretch) never changes, and Explore keeps its own order, so nothing is hidden.
import { collegeById, cutoffsByCollege, dataVersion, listVersion, statedExams } from './data';
import { engineeringGroup } from './courses';
import { clustersOf, type Cluster } from './clusters';
import { fmtNum } from './format';
import { mergeChat } from './chatHistory';
import { nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { otherBranchOnly } from './otherBranch';
import { runByGovt, runPrivately } from './owner';
import { streamPool } from './pool';
import { abroadRoute, ABROAD_GOALS } from './abroad';
import { examHomeState } from './homeStates';
import { nearbyStates } from './nearby';
import { formOpen, stateOfExam } from './worth';
import { BLACK } from './look';
import { CHANCE_ORDER, hasAnyScore, homeStates, type Prediction } from './predict';
import { shortName } from './names';
import { readMessage } from './said';
import type { Signals } from './signals';
import { branchName } from './similar';
import { examsOf, goalOptions, streamOf, type Stream } from './streams';
import type { AppState, College, Profile } from './types';
import { fitScore } from './why';

export type Source = 'told' | 'applied' | 'saved' | 'followed' | 'compared' | 'listed' | 'app' | 'whatsapp' | 'web' | 'filtered';
export interface Evidence { id: string; src: Source; w: number; college?: number; traits?: string[]; not?: string[]; /** How it reads under "why" when they told us in the profile. */ say?: string }

/** How much one sign says. */
export const WEIGHT: Record<Source, number> = { told: 5, applied: 6, saved: 5, followed: 3, compared: 3, listed: 2, app: 3, whatsapp: 3, web: 3, filtered: 2 };
/** Why, for a preference they added. */
const PICKED = 'You added it to your preferences';
const HALF_LIFE_DAYS = 30;
/** One college says at most this much, however many ways it comes up. */
const COLLEGE_CAP = 8;
/** Signs to see before believing a trait, and the pull of what the app was already showing. */
const NEED = 3, PRIOR = 8;
/** Three weak signs are not enough on their own: it takes this much weight, such as a save and a question. */
const ENOUGH = 4.5;
const fade = (at: string | undefined, now: Date) => (at ? 0.5 ** (Math.max(0, now.getTime() - Date.parse(at)) / 864e5 / HALF_LIFE_DAYS) : 0.5);

/** Every sign the student has given, from what the app already keeps.
 *  WhatsApp and website messages count only once the student confirmed the number as theirs (state.chatLinked). */
export function evidenceOf(s: AppState, sig: Signals, now = new Date()): Evidence[] {
  const p = s.profile;
  if (!p) return [];
  const out: Evidence[] = [];
  const add = (src: Source, c: number, w = WEIGHT[src]) => { if (collegeById.has(c)) out.push({ id: `${src}:${c}`, src, w, college: c }); };
  // What they told us outright counts from the start, and their taps then add to it.
  const low = marks(streamOf(p), streamPool(streamOf(p))).fee;
  const suits = p.budgetLakh ?? p.knows?.feesOk;
  if (suits && low && suits <= 1.5 * low) out.push({ id: 'told:fee', src: 'told', w: WEIGHT.told, traits: ['fee:low'], say: `Fees up to about ₹${fmtNum(suits)} lakh suit you` });
  const jobs = goalOptions(streamOf(p)).find((g) => (g.value === 'placements' || g.value === 'corporate') && p.goals?.includes(g.value));
  if (jobs) out.push({ id: 'told:jobs', src: 'told', w: WEIGHT.told, traits: ['jobs:high'], say: `After college you want: ${jobs.label.toLowerCase()}` });
  for (const [what, x] of Object.entries(p.picked ?? {}) as [string, { v: string; at: string }][]) {
    const k = what === 'state' ? `state:${x.v}` : what === 'kind' ? x.v : { fee: 'fee:low', salary: 'jobs:high' }[x.v];
    if (k) out.push({ id: `filtered:${what}`, src: 'filtered', w: WEIGHT.filtered * fade(x.at, now), traits: [k] });
  }
  if (p.goals?.some((g) => ['mba', 'ms', 'research', 'llm', 'pg'].includes(g))) out.push({ id: 'told:study', src: 'told', w: WEIGHT.told, traits: ['study:high'], say: 'You plan to study further' });
  // Going abroad is a wish of its own: a college with a route there answers it better than a rank does (Shourya, 31 Dec 2026: Plaksha never came up).
  const away = goalOptions(streamOf(p)).find((g) => ABROAD_GOALS.includes(g.value) && p.goals?.includes(g.value));
  if (away) out.push({ id: 'told:abroad', src: 'told', w: WEIGHT.told, traits: ['abroad:yes'], say: `After college you want: ${away.label}` });
  // What they wrote they don't want. A preference they add later wins over it.
  for (const n of p.notes ?? []) { const not = (n.took ?? []).filter((k) => k.startsWith('not:')).map((k) => k.slice(4)); if (not.length) out.push({ id: `told:${n.id}`, src: 'told', w: WEIGHT.told, not }); }
  for (const k of p.likes ?? []) out.push({ id: `told:${k}`, src: 'told', w: WEIGHT.told, traits: [k], say: PICKED });
  for (const a of p.applications ?? []) if (a.status !== 'rejected') { add('applied', a.c, a.status === 'planning' ? 4 : 6); }
  for (const c of s.shortlist) add('saved', c);
  for (const c of s.follows.colleges) if (!s.shortlist.includes(c)) add('followed', c);
  for (const c of s.compare ?? []) add('compared', c);
  const listed = new Map<number, Set<string>>();
  for (const x of (s.choices?.items ?? []).slice(0, 15)) (listed.get(x.c) ?? listed.set(x.c, new Set()).get(x.c)!).add(x.course);
  for (const [c, courses] of listed) {
    add('listed', c);
    if (streamOf(p) === 'Engineering') for (const g of new Set([...courses].map(engineeringGroup))) if (g !== 'Other') out.push({ id: `listed:${c}:${g}`, src: 'listed', w: 1, traits: [`branch:${g}`] });
  }
  const chat = mergeChat(s.chat, (s.chatServer ?? []).filter((m) => !m.via || s.chatLinked === true), s.chatClearedAt)
    .filter((m) => m.from === 'me' && (!sig.since || (m.at ?? '') > sig.since)).slice(-60);
  for (const m of chat) {
    const src: Source = m.via ?? 'app', r = readMessage(m.text, streamOf(p)), w = WEIGHT[src] * fade(m.at, now);
    if (r.want.length || r.not.length) out.push({ id: `${src}:${m.id}`, src, w, traits: r.want, ...(r.not.length ? { not: r.not } : {}) });
    for (const c of r.colleges) out.push({ id: `${src}:${m.id}:${c}`, src, w, college: c });
  }
  return out;
}

// ---- traits ----------------------------------------------------------------------------------------------------------

const FAMILY = new Set(['IIT', 'NIT', 'IIIT', 'IISER', 'NLU', 'NID', 'NIFT', 'AIIMS']);
interface Marks { fee: number; pay: number; stream: Stream }
const marksOf = new Map<string, { v: number; m: Marks }>();
/** What counts as a lower fee and as strong pay in this stream: the cheapest third and the best quarter of known figures. */
function marks(stream: Stream, pool: College[]): Marks {
  const had = marksOf.get(stream);
  if (had?.v === listVersion) return had.m;
  const at = (xs: number[], q: number) => (xs.length < 12 ? NaN : [...xs].sort((a, b) => a - b)[Math.floor(xs.length * q)]);
  const m: Marks = { stream, fee: at(pool.filter((c) => c.fee4yLakh != null && c.feeConf !== 'estimate').map((c) => c.fee4yLakh!), 1 / 3), pay: at(pool.filter((c) => c.salaryLpa != null).map((c) => c.salaryLpa!), 3 / 4) };
  marksOf.set(stream, { v: listVersion, m });
  return m;
}
/** A college's traits by dimension; a dimension it has no figure for is left out. */
function traitsOf(c: College, m: Marks): Record<string, string | null> {
  // The marks are new whenever the data is, so an answer worked out with the same ones still holds.
  const had = traitsHad.get(c);
  if (had?.m === m) return had.t;
  const t = readTraits(c, m);
  traitsHad.set(c, { m, t });
  return t;
}
const traitsHad = new WeakMap<College, { m: Marks; t: Record<string, string | null> }>();
function readTraits(c: College, m: Marks): Record<string, string | null> {
  return {
    ...(c.state ? { state: `state:${c.state}` } : {}),
    kind: FAMILY.has(c.kind) ? `kind:${c.kind}` : null,
    ...(runByGovt(c) || FAMILY.has(c.kind) ? { run: 'run:govt' } : runPrivately(c) ? { run: 'run:private' } : {}),
    ...(c.fee4yLakh != null && c.feeConf !== 'estimate' && m.fee ? { fee: c.fee4yLakh <= m.fee ? 'fee:low' : null } : {}),
    ...(c.salaryLpa != null && m.pay ? { jobs: c.salaryLpa >= m.pay ? 'jobs:high' : null } : {}),
    // Or one nobody has ranked, with pay in the best quarter and a degree route abroad (Plaksha's five-year master's).
    study: nirfSortKey(c.id, m.stream) <= 60 || (abroadRoute(c.id)?.k === 'degree' && nirfSortKey(c.id, m.stream) >= 999 && c.salaryLpa != null && c.salaryLpa >= m.pay) ? 'study:high' : null,
    abroad: abroadRoute(c.id) ? 'abroad:yes' : null,
    ...(BLACK ? { region: examsForCollege(c.id).some((e) => stateOfExam(e)) ? 'region:state' : null } : {}),
  };
}
/** The fee the cheapest third stay under, and the pay the best quarter reach, in this stream. */
export const streamMarks = (stream: Stream) => marks(stream, streamPool(stream));
/** The traits of many colleges for one student: the stream is measured once, not again for every college. */
export const traitsFor = (p: Profile) => { const m = streamMarks(streamOf(p)); return (c: College) => traitsOf(c, m); };
export const affinityTraits = (c: College, p: Profile) => traitsFor(p)(c);
const dimOf = (k: string) => k.split(':')[0];

/** The colleges the app was showing first anyway, which a student's taps have to stand out from. */
function shownFirst(p: Profile, all: Prediction[]): College[] {
  if (all.length) return CHANCE_ORDER.flatMap((ch) => all.filter((m) => m.chance === ch).slice(0, 10).map((m) => m.college));
  return [...new Set(clustersOf(p).flatMap((g) => g.colleges.slice(0, 10)))];
}

export interface Leaning {
  key: string;
  /** 0 to 1. */
  score: number;
  strong: boolean;
  title: string;
  /** The signs behind it, in the student's words ("You saved NIT Trichy and NIT Surathkal"). */
  because: string[];
  /** Only from what they told us in the profile, not from anything they did. */
  told?: boolean;
  /** A preference they added themselves. */
  liked?: boolean;
  colleges: number[];
}

export function leaningsOf(p: Profile, ev: Evidence[], opts: { not?: string[]; matches?: Prediction[] } = {}): Leaning[] {
  if (ev.length === 0) return [];
  const stream = streamOf(p), pool = streamPool(stream), m = marks(stream, pool), mine = new Set(pool.map((c) => c.id));
  // What each college says in all, once.
  const perCollege = new Map<number, number>(), sources = new Map<number, Set<Source>>();
  for (const e of ev) if (e.college != null && mine.has(e.college)) {
    perCollege.set(e.college, Math.min(COLLEGE_CAP, (perCollege.get(e.college) ?? 0) + e.w));
    (sources.get(e.college) ?? sources.set(e.college, new Set()).get(e.college)!).add(e.src);
  }
  const liked = new Set(p.likes ?? []), no = new Set([...(opts.not ?? []), ...ruledOut(ev)].filter((k) => !liked.has(k)));

  const sum = new Map<string, number>(), dim = new Map<string, number>(), colleges = new Map<string, number[]>(), direct = new Map<string, Evidence[]>();
  for (const [id, w] of perCollege) for (const [d, k] of Object.entries(traitsOf(collegeById.get(id)!, m))) {
    dim.set(d, (dim.get(d) ?? 0) + w);
    if (k) { sum.set(k, (sum.get(k) ?? 0) + w); colleges.set(k, [...(colleges.get(k) ?? []), id]); }
  }
  for (const e of ev) for (const k of e.traits ?? []) {
    dim.set(dimOf(k), (dim.get(dimOf(k)) ?? 0) + e.w); sum.set(k, (sum.get(k) ?? 0) + e.w); direct.set(k, [...(direct.get(k) ?? []), e]);
  }
  const shown = shownFirst(p, opts.matches ?? []), base = (k: string) => {
    const of = (list: College[]) => { const known = list.map((c) => traitsOf(c, m)[dimOf(k)]).filter((x) => x !== undefined); return known.length ? known.filter((x) => x === k).length / known.length : 0; };
    return k.startsWith('branch:') ? 0.15 : (of(shown) + of(pool)) / 2;
  };
  const out: Leaning[] = [];
  for (const [k, s] of sum) {
    if (no.has(k)) continue;
    const said = direct.get(k) ?? [], from = colleges.get(k) ?? [];
    // Asking for it in so many words counts as two signs, and telling us in the profile is enough by itself.
    const asked = said.reduce((n, e) => n + (e.src === 'told' ? 2 : ['app', 'whatsapp', 'web'].includes(e.src) ? 1 : 0), 0);
    const signs = from.length + said.length + asked;
    if (!liked.has(k) && (signs < NEED || s < ENOUGH)) continue;
    // Three saved NITs also happen to be cheap and well placed. Money and pay count only when the student brought them up,
    // or when the colleges have little else in common.
    if ((k === 'study:high' || k === 'abroad:yes') && !said.length) continue; // only from the plans they told us
    if ((k === 'fee:low' || k === 'jobs:high') && !said.length) {
      const cs = from.map((id) => collegeById.get(id)!);
      if (new Set(cs.map((c) => c.state)).size < 3 || new Set(cs.map((c) => c.kind)).size < 2) continue;
    }
    const b = base(k), share = (s + PRIOR * b) / (dim.get(dimOf(k))! + PRIOR), score = Math.max(liked.has(k) ? 0.6 : 0, (share - b) / (1 - b));
    if (score < 0.18) continue;
    out.push({ key: k, score, strong: liked.has(k) || (signs >= 5 && score >= 0.4), ...(liked.has(k) ? { liked: true } : {}), title: titleOf(k, p, m), because: because(k, shortTitle(k, p), said, from, sources), ...(said.some((e) => e.src === 'told') && said.every((e) => e.src === 'told') ? { told: true } : {}), colleges: from });
  }
  // "NITs" already says government: drop the wider one when the same colleges are behind both, also after the student
  // took NITs off, or the same four saves would come straight back under another name.
  const kinds = [...colleges].filter(([k]) => k.startsWith('kind:') && (no.has(k) || out.some((l) => l.key === k))).flatMap(([, ids]) => ids);
  return out.filter((l) => !(l.key === 'run:govt' && !(direct.get(l.key)?.length) && l.colleges.every((c) => kinds.includes(c)))).sort((a, b) => Number(!!b.liked) - Number(!!a.liked) || b.score - a.score || a.key.localeCompare(b.key)).slice(0, 8);
}
/** What the student turned down in a chat ("not Bangalore"), unless they asked for it again later. */
export const ruledOut = (ev: Evidence[]) => new Set(ev.flatMap((e) => e.not ?? []).filter((k) => lastWord(ev, k) === 'not'));
function lastWord(ev: Evidence[], k: string): 'want' | 'not' | null {
  let last: 'want' | 'not' | null = null;
  for (const e of ev) { if (e.not?.includes(k)) last = 'not'; else if (e.traits?.includes(k)) last = 'want'; }
  return last;
}

const KIND_NAME: Record<string, string> = { IIT: 'IITs', NIT: 'NITs', IIIT: 'IIITs', IISER: 'IISERs', NLU: 'National Law Universities', NID: 'NIDs', NIFT: 'NIFT campuses', AIIMS: 'AIIMS' };
export const kindName = (k: string): string | undefined => KIND_NAME[k];
function titleOf(k: string, p: Profile, m: Marks): string {
  const v = k.slice(k.indexOf(':') + 1);
  if (k.startsWith('state:')) return `Colleges in ${v}`;
  if (k.startsWith('kind:')) return KIND_NAME[v] ?? v;
  if (k.startsWith('branch:')) return branchName(streamOf(p), v);
  if (k === 'run:govt') return 'Government colleges';
  if (k === 'run:private') return 'Private colleges';
  if (k === 'fee:low') return m.fee ? `Lower fees (up to about ₹${fmtNum(Math.round(m.fee))} lakh)` : 'Lower fees';
  if (k === 'study:high') return 'Strong for higher studies';
  if (k === 'abroad:yes') return 'A route abroad';
  if (k === 'region:state') return "Seats through a state's own exam";
  return 'Strong placements';
}
/** The same in the middle of a line. */
export const shortTitle = (k: string, p: Profile): string => {
  const v = k.slice(k.indexOf(':') + 1);
  if (k.startsWith('state:')) return v;
  if (k.startsWith('kind:')) return KIND_NAME[v] ?? v;
  if (k.startsWith('branch:')) return branchName(streamOf(p), v);
  return { 'run:govt': 'government colleges', 'run:private': 'private colleges', 'fee:low': 'lower fees', 'jobs:high': 'strong placements', 'study:high': 'colleges strong for higher studies', 'abroad:yes': 'colleges with a route abroad', 'region:state': "a state's own exam" }[k] ?? v;
};

export const joinWords = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const VERB: [Source, string][] = [['applied', 'You applied to, or plan to:'], ['saved', 'You saved'], ['followed', 'You follow'], ['compared', 'You compared'], ['listed', 'On your choice list:'],
  ['app', 'You asked the counsellor about'], ['whatsapp', 'You asked on WhatsApp about'], ['web', 'You asked on the website about']];
function because(k: string, about: string, said: Evidence[], from: number[], sources: Map<number, Set<Source>>): string[] {
  const out: string[] = said.filter((e) => e.src === 'told').map((e) => e.say!), used = new Set<number>();
  const direct = (src: Source, line: string) => { const n = said.filter((e) => e.src === src).length; if (n) out.push(n > 2 ? `${line}, ${n} times` : n > 1 ? `${line}, twice` : line); };
  for (const [src, verb] of VERB) {
    const list = from.filter((id) => !used.has(id) && sources.get(id)?.has(src));
    list.forEach((id) => used.add(id));
    if (list.length) { const n = list.slice(0, 3).map((id) => shortName(collegeById.get(id)!)); out.push(`${verb} ${joinWords(list.length > 3 ? [...n, `${list.length - 3} more`] : n)}`); }
  }
  if (k.startsWith('branch:')) direct('listed', `${about} is on your choice list`);
  direct('app', `You asked the counsellor about ${about}`); direct('whatsapp', `You asked on WhatsApp about ${about}`); direct('web', `You asked on the website about ${about}`);
  direct('filtered', `You ${k === 'fee:low' || k === 'jobs:high' ? 'sorted' : 'filtered'} by ${about}`);
  return out.slice(0, 5);
}

// ---- what the lists do with it ---------------------------------------------------------------------------------------

/** How well a college matches the leanings, 0 to 1. A branch isn't a trait of a college, so it doesn't count here. */
export function matcher(leanings: Leaning[], p: Profile) {
  const ls = leanings.filter((l) => !l.key.startsWith('branch:')), sum = ls.reduce((n, l) => n + l.score, 0), m = marks(streamOf(p), streamPool(streamOf(p)));
  return (c: College) => { const t = traitsOf(c, m), hit = ls.filter((l) => t[dimOf(l.key)] === l.key); return { hit, score: sum ? hit.reduce((n, l) => n + l.score, 0) / sum : 0 }; };
}

/** The student's matches with leanings weighed in: same chance groups, same rules, a different order inside each. */
export function leanSort(all: Prediction[], leanings: Leaning[], p: Profile): Prediction[] {
  if (!leanings.length) return all;
  const fits = matcher(leanings, p), v = new Map(all.map((m) => [m, fitScore(p, m) + 30 * fits(m.college).score]));
  return [...all].sort((a, b) => CHANCE_ORDER.indexOf(a.chance) - CHANCE_ORDER.indexOf(b.chance) || Number(!!a.someCourse) - Number(!!b.someCourse) || v.get(b)! - v.get(a)!);
}

const LEAN_GROUP: Record<string, string> = { 'run:govt': 'govt', 'run:private': 'private', 'fee:low': 'budget', 'jobs:high': 'placements', 'study:high': 'research' };
/** The no-score groups with the ones the student leans to first, and a new group for a state or kind that has none yet. */
export function leanClusters(p: Profile, leanings: Leaning[]): Cluster[] {
  const base = clustersOf(p);
  if (!leanings.length) return base;
  const stream = streamOf(p), pool = streamPool(stream), first: Cluster[] = [];
  for (const l of leanings) {
    const key = l.key === `state:${p.homeState}` ? 'home' : LEAN_GROUP[l.key];
    const had = key && base.find((g) => g.key === key);
    if (had) { first.push(had); continue; }
    if (l.key === 'abroad:yes') {
      // A part of the degree abroad before a term abroad, then the stronger college.
      const away = pool.filter((c) => abroadRoute(c.id) && !tooDear(c, p)).map((c) => ({ c, v: standing(c, stream) + (abroadRoute(c.id)!.k === 'degree' ? 25 : 0) })).sort((a, b) => b.v - a.v).map((x) => x.c);
      if (away.length >= 2) first.push({ key: 'lean:abroad', title: 'With a route abroad', note: 'Because you plan to study abroad', colleges: away });
      continue;
    }
    if (!/^(state|kind):/.test(l.key)) continue;
    const v = l.key.slice(l.key.indexOf(':') + 1);
    const colleges = pool.filter((c) => (l.key.startsWith('state:') ? c.state === v : c.kind === v)).sort((a, b) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream));
    if (colleges.length >= 2) first.push({ key: `lean:${l.key}`, title: l.key.startsWith('state:') ? `Top in ${v}` : KIND_NAME[v] ?? v, note: l.liked ? 'One of your preferences' : 'Because of what you saved or asked', colleges });
  }
  return [...first, ...base.filter((g) => !first.includes(g))];
}

/** How far a college is above the fees that suit the student, in lakh. 0 when it is within, or either is unknown. */
export const overBy = (c: College, p: Profile) => { const ok = p.knows?.feesOk ?? p.budgetLakh; return ok && c.fee4yLakh != null && c.fee4yLakh > ok + 0.5 ? Math.round(c.fee4yLakh - ok) || 1 : 0; };
/** Beyond what suits them with some stretch, unless they said yes to costlier ones, or only to the very best. */
export function tooDear(c: College, p: Profile): boolean {
  const ok = p.knows?.feesOk ?? p.budgetLakh;
  if (!ok || ok >= 60) return false;
  if (c.fee4yLakh == null) return true;
  if (c.fee4yLakh <= (p.knows?.feesStretch ?? ok * 1.25)) return false;
  const said = [...(p.heard ?? [])].reverse().find((h) => h.t === 'over')?.a;
  return !(said === 'yes' || (said === 'best' && nirfSortKey(c.id, streamOf(p)) <= 50));
}

/** Outside the home state for a student who said to stay there, or only good but not top in a state they want just the best of. */
export function tooFar(c: College, p: Profile): boolean {
  if (p.likes?.includes(`state:${c.state}`)) return false;
  const scope = p.knows?.scope, homes = homeStates(p);
  if (scope && scope !== 'any' && !homes.includes(c.state) && !(scope === 'near' && nearbyStates(homes).includes(c.state))) return true;
  return [...(p.heard ?? [])].reverse().find((h) => h.t === 'more' && h.s === c.state)?.a === 'best' && nirfSortKey(c.id, streamOf(p)) > 60;
}

const peers = new Map<string, { v: number; list: { pay: number; pts: number }[] }>();
/** How strong a college is, up to 80: its NIRF rank and its pay. Many good private universities are not in NIRF at all, so
 *  one without a rank stands where the ranked ones with the same pay do, a little lower as nobody has ranked it. */
export function standing(c: College, stream: Stream): number {
  const pts = (r: number) => (r < 999 ? Math.max(0, 200 - r) / 4 : 0), r = nirfSortKey(c.id, stream), pay = c.salaryLpa != null ? Math.min(c.salaryLpa, 30) : 0;
  if (r < 999 || !c.salaryLpa) return pts(r) + pay;
  let had = peers.get(stream);
  if (had?.v !== dataVersion) peers.set(stream, (had = { v: dataVersion, list: streamPool(stream).filter((x) => x.salaryLpa && nirfSortKey(x.id, stream) < 999).map((x) => ({ pay: x.salaryLpa!, pts: pts(nirfSortKey(x.id, stream)) })) }));
  const near = had.list.filter((x) => Math.abs(x.pay - c.salaryLpa!) <= 0.2 * c.salaryLpa!).map((x) => x.pts).sort((a, b) => a - b);
  return (near.length >= 5 ? 0.8 * near[Math.floor(near.length / 2)] : 0) + pay;
}

export interface Pick { c: College; pred?: Prediction; why: string; /** Outside the student's leanings on purpose, so the row doesn't only repeat them. */ other?: true; /** The exam it needs, which they haven't picked. */ needs?: string }
/** Colleges the student hasn't dealt with yet that match what they lean to, best first, and one from outside it. */
export function picksFor(s: AppState, leanings: Leaning[], matches: Prediction[], no = new Set<string>(), max = 8): Pick[] {
  const p = s.profile!, traits = leanings.filter((l) => !l.key.startsWith('branch:'));
  if (!traits.length || (p.applications ?? []).some((a) => a.status === 'joined')) return [];
  const stream = streamOf(p), seen = new Set([...s.shortlist, ...s.follows.colleges, ...(s.compare ?? []), ...(p.applications ?? []).map((a) => a.c)]);
  const notTaking = new Set(p.notTaking ?? []);
  const m = marks(stream, streamPool(stream)), ok = (c: College) => {
    if (no.size && Object.values(traitsOf(c, m)).some((k) => k && no.has(k))) return false;
    if (seen.has(c.id) || tooDear(c, p) || tooFar(c, p)) return false;
    const ex = examsForCollege(c.id);
    return !ex.length || ex.some((e) => !notTaking.has(e));
  };
  const scored = hasAnyScore(p);
  const list: { c: College; pred?: Prediction; fit: number }[] = scored
    ? matches.filter((m) => ok(m.college) && !otherBranchOnly(p, m)).map((m) => ({ c: m.college, pred: m, fit: fitScore(p, m) + (m.chance === 'Reach' ? -10 : 0) }))
    : streamPool(stream).filter(ok).map((c) => ({ c, fit: standing(c, stream) }));
  const fits = matcher(traits, p), v = list.map((x) => { const f = fits(x.c); return { ...x, m: f.hit, v: x.fit + 60 * f.score + (f.hit.some((l) => l.key === 'abroad:yes') && abroadRoute(x.c.id)?.k === 'degree' ? 6 : 0) - (overBy(x.c, p) ? 20 : 0) }; }).sort((a, b) => b.v - a.v);
  const stateLean = traits.some((l) => l.key.startsWith('state:')), perState = new Map<string, number>(), out: Pick[] = [], names: string[] = [];
  for (const x of v) {
    if (out.length >= max - 1) break;
    if (!x.m.length) continue;
    const n = perState.get(x.c.state) ?? 0;
    if (!stateLean && n >= 3) continue;
    // One campus of a university is enough here; its page leads to the others.
    const nm = shortName(x.c); if (names.some((y) => nm.startsWith(`${y} `) || y.startsWith(`${nm} `))) continue;
    names.push(nm);
    perState.set(x.c.state, n + 1);
    out.push({ c: x.c, pred: x.pred, why: whyLine(x.m, p, x.c) });
  }
  if (out.length < 3) return [];
  // With a score the list comes from cutoffs, so a strong college that publishes none would never come up. One at most, and it says so.
  if (scored) {
    const has = new Set(Object.keys(p.scores).filter((e) => !notTaking.has(e)));
    // It has to hold its own beside what their score already gets them, by pay where that is known.
    const pays = out.map((x) => x.c.salaryLpa).filter((x): x is number => x != null).sort((a, b) => a - b), floor = pays.length ? 0.8 * pays[Math.floor(pays.length / 2)] : 0;
    const best = streamPool(stream).filter((c) => !cutoffsByCollege.has(c.id) && statedExams(c.id)?.some((e) => has.has(e)) && ok(c) && !overBy(c, p)).map((c) => ({ c, m: fits(c).hit, s: standing(c, stream) })).filter((x) => x.m.length && x.s >= 40 && (x.c.salaryLpa ?? 0) >= floor).sort((a, b) => b.m.length - a.m.length || b.s - a.s)[0];
    if (best) out.splice(Math.min(3, out.length), out.length >= max - 1 ? 1 : 0, { c: best.c, why: `${whyLine(best.m, p, best.c)} · No cutoff to check your score against` });
  }
  const other = v.filter((x) => !x.m.length).sort((a, b) => b.fit - a.fit)[0];
  if (other) out.push({ c: other.c, pred: other.pred, why: 'Different from the rest, and worth a look', other: true });
  return out;
}
const whyLine = (m: Leaning[], p: Profile, c: College) => {
  const over = overBy(c, p), away = m.some((l) => l.key === 'abroad:yes') ? abroadRoute(c.id) : null;
  // What the college itself offers says more than a label.
  if (away) return away.t + (over ? ` · ₹${fmtNum(over)} lakh above your range` : '');
  const s = m.find((l) => l.key.startsWith('state:')), rest = m.filter((l) => l !== s).map((l) => ({ 'run:govt': 'Government', 'run:private': 'Private', 'fee:low': 'Lower fees', 'jobs:high': 'Strong placements', 'study:high': 'Strong for higher studies' }[l.key] ?? (l.key.startsWith('kind:') ? l.key.slice(5) : shortTitle(l.key, p))));
  return [...(s ? [`In ${s.key.slice(6)}`] : []), ...rest].slice(0, 3).join(' · ') + (over ? ` · ₹${fmtNum(over)} lakh above your range` : '');
};

// ---- one question back -----------------------------------------------------------------------------------------------

export type LeanAsk = { id: string; kind: 'exam'; exam: string; colleges: College[] } | { id: string; kind: 'branch'; branch: string; label: string };
/** Something the student's saves and chats show they may be missing: colleges they like that need an exam they haven't picked, or a
 *  branch they keep naming but never set. Asked once, never assumed. */
export function leanAsk(s: AppState, sig: Signals, ev: Evidence[], leanings: Leaning[], today: string): LeanAsk | null {
  const p = s.profile!, rest = (id: string) => (sig.rest[id] ?? '') > today;
  const weight = new Map<number, number>();
  for (const e of ev) if (e.college != null) weight.set(e.college, (weight.get(e.college) ?? 0) + e.w);
  const byExam = new Map<string, College[]>();
  for (const [id, w] of [...weight].sort((a, b) => b[1] - a[1])) {
    if (w < 2) continue;
    const ex = examsForCollege(id).filter((e) => examsOf(streamOf(p)).includes(e));
    // JEE Advanced comes after JEE Main, so it isn't a form a student can add now.
    if (!ex.length || [...ex, ...(statedExams(id) ?? [])].some((e) => e in p.scores) || ex.includes('JEE Advanced')) continue;
    for (const e of ex) if (!(p.notTaking ?? []).includes(e) && formOpen(e, p, today) && (!examHomeState(e) || homeStates(p).includes(examHomeState(e)!))) byExam.set(e, [...(byExam.get(e) ?? []), collegeById.get(id)!]);
  }
  const top = [...byExam].filter(([e, l]) => !rest(`exam:${e}`) && (l.length >= 2 || (weight.get(l[0].id) ?? 0) >= 5)).sort((a, b) => b[1].length - a[1].length)[0];
  if (top) return { id: `exam:${top[0]}`, kind: 'exam', exam: top[0], colleges: top[1] };
  const b = leanings.find((l) => l.key.startsWith('branch:'));
  if (b && !p.branches.length && !rest(b.key)) return { id: b.key, kind: 'branch', branch: b.key.slice(7), label: branchName(streamOf(p), b.key.slice(7)) };
  return null;
}
