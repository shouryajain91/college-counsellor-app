// What the app understands about a student's preferences, how sure it is of each, and the one thing worth asking next
// (Shourya, 30 Dec 2026: broad answers, "level of confidence against each user preference", stop asking once sure, and the
// app should "feel like a digital counsellor talking and understanding the user"). Plain rules on the phone, no AI.
//
// Every source adds to how sure we are: a budget they typed says more than a broad range, which says more than one saved
// college. From SURE on, the topic is not asked about again. The next question is the one whose answer would change this
// student's own list most (needOf): a budget matters when their colleges' fees differ a lot, a place when they are spread
// out. Pages opened, searches and taps are never used. The filters they pick are, the latest of each kind.
import collegeExams from '../data/college-exams.json';
import { cutoffsByCollege, stateName } from './data';
import { fmtNum } from './format';
import { affinityNow } from './affinityNow';
import { kindName, shortTitle, type Leaning } from './affinity';
import { examHomeState } from './homeStates';
import { mergeChat } from './chatHistory';
import { collegeById } from './data';
import { placementsMatter } from './clusters';
import { shortName } from './names';
import { nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { streamPool } from './pool';
import { examsOpening, formOpen } from './worth';
import { homeStates, type Prediction } from './predict';
import { confirmDue, hasNumber, rangeOf, rangesOf, resultOut, suggestRange } from './scores';
import type { Signals } from './signals';
import { getSignals, setSignals } from './signals';
import { getState, setState } from './store';
import { goalOptions, streamInfo, streamOf } from './streams';
import type { AppState, College, Heard, Knows, PickedFilters, Profile } from './types';

/** Sure enough to stop asking, and sure enough to say "fairly sure". */
export const SURE = 0.7, FAIR = 0.4;
export type Topic = 'budget' | 'place' | 'goal' | 'kind' | 'branch' | 'score';
export interface Known { topic: Topic; conf: number; /** What we take them to want, said to them. */ line: string | null; why: string[] }
export interface Understanding extends Record<Topic, Known> {
  /** Fees for the whole course in lakh: fine up to ok, worth showing with a note up to stretch. */
  fees: { /** ok is a real upper end (typed, a range, a chat, or "too high"), not only a price they were fine with. */ cap?: boolean; ok?: number; stretch?: number; /** They said yes to costlier ones, or only to the very best of them. */ open?: 'yes' | 'best' };
  scope?: 'home' | 'near' | 'any';
}

/** For the middle of a line: "Good placements" loses its capital, "MBA later" keeps it. */
const lower = (x: string) => (/^[A-Z]{2}/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1));
const day = 864e5;
const fresh = (at: string | undefined, now: Date, days: number) => !!at && now.getTime() - Date.parse(at) < days * day;
/** Several signs together: each closes part of the gap that is left. */
const together = (xs: number[]) => Math.min(0.95, Math.round((1 - xs.reduce((n, x) => n * (1 - x), 1)) * 100) / 100);

/** Broad fee ranges for the whole course, in lakh. 0 stands for no limit. */
export const FEE_BANDS: { a: string; label: string; ok: number }[] = [
  { a: '5', label: 'Up to ₹5 lakh', ok: 5 }, { a: '10', label: '₹5 to 10 lakh', ok: 10 }, { a: '20', label: '₹10 to 20 lakh', ok: 20 }, { a: '0', label: 'Any fee is fine', ok: 0 },
];
const LAKH = /(?:under|below|within|upto|up to|budget|max|maximum|less than|around|about)?[^.\d]{0,14}(\d{1,2}(?:\.\d)?)\s*(?:lakhs?|lacs?|l\b)/i;
/** A budget named in a chat ("under 8 lakh", "budget 10 lakh"), or null. */
export function feesSaid(text: string): number | null {
  if (!/budget|fees?|afford|cost|under|below|within|up ?to|less than/i.test(text) || /salary|package|lpa|placement|income|rank/i.test(text)) return null;
  const m = LAKH.exec(text), n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 60 ? n : null;
}

export function understand(s: AppState, leanings: Leaning[] = [], now = new Date(), sig: Signals = getSignals()): Understanding {
  const p = s.profile!, heard = p.heard ?? [], likes = p.likes ?? [], f = p.picked ?? {};
  const last = (t: Heard['t']) => [...heard].reverse().find((h) => h.t === t);
  const guess = (re: RegExp) => leanings.filter((l) => !l.liked && !l.told && re.test(l.key));

  // ---- fees
  const b: { c: number; why: string; ok?: number; at: string }[] = [];
  if (p.budgetLakh) b.push({ c: 0.9, why: `You set a budget of ₹${fmtNum(p.budgetLakh)} lakh`, ok: p.budgetLakh, at: '0' });
  const band = last('budget'), bandOf = band && FEE_BANDS.find((x) => x.a === band.a);
  if (bandOf) b.push({ c: 0.75, why: `You told me: ${bandOf.label.toLowerCase().replace('₹', '₹')}`, ok: bandOf.ok || 100, at: band!.at });
  const chat = mergeChat(s.chat, (s.chatServer ?? []).filter((m) => !m.via || s.chatLinked === true), s.chatClearedAt).filter((m) => m.from === 'me' && (!sig.since || (m.at ?? '') > sig.since)).slice(-60);
  const said = [...chat].reverse().map((m) => ({ n: feesSaid(m.text), at: m.at ?? '' })).find((x) => x.n != null);
  if (said) b.push({ c: 0.5, why: `You said ₹${fmtNum(said.n!)} lakh in a chat`, ok: said.n!, at: said.at });
  // The surest number leads; the newest wins between two that are as sure.
  let ok = [...b].sort((x, y) => y.c - x.c || y.at.localeCompare(x.at))[0]?.ok;
  let cap = b.length > 0;
  const costs = heard.filter((h) => h.t === 'cost' && h.x && h.at > (band?.at ?? ''));
  for (const h of costs) {
    if (h.a === 'yes') ok = Math.max(ok ?? 0, h.x!);
    if (h.a !== 'yes') cap = true;
    if (h.a === 'bit') ok = Math.min(ok ?? 99, Math.round(h.x! * 0.75));
    if (h.a === 'low') ok = Math.min(ok ?? 99, Math.round(h.x! * 0.5));
  }
  if (costs.length) b.push(...costs.slice(-3).map((h) => ({ c: 0.4, why: `You told me ₹${fmtNum(h.x!)} lakh is ${{ yes: 'fine', bit: 'a little high', low: 'too high' }[h.a] ?? 'noted'}`, at: h.at })));
  const savedFees = s.shortlist.map((id) => collegeById.get(id)?.fee4yLakh).filter((x): x is number => x != null);
  if (savedFees.length >= 2 && !sig.rest['no:budget']) { b.push({ c: Math.min(0.3, savedFees.length * 0.1), why: `You saved ${savedFees.length} colleges of up to ₹${fmtNum(Math.max(...savedFees))} lakh`, at: '' }); ok ??= Math.max(...savedFees); }
  if (likes.includes('fee:low')) b.push({ c: 0.3, why: 'You asked for lower fees', at: '' });
  if (fresh(f.sort?.at, now, 60) && f.sort!.v === 'fee') b.push({ c: 0.2, why: 'You sorted by lowest fees', at: '' });
  const over = last('over'), open = over?.a === 'yes' ? 'yes' as const : over?.a === 'best' ? 'best' as const : undefined;
  const fees: Understanding['fees'] = { ...(cap ? { cap } : {}), ...(ok ? { ok, stretch: Math.max(ok * 1.25, open ? over!.x ?? 0 : 0) } : {}), ...(open ? { open } : {}) };
  const feeLine = !ok ? (likes.includes('fee:low') ? 'You want lower fees' : null) : ok >= 60 ? 'You are open to any fee' : !cap ? `Fees around ₹${fmtNum(Math.round(ok))} lakh ${costs.length ? 'are fine for you' : 'may suit you'}` : `Fees up to about ₹${fmtNum(ok)} lakh suit you${open === 'yes' ? ', and a costlier college is fine if it is right' : open === 'best' ? ', and a bit more only for the very best' : ''}`;

  // ---- place
  const pl: { c: number; why: string }[] = [], states = likes.filter((k) => k.startsWith('state:')).map((k) => k.slice(6)), scoped = last('place'), scope = scoped?.a as Understanding['scope'];
  if (scoped) pl.push({ c: 0.75, why: { home: `You told me you want to stay in ${p.homeState}`, near: 'You told me nearby states are fine, not further', any: 'You told me any state is fine' }[scoped.a] ?? '' });
  if (states.length) pl.push({ c: 0.6, why: `You picked ${states.join(' and ')}` });
  if (fresh(f.state?.at, now, 60)) pl.push({ c: 0.25, why: `You filtered by ${f.state!.v}` });
  for (const h of heard.filter((x) => x.t === 'more').slice(-3)) pl.push({ c: 0.25, why: `You told me ${h.a === 'yes' ? 'yes to' : h.a === 'best' ? 'only the very good ones in' : 'no to'} ${h.s}` });
  const pg = guess(/^state:/);
  if (pg.length) pl.push({ c: pg[0].strong ? 0.35 : 0.25, why: pg[0].because.join('. ') });
  const spots = states.length ? states : pg.map((l) => l.key.slice(6)).slice(0, 2);
  const placeLine = scope === 'home' ? `You want to stay in ${p.homeState}` : spots.length ? `You like ${spots.join(' and ')}${scope === 'any' ? ', and other states are fine too' : ''}` : scope === 'near' ? `${p.homeState} and the states around it suit you` : scope === 'any' ? 'You are open to any state' : f.state && fresh(f.state.at, now, 60) ? `You may like ${f.state.v}` : null;

  // ---- after college
  const goals = (p.goals ?? []).filter((g) => g !== 'unsure'), gl: { c: number; why: string }[] = [], names = goals.map((g) => goalOptions(streamOf(p)).find((o) => o.value === g)?.label).filter((x): x is string => !!x).map(lower);
  if (goals.length) gl.push({ c: 0.85, why: `You told me: ${names.join(', ')}` });
  if (likes.includes('jobs:high')) gl.push({ c: 0.6, why: 'You asked for strong placements' });
  if (fresh(f.sort?.at, now, 60) && f.sort!.v === 'salary') gl.push({ c: 0.2, why: 'You sorted by salary' });
  const worried = (k: string) => heard.find((h) => h.t === 'worry' && h.s === k && h.a === 'still'), jobWorry = worried('jobs');
  if (jobWorry) gl.push({ c: 0.3, why: `Jobs after ${(collegeById.get(jobWorry.x!) ? shortName(collegeById.get(jobWorry.x!)!) : 'a college')} concerned you` });
  const jobTalk = guess(/^jobs:/); if (jobTalk.length) gl.push({ c: 0.3, why: jobTalk[0].because[0] });

  // ---- kind of college
  const kl = likes.filter((k) => /^(run|kind):/.test(k)), kd: { c: number; why: string }[] = [];
  if (kl.length) kd.push({ c: 0.7, why: `You picked ${kl.map((k) => shortTitle(k, p)).join(' and ')}` });
  if (fresh(f.kind?.at, now, 60)) kd.push({ c: 0.25, why: `You filtered by ${shortTitle(f.kind!.v, p)}` });
  const kg = guess(/^(run|kind):/); if (kg.length) kd.push({ c: kg[0].strong ? 0.4 : 0.25, why: kg[0].because.join('. ') });
  const kindOf = kl[0] ?? kg[0]?.key ?? (fresh(f.kind?.at, now, 60) ? f.kind!.v : undefined);

  // ---- branch and score
  const br = p.branches.filter((x) => x !== 'Any'), bg = guess(/^branch:/), label = (k: string) => streamInfo(streamOf(p)).specialisations.find((x) => x.key === k)?.label ?? k;
  const nums = Object.entries(p.scores).filter(([, x]) => hasNumber(x)), top = nums[0];
  const known = (topic: Topic, xs: { c: number; why: string }[], line: string | null): Known => ({ topic, conf: line ? together(xs.map((x) => x.c)) : 0, line, why: xs.map((x) => x.why).filter(Boolean).slice(0, 3) });
  return {
    budget: known('budget', b, feeLine), place: known('place', pl, placeLine),
    goal: known('goal', gl, names.length ? `After college: ${names.join(' or ')}` : gl.length ? 'Good placements matter to you' : null),
    kind: known('kind', kd, kindOf ? `You lean to ${shortTitle(kindOf, p)}` : null),
    branch: known('branch', [...(br.length ? [{ c: 0.9, why: `You picked ${br.map(label).join(', ')}` }] : []), ...(bg.length ? [{ c: 0.35, why: bg[0].because.join('. ') }] : [])], br.length ? `You want ${br.map(label).join(' or ')}` : bg.length ? `You may want ${bg[0].title}` : null),
    score: known('score', top ? [{ c: top[1].band ? 0.55 : top[1].status === 'taken' ? 0.95 : 0.8, why: top[1].band ? `Your own rough guess for ${top[0]}` : `You added your ${top[0]} rank or score` }] : [], top ? (top[1].band ? `You expect ${rangeOf(top[0], top[1].band)?.words ?? 'a rough place'} in ${top[0]}` : `Your ${top[0]} score is in`) : null),
    fees, ...(scope ? { scope } : {}),
  };
}
export const sureWord = (c: number) => (c >= SURE ? 'Sure' : c >= FAIR ? 'Fairly sure' : 'Still a guess');

// ---- saving ----------------------------------------------------------------------------------------------------------

/** What is understood now, saved with the profile: each preference with how sure we are of it. */
export function snapshot(u: Understanding): Knows {
  const t = (['budget', 'place', 'goal', 'kind', 'branch', 'score'] as const).filter((k) => u[k].conf > 0);
  return { ...Object.fromEntries(t.map((k) => [k, { conf: u[k].conf, line: u[k].line! }])), ...(u.fees.ok && u.fees.cap ? { feesOk: u.fees.ok, feesStretch: Math.round(u.fees.stretch! * 10) / 10 } : {}), ...(u.scope ? { scope: u.scope } : {}) } as Knows;
}
export function remember() {
  const s = getState();
  if (!s.profile) return;
  if (getSignals().off) { if (s.profile.knows) setState((x) => { const { knows: _, ...profile } = x.profile!; return { ...x, profile }; }); return; }
  const knows = snapshot(understand(s, affinityNow().leanings));
  if (JSON.stringify(knows) !== JSON.stringify(s.profile.knows ?? {})) setState((x) => ({ ...x, profile: { ...x.profile!, knows } }));
}
const same = (a: Heard, b: Heard) => a.t === b.t && (a.t === 'cost' || a.t === 'more' || a.t === 'worry' ? a.x === b.x && a.s === b.s : true);
export function hear(h: Omit<Heard, 'at'>, now = new Date()) {
  const x = { ...h, at: now.toISOString() };
  setState((s) => (s.profile ? { ...s, profile: { ...s.profile, heard: [...(s.profile.heard ?? []).filter((y) => !same(y, x)), x].slice(-40) } } : s));
}
/** The student said it is wrong: everything behind that topic goes, and it may be asked again. */
export function forgetTopic(t: Topic) {
  const drop: Record<Topic, Heard['t'][]> = { budget: ['budget', 'cost', 'over'], place: ['place', 'more'], goal: [], kind: [], branch: [], score: [] }, worry = { budget: 'fees', place: 'far', goal: 'jobs' }[t as string];
  setState((s) => {
    const p = { ...s.profile! }, f = { ...p.picked };
    p.heard = (p.heard ?? []).filter((h) => !drop[t].includes(h.t) && !(h.t === 'worry' && h.s === worry));
    if (t === 'budget') { delete p.budgetLakh; p.likes = (p.likes ?? []).filter((k) => k !== 'fee:low'); if (f.sort?.v === 'fee') delete f.sort; }
    if (t === 'place') { p.likes = (p.likes ?? []).filter((k) => !k.startsWith('state:')); delete f.state; }
    if (t === 'goal') { p.goals = []; p.likes = (p.likes ?? []).filter((k) => k !== 'jobs:high'); if (f.sort?.v === 'salary') delete f.sort; }
    if (t === 'kind') { p.likes = (p.likes ?? []).filter((k) => !/^(run|kind):/.test(k)); delete f.kind; }
    if (t === 'branch') p.branches = [];
    if (t === 'score') p.scores = Object.fromEntries(Object.entries(p.scores).map(([e, x]) => [e, x.band ? { status: 'upcoming' as const } : x]));
    p.picked = f;
    return { ...s, profile: p };
  });
  setSignals((s) => ({ ...s, rest: { ...Object.fromEntries(Object.entries(s.rest).filter(([k]) => k !== `ask:${t}` && k !== 'ask:any')), ...(t === 'budget' ? { 'no:budget': '2999-12-31' } : {}) } }));
  remember();
}
/** A filter the student picked on Explore, the latest of each kind. */
export function rememberFilter(x: { state?: string; kind?: string; sort?: string }, now = new Date()) {
  const at = now.toISOString(), add = Object.fromEntries(Object.entries(x).filter(([, v]) => v).map(([k, v]) => [k, { v, at }])) as PickedFilters;
  if (!Object.keys(add).length || getSignals().off) return;
  setState((s) => (s.profile ? { ...s, profile: { ...s.profile, picked: { ...s.profile.picked, ...add } } } : s));
  remember();
}

// ---- what to ask next ------------------------------------------------------------------------------------------------

export interface Choice { a: string; label: string; /** How many of the colleges open to them fall here (lib/options). */ n?: number; /** Said in place of the count, where another figure tells more. */ sub?: string; /** What I would pick for them. */ best?: boolean; /** Said on it in place of "My suggestion". */ tag?: string }
export interface Question { topic: Topic | 'matters' | 'school'; /** Why it comes up, from what is on their list now. */ lead: string; ask: string; choices: Choice[]; exam?: string; /** Asked again after the paper. */ again?: boolean; /** More than one can be picked. */ multi?: boolean }
const HARD_STOP = 0.15;

/** The colleges this student is choosing among now: their matches, or the best known that take their exams. */
function around(p: Profile, all: Prediction[]): College[] {
  if (all.length) return all.slice(0, 60).map((m) => m.college);
  const stream = streamOf(p);
  return streamPool(stream).filter((c) => { const ex = examsForCollege(c.id); return !ex.length || ex.some((e) => e in p.scores); }).sort((a, b) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream)).slice(0, 60);
}
/** How much an answer would change the list, 0 to 1. */
export function impactOf(p: Profile, list: College[]): Record<Question['topic'], number> {
  const f = list.map((c) => c.fee4yLakh).filter((x): x is number => x != null).sort((a, b) => a - b), at = (q: number) => f[Math.floor((f.length - 1) * q)];
  const home = homeStates(p), out = list.length ? list.filter((c) => !home.includes(c.state)).length / list.length : 0;
  const exam = scoreExam(p);
  return {
    matters: 1, budget: f.length < 8 ? 0 : Math.min(0.95, (at(0.85) - at(0.15)) / Math.max(4, at(0.5))), place: Math.min(0.85, out),
    goal: placementsMatter(streamOf(p)) ? 0.6 : 0.4, kind: 0, branch: streamOf(p) === 'Engineering' ? 0.55 : 0.4,
    score: exam ? 0.8 : 0, school: streamOf(p) === 'Engineering' && home.length === 1 && list.some((c) => (cutoffsByCollege.get(c.id) ?? []).some((r) => r.q === 'H')) ? 0.5 : 0,
  };
}
/** The exam to ask a range for: one whose paper is over and whose range is from before it, else the first with no number yet. */
export function scoreExam(p: Profile): string | null {
  const mine = Object.keys(p.scores).filter((e) => rangesOf(e).length && !resultOut(e, p.scores[e])), due = mine.find((e) => confirmDue(e, p.scores[e]));
  if (due) return due;
  return p.classLevel === '11' || Object.values(p.scores).some(hasNumber) ? null : mine[0] ?? null;
}
/** The range to expect in one exam. After the paper it is asked once more, with what they said before marked. */
export function askRange(exam: string, p: Profile): Question {
  const sc = p.scores[exam], again = confirmDue(exam, sc), said = again ? (sc.band ?? null) : null, tip = suggestRange(exam, p), first = rangesOf(exam)[0], best = said ?? tip?.a;
  const what = first?.value.score != null ? 'score' : first?.value.percentile != null ? 'percentile' : 'rank';
  const lead = again ? `The paper is over, so you can judge this better now. ${said ? `Before it you expected ${rangeOf(exam, said)?.words}.` : ''} I will ask for the exact ${what} when the result is out.`
    : `A range is enough until the result is out. ${tip ? `If you are not sure, I would start with ${rangeOf(exam, tip.a)!.words}, ${tip.why}.` : ''}`;
  return { topic: 'score', exam, again, lead: lead.replace(/  +/g, ' ').trim(), ask: again ? `How did ${exam} go? Which ${what} do you expect now?` : `What ${what} do you expect in ${exam}?`,
    choices: [...rangesOf(exam).map((x) => ({ a: x.a, label: x.label, ...(x.a === best ? { best: true, ...(said ? { tag: 'You said this before' } : {}) } : {}) })), { a: 'unsure', label: again ? 'I cannot say' : 'Too early to say' }] };
}

export function nextQuestion(s: AppState, u: Understanding, all: Prediction[], today: string, sig = getSignals(), more = false): Question | null {
  const p = s.profile!, rest = (k: string) => (sig.rest[k] ?? '') > today;
  if (sig.off || (!more && rest('ask:any'))) return null;
  const list = around(p, all), im = impactOf(p, list), exam = scoreExam(p), conf = (t: Question['topic']) => (t === 'matters' ? (p.likes?.length || p.heard?.length ? 1 : together([u.kind.conf, u.place.conf, u.goal.conf, u.budget.conf / 2])) : t === 'school' ? (p.domicile || (p.heard ?? []).some((h) => h.t === 'school') ? 1 : 0) : t === 'score' && exam && confirmDue(exam, p.scores[exam]) ? 0 : u[t].conf);
  const best = (Object.keys(im) as Question['topic'][]).filter((t) => !rest(`ask:${t}`) && conf(t) < SURE).map((t) => ({ t, need: im[t] * (1 - conf(t)) })).filter((x) => x.need >= HARD_STOP).sort((a, b) => b.need - a.need)[0];
  return best ? wordIt(best.t, p, list, u) : null;
}
/** The question behind one topic, for changing an answer on "What I know about you". */
export const questionOn = (t: Topic, s: AppState, u: Understanding, all: Prediction[]) => (t === 'kind' || (t === 'score' && !roughExam(s.profile!)) ? null : wordIt(t, s.profile!, around(s.profile!, all), u));
/** The exam a rough place was given for, or the one to ask it for. */
const roughExam = (p: Profile) => Object.keys(p.scores).find((e) => p.scores[e].band) ?? scoreExam(p);
function wordIt(t: Question['topic'], p: Profile, list: College[], u: Understanding): Question {
  const f = list.map((c) => c.fee4yLakh).filter((x): x is number => x != null).sort((a, b) => a - b), exam = roughExam(p) ?? undefined;
  switch (t) {
    case 'matters': return { topic: t, lead: "I'd like to find colleges that suit you, not just the famous ones.", ask: 'What matters most to you?', choices: [] };
    case 'score': return askRange(exam!, p);
    case 'budget': return { topic: t, lead: `Colleges on your list cost from ₹${fmtNum(Math.round(f[Math.floor(f.length * 0.1)]))} lakh to ₹${fmtNum(Math.round(f[Math.floor((f.length - 1) * 0.9)]))} lakh for the whole course.${u.budget.line ? ` I think ${lower(u.budget.line)}.` : ''}`, ask: 'What fees would suit your family for the whole course?', choices: [...FEE_BANDS, { a: 'unsure', label: 'Not sure yet' }] };
    case 'place': return { topic: t, lead: `Many good colleges for you are outside ${p.homeState}.`, ask: 'Where would you be comfortable studying?', choices: [{ a: 'home', label: `In ${p.homeState}` }, { a: 'near', label: 'In nearby states' }, { a: 'any', label: 'Further away' }] };
    case 'goal': return { topic: t, lead: 'Colleges are strong at different things.', ask: 'What would you like to do after college?', choices: [...goalOptions(streamOf(p)).filter((g) => g.value !== 'unsure').slice(0, 4).map((g) => ({ a: g.value, label: g.label })), { a: 'unsure', label: 'Not sure yet' }] };
    case 'branch': { const sp = streamInfo(streamOf(p)).specialisations.filter((x) => x.key !== 'Any'), seen = new Set<string>(), first = sp.filter((x) => { const g = x.group ?? x.key; if (seen.has(g)) return false; seen.add(g); return true; }).slice(0, 5); return { topic: t, lead: 'Seats in some courses go much earlier than in others.', ask: 'Which courses should I focus on?', choices: [...first.map((x) => ({ a: x.key, label: x.label })), { a: 'unsure', label: 'Not decided' }] }; }
    case 'school': return { topic: t, lead: `NITs and some other colleges keep seats for students who finish class 12 in the state.`, ask: `Is your class 11 and 12 school in ${p.homeState}?`, choices: [{ a: 'yes', label: `Yes, in ${p.homeState}` }, { a: 'no', label: 'No, in another state' }] };
    default: return { topic: 'place', lead: '', ask: '', choices: [] };
  }
}

/** One question about the college on the page, in the counsellor's words, or null when there is nothing worth asking. */
export interface HereAsk { t: 'cost' | 'over' | 'more'; lead: string; ask: string; choices: Choice[]; x?: number; s?: string }
export function askAbout(c: College, s: AppState, u: Understanding, today: string, sig = getSignals()): HereAsk | null {
  const p = s.profile!, fee = c.fee4yLakh != null && c.feeConf !== 'estimate' ? Math.round(c.fee4yLakh * 10) / 10 : null, rest = (k: string) => (sig.rest[k] ?? '') > today, heard = p.heard ?? [];
  if (sig.off || rest('ask:here')) return null;
  // Fees or distance that worry them here were just talked about.
  const worry = (k: string) => heard.some((h) => h.t === 'worry' && h.s === k && h.x === c.id);
  const { ok, stretch, open } = u.fees;
  if (!worry('fees') && fee != null && ok && u.fees.cap && fee > stretch! && !open && !heard.some((h) => h.t === 'over') && !rest('ask:over'))
    return { t: 'over', x: fee, lead: `This one costs about ₹${fmtNum(Math.max(1, Math.round(fee - ok)))} lakh more than the range that suits you.`, ask: 'Can I recommend colleges similar to this, even if the fees are higher?', choices: [{ a: 'yes', label: 'Yes, show me' }, { a: 'best', label: 'Only the very best' }, { a: 'no', label: 'No, stay in my range' }] };
  if (!worry('fees') && fee != null && fee >= 1 && u.budget.conf < SURE && !rest('ask:budget') && !heard.some((h) => h.t === 'cost' && Math.abs(h.x! - fee) < 2))
    return { t: 'cost', x: fee, lead: `It costs about ₹${fmtNum(fee)} lakh for the whole course.`, ask: 'Can I recommend more colleges around this cost?', choices: [{ a: 'yes', label: 'Yes, this is fine' }, { a: 'bit', label: 'A little lower' }, { a: 'low', label: 'Much lower' }] };
  if (!worry('far') && c.state && !homeStates(p).includes(c.state) && u.place.conf < SURE && !p.likes?.includes(`state:${c.state}`) && !rest('ask:place') && !heard.some((h) => h.t === 'more' && h.s === c.state))
    return { t: 'more', s: c.state, lead: `${shortName(c)} is in ${c.state}.`, ask: `Can I recommend more colleges in ${stateName(c.state)}?`, choices: [{ a: 'yes', label: 'Yes, please' }, { a: 'best', label: 'Only the very good ones' }, { a: 'home', label: 'I want to be closer to home' }] };
  return null;
}

/** The exams that open a set of colleges: the student's own first, then ones they have not picked, by how many more they open. */
export function examPath(p: Profile, list: College[]): { have: { exam: string; n: number }[]; add: { exam: string; n: number; names: string[] }[]; after: { n: number } | null } {
  const no = new Set(p.notTaking ?? []), mine = new Set(Object.keys(p.scores)), ours = new Set(streamExams(p)), have = new Map<string, number>(), add = new Map<string, College[]>();
  let later = 0;
  for (const c of list) {
    const ex = [...new Set([...examsOpening(c.id, [...ours]), ...((collegeExams as Record<string, string[]>)[c.id] ?? [])])].filter((e) => ours.has(e)), own = ex.filter((e) => mine.has(e));
    own.forEach((e) => have.set(e, (have.get(e) ?? 0) + 1));
    if (own.length || !ex.length) continue;
    if (ex.includes('JEE Advanced')) { later++; continue; }
    // A state's own exam (KCET) fills mostly that state's seats, so it is no way in for a student from another one.
    ex.filter((e) => !no.has(e) && openToMe(p, e) && formOpen(e, p)).forEach((e) => add.set(e, [...(add.get(e) ?? []), c]));
  }
  return { have: [...have].map(([exam, n]) => ({ exam, n })).sort((a, b) => b.n - a.n), add: [...add].map(([exam, cs]) => ({ exam, n: cs.length, names: cs.slice(0, 2).map(shortName) })).sort((a, b) => b.n - a.n).slice(0, 3), after: later && mine.has('JEE Main') ? { n: later } : null };
}
const openToMe = (p: Profile, exam: string) => { const s = examHomeState(exam); return !s || homeStates(p).includes(s); };
const streamExams = (p: Profile) => streamInfo(streamOf(p)).groups.flatMap(([, l]) => l).concat(streamInfo(streamOf(p)).main);
export const kindKeyOf = (kind: string) => (kind === 'Government' ? 'run:govt' : kind === 'Private' ? 'run:private' : kindName(kind) ? `kind:${kind}` : undefined);
