// The part of counselling that comes after advice (Shourya, 31 Dec 2026: "check what is the apprehension and then try and
// resolve it and then try and nudge him to follow"). On a college the student is asked what worries them, gets a straight
// answer from its own figures, also when the worry is a fair one, and either goes on to the next step or sees a college
// that is better on exactly that. What worried them is kept with the profile, so the next college is judged by it first.
import { streamMarks } from './affinity';
import { betterFits } from './betterFits';
import { placementsMatter } from './clusters';
import { collegeBand } from './collegeVersus';
import { rowView } from './cutoffs';
import { collegeById, cutoffsByCollege } from './data';
import { easiestWay } from './easiestWay';
import { ownChances, passes, rungsOf } from './getIn';
import { andList, examDifficulty } from './difficulty';
import { feeWords, fmtYears, isEstimate } from './fees';
import { nearFits } from './fit';
import { fmtNum, todayISO } from './format';
import { collegeFacts, officialSite } from './info';
import type { Choice, Understanding } from './know';
import { examTimeline } from './notify';
import { mineWords, resultOut } from './scores';
import { shortName } from './names';
import { nearbyStates } from './nearby';
import { nirfOf, nirfSortKey } from './nirf';
import { runByGovt } from './owner';
import { hasPrep } from './prep/bank';
import { homeStates, predictCollege, type Prediction } from './predict';
import { routeInStream, streamOf } from './streams';
import type { Trust } from './trust';
import type { College, Profile } from './types';

export type WorryKind = 'fees' | 'in' | 'far' | 'jobs' | 'trust' | 'family' | 'branch' | 'prep' | 'bond';
export interface Worried { kind: WorryKind; cid: number; /** 'ok': the answer settled it. 'still': it did not. 'asked': they only asked. */ a: string }
/** For "I'll keep ... in mind". */
export const WORRY_WORD: Record<WorryKind, string> = { fees: 'fees', in: 'your chances', far: 'the distance from home', jobs: 'jobs after college', trust: 'how good a college is', family: 'what your family thinks', branch: 'the course you want', prep: 'how hard the exam is', bond: 'the service bond' };
/** The worry at a college, for the middle of a line: "the fees at DTU". */
export const worryAt = (k: WorryKind, name: string, mine = false) => ({ fees: `the fees at ${name}`, in: `getting into ${name}`, far: `${name} being far from home`, jobs: `jobs after ${name}`, trust: `how good ${name} is`, family: `what ${mine ? 'my' : 'your'} family will say about ${name}`, branch: `the course ${mine ? 'I' : 'you'} would get at ${name}`, prep: `the exam for ${name}`, bond: `the service bond at ${name}` })[k];

/** Newest first. */
export const worriesOf = (p: Profile): Worried[] => (p.heard ?? []).filter((h) => h.t === 'worry' && h.s && h.s !== 'none' && h.x != null).map((h) => ({ kind: h.s as WorryKind, cid: h.x!, a: h.a })).reverse();
export const talkedAbout = (p: Profile, id: number) => (p.heard ?? []).some((h) => h.t === 'worry' && h.x === id && h.a !== 'asked');

const firm = (c: College) => (c.fee4yLakh != null && !isEstimate(c) ? c.fee4yLakh : null);
const lac = (n: number) => feeWords(Math.round(n * 10) / 10);
const chanceOk = (m: Prediction) => m.chance === 'Safe' || m.chance === 'Good';

/** The exam that opens this college for them, when it is a hard one they have no result in yet. */
function hardExam(p: Profile, c: College): { exam: string; d: NonNullable<ReturnType<typeof examDifficulty>> } | null {
  const exam = easiestWay(p, c.id)?.best.exam, d = exam ? examDifficulty(exam, streamOf(p)) : null;
  return exam && d && d.score >= 17 && !resultOut(exam, p.scores[exam]) ? { exam, d } : null;
}
/** Last year's closings here for this student, course by course, hardest first. */
function rungsHere(p: Profile, c: College) {
  const pred = predictCollege(p, c.id), rows = (cutoffsByCollege.get(c.id) ?? []).filter((x) => !x.e), homes = homeStates(p);
  const row = pred ? rows.find((x) => x.r === pred.route && x.k === pred.category && x.q === pred.quota) : rows.filter((x) => routeInStream(x.r, streamOf(p)) && x.k === (p.category ?? 'OPEN') && (x.q === 'A' || (x.q === 'H') === homes.includes(c.state)))[0];
  return { pred, row, rungs: row ? rungsOf(row) : [] };
}
const courseWord1 = (p: Profile) => (streamOf(p) === 'Engineering' ? 'branch' : 'course');

/** What this student is likeliest to be concerned about at this college, the strongest first (Shourya, 31 Dec 2026: "For
 *  questions on colleges like IIT, the biggest point will be Will I get in? rather than fees concern.. so the options will
 *  have to be contextual to college alongwith user profile"). How hard it is to enter, what it costs against its pay and
 *  their budget, how far it is, how well proven it is, and what they told me all count, and nothing decides alone. */
export function concernsAt(p: Profile, c: College): { k: WorryKind; label: string; n: number }[] {
  const stream = streamOf(p), homes = homeStates(p), m = streamMarks(stream), likes = p.likes ?? [], heard = p.heard ?? [], said = (t: string) => [...heard].reverse().find((h) => h.t === t)?.a;
  const { pred, rungs, row } = rungsHere(p, c), band = collegeBand(p, c.id), rank = nirfSortKey(c.id, stream), top = rank <= 25, govt = runByGovt(c), fee = c.fee4yLakh, pay = placementsMatter(stream) ? c.salaryLpa : null, facts = collegeFacts(c.id, stream);
  const before = new Set(worriesOf(p).filter((w) => w.a !== 'ok').map((w) => w.kind)), v: { k: WorryKind; label: string; n: number }[] = [], add = (k: WorryKind, label: string, n: number) => { if (n >= 0.9) v.push({ k, label, n: n + (before.has(k) ? 1 : 0) }); };
  // Getting in
  add('in', 'Will I get in?', pred ? { Safe: 0, Good: 1, Reach: 3.4, Unlikely: 3.8 }[pred.chance] : band ? { Extreme: 4, 'Very hard': 3.3, Hard: 2.7, Moderate: 2.1, Easier: 1.5 }[band] : 2);
  const exam = pred && chanceOk(pred) ? null : hardExam(p, c);
  if (exam) add('prep', `Is ${exam.exam} too hard for me?`, (exam.d.score >= 20 ? 3 : 2.3) - (top ? 0 : 0.4));
  // The course, once the college itself is not the question, or where the best ones go far earlier than the rest
  const want = p.branches.find((b) => b !== 'Any'), own = row && pred ? ownChances(row, p, pred.mine)[0] : null, word = courseWord1(p);
  if (rungs.length >= 3) add('branch', want && own ? `Will I get ${want.length <= 26 ? want : `the ${word} I want`}?` : `Which ${word} can I get?`,
    pred ? (chanceOk(pred) || pred.chance === 'Reach' ? (own && (own.chance === 'Reach' || own.chance === 'Unlikely') ? 3.3 : own ? 0 : 2.1) : 1) : band === 'Extreme' || band === 'Very hard' ? 2.5 : 1.7);
  // Money: against the usual fee, what they said suits them, and what the pay gives back
  const cap = p.budgetLakh || { 5: 5, 10: 10, 20: 20 }[said('budget') ?? ''] || null, times = fee && m.fee ? fee / m.fee : 1, back = fee && pay ? fee / pay : null;
  if (fee != null && fee >= 1) add('fees', `The fees, ${lac(fee)}`, (fee < 5 ? Math.min(1, times) : times > 2.5 ? 3 : times > 1.5 ? 2.3 : times > 1 ? 1.5 : 0.7) * (back != null && back <= 1 ? 0.55 : back != null && back > 2.5 ? 1.2 : 1) + (cap && fee > cap * 1.05 ? 1.6 : 0) + (likes.includes('fee:low') ? 0.7 : 0));
  // Place
  const near = nearbyStates(homes).includes(c.state), scope = said('place');
  if (homes.length && c.state && !homes.includes(c.state) && !likes.includes(`state:${c.state}`)) add('far', near ? `Living in ${c.state}` : `Far from home, in ${c.state}`, (near ? 1.2 : 2) * (top ? 0.75 : 1) + (scope === 'home' ? 1.3 : scope === 'near' && !near ? 1.3 : scope === 'any' ? -1 : 0));
  // After it, and whether it is what it says
  if (placementsMatter(stream)) add('jobs', 'Jobs after it', (pay == null ? (rank > 100 && !govt ? 2.1 : 1.1) : m.pay && pay >= m.pay ? 0.5 : m.pay && pay < 0.55 * m.pay ? 2.6 : 1.5) + ((p.goals ?? []).includes('placements') || likes.includes('jobs:high') ? 0.6 : 0));
  if (rank > 100) add('trust', 'Is it a good college?', (rank > 200 ? 2.4 : 1.8) - (govt ? 0.9 : 0));
  if (facts?.bond && !/^(no|none|nil)\b/i.test(facts.bond)) add('bond', 'The service bond', 2.4);
  add('family', 'My family is unsure', 1.1 + (fee != null && cap && fee > cap ? 0.4 : 0) + (!govt && rank > 100 ? 0.3 : 0) - (top ? 0.1 : 0));
  return v.sort((a, b) => b.n - a.n);
}
/** Up to four of them, the first marked as where I would start, then a way to say something else or nothing. */
export function worryChoices(p: Profile, c: College): Choice[] {
  const list = concernsAt(p, c).slice(0, 4), lead = list[0] && (!list[1] || list[0].n - list[1].n >= 0.25);
  return [...list.map(({ k, label }, i) => ({ a: k, label, ...(i === 0 && lead ? { best: true, tag: 'I would start here' } : {}) })), { a: 'other', label: 'Something else' }, { a: 'none', label: 'No, I like it' }];
}

export interface Eased { head: string; lines: string[]; /** The figures speak for the college on this. */ ok: boolean; /** The step that follows best, by the start of its id. */ next?: string[] }
export interface EaseWith { u: Understanding; trust?: Trust; schemes?: number; /** From the college guide: what to aim for, the easiest seat, how it picks. */ aim?: string; easy?: string; enter?: string }

/** A straight answer to the worry from what is known about the college. A fair worry is called fair. */
export function ease(k: WorryKind, p: Profile, c: College, x: EaseWith): Eased {
  const name = shortName(c), stream = streamOf(p), homes = homeStates(p), m = streamMarks(stream), facts = collegeFacts(c.id, stream), years = c.feeYears ?? 4, fee = c.fee4yLakh, pay = placementsMatter(stream) ? c.salaryLpa : null;
  const hostel = x.trust?.hostel.length ? Math.min(...x.trust.hostel.map((h) => h.total)) : facts?.hostel ?? null, hostelLine = hostel ? `Hostel is about ${lac(hostel / 1e5)} a year.` : '';
  if (k === 'fees') {
    const r = fee && pay ? fee / pay : null, cap = x.u.fees.cap ? x.u.fees.ok : undefined, over = cap != null && fee != null && fee > cap * 1.05, ok = !over && (r != null ? r <= 1.8 : fee != null && (fee < 6 || (!!m.fee && fee <= 2 * m.fee)));
    return { ok, head: ok ? 'I think these fees are fair' : 'You are right to think about the fees', next: ['save:'], lines: [
      fee != null ? `The whole course costs about ${lac(fee)}${firm(c) == null ? ', by my estimate' : ''}, or ${lac(fee / years)} a year over ${fmtYears(years)} years.` : 'I do not have its fees yet.',
      r != null ? (r <= 1.8 ? `The middle graduate earns about ${lac(pay!)} a year, so the fees come back quickly.` : `The middle graduate earns about ${lac(pay!)} a year, so it takes about ${fmtNum(Math.max(2, Math.round(r)))} years of full pay to earn it back.`) : '',
      over ? `It is above the ₹${fmtNum(cap!)} lakh that suits you.` : '',
      x.schemes ? `${x.schemes === 1 ? 'One scholarship' : `${x.schemes} scholarships`} could bring it down.` : '',
    ].filter(Boolean) };
  }
  if (k === 'in') {
    const pred = predictCollege(p, c.id);
    if (pred) { const ok = chanceOk(pred); return { ok, head: ok ? 'Your chances look good here' : pred.chance === 'Reach' ? 'It is a stretch, but not out of reach' : 'It will be hard on last year\'s cutoffs', next: ['apply:', 'form:', 'save:'], lines: [
      `A typical seat went at ${fmtNum(pred.closing)} last year, and ${mineWords(pred.exam, p, pred.mine)}.`, x.easy ?? '', ok ? '' : 'Keep it on your list, with two colleges beside it that you are surer of.'].filter(Boolean) }; }
    return { ok: true, head: 'It is too early to rule it out', next: ['score:', 'how:', 'add:'], lines: [x.aim || x.enter || 'It publishes no cutoff, so there is no reliable number to go by.', x.easy ?? '', 'Tell me roughly where you see yourself, and I can say how close you are.'].filter(Boolean) };
  }
  if (k === 'branch') {
    const { pred, row, rungs } = rungsHere(p, c), word = courseWord1(p), many = word === 'branch' ? 'branches' : 'courses', unit = row ? rowView(row).unit : 'rank', at = (v: number) => `${unit === 'rank' ? 'rank ' : unit === 'pct' ? 'percentile ' : ''}${fmtNum(v)}`;
    if (!rungs.length) return { ok: true, head: `Its ${many} do not have separate cutoffs yet`, next: ['score:', 'how:', 'save:'], lines: [x.enter || `Ask the college how it gives out its ${many}, and by what order.`] };
    const hard = rungs[0], easy = rungs[rungs.length - 1], spread = rungs.length > 1 ? `${hard.name} went first last year, at ${at(hard.v)}. ${easy.name} went last, at ${at(easy.v)}.` : `${hard.name} closed at ${at(hard.v)} last year.`;
    if (!pred) return { ok: true, head: `It depends on how early you choose`, next: ['score:', 'add:'], lines: [spread, 'Tell me the range you expect, and I can say which ones fit it.'] };
    const inside = rungs.filter((y) => passes(pred.unit, pred.mine, y.v)), own = row ? ownChances(row, p, pred.mine)[0] : null, sure = own && (own.chance === 'Safe' || own.chance === 'Good');
    return { ok: own ? !!sure : inside.length > 0, next: ['apply:', 'form:', 'save:'],
      head: own ? (sure ? `Your chances for ${own.name} look good here` : `${own.name} is hard to get here`) : inside.length === rungs.length ? `All its ${many} are in your reach` : inside.length ? `${inside.length} of its ${rungs.length} ${many} are in your reach` : `None of its ${many} is in reach on last year's cutoffs`,
      lines: [own ? `${own.name} closed at ${at(own.v)}, and ${mineWords(pred.exam, p, pred.mine)}.` : spread, !sure && inside.length ? `The most wanted one inside your number is ${inside[0].name}, which closed at ${at(inside[0].v)}.` : '', sure ? '' : `If this ${word} matters more to you than the college, I can look for it elsewhere.`].filter(Boolean) };
  }
  if (k === 'prep') {
    const w = hardExam(p, c), exam = w?.exam ?? easiestWay(p, c.id)?.best.exam;
    if (!exam) return { ok: true, head: 'There is no big exam to fear here', next: ['how:', 'save:'], lines: [x.enter || 'See how it picks students first.'] };
    const day = examTimeline(exam).find((i) => i.kind === 'exam')?.date ?? null, e = easeExam('hard', exam, p, null, day), t = easeExam('time', exam, p, null, day);
    return { ok: e.ok, head: e.ok ? e.head : `${exam} is hard, but it can be prepared for`, next: ['prep:', 'score:', 'add:'], lines: [e.lines[0], exam === 'JEE Advanced' ? 'You sit it only after JEE Main, so practice for JEE Main comes first and counts for both.' : t.lines[0], day ? t.lines[t.lines.length - 1] : '', 'Keep one easier exam beside it, so not everything rests on this one.'].filter((l, i, a) => l && a.indexOf(l) === i) };
  }
  if (k === 'bond') return { ok: true, head: 'Know the bond before you choose', next: ['save:'], lines: [facts?.bond ? `${facts.bond.replace(/[. ]+$/, '')}.${facts.bondSource === 'official' ? '' : ' This is as listed online, so confirm it with the college.'}` : 'I do not have its bond rule yet.', 'Ask three things: how many years, what you pay if you leave early, and whether higher studies can come first.'] };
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
  if (k === 'family' || k === 'bond') return null;
  if (k === 'branch' || k === 'prep') k = 'in';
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
  if (k === 'time') { const same = BOARD.has(exam); return { ok: same, head: same ? 'One plan can serve both' : 'You will need some separate time', lines: [same ? `${exam} is set on the same class 11 and 12 chapters as your boards.` : `${exam} asks for more than your board chapters, so start with a little every day.`, days ? (days < 45 ? `It is ${days} days away, so give them to past papers and your weaker chapters, not to new ones.` : `It is ${days} days away. Half an hour of its questions a day is a good start.`) : ''].filter(Boolean) }; }
  return { ok: true, head: 'Coaching helps some, but you can start without it', lines: ['You can practise here for free, a few questions a day by chapter.', 'After two weeks you will know which chapters need help, and only those need a teacher.'] };
}
