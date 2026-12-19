// The domicile checker: from a few answers about where the student was born, studied and lives, and their parents'
// birthplace, certificates and jobs, works out for every state and UT whether they count as a home-state student
// now, could become one by getting a certificate, or don't. Each state's ways to qualify (domicile.json) were turned
// into conditions over these answers on 19 Dec 2026 (domicile-check.json). Ways the app can't ask about (tribe,
// migrants, judges, MPs...) show as "other ways" to check by hand.
import rules from '../data/domicile-check.json';
import plain from '../data/domicile.json';
import { streamKey } from './domicile';
import type { DomicileAnswers, Profile } from './types';

type StreamKey = 'medical' | 'engineering' | 'other';
type JobKind = 'central' | 'defence' | 'state' | 'ais';
export type Cond =
  | { all: Cond[] } | { any: Cond[] } | { born: true } | { parentBorn: true } | { study: { classes: number[] } }
  | { studyYears: number } | { studyConsec: number } | { livesYears: number } | { ownCert: true } | { parentCert: true }
  | { parentJob: { kinds: JobKind[]; where: 'posted' | 'cadre' | 'hometown' | 'any' } } | { never: string };
interface Route { way: number; when?: Cond; seats?: 'full' | 'limited'; label?: string; proof?: string; check?: string; skip?: string }
interface StateRules { cert?: { when: Cond; note: string }; streams: Partial<Record<StreamKey, { routes: Route[] }>> }
const ALL = rules as unknown as Record<string, StateRules>;
const WAYS = plain as unknown as Record<string, { streams: Partial<Record<StreamKey, { term: string | null; ways: string[] }>> }>;

/** Every state and UT the checker knows, A to Z. */
export const CHECK_STATES = Object.keys(ALL).sort();
export const OUTSIDE = 'Outside India';

/** The answers a fact reads, so a "check this" can say what to add. */
export type Fact = 'born' | 'parentBorn' | 'school' | 'lives' | 'livesYears' | 'ownCert' | 'parentCert' | 'job';
export const FACT_ASK: Record<Fact, string> = {
  born: 'where you were born', parentBorn: "where your parents were born", school: 'where you studied each class',
  lives: 'where your family lives', livesYears: 'how long your family has lived there', ownCert: 'your domicile certificate',
  parentCert: "your parents' domicile certificate", job: "your parent's job",
};

/** T: fits. F: doesn't. U: an answer is missing. N: a ground the app doesn't ask about. */
type V = 'T' | 'F' | 'U' | 'N';
interface Ctx { a: DomicileAnswers; s: string; missing: Set<Fact>; certs?: { own: boolean; parent: boolean } }

/** The state of each of classes 1 to 12, from the four school stages the checker asks. */
export function classStates(a: DomicileAnswers): (string | undefined)[] {
  const sc = a.school ?? {};
  return Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    return n <= 5 ? sc.c1_5 : n <= 8 ? sc.c6_8 : n <= 10 ? sc.c9_10 : sc.c11_12;
  });
}

function fact(c: Cond, x: Ctx): V {
  const { a, s } = x;
  const miss = (f: Fact): V => (x.missing.add(f), 'U');
  if ('all' in c) {
    const v = c.all.map((y) => fact(y, x));
    return v.includes('F') ? 'F' : v.includes('U') ? 'U' : v.includes('N') ? 'N' : 'T';
  }
  if ('any' in c) {
    const v = c.any.map((y) => fact(y, x));
    return v.includes('T') ? 'T' : v.includes('U') ? 'U' : v.includes('N') ? 'N' : 'F';
  }
  if ('never' in c) return 'N';
  if ('born' in c) return a.born ? (a.born === s ? 'T' : 'F') : miss('born');
  if ('parentBorn' in c) return a.parentBorn?.includes(s) ? 'T' : !a.parentBorn || a.parentBorn.length < 2 || a.parentBorn.includes('') ? miss('parentBorn') : 'F';
  if ('study' in c || 'studyYears' in c || 'studyConsec' in c) {
    const cls = classStates(a);
    const want = 'study' in c ? c.study.classes : 'studyConsec' in c ? Array.from({ length: c.studyConsec }, (_, i) => 12 - i) : null;
    if (want) {
      const got = want.map((n) => cls[n - 1]);
      return got.some((g) => g && g !== s) ? 'F' : got.some((g) => !g) ? miss('school') : 'T';
    }
    const n = (c as { studyYears: number }).studyYears;
    const yes = cls.filter((g) => g === s).length;
    const open = cls.filter((g) => !g).length;
    return yes >= n ? 'T' : yes + open < n ? 'F' : miss('school');
  }
  if ('livesYears' in c) {
    if (!a.lives) return miss('lives');
    if (a.lives !== s) return 'F';
    if (c.livesYears === 0) return 'T';
    return a.livesYears == null ? miss('livesYears') : a.livesYears >= c.livesYears ? 'T' : 'F';
  }
  if ('ownCert' in c) {
    if (a.ownCert?.includes(s) || x.certs?.own) return 'T';
    return a.ownCert ? 'F' : miss('ownCert');
  }
  if ('parentCert' in c) {
    if (a.parentCert?.includes(s) || x.certs?.parent) return 'T';
    return a.parentCert ? 'F' : miss('parentCert');
  }
  if ('parentJob' in c) {
    const j = a.job;
    if (!j) return miss('job');
    if (j.kind === 'none' || !c.parentJob.kinds.includes(j.kind)) return 'F';
    // A state government job counts only for that state's own government.
    if (j.kind === 'state' && j.cadre !== s) return j.cadre ? 'F' : miss('job');
    const w = c.parentJob.where;
    const at = w === 'posted' ? j.posted : w === 'cadre' ? j.cadre : w === 'hometown' ? j.hometown : s;
    return at ? (at === s ? 'T' : 'F') : miss('job');
  }
  return 'F';
}

/** Whether the student (or a parent) can probably get the state's certificate: Y yes by its stated rule, M maybe
 *  (no rule known, but born or living there, or an answer is missing), N no. */
function certChance(st: StateRules, a: DomicileAnswers, s: string, who: 'own' | 'parent'): { v: 'Y' | 'M' | 'N'; note: string | null } {
  const facts: DomicileAnswers = who === 'own'
    ? { ...a, ownCert: [], parentCert: [] }
    : { born: a.parentBorn ? (a.parentBorn.includes(s) ? s : OUTSIDE) : undefined, lives: a.lives, livesYears: a.livesYears, job: a.job, ownCert: [], parentCert: [] };
  const linked = who === 'own' ? a.born === s || a.lives === s : !!a.parentBorn?.includes(s) || a.lives === s;
  if (!st.cert) return { v: linked ? 'M' : 'N', note: null };
  const v = fact(st.cert.when, { a: facts, s, missing: new Set() });
  // A missing answer or a ground the app doesn't ask about is a maybe only when the family has a tie to the state.
  return { v: v === 'T' ? 'Y' : v === 'F' || !linked ? 'N' : 'M', note: st.cert.note };
}

export type Verdict = 'yes' | 'limited' | 'can' | 'maybe' | 'other' | 'open' | 'no';
export interface RouteResult { way: string; label?: string; proof?: string; check?: string; seats: 'full' | 'limited' }
export interface StateResult {
  state: string; stream: StreamKey; term: string | null; verdict: Verdict;
  /** The ways that fit now (yes/limited), would fit with a certificate (can), or depend on a missing answer (maybe). */
  routes: RouteResult[];
  /** For can: whose certificate to get, and how the state issues it when known. */
  get?: { who: 'own' | 'parent'; sure: boolean; note: string | null };
  /** For maybe: the answers that would settle it. */
  missing: Fact[];
  /** Ways the app can't check (tribe, migrants...), to look through by hand. */
  others: string[];
  /** yes only through rules marked to confirm (older, news-only or unconfirmed). */
  unsure?: boolean;
}

const res = (r: Route, ways: string[]): RouteResult => ({ way: ways[r.way], label: r.label, proof: r.proof, check: r.check, seats: r.seats ?? 'full' });

/** One state's result for a stream. "other" (design, law, degree) falls back to engineering when the state has no rule. */
export function checkState(a: DomicileAnswers, s: string, stream: StreamKey): StateResult | null {
  const st = ALL[s];
  if (!st) return null;
  const k: StreamKey | null = st.streams[stream] ? stream : stream === 'other' && st.streams.engineering ? 'engineering' : null;
  if (!k) return null;
  const routes = st.streams[k]!.routes.filter((r) => !r.skip && r.when);
  const ways = WAYS[s]?.streams[k]?.ways ?? [];
  const term = WAYS[s]?.streams[k]?.term ?? null;
  const now = routes.map((r) => { const missing = new Set<Fact>(); return { r, missing, v: fact(r.when!, { a, s, missing }) }; });
  const others = [...new Set(now.filter((x) => x.v === 'N').map((x) => ways[x.r.way]))];
  const fits = now.filter((x) => x.v === 'T');
  const base = { state: s, stream: k, term, others };
  if (!routes.length) return { ...base, verdict: 'open', routes: [], missing: [] };

  // Would a certificate the family can probably get make a way fit?
  const viaCert = (confirmedOnly = false): StateResult | null => {
    for (const who of ['own', 'parent'] as const) {
      const ch = certChance(st, a, s, who);
      if (ch.v === 'N') continue;
      const certs = { own: who === 'own', parent: who === 'parent' };
      const with_ = routes.filter((r) => r.seats !== 'limited' && !(confirmedOnly && r.check) && fact(r.when!, { a, s, missing: new Set(), certs }) === 'T');
      if (with_.length) return { ...base, verdict: 'can', routes: with_.map((r) => res(r, ways)), get: { who, sure: ch.v === 'Y', note: ch.note }, missing: [] };
    }
    return null;
  };
  const full = fits.filter((x) => x.r.seats !== 'limited');
  if (full.length) {
    const unsure = full.every((x) => !!x.r.check);
    // When only an unconfirmed rule fits, also say which certificate would make it certain.
    const sure = unsure ? viaCert(true) : null;
    return { ...base, verdict: 'yes', routes: full.map((x) => res(x.r, ways)), missing: [], unsure, ...(sure ? { get: sure.get } : {}) };
  }
  const can = viaCert();
  if (can) return can;
  if (fits.length) return { ...base, verdict: 'limited', routes: fits.map((x) => res(x.r, ways)), missing: [] };
  // A missing answer or a rare ground matters only for a state the family has some tie to.
  if (!linkedStates(a).includes(s)) return { ...base, verdict: 'no', routes: [], missing: [] };
  const open = now.filter((x) => x.v === 'U');
  if (open.length) return { ...base, verdict: 'maybe', routes: open.map((x) => res(x.r, ways)), missing: [...new Set(open.flatMap((x) => [...x.missing]))] };
  return { ...base, verdict: others.length ? 'other' : 'no', routes: [], missing: [] };
}

const ORDER: Verdict[] = ['yes', 'can', 'limited', 'maybe', 'other', 'no'];

/** Every state's result for the student's stream, best first; states with no rule for the stream are left out. */
export function checkAll(a: DomicileAnswers, p: Pick<Profile, 'stream'>, stream: StreamKey = streamKey(p)): StateResult[] {
  return CHECK_STATES.map((s) => checkState(a, s, stream)).filter((r): r is StateResult => !!r)
    .sort((x, y) => ORDER.indexOf(x.verdict) - ORDER.indexOf(y.verdict) || x.state.localeCompare(y.state));
}

/** States worth checking for most students: where they were born, studied or live, and where parents were born,
 *  work or hold a certificate. The rest only fit through rare grounds. */
export function linkedStates(a: DomicileAnswers): string[] {
  const out = new Set<string>();
  const add = (s?: string) => { if (s && s !== OUTSIDE && ALL[s]) out.add(s); };
  add(a.born); add(a.lives);
  for (const s of classStates(a)) add(s);
  for (const s of [...(a.parentBorn ?? []), ...(a.ownCert ?? []), ...(a.parentCert ?? [])]) add(s);
  if (a.job) { add(a.job.posted); add(a.job.cadre); add(a.job.hometown); }
  return [...out];
}

/** The answers have what the checker needs to say anything. */
export const answered = (a?: DomicileAnswers) => !!a && !!a.school?.c11_12 && !!a.lives;

/** The student's home states for college lists, from the checker: their main home state stays, and every state where
 *  they count now is added; a state they had added but now clearly don't count in is dropped. */
export function applyToProfile(p: Profile, a: DomicileAnswers): Profile {
  const r = checkAll(a, p);
  const yes = r.filter((x) => x.verdict === 'yes').map((x) => x.state);
  const no = new Set(r.filter((x) => x.verdict === 'no').map((x) => x.state));
  const also = [...new Set([...(p.alsoHome ?? []).filter((s) => !no.has(s)), ...yes])].filter((s) => s !== p.homeState);
  return { ...p, domicile: a, alsoHome: also, notHome: (p.notHome ?? []).filter((s) => !yes.includes(s)) };
}
