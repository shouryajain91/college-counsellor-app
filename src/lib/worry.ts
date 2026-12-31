// The part of counselling that comes after advice (Shourya, 31 Dec 2026: "check what is the apprehension and then try and
// resolve it and then try and nudge him to follow"). On a college the student is asked what worries them, gets a straight
// answer from its own figures, also when the worry is a fair one, and either goes on to the next step or sees a college
// that is better on exactly that. What worried them is kept with the profile, so the next college is judged by it first.
import { streamMarks } from './affinity';
import { betterFits } from './betterFits';
import { placementsMatter } from './clusters';
import { collegeById } from './data';
import { andList, examDifficulty } from './difficulty';
import { feeWords, fmtYears, isEstimate } from './fees';
import { nearFits } from './fit';
import { fmtNum, todayISO } from './format';
import { collegeFacts, officialSite } from './info';
import type { Understanding } from './know';
import { shortName } from './names';
import { nearbyStates } from './nearby';
import { nirfOf, nirfSortKey } from './nirf';
import { runByGovt } from './owner';
import { hasPrep } from './prep/bank';
import { homeStates, predictCollege, type Prediction } from './predict';
import { streamOf } from './streams';
import type { Trust } from './trust';
import type { College, Profile } from './types';

export type WorryKind = 'fees' | 'in' | 'far' | 'jobs' | 'trust' | 'family';
export interface Worried { kind: WorryKind; cid: number; /** 'ok': the answer settled it. 'still': it did not. 'asked': they only asked. */ a: string }
const LABEL: Record<WorryKind, string> = { fees: 'The fees', in: 'Will I get in?', far: 'Far from home', jobs: 'Jobs after it', trust: 'Is it a good college?', family: 'My family is unsure' };
/** For "I'll keep ... in mind". */
export const WORRY_WORD: Record<WorryKind, string> = { fees: 'fees', in: 'your chances', far: 'the distance from home', jobs: 'jobs after college', trust: 'how good a college is', family: 'what your family thinks' };
/** The worry at a college, for the middle of a line: "the fees at DTU". */
export const worryAt = (k: WorryKind, name: string, mine = false) => ({ fees: `the fees at ${name}`, in: `getting into ${name}`, far: `${name} being far from home`, jobs: `jobs after ${name}`, trust: `how good ${name} is`, family: `what ${mine ? 'my' : 'your'} family will say about ${name}` })[k];

/** Newest first. */
export const worriesOf = (p: Profile): Worried[] => (p.heard ?? []).filter((h) => h.t === 'worry' && h.s && h.s !== 'none' && h.x != null).map((h) => ({ kind: h.s as WorryKind, cid: h.x!, a: h.a })).reverse();
export const talkedAbout = (p: Profile, id: number) => (p.heard ?? []).some((h) => h.t === 'worry' && h.x === id && h.a !== 'asked');

const firm = (c: College) => (c.fee4yLakh != null && !isEstimate(c) ? c.fee4yLakh : null);
const lac = (n: number) => feeWords(Math.round(n * 10) / 10);
const chanceOk = (m: Prediction) => m.chance === 'Safe' || m.chance === 'Good';

/** What this student is likeliest to worry about here, up to four, then a way to say something else or nothing. */
export function worryChoices(p: Profile, c: College): { a: string; label: string }[] {
  const stream = streamOf(p), homes = homeStates(p), m = streamMarks(stream), pred = predictCollege(p, c.id), before = new Set(worriesOf(p).filter((w) => w.a !== 'ok').map((w) => w.kind)), v: [WorryKind, number][] = [];
  if (c.fee4yLakh != null && c.fee4yLakh >= 1) v.push(['fees', m.fee && c.fee4yLakh > 1.5 * m.fee ? 3 : 1.6]);
  if (!pred || !chanceOk(pred)) v.push(['in', 2]);
  if (homes.length && c.state && !homes.includes(c.state)) v.push(['far', nearbyStates(homes).includes(c.state) ? 1.5 : 2.2]);
  if (placementsMatter(stream) && c.salaryLpa != null) v.push(['jobs', m.pay && c.salaryLpa < 0.55 * m.pay ? 2.5 : 1.4]);
  if (nirfSortKey(c.id, stream) > 100) v.push(['trust', 1.8]);
  v.push(['family', 1]);
  return [...v.map(([k, n]) => ({ k, n: n + (before.has(k) ? 1 : 0) })).sort((a, b) => b.n - a.n).slice(0, 4).map(({ k }) => ({ a: k, label: LABEL[k] })), { a: 'other', label: 'Something else' }, { a: 'none', label: 'No, I like it' }];
}

export interface Eased { head: string; lines: string[]; /** The figures speak for the college on this. */ ok: boolean; /** The step that follows best, by the start of its id. */ next?: string[] }
export interface EaseWith { u: Understanding; trust?: Trust; schemes?: number; /** From the college guide: what to aim for, the easiest seat, how it picks. */ aim?: string; easy?: string; enter?: string }

/** A straight answer to the worry from what is known about the college. A fair worry is called fair. */
export function ease(k: WorryKind, p: Profile, c: College, x: EaseWith): Eased {
  const name = shortName(c), stream = streamOf(p), homes = homeStates(p), m = streamMarks(stream), facts = collegeFacts(c.id, stream), years = c.feeYears ?? 4, fee = c.fee4yLakh, pay = placementsMatter(stream) ? c.salaryLpa : null;
  const hostel = x.trust?.hostel.length ? Math.min(...x.trust.hostel.map((h) => h.total)) : facts?.hostel ?? null, hostelLine = hostel ? `Hostel is about ${lac(hostel / 1e5)} a year.` : '';
  if (k === 'fees') {
    const r = fee && pay ? fee / pay : null, cap = x.u.fees.cap ? x.u.fees.ok : undefined, over = cap != null && fee != null && fee > cap * 1.05, ok = !over && (r != null ? r <= 1.8 : fee != null && (fee < 6 || (!!m.fee && fee <= 2 * m.fee)));
    return { ok, head: ok ? 'I think these fees are fair' : 'You are right to think about the fees', next: ['income', 'aid:'], lines: [
      fee != null ? `The whole course costs about ${lac(fee)}${firm(c) == null ? ', by my estimate' : ''}, or ${lac(fee / years)} a year over ${fmtYears(years)} years.` : 'I do not have its fees yet.',
      r != null ? (r <= 1.8 ? `The middle graduate earns about ${lac(pay!)} a year, so the fees come back quickly.` : `The middle graduate earns about ${lac(pay!)} a year, so it takes about ${fmtNum(Math.max(2, Math.round(r)))} years of full pay to earn it back.`) : '',
      over ? `It is above the ₹${fmtNum(cap!)} lakh that suits you.` : '',
      x.schemes ? `${x.schemes === 1 ? 'One scholarship' : `${x.schemes} scholarships`} could bring it down.` : '',
    ].filter(Boolean) };
  }
  if (k === 'in') {
    const pred = predictCollege(p, c.id);
    if (pred) { const ok = chanceOk(pred); return { ok, head: ok ? 'Your chances look good here' : pred.chance === 'Reach' ? 'It is a stretch, but not out of reach' : 'It will be hard on last year\'s cutoffs', next: ['apply:', 'form:', 'save:'], lines: [
      `A typical seat went at ${fmtNum(pred.closing)} last year, and you have ${fmtNum(pred.mine)}.`, x.easy ?? '', ok ? '' : 'Keep it on your list, with two colleges beside it that you are surer of.'].filter(Boolean) }; }
    return { ok: true, head: 'It is too early to rule it out', next: ['score:', 'how:', 'add:'], lines: [x.aim || x.enter || 'It publishes no cutoff, so there is no reliable number to go by.', x.easy ?? '', 'Tell me roughly where you see yourself, and I can say how close you are.'].filter(Boolean) };
  }
  if (k === 'far') {
    const near = nearbyStates(homes).includes(c.state);
    return { ok: near, head: near ? 'It is closer than it sounds' : 'It is a long way from home, so plan for it', next: ['save:'], lines: [
      near ? `${name} is in ${c.state}, right next to ${homes[0]}.` : `${name} is in ${c.state}, so think of coming home in the long breaks, not at weekends.`, hostelLine,
      near ? '' : 'Before you decide, visit once with your family or talk to a student from your state there.'].filter(Boolean) };
  }
  if (k === 'jobs') {
    const good = !!pay && !!m.pay && pay >= m.pay, low = !!pay && !!m.pay && pay < 0.55 * m.pay, pct = c.placementPct != null && c.placementPct <= 100 ? Math.round(c.placementPct) : null;
    return { ok: !!pay && !low, head: !pay ? 'I do not have enough figures to say yet' : good ? 'Jobs are a strong point here' : low ? 'This is a fair concern' : 'Jobs here are about what I would expect', next: ['save:'], lines: [
      pay ? `The middle graduate earns about ${lac(pay)} a year${good ? ', more than at three out of four colleges I have figures for' : low ? ', which is on the lower side' : ''}.` : 'I do not have pay figures for it.', pct != null ? `About ${pct}% of the students who sat for placements got a job.` : '',
      good ? '' : 'Ask the college how many in your course tried last year, and how many got one.'].filter(Boolean) };
  }
  const badge = nirfOf(c.id, stream)?.badge, naac = x.trust?.naac, proof = [badge ? `it is ${badge} in the government's ranking` : '', runByGovt(c) ? 'the government runs it' : '', naac ? `NAAC, which checks colleges for the government, gave it ${naac.grade}` : ''].filter(Boolean), cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  if (k === 'trust') return proof.length
    ? { ok: true, head: 'There is good proof that it is', next: ['save:'], lines: [`${cap(andList(proof.slice(0, 3)))}.`, officialSite(c.id) ? 'Its official site is on this page, so you can check for yourself.' : ''].filter(Boolean) }
    : { ok: false, head: 'I could not confirm this yet', next: ['save:'], lines: ['I found no government ranking or grade for it.', 'Ask to see its approval letter, last year\'s placement list with names, and the fee for every year in writing.'] };
  return { ok: true, head: 'Here is what families usually ask', next: ['save:'], lines: [
    fee != null ? `Cost: about ${lac(fee)} for the whole course. ${hostelLine}`.trim() : hostelLine, proof.length ? `Trust: ${andList(proof.slice(0, 2))}.` : '', pay ? `Jobs: the middle graduate earns about ${lac(pay)} a year.` : '', `Place: ${homes.includes(c.state) ? `in ${c.state}, your own state` : c.state}.`].filter(Boolean) };
}

/** A college that is better on exactly what still worries them, or null. */
export function insteadFor(k: WorryKind, p: Profile, c: College, u: Understanding, matches: Prediction[]): { c: College; why: string } | null {
  if (k === 'family') return null;
  const homes = homeStates(p), near = nearbyStates(homes), stream = streamOf(p), fee = c.fee4yLakh, own = predictCollege(p, c.id);
  const fits = (x: College) => (k === 'fees' ? firm(x) != null && fee != null && firm(x)! <= fee * 0.85 : k === 'far' ? homes.includes(x.state) || near.includes(x.state) : k === 'jobs' ? x.salaryLpa != null && x.salaryLpa >= (c.salaryLpa ?? 0) * 1.1 : k === 'trust' ? nirfSortKey(x.id, stream) <= 100 || (runByGovt(x) && !runByGovt(c)) : own ? matches.some((m) => m.college.id === x.id && chanceOk(m)) : true);
  const all = [...betterFits(p, c, matches, { u, ...(k === 'fees' ? { cheaper: true } : {}) }), ...nearFits(p, c, u, 12, k === 'fees')].filter((x) => fits(x.c));
  // With no score "easier" has to be in the reason itself, or it would not answer the worry.
  const hit = k === 'in' && !own ? all.find((x) => /easier/.test(x.why)) : all[0];
  if (!hit) return null;
  return { c: hit.c, why: k === 'far' ? `It is in ${hit.c.state}, ${homes.includes(hit.c.state) ? 'your own state' : 'close to home'}.` : k === 'fees' ? `It costs about ${lac(firm(hit.c)!)}, against ${lac(fee!)} at ${shortName(c)}.` : hit.why };
}

/** On the next college: what they were worried about before, held against this one. */
export function minded(p: Profile, c: College): { kind: WorryKind; say: string } | null {
  const homes = homeStates(p), stream = streamOf(p);
  for (const w of worriesOf(p)) {
    if (w.cid === c.id) continue;
    const other = collegeById.get(w.cid), fee = firm(c), was = other && firm(other);
    if (w.kind === 'fees' && fee != null) { // In words, because the college page may show a newer fee than the lists.
      const r = was ? fee / was : 1, than = r <= 0.6 ? 'much less than' : r <= 0.9 ? 'less than' : r >= 1.6 ? 'much more than' : r >= 1.1 ? 'more than' : '', name = other && (shortName(other).length > 30 ? 'the last one' : shortName(other));
      return { kind: 'fees', say: `You had a concern about fees. This one costs about ${lac(fee)}${than && name ? `, ${than} ${name}` : ''}.` }; }
    if (w.kind === 'far' && c.state && homes.length) return { kind: 'far', say: `You prefer to be closer to home. This one is in ${homes.includes(c.state) ? 'your own state' : nearbyStates(homes).includes(c.state) ? `${c.state}, next to ${homes[0]}` : `${c.state}, so think about that first`}.` };
    if (w.kind === 'jobs' && placementsMatter(stream) && c.salaryLpa != null) return { kind: 'jobs', say: `You asked about jobs before. The middle graduate here earns about ${lac(c.salaryLpa)} a year.` };
    if (w.kind === 'trust' && nirfOf(c.id, stream)) return { kind: 'trust', say: `You wanted to be sure a college is good. This one is ${nirfOf(c.id, stream)!.badge}.` };
  }
  return null;
}

// ---- an exam they said "Not now" to ----------------------------------------------------------------------------------

/** Exams set on the class 11 and 12 chapters the boards use. */
const BOARD = new Set(['JEE Main', 'NEET UG', 'KCET', 'MHT CET', 'WBJEE', 'AP EAPCET', 'TG EAPCET', 'KEAM', 'GUJCET', 'CUET UG', 'COMEDK']);
export const examDoubts = (): { a: string; label: string }[] => [{ a: 'hard', label: 'It looks too hard' }, { a: 'time', label: 'No time beside boards' }, ...(hasPrep() ? [{ a: 'cost', label: 'I have no coaching' }] : []), { a: 'other', label: 'Something else' }, { a: 'skip', label: 'Just not now' }];
export function easeExam(k: string, exam: string, p: Profile, easier: string | null, examDay: string | null, today = todayISO()): Eased {
  const d = examDifficulty(exam, streamOf(p)), days = examDay && examDay > today ? Math.round((Date.parse(examDay) - Date.parse(today)) / 864e5) : null;
  if (k === 'hard') { const hard = d && d.score >= 17; return { ok: !hard, head: hard ? 'It is hard, and you do not have to rely on it' : 'It is within reach with steady practice', lines: [
    d ? `I would call it ${d.band.toLowerCase()}. What decides most is ${[...d.parts].sort((a, b) => b.value - a.value)[0].label.toLowerCase()}.` : 'It rewards steady practice more than anything else.', easier ? `${easier} is easier, and you can sit both.` : 'Taking it keeps that door open while you see how practice goes.'] }; }
  if (k === 'time') { const same = BOARD.has(exam); return { ok: same, head: same ? 'One plan can serve both' : 'You will need some separate time', lines: [same ? `${exam} is set on the same class 11 and 12 chapters as your boards.` : `${exam} asks for more than your board chapters, so start with a little every day.`, days ? `It is ${days} days away. Half an hour of its questions a day is a good start.` : ''].filter(Boolean) }; }
  return { ok: true, head: 'Coaching helps some, but you can start without it', lines: ['You can practise here for free, a few questions a day by chapter.', 'After two weeks you will know which chapters need help, and only those need a teacher.'] };
}
