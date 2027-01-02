// What an answer would do, shown on the options themselves (Shourya, 31 Dec 2026: "we need to communicate that these
// preferences will change the outcome": how many colleges fall in each, more than one pick, and the counsellor's own
// suggestion). Every count and every reason here comes from the colleges this student can choose among today.
import { ABROAD_GOALS } from './abroad';
import { streamMarks, traitsFor } from './affinity';
import { placementsMatter } from './clusters';
import { cutoffsByCollege, data, dataVersion } from './data';
import { inBranch } from './courses';
import { rowView } from './cutoffs';
import { fmtNum } from './format';
import { FEE_BANDS, understand, type Choice, type HereAsk, type Question, type Understanding } from './know';
import { nearbyStates } from './nearby';
import { nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { runByGovt, runPrivately } from './owner';
import { streamPool } from './pool';
import { hasAnyScore, homeStates, predictCollege } from './predict';
import { prefChoices } from './prefs';
import { withRange } from './scores';
import { routeInStream, streamOf } from './streams';
import type { AppState, College, Heard, Profile } from './types';
import { seatState } from './sections';

const STUDY = new Set(['mba', 'ms', 'research', 'llm', 'pg', 'abroad']);
const num = (n: number) => n.toLocaleString('en-IN');
export const collegesWord = (n: number) => `${num(n)} college${n === 1 ? '' : 's'}`;
const mid = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);

// ---- the colleges they choose among ----------------------------------------------------------------------------------

/** What decides which colleges are open to them. Likes, goals and fees don't, so tapping those counts within the same list. */
const placeKey = (p: Profile) => JSON.stringify([dataVersion, streamOf(p), p.scores, p.category, homeStates(p), p.notTaking, p.gender]);
const pools = new Map<string, College[]>();
const kept = <T,>(m: Map<string, T>, k: string, make: () => T): T => { let v = m.get(k); if (v === undefined) { if (m.size > 24) m.clear(); v = make(); m.set(k, v); } return v; };
/** Colleges with a real chance at one course or more, the same rule as the lists (lib/why matches), without putting them in order. */
const inReach = (p: Profile, among: Iterable<College> = data.colleges): College[] => [...among].filter((c) => { const x = predictCollege(p, c.id); return !!x && (x.chance !== 'Unlikely' || x.anyChance !== 'Unlikely'); });
/** With a score, the colleges in reach; before that, every college in the stream that takes an exam they are writing. */
export function openTo(p: Profile): College[] {
  return kept(pools, placeKey(p), () => {
    const mine = Object.keys(p.scores), no = new Set(p.notTaking ?? []), reach = hasAnyScore(p) ? inReach(p) : [];
    return reach.length ? reach : streamPool(streamOf(p)).filter((c) => { const ex = examsForCollege(c.id); return !ex.length || !mine.length || ex.some((e) => mine.includes(e) && !no.has(e)); });
  });
}
/** "in your reach" once there is a number to say so by. */
export const reachWord = (p: Profile) => (hasAnyScore(p) ? 'in your reach' : 'open to you');

/** Whether a college has everything they asked for so far. A figure that isn't known doesn't count as a yes. */
export function fitsTold(p: Profile, u: Understanding): (c: College) => boolean {
  const likes = p.likes ?? [], homes = homeStates(p), states = likes.filter((k) => k.startsWith('state:')).map((k) => k.slice(6)), kinds = likes.filter((k) => /^(run|kind):/.test(k)), goals = p.goals ?? [], cap = u.fees.cap && u.fees.ok && u.fees.ok < 60 && u.fees.open !== 'yes' ? u.fees.ok : null;
  const where = u.scope === 'any' ? null : u.scope === 'near' ? new Set([...homes, ...nearbyStates(homes), ...states]) : u.scope === 'home' ? new Set([...homes, ...states]) : states.length ? new Set(states) : null;
  const jobs = placementsMatter(streamOf(p)) && goals.includes('placements'), study = goals.some((g) => STUDY.has(g)), traits = traitsFor(p);
  return (c) => {
    const t = traits(c);
    if (where && !where.has(c.state)) return false;
    if (cap != null && !(c.fee4yLakh != null && c.fee4yLakh <= cap + 0.5) && !(u.fees.open === 'best' && nirfSortKey(c.id, streamOf(p)) <= 50)) return false;
    if (likes.includes('fee:low') && t.fee !== 'fee:low') return false;
    if (likes.includes('jobs:high') && t.jobs !== 'jobs:high') return false;
    if (likes.includes('abroad:yes') && !t.abroad) return false;
    if (likes.includes('region:state') && !t.region) return false;
    if (kinds.length && !kinds.some((k) => t.run === k || t.kind === k)) return false;
    return !(jobs || study) || (jobs && t.jobs === 'jobs:high') || (study && !!t.study);
  };
}

// ---- an answer, before it is given -----------------------------------------------------------------------------------

const heardWith = (p: Profile, h: Omit<Heard, 'at'>): Profile => ({ ...p, heard: [...(p.heard ?? []).filter((x) => x.t !== h.t), { ...h, at: new Date().toISOString() }] });
const last = (a: string[], order: string[]) => [...order].reverse().find((x) => a.includes(x)) ?? a[0];
/** The profile as it would be with these picks. With more than one, the widest fee range and the widest area count. */
export function withAnswer(p: Profile, q: Pick<Question, 'topic' | 'exam' | 'choices'>, picks: string[]): Profile {
  const a = picks.filter((x) => x !== 'unsure');
  if (!a.length) return p;
  switch (q.topic) {
    case 'matters': { const shown = new Set(q.choices.map((x) => x.a)); return { ...p, likes: [...(p.likes ?? []).filter((k) => !shown.has(k)), ...a] }; }
    case 'budget': { const { budgetLakh: _, ...rest } = p; return heardWith(rest, { t: 'budget', a: last(a, FEE_BANDS.map((x) => x.a)) }); }
    case 'place': {
      const wide = last(a, ['home', 'near', 'any']), home = p.homeState ? `state:${p.homeState}` : null, likes = (p.likes ?? []).filter((k) => k !== home);
      return heardWith({ ...p, likes: home && wide === 'home' ? [...likes, home] : likes }, { t: 'place', a: wide });
    }
    case 'goal': return { ...p, goals: a };
    case 'branch': return { ...p, branches: a };
    case 'school': return heardWith(p, { t: 'school', a: a[0] });
    case 'score': return q.exam ? { ...p, scores: { ...p.scores, [q.exam]: withRange(q.exam, p.scores[q.exam], a[0]) } } : p;
    default: return p;
  }
}
/** How many of the colleges they choose among have everything they asked for, this answer included. */
export function outcome(s: AppState, p: Profile, pool = openTo(p)): { n: number; of: number } {
  const fit = fitsTold(p, understand({ ...s, profile: p }));
  return { n: pool.filter(fit).length, of: pool.length };
}
/** Under the options while they choose. */
export function liveLine(s: AppState, q: Question, picks: string[]): string {
  if (q.topic === 'branch') return 'I will look at these first in every college.';
  const p = s.profile!, pool = openTo(p), { n, of } = outcome(s, withAnswer(p, q, picks), pool);
  // What they told me before counts too, so a small number is never put down to these picks alone.
  const bare = { ...p, likes: [], goals: [], heard: [], budgetLakh: undefined, knows: undefined } as Profile, alone = outcome({ ...s, chat: [], chatServer: [], shortlist: [] }, withAnswer(bare, q, picks), pool).n;
  const all = `${picks.length > 1 ? 'these' : 'this'}${alone !== n ? ' and your earlier choices' : ''}`;
  if (n === of && q.topic === 'goal') return 'I will weigh this in every college I suggest.';
  if (!n) return `No college ${reachWord(p)} fits ${all}, so I would show the closest ones.`;
  return n < 5 ? `Only ${collegesWord(n)} ${reachWord(p)} ${n === 1 ? 'fits' : 'fit'} ${all}, so I would add the closest ones too.` : `${collegesWord(n)} out of ${num(of)} ${reachWord(p)} fit ${all}.`;
}
/** How many of the colleges they choose among have each thing a student can like. */
export function likeCounts(p: Profile): Map<string, number> {
  const out = new Map<string, number>();
  const traits = traitsFor(p);
  for (const c of openTo(p)) for (const k of new Set(Object.values(traits(c)))) if (k) out.set(k, (out.get(k) ?? 0) + 1);
  return out;
}
export function fitLine(s: AppState): string {
  const p = s.profile!, { n, of } = outcome(s, p);
  return n ? `${collegesWord(n)} out of ${num(of)} ${reachWord(p)} fit all you told me.` : `No college ${reachWord(p)} has all of these, so I show the closest ones.`;
}
/** Said once it is saved: what it did to their list, and to the college they are looking at. */
export function outcomeLine(s: AppState, c?: College): string {
  const p = s.profile!, { n, of } = outcome(s, p), here = c && openTo(p).includes(c) ? (fitsTold(p, understand(s))(c) ? ' This college is one of them.' : ' This college is not one of them.') : '';
  if (!n) return `No college ${reachWord(p)} has all of this, so I will show the closest ones first.`;
  if (n < 5) return `Thank you. Only ${collegesWord(n)} ${reachWord(p)} ${n === 1 ? 'fits' : 'fit'} all of this, so I will show the closest ones too.${here}`;
  return n === of ? `Thank you. All ${num(of)} colleges ${reachWord(p)} stay on your list.` : `Thank you. ${num(n)} of the ${num(of)} colleges ${reachWord(p)} fit what you told me, and they come first now.${here}`;
}

// ---- the options, dressed --------------------------------------------------------------------------------------------

/** The colleges with a course in this branch, from the closings the app holds. */
const teaches = (c: College, p: Profile, key: string) => (cutoffsByCollege.get(c.id) ?? []).some((r) => routeInStream(r.r, streamOf(p)) && rowView(r).courses.some((x) => inBranch(x.n, streamOf(p), key)));
const MULTI = new Set<Question['topic']>(['matters', 'budget', 'place', 'goal', 'branch']);
const best50 = (pool: College[], p: Profile) => [...pool].sort((a, b) => nirfSortKey(a.id, streamOf(p)) - nirfSortKey(b.id, streamOf(p))).slice(0, 50);

let done: { p: Profile; v: number; by: Map<string, Question> } | null = null;
/** The question with a count on each option, whether several can be picked, and what I would pick and why. */
export function dressed(q: Question, p: Profile): Question {
  if (done?.p !== p || done.v !== dataVersion) done = { p, v: dataVersion, by: new Map() };
  const key = `${q.topic}|${q.exam ?? ''}|${q.lead}`, had = done.by.get(key) ?? dressUp(q, p);
  done.by.set(key, had);
  return had;
}
function dressUp(q: Question, p: Profile): Question {
  const pool = openTo(p), homes = homeStates(p), near = nearbyStates(homes), stream = streamOf(p), traits = traitsFor(p), t = new Map(pool.map((c) => [c, traits(c)])), count = (f: (c: College) => boolean) => pool.filter(f).length;
  const has = (k: string) => (c: College) => Object.values(t.get(c)!).includes(k);
  const list = q.topic === 'matters' ? prefChoices(p).slice(0, 5).map((x) => ({ a: x.k, label: x.label })) : q.choices.filter((x) => x.a !== 'unsure');
  const n = (a: string): number | undefined => {
    switch (q.topic) {
      case 'matters': return count(has(a));
      case 'budget': { const i = FEE_BANDS.findIndex((x) => x.a === a), hi = FEE_BANDS[i]?.ok, lo = i > 0 ? FEE_BANDS[i - 1].ok : 0; return hi ? count((c) => c.fee4yLakh != null && c.fee4yLakh <= hi && c.fee4yLakh > (i ? lo : -1)) : pool.length; }
      case 'place': return a === 'home' ? count((c) => homes.includes(c.state)) : a === 'near' ? count((c) => near.includes(c.state)) : count((c) => !homes.includes(c.state) && !near.includes(c.state));
      case 'goal': return a === 'placements' ? (placementsMatter(stream) ? count(has('jobs:high')) : undefined) : ABROAD_GOALS.includes(a) && count(has('abroad:yes')) ? count((c) => has('abroad:yes')(c) || has('study:high')(c)) : STUDY.has(a) ? count(has('study:high')) : undefined;
      case 'branch': return count((c) => teaches(c, p, a));
      default: return undefined;
    }
  };
  let choices: Choice[] = list.map((x) => { const v = n(x.a); return { ...x, ...(v != null ? { n: v } : {}) }; });
  // A range hardly changes how many colleges are in reach, but it decides which: so it says how many of the best, or for
  // an exam that opens few of those, how many of the colleges that take it.
  if (q.topic === 'score' && q.exam) {
    const top = streamPool(stream).filter((c) => nirfSortKey(c.id, stream) <= 100), reach = (l: College[]) => choices.map((x) => inReach(withAnswer(p, q, [x.a]), l).length), best = reach(top);
    if (Math.max(...best) >= 5 && new Set(best).size > 2) choices = choices.map((x, i) => ({ ...x, sub: `${best[i]} of the top 100` }));
    else { const takes = streamPool(stream).filter((c) => examsForCollege(c.id).includes(q.exam!)), all = reach(takes); if (Math.max(...all) > 0) choices = choices.map((x, i) => (all[i] ? { ...x, n: all[i] } : x)); }
  }
  // Branch lists load college by college; a half-loaded count would mislead.
  if (q.topic === 'branch' && choices.some((x) => (x.n ?? 0) < 5)) choices = choices.map(({ n: _, ...x }) => x);
  if (q.topic === 'matters') choices = choices.filter((x) => x.n !== 0);
  const tip = suggest(q, p, pool, choices);
  const off = q.topic === 'matters' ? { a: 'unsure', label: 'Not sure yet' } : q.choices.find((x) => x.a === 'unsure');
  return { ...q, ...(tip ? { lead: tip.say } : {}), multi: MULTI.has(q.topic), choices: [...choices.map((x) => (tip?.picks.includes(x.a) ? { ...x, best: true } : x)), ...(off ? [off] : [])] };
}

/** What I would pick for them, with the reason in figures. Nothing when I have no good reason. */
function suggest(q: Question, p: Profile, pool: College[], choices: Choice[]): { picks: string[]; say: string } | null {
  const stream = streamOf(p), n = (a: string) => choices.find((x) => x.a === a)?.n ?? 0, word = reachWord(p), many = ' Choose as many as you like.';
  if (q.topic === 'matters') {
    const home = p.homeState ? `state:${p.homeState}` : '', seats = pool.filter((c) => seatState(c) === p.homeState && (cutoffsByCollege.get(c.id) ?? []).some((r) => r.q === 'H')).length;
    const fee = (f: (c: College) => boolean) => mid(pool.filter((c) => f(c) && c.fee4yLakh != null).map((c) => c.fee4yLakh!)), g = fee(runByGovt), v = fee(runPrivately);
    const govt = n('run:govt') >= 8 && g < 0.7 * v ? { picks: ['run:govt'], say: `I would start with government colleges. They cost about ₹${fmtNum(Math.round(g * 10) / 10)} lakh for the whole course, against ₹${fmtNum(Math.round(v * 10) / 10)} lakh at private ones.${many}` } : null;
    const state = seats >= 3 && n(home) >= 3 ? { picks: [home], say: `I would start with ${p.homeState}. ${seats} colleges there keep seats for students of the state, and those usually close later.${many}` } : null;
    const jobs = n('jobs:high') >= 5 ? { picks: ['jobs:high'], say: `I would start with strong placements, because pay decides how soon the fees come back.${many}` } : null;
    // Otherwise the kind most of the best ranked colleges are of.
    const top = best50(pool, p), tr = traitsFor(p), lead = choices.filter((x) => /^(run|kind):/.test(x.a)).map((x) => ({ x, k: top.filter((c) => Object.values(tr(c)).includes(x.a)).length })).sort((a, b) => b.k - a.k)[0];
    const best = lead && lead.k >= 10 ? { picks: [lead.x.a], say: `I would start with ${/^[A-Z][a-z]+ colleges$/.test(lead.x.label) ? lead.x.label.toLowerCase() : lead.x.label}. ${lead.k} of the ${top.length} best ranked colleges ${word} are among them.${many}` } : null;
    return stream === 'Engineering' || stream === 'Commerce' ? state ?? govt ?? jobs ?? best : govt ?? state ?? best;
  }
  if (q.topic === 'budget') {
    const top = best50(pool, p).filter((c) => c.fee4yLakh != null), of = FEE_BANDS.filter((b) => b.ok).map((b, i) => ({ b, k: top.filter((c) => c.fee4yLakh! <= b.ok && c.fee4yLakh! > (i ? FEE_BANDS[i - 1].ok : -1)).length })).sort((x, y) => y.k - x.k)[0];
    return of && top.length >= 10 && of.k >= top.length * 0.3 ? { picks: [of.b.a], say: `If your family is comfortable with it, I would include ${of.b.label.replace(/^Up/, 'up')}. ${of.k} of the ${top.length} best ranked colleges ${word} cost that much.${many}` } : null;
  }
  if (q.topic === 'place') {
    const h = n('home'), k = n('near'), far = n('any');
    if (k >= 3) return { picks: ['near'], say: `I would keep nearby states open. With them, your list grows from ${num(h)} to ${collegesWord(h + k)}.${many}` };
    return far > h * 2 ? { picks: ['any'], say: `I would stay open to other states. Only ${num(h)} of the ${num(pool.length)} colleges ${word} are in ${p.homeState}.${many}` } : null;
  }
  if (q.topic === 'goal' && placementsMatter(stream) && choices.some((x) => x.a === 'placements')) return { picks: ['placements'], say: `If you are still deciding, I would start with a good job. An MBA or a master's stays possible after it.${many}` };
  if (q.topic === 'goal') return { picks: [], say: 'Colleges are strong at different things, so this decides what I look for. Choose as many as you like.' };
  if (q.topic === 'branch' && stream === 'Engineering' && choices.some((x) => x.a === 'Electronics')) return { picks: ['Computer Science', 'Electronics'], say: 'I would keep Computer Science and Electronics together. Computer Science usually fills first, so a second choice keeps more colleges open.' };
  if (q.topic === 'branch') return { picks: [], say: `Seats in some courses go much earlier than in others.${many}` };
  return null;
}

/** The same for a question about the college on the page. These are a yes or a no, so one pick. */
export function dressedHere(q: HereAsk, c: College, p: Profile, u: Understanding): HereAsk {
  const pool = openTo(p).filter((x) => x.id !== c.id), stream = streamOf(p), rank = (x: College) => nirfSortKey(x.id, stream), fee = (x: College) => x.fee4yLakh ?? NaN, count = (f: (x: College) => boolean) => pool.filter(f).length, word = reachWord(p);
  const set = (n: Record<string, number>, best: string | null, say: string | null): HereAsk => ({ ...q, lead: say ? `${q.lead} ${say}` : q.lead, choices: q.choices.map((x) => ({ ...x, ...(n[x.a] != null ? { n: n[x.a] } : {}), ...(x.a === best ? { best: true } : {}) })) });
  if (q.t === 'cost') {
    const x = q.x!, n = { yes: count((y) => Math.abs(fee(y) - x) <= x * 0.25), bit: count((y) => fee(y) < x * 0.75 && fee(y) >= x * 0.5), low: count((y) => fee(y) < x * 0.5) }, typical = mid(pool.map(fee).filter((v) => !Number.isNaN(v)));
    const paid = c.salaryLpa ? count((y) => fee(y) < x * 0.75 && fee(y) >= x * 0.5 && (y.salaryLpa ?? 0) >= c.salaryLpa!) : 0;
    if (x <= typical) return set(n, n.yes ? 'yes' : null, n.yes ? `I would say yes, as most colleges ${word} cost more.` : null);
    return n.bit >= 3 && x > 1.4 * (streamMarks(stream).fee || Infinity) ? set(n, 'bit', paid ? `I would look a little lower. ${paid} of those pay graduates as well as this one.` : `I would look a little lower, as a typical college ${word} costs about ₹${fmtNum(Math.round(typical * 10) / 10)} lakh.`) : set(n, null, null);
  }
  if (q.t === 'over') {
    const ok = u.fees.ok ?? 0, n = { yes: count((y) => fee(y) > ok), best: count((y) => fee(y) > ok && rank(y) <= 50), no: count((y) => fee(y) <= ok) };
    return set(n, n.best ? 'best' : 'no', n.best ? 'I would stretch only for the very best ones.' : 'I would stay in your range.');
  }
  const homes = homeStates(p), n = { yes: count((y) => y.state === q.s), best: count((y) => y.state === q.s && rank(y) <= 60), home: count((y) => homes.includes(y.state)) };
  return set(n, n.best ? 'best' : n.home ? 'home' : null, n.best ? `I would look at the very good ones, as ${n.best === 1 ? 'one of them is' : `${n.best} of them are`} among the top 60 in the country.` : null);
}
