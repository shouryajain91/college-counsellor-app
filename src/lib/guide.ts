// What the counsellor recommends next (Shourya, 30 Dec 2026: the app should lead, not wait to be searched). On a college,
// an exam or Home it lines up everything worth doing for this student now: a form to fill, an exam to add, a college to
// look at, a detail or preference to give, something to think about, a question answered on the spot or in the chat, or a
// step on the official site. The three that matter most show; each one done leads to an offer of alerts, then the next.
//
// Everything here is worked out on the phone from what the student told us and saved. What they open or tap is never
// recorded; only an answer, a "Not now" and a "No" to alerts are kept, on the phone (lib/signals.ts).
import type { AppState, AppStatus, College, Profile } from './types';
import type { Screen } from '../components/ui';
import type { DateEntry } from '../screens/HowToGetIn';
import type { ApplyWindow } from './live';
import { overBy } from './affinity';
import { betterFits, bestInBranch, rowOf, type Fit } from './betterFits';
import { placementsMatter } from './clusters';
import { rowView } from './cutoffs';
import { andList, compareWith, examVersus, gapWord, examDifficulty } from './difficulty';
import type { NamedExam } from './accepted';
import { doorsInto, easiestWay, share, type EasiestWay } from './easiestWay';
import { admissionGuide, modeShort } from './admission';
import { placesOf } from './collegeVersus';
import { readFit, toldCount } from './fit';
import { dressed, dressedHere } from './options';
import { insteadFor, minded, talkedAbout, worriesOf, worryAt, worryChoices } from './worry';
import { starterFor, type Start } from './starter';
import { mainAsks } from './aidAsk';
import { earlyClose, edgeGroups, edgeOf, edgeWords, type Edge } from './edge';
import { exampleColleges, examTileLine } from './examInfo';
import { collegeById, cutoffsByCollege, examByName, routeByName } from './data';
import { feeWords, isEstimate } from './fees';
import { fmtDate, fmtNum, sureTag, todayISO } from './format';
import { ownChances, passes, rungsOf } from './getIn';
import { collegeFacts, officialSite } from './info';
import { askRange, askAbout, nextQuestion, SURE, type Choice, type HereAsk, type Question, type Understanding } from './know';
import { shortName } from './names';
import { nirfSortKey } from './nirf';
import { otherBranchOnly } from './otherBranch';
import { examsForCollege, examTimeline } from './notify';
import { streamPool } from './pool';
import { applicationOf, appStatusInfo, pastForm, stageOf } from './progress';
import { hasPrep } from './prep/bank';
import { homeStates, predictCollege, type Prediction } from './predict';
import { awaitingScore, bestEnd, confirmDue, examInput, mineWords, hasNumber, rangeOf, rangesOf, resultOut } from './scores';
import type { Signals } from './signals';
import { examSource } from './sources';
import { branchName } from './similar';
import { examsOf, streamOf } from './streams';
import { naacOld, type Trust } from './trust';
import { notForThem } from './women';
import { examIdeas, formOpen, stateOfExam } from './worth';
import { seatState } from './sections';

export type RecKind = 'step' | 'outside' | 'college' | 'exam' | 'profile' | 'preference' | 'thought' | 'here' | 'question';
/** What a kind is called over the recommendation, in a word or two. */
export const KIND_WORD: Record<RecKind, string> = { step: 'Do this next', outside: 'On the official site', college: 'Worth a look', exam: 'An exam for you', profile: 'Tell me', preference: 'Tell me', thought: 'Something to think about', here: 'Do it here', question: 'You may be wondering' };
export type Act =
  | { t: 'open'; screen: Screen } | { t: 'link'; url: string } | { t: 'panel'; panel: 'fees' | 'cutoffs' | 'admissions' }
  | { t: 'addExam'; exam: string } | { t: 'save'; id: number } | { t: 'compare'; ids: number[] } | { t: 'score' }
  | { t: 'topic'; q: Question } | { t: 'hereAsk'; q: HereAsk } | { t: 'first' } | { t: 'status'; id: number }
  /** Answered on the spot from the app's own data, and kept in the chat. */ | { t: 'answer'; text: string }
  /** Asked in the chat, where the online counsellor answers. */ | { t: 'chat'; text: string }
  /** What worries them about a college, or keeps them from an exam (lib/worry). */ | { t: 'worry'; id: number } | { t: 'doubt'; exam: string }
  | { t: 'tell'; lines: string[] } /** Asked right there, in a sheet over the page (lib/askHere.ts). */ | { t: 'ask'; ids: string[] };
/** What alerts to offer once it is done. */
export interface Alert { kind: 'exams' | 'colleges'; key: string | number; name: string; what: string }
export interface Rec {
  id: string; kind: RecKind; title: string; why: string; cta: string; w: number; act: Act; alert?: Alert;
  /** Answered with one of these on the card itself. */ choices?: Choice[];
  /** Asked when they come back from a page outside the app. */ after?: { ask: string; exam?: string; college?: number };
}
export interface Verdict { head: string; line: string; /** What they were worried about before, held against this college. */ you?: string }
export type On = { college: number } | { exam: string } | { home: true };
export interface Ctx {
  s: AppState; u: Understanding; sig: Signals; matches: Prediction[]; today?: string; /** Colleges the lists would bring up, for Home. */ picks?: College[];
  /** Home: a card above already asks about an open form. */ formAsked?: boolean;
  /** College page only. */ accepted?: (string | NamedExam)[]; dates?: DateEntry[]; windows?: ApplyWindow[]; trust?: Trust; schemes?: number;
}
export interface Guidance { verdict: Verdict | null; way: EasiestWay | null; recs: Rec[]; /** Home: what I know about them so far. */ say?: string; /** Home: the college the advice starts from, for its button. */ first?: College; /** Home, before a score: where seats go later to this student than to most (lib/edge.ts). More than one can be looked through; `own` when the advice is about that and nothing else. */ edge?: { list: Edge[][]; own: boolean }; /** Home: the colleges the advice names, the first one first. A scholarship beside it is always about one of these. */ aidAt?: College[]; /** For answering a worry: what to aim for, the easiest seat, how it picks. */ tips?: { aim: string; easy: string; enter: string } }

const examAlert = (exam: string): Alert => ({ kind: 'exams', key: exam, name: exam, what: 'forms, admit card or result' });
const collegeAlert = (c: College): Alert => ({ kind: 'colleges', key: c.id, name: shortName(c), what: 'dates, rounds or news' });
const lac = (n: number) => feeWords(Math.round(n * 10) / 10);
const daysTo = (d: string, today: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
const left = (n: number) => (n <= 0 ? 'last day today' : `${n} day${n === 1 ? '' : 's'} left`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The student said which matters more: the branch or the college. */
export const firstOf = (p: Profile): string | null => [...(p.heard ?? [])].reverse().find((h) => h.t === 'first')?.a ?? null;
/** Where the exam's form stands today for this student. */
function formNow(exam: string, today: string): { close: string; sure: string } | null {
  const e = examByName.get(exam), w = e?.apply.find(([a, b]) => a <= today && b >= today);
  if (!w) return null;
  const conf = examTimeline(exam).find((i) => i.kind === 'apply_close' && i.date === w[1])?.conf ?? e!.conf;
  return { close: w[1], sure: sureTag(conf, ', ') };
}

// ---- one exam, wherever it comes up ----------------------------------------------------------------------------------

function examRecs(exam: string, ctx: Ctx, today: string, why?: string): Rec[] {
  const p = ctx.s.profile!, out: Rec[] = [], on = exam in p.scores, sc = p.scores[exam], form = formNow(exam, today), early = earlyClose(p, exam, today), url = examSource(examByName.get(exam), exam), st = stageOf(sc);
  if (!on) {
    if (!(p.notTaking ?? []).includes(exam) && formOpen(exam, p, today)) out.push({ id: `add:${exam}`, kind: 'exam', w: 84, title: `Add ${exam} to your plan`, cta: 'Add it', act: { t: 'addExam', exam }, alert: examAlert(exam),
      why: why ?? `${examTileLine(exam, streamOf(p)) ? `It can get you into ${examTileLine(exam, streamOf(p))}. ` : ''}${form ? `Forms are open till ${fmtDate(form.close)}${form.sure}.` : ''}`.trim() });
    return out;
  }
  if (form && !pastForm(sc)) {
    const n = daysTo(form.close, today);
    out.push({ id: `form:${exam}`, kind: 'outside', w: 100 - Math.min(18, Math.max(0, n) / 3), title: `Fill the ${exam} form`, why: `Open till ${fmtDate(form.close)}${form.sure}, ${left(n)}. ${early && early.close === form.close ? `Your first result comes after that, around ${fmtDate(early.result)}, so I would not wait for it.` : why ?? ''}`.trim(), cta: url ? 'Open the official site' : 'See its dates',
      act: url ? { t: 'link', url } : { t: 'open', screen: { name: 'exam', exam } }, alert: examAlert(exam), after: { ask: `Did you fill the ${exam} form?`, exam } });
  }
  // Before the form opens, it is worth knowing that it won't wait for their first result.
  if (early && !form && !pastForm(sc)) out.push({ id: `early:${exam}`, kind: 'step', w: 83, title: `The next ${exam} form closes before your first result`, why: `It closes on ${fmtDate(early.close)}${sureTag(early.closeConf, ', ')}, and the result comes on ${fmtDate(early.result)}${sureTag(early.resultConf, ', ')}. Fill it without waiting, and you keep your second try.`, cta: 'See its dates', act: { t: 'open', screen: { name: 'exam', exam } }, alert: examAlert(exam) });
  const e = examByName.get(exam);
  if (hasPrep() && e?.examDate && e.examDate > today && st !== 'appeared' && !resultOut(exam, sc) && ['Engineering', 'Medical', 'Sciences'].includes(streamOf(p))) {
    const n = daysTo(e.examDate, today);
    out.push({ id: `prep:${exam}`, kind: 'here', w: n < 60 ? 47 : 36, title: 'Do ten questions today', why: `${exam} is ${n} days away. Ten a day keeps every chapter fresh.`, cta: 'Start now', act: { t: 'open', screen: { name: 'prep', from: 'home' } }, alert: examAlert(exam) });
  }
  return out;
}
/** Their score: the real one once results are out, a broad guess before that. */
function scoreRec(exams: string[], ctx: Ctx, today: string, what: string): Rec | null {
  const p = ctx.s.profile!, wait = awaitingScore(p, today).find((e) => exams.includes(e));
  const guess = wait && rangeOf(wait, p.scores[wait].band)?.words;
  if (wait) return { id: `score:${wait}`, kind: 'profile', w: 97, title: `Add your ${wait} result`, why: `It is out, so the exact number counts now.${guess ? ` You expected ${guess}.` : ''} With it I can tell you ${what} for sure.`, cta: 'Add it', act: { t: 'score' }, alert: examAlert(wait) };
  // After the paper the range is asked once more; before it, once.
  const due = exams.find((e) => confirmDue(e, p.scores[e], today)), exam = due ?? (p.classLevel === '11' || exams.some((e) => hasNumber(p.scores[e])) ? undefined : exams.find((e) => e in p.scores && !resultOut(e, p.scores[e], today) && !!examInput(e)));
  if (!exam) return null;
  if (!rangesOf(exam).length) return { id: `score:${exam}`, kind: 'profile', w: 82, title: `Add the ${exam} score you expect`, why: `A rough idea is enough. I can then tell you ${what}.`, cta: 'Add it', act: { t: 'score' }, alert: examAlert(exam) };
  const q = dressed(askRange(exam, p), p);
  return { id: `${due ? 'sure' : 'score'}:${exam}`, kind: 'profile', w: due ? 97.5 : Object.values(p.scores).some(hasNumber) ? 67 : 82, title: q.ask, why: q.lead, cta: '', act: { t: 'topic', q }, choices: q.choices, alert: examAlert(exam) };
}
/** The preference whose answer would help most, as a recommendation. */
function preferenceRec(ctx: Ctx, today: string): Rec | null {
  // Without a number the lists rest on what they tell us, so the first answers matter most.
  const blind = !Object.values(ctx.s.profile!.scores).some(hasNumber), told = toldCount(ctx.u), w = !blind ? 56 : told === 0 ? 96.5 : told === 1 ? 76 : 63;
  let q = nextQuestion(ctx.s, ctx.u, ctx.matches, today, ctx.sig, true);
  // The rough score has a card of its own, so the next most useful one is asked here.
  if (q?.topic === 'score') q = nextQuestion(ctx.s, ctx.u, ctx.matches, today, { ...ctx.sig, rest: { ...ctx.sig.rest, 'ask:score': '2999-12-31' } }, true);
  if (!q) return null;
  q = dressed(q, ctx.s.profile!);
  return { id: `pref:${q.topic}`, kind: 'preference', w, title: q.ask, why: q.lead, cta: '', act: { t: 'topic', q }, choices: q.choices };
}

// ---- the college page ------------------------------------------------------------------------------------------------

export function collegeGuide(c: College, ctx: Ctx): Guidance {
  const g = readCollege(c, ctx), name = shortName(c);
  if (name.length <= 34) return g;
  // A long name in every line is hard to read, and the page already says whose it is.
  const said = (t: string) => t.split(name).join('this college').replace(/(^|[.?!:] )this college/g, (_, x: string) => `${x}This college`);
  return { ...g, verdict: g.verdict && { ...g.verdict, head: said(g.verdict.head), line: said(g.verdict.line) }, way: g.way && { ...g.way, head: said(g.way.head), why: said(g.way.why) }, recs: g.recs.map((r) => ({ ...r, title: said(r.title), why: said(r.why) })) };
}

function readCollege(c: College, ctx: Ctx): Guidance {
  const { s, u } = ctx, p = s.profile!, today = ctx.today ?? todayISO(), id = c.id, name = shortName(c), stream = streamOf(p), word = stream === 'Engineering' ? 'branch' : 'course';
  const pred = predictCollege(p, id), row = pred ? rowOf(pred) : undefined, app = applicationOf(p, id), first = firstOf(p);
  const branch = p.branches.find((b) => b !== 'Any'), facts = collegeFacts(id, stream), listed = s.shortlist.includes(id), firm = c.fee4yLakh != null && !isEstimate(c) ? c.fee4yLakh : null;
  const over = overBy(c, p), way = easiestWay(p, id, ctx.accepted, today), doors = doorsInto(p, id, ctx.accepted, today).map((d) => d.exam);
  const rungs = row ? rungsOf(row) : [], unit = pred?.unit ?? 'rank', mine = pred?.mine ?? 0, inside = rungs.filter((r) => passes(unit, mine, r.v));
  const own = row ? ownChances(row, p, mine) : [], got = row && branch ? bestInBranch(row, p, branch, mine) : null;
  // Before its courses have loaded, the summary number decides.
  // With a range, a seat its better end would have got is not out of reach yet.
  const end = pred ? bestEnd(pred.exam, p, unit) : null, hope = end != null && !inside.length && (rungs.length ? rungs.some((r) => passes(unit, end, r.v)) : passes(unit, end, pred!.anyClosing));
  const out = !hope && !!pred && (!rungs.length ? pred.chance === 'Unlikely' && pred.anyChance === 'Unlikely' : branch ? !got : !inside.length && pred.chance !== 'Safe' && pred.chance !== 'Good');
  // Out of reach on the exam they have a number in, but another one still opens it.
  const other = pred && way?.easier && way.best.exam !== pred.exam && way.best.chance == null ? way.best : null;
  const fits = betterFits(p, c, ctx.matches, { u, ...(over && !out ? { cheaper: true } : {}) }), read = pred ? null : readFit(p, c, u, ctx.trust), told = toldCount(u);
  // It publishes no cutoff: how it picks students comes from its own admission page where we have read it.
  const bare = !(cutoffsByCollege.get(id) ?? []).some((r) => !r.e), page = bare ? admissionGuide(id) : null;
  // A boy can still land here, from a link or an older list: say it plainly, and point to colleges that take him.
  if (notForThem(c, p)) return { verdict: { head: `${name} admits only women`, line: fits.length ? `So I'd put your time into ${andList(fits.slice(0, 2).map((x) => shortName(x.c)))} instead.` : 'So I leave it out of your lists.' }, way: null, tips: { aim: '', easy: '', enter: '' },
    recs: fits.slice(0, 2).map((x, i) => ({ id: `see:${x.c.id}`, kind: 'college', w: 90 - i, title: `Look at ${shortName(x.c)}`, why: x.why, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: x.c.id } }, alert: collegeAlert(x.c) })) };
  const recs: Rec[] = [], sent = !!app && app.status !== 'planning';

  // --- a seat, an application, or neither yet
  if (app && ['offer', 'joined'].includes(app.status)) {
    const others = (p.applications ?? []).filter((a) => a.c !== id && a.status !== 'rejected').length;
    recs.push({ id: `offer:${id}`, kind: 'thought', w: 95, title: 'Before you pay the admission fee', why: 'Three things to have in writing first.', cta: 'Tell me', alert: collegeAlert(c),
      act: { t: 'tell', lines: ['The last day to withdraw and how much comes back. Ask for the refund rule in writing.', 'The whole fee for every year, with hostel and deposits, not only the first instalment.', others ? 'Whether taking this seat gives up your place in a later round elsewhere.' : 'Whether you can still move to a better branch in a later round.'] } });
    recs.push({ id: `offer-chat:${id}`, kind: 'question', w: 80, title: `Should I take ${name} or wait for the next round?`, why: 'We can go through it together in the chat.', cta: 'Talk it over', act: { t: 'chat', text: `I have a seat at ${name}. Should I take it or wait for the next round?` } });
  } else if (sent) {
    recs.push({ id: `news:${id}`, kind: 'step', w: 92, title: `Any news from ${name}?`, why: `Your last word was: ${appStatusInfo(app.status).short.toLowerCase()}.`, cta: '', act: { t: 'status', id }, alert: collegeAlert(c),
      choices: [{ a: 'called', label: 'Called for test or interview' }, { a: 'offer', label: 'Got a seat' }, { a: 'waitlist', label: 'Waitlisted' }, { a: 'rejected', label: 'Not selected' }, { a: '', label: 'Nothing yet' }] });
  }

  // --- the way in: the easiest exam, its form, their score
  if (!sent && (!out || other)) {
    const lead = way?.best;
    if (lead && !lead.mine) { const x = examRecs(lead.exam, ctx, today, lead.exam === 'JEE Advanced' ? 'You sit it after JEE Main, if you are among the top 2.5 lakh there.' : 'Then I can watch its form and dates for you.')[0]; if (x) recs.push({ ...x, w: other && out ? 96 : doors.some((e) => e in p.scores) || (page && !page.tests.includes(lead.exam)) ? 78 : 96 }); }
    for (const e of doors.filter((x) => x in p.scores && !out).slice(0, 2)) recs.push(...examRecs(e, ctx, today, `${name} takes students through it.`));
    const own1 = (ctx.dates ?? []).find((d) => d.kind === 'apply' && !d.exam && d.cd?.status === 'now'), site = officialSite(id);
    if (own1 && site) recs.push({ id: `apply:${id}`, kind: 'outside', w: 90, title: `Apply to ${name}`, why: `Its own form is open till ${fmtDate(iso(own1.cd!.end))}${own1.cd!.tentative ? ", going by last cycle's dates" : ''}.`, cta: 'Open its site', act: { t: 'link', url: site.url }, alert: collegeAlert(c), after: { ask: `Did you apply to ${name}?`, college: id } });
  }
  const score = scoreRec(doors, ctx, today, `which ${word === 'branch' ? 'branches' : 'courses'} are in your reach here`);
  if (score) recs.push(score);

  // --- other colleges
  fits.slice(0, 2).forEach((x, i) => recs.push({ id: `see:${x.c.id}`, kind: 'college', w: (out || over || (read?.off.length && told) ? 88 : read && told ? 71 : 50) - i * 14, title: out || over || read?.off.length ? `Look at ${shortName(x.c)}` : `Keep ${shortName(x.c)} beside it`, why: x.why, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: x.c.id } }, alert: collegeAlert(x.c) }));
  const rival = s.shortlist.find((x) => x !== id && !(s.compare ?? []).includes(x));
  if (listed && rival != null) recs.push({ id: `compare:${id}`, kind: 'here', w: 54, title: `Put ${name} beside another on your list`, why: 'Fees, chances and pay in one view make it easier to choose.', cta: 'Compare', act: { t: 'compare', ids: [id, rival] } });
  if (!listed && !out) recs.push({ id: `save:${id}`, kind: 'here', w: pred && (pred.chance === 'Safe' || pred.chance === 'Good') ? 72 : 60, title: `Keep ${name} on your list`, why: pred ? 'It is worth holding on to while you compare.' : 'I can then watch its dates and weigh it against the others.', cta: 'Save it', act: { t: 'save', id }, alert: collegeAlert(c) });

  // --- what we'd like to know
  const plain = askAbout(c, s, u, today, { ...ctx.sig, rest: { ...ctx.sig.rest, 'ask:here': '' } }), ask = plain && dressedHere(plain, c, p, u);
  if (ask) recs.push({ id: `here:${ask.t}`, kind: 'preference', w: ask.t === 'over' ? 86 : 66, title: ask.ask, why: ask.lead, cta: '', act: { t: 'hereAsk', q: ask }, choices: ask.choices });
  if (!ask || read) { const q = preferenceRec(ctx, today); if (q && (!ask || q.w > 66)) recs.push(q); }
  if (pred && branch && !got && inside.length && !first) recs.push({ id: 'first', kind: 'thought', w: 74, title: `What matters more to you: ${branchName(stream, branch)}, or ${name}?`, why: `You can get ${name} with another ${word}, or ${branchName(stream, branch)} at another college.`, cta: '', act: { t: 'first' },
    choices: [{ a: 'branch', label: `The ${word}` }, { a: 'college', label: 'The college' }, { a: 'unsure', label: 'Not sure yet' }] });
  const homeSeats = (cutoffsByCollege.get(id) ?? []).some((r) => r.q === 'H') && homeStates(p).includes(seatState(c));
  if (homeSeats && !p.domicile && !sent) recs.push({ id: 'domicile', kind: 'profile', w: 58, title: `Check that you count as a ${seatState(c)} student`, why: `${name} keeps seats for them, and they usually close later than the others.`, cta: 'Check in a minute', act: { t: 'open', screen: { name: 'domicile' } } });
  if (read && (page || (!way && admissionGuide(id)))) recs.push({ id: `how:${id}`, kind: 'here', w: 64, title: `See how ${name} picks students`, why: `${modeShort(admissionGuide(id)!)}.`, cta: 'Show me', act: { t: 'panel', panel: 'cutoffs' }, alert: collegeAlert(c) });
  if (homeSeats && p.domicile) recs.push({ id: `papers:${seatState(c)}`, kind: 'step', w: 44, title: `Get your ${seatState(c)} certificate ready`, why: 'State seats are given only with the papers, and offices get busy near counselling.', cta: 'See what to keep ready', act: { t: 'panel', panel: 'admissions' }, alert: collegeAlert(c) });
  // Scholarships have a card of their own right under the advice (components/AidCard.tsx), so they aren't suggested again here.

  // --- something to think about
  if (firm && c.salaryLpa && placementsMatter(stream)) { const r = firm / c.salaryLpa; recs.push({ id: `worth:${id}`, kind: 'thought', w: 41, title: r <= 1.2 ? 'The fees come back quickly here' : r <= 3 ? 'Weigh the fees against the pay' : 'The fees are high for the pay here', why: `The course costs ${lac(firm)}, and the middle graduate earns about ${lac(c.salaryLpa)} a year.`, cta: 'What does that mean for me?', act: { t: 'answer', text: 'How are the placements?' } }); }
  if (facts?.hostel && c.state === p.homeState) recs.push({ id: `stay:${id}`, kind: 'thought', w: 35, title: 'Could you live at home?', why: `Hostel${facts.mess ? ' and food' : ''} add about ${lac((facts.hostel + (facts.mess ?? 0)) / 1e5)} a year here.`, cta: 'Show the costs', act: { t: 'panel', panel: 'fees' } });
  if (ctx.trust?.naac && naacOld(ctx.trust.naac, new Date(`${today}T12:00:00`))) recs.push({ id: `check:${id}`, kind: 'thought', w: 43, title: 'One thing I would check', why: `Its NAAC grade is over five years old, so ask if it was renewed.`, cta: 'What else should I ask?', act: { t: 'tell', lines: ['Is the NAAC grade renewed, and till when?', `How many students of my ${word} got a job last year, out of how many who tried?`, 'What does the whole course cost, with hostel, deposits and yearly increases?'] } });

  // --- a question they may have, answered here or in the chat
  if (placementsMatter(stream) && c.salaryLpa) recs.push({ id: `q:jobs:${id}`, kind: 'question', w: 48, title: `How are the placements at ${name}?`, why: '', cta: 'Tell me', act: { t: 'answer', text: 'How are the placements?' }, alert: collegeAlert(c) });
  if (firm) recs.push({ id: `q:fees:${id}`, kind: 'question', w: 39, title: `What will ${name} cost in all?`, why: '', cta: 'Tell me', act: { t: 'answer', text: 'What are the fees and hostel costs?' }, alert: collegeAlert(c) });
  recs.push({ id: `q:in:${id}`, kind: 'question', w: 34, title: `How do I get into ${name}, step by step?`, why: '', cta: 'Tell me', act: { t: 'answer', text: 'How do I get in?' }, alert: collegeAlert(c) });
  if (fits[0]) recs.push({ id: `q:or:${id}`, kind: 'question', w: 46, title: `${name} or ${shortName(fits[0].c)}: which suits me better?`, why: 'We can talk it through in the chat.', cta: 'Ask in the chat', act: { t: 'chat', text: `${name} or ${shortName(fits[0].c)}: which suits me better${branch ? ` for ${branchName(stream, branch)}` : ''}?` } });

  // --- after the advice: what holds them back, before asking them to do anything about it
  if (!sent && !talkedAbout(p, id)) recs.push({ id: `talk:${id}`, kind: 'question', w: 96.2, title: `Do you have a concern about ${name}?`, why: 'Tell me which one, and I will check the facts for you.', cta: '', act: { t: 'worry', id }, choices: worryChoices(p, c) });

  const verdict = verdictOf(), mind = sent ? null : minded(p, c), same = { fees: 'fees', far: 'place', jobs: 'placements' }[mind?.kind as string];
  if (verdict && mind && !(same && read?.off.some((o) => o.word === same))) verdict.you = mind.say;
  return { verdict, way: sent ? null : way, recs, tips: { aim: pred ? '' : aimLine(), easy: easyEnd(), enter: howIn() } };

  function verdictOf(): Verdict | null {
    if (app && ['offer', 'joined'].includes(app.status)) return { head: `You have a seat at ${name}. Let's decide it well`, line: app.status === 'joined' ? 'You have paid here, so I will help with what comes next.' : 'Before you pay, check the refund rule and what else is still coming.' };
    if (sent) return { head: `You have applied to ${name}`, line: 'I will watch what comes next here. Tell me when you hear from them.' };
    if (out && other && pred) return { head: way!.head, line: `On ${pred.exam} it is out of reach: ${rungs.length ? `its easiest ${word}, ${rungs[rungs.length - 1].name}, closed at ${fmtNum(rungs[rungs.length - 1].v)}` : `its last seat went at ${fmtNum(pred.anyClosing)}`}, and ${mineWords(pred.exam, p, mine)}. ${other.late ? `Seats left after its rounds are given on ${other.exam}.` : `${other.exam} gives you a fresh chance here.`}` };
    const cost = over ? ` It costs about ₹${fmtNum(over)} lakh more than what suits you.` : '';
    if (pred && row && rungs.length) {
      const you = mineWords(pred.exam, p, mine), b = branch ? branchName(stream, branch) : '', plain = own[0], alt = fits.find((x) => x.course);
      const keep = inside[0]; // the most wanted one they can get
      if (branch && got) return { head: over ? `${name} is in your reach, but above your fee range` : `${name} fits you for ${b}`, line: `${got.name} closed at ${fmtNum(got.v)} last year, and ${you}.${cost}` };
      if (branch && keep && first === 'college') return { head: `Keep ${name}, through ${keep.name}`, line: `You said the college matters more. ${keep.name} closed at ${fmtNum(keep.v)}, and ${you}.${cost}` };
      if (branch && plain && keep) return { head: alt ? `For ${b}, look at ${shortName(alt.c)} first` : `${b} is out of reach here, other ${word === 'branch' ? 'branches' : 'courses'} are not`, line: `${plain.name} closed at ${fmtNum(plain.v)} here, and ${you}. Keep ${name} if ${keep.name} is fine with you.${cost}` };
      if (hope) return { head: `${name} is possible at the top of your range`, line: `Its easiest ${word}, ${rungs[rungs.length - 1].name}, closed at ${fmtNum(rungs[rungs.length - 1].v)}, and ${you}.${cost}` };
      if (!inside.length) return { head: `${name} is out of reach on last year's cutoffs`, line: `Its easiest ${word}, ${rungs[rungs.length - 1].name}, closed at ${fmtNum(rungs[rungs.length - 1].v)}, and ${you}.${fits.length ? ` I'd put my energy into ${andList(fits.slice(0, 2).map((x) => shortName(x.c)))}.` : ''}` };
      return { head: `${name} is in your reach`, line: `${rangeOf(pred.exam, p.scores[pred.exam]?.band) ? 'The middle of your range' : 'Your number'} is inside last year's cutoff for ${inside.length === rungs.length ? `all ${rungs.length}` : `${inside.length} of its ${rungs.length}`} ${word === 'branch' ? 'branches' : 'courses'}.${cost}` };
    }
    if (pred && hope && pred.anyChance === 'Unlikely') return { head: `${name} is possible at the top of your range`, line: `Its last seat went at ${fmtNum(pred.anyClosing)}, and ${mineWords(pred.exam, p, mine)}.${cost}` };
    if (pred) return pred.chance === 'Unlikely' && pred.anyChance === 'Unlikely'
      ? { head: `${name} is out of reach on last year's cutoffs`, line: `Its last seat went at ${fmtNum(pred.anyClosing)}, and ${mineWords(pred.exam, p, mine)}.${fits.length ? ` I'd put my energy into ${andList(fits.slice(0, 2).map((x) => shortName(x.c)))}.` : ''}` }
      : { head: pred.chance === 'Safe' || pred.chance === 'Good' ? `${name} is in your reach` : `${name} is a stretch, but keep it in mind`, line: `A typical seat went at ${fmtNum(pred.closing)} last year, and ${mineWords(pred.exam, p, mine)}.${cost}` };
    // No number to go by, or none published: what they told us decides, then the college's own strong points.
    const { good, off, facts } = read!, cap = (t: string) => t[0].toUpperCase() + t.slice(1), aim = aimLine(), enter = way && !page ? [way.others.length || !way.best.mine ? `${way.head}.` : '', way.why, aim || easyEnd()].filter(Boolean).join(' ') : howIn();
    if (off.length) return { head: good.length ? `${name} suits you, except on ${off[0].word}` : `${name} may not suit you`, line: [`${cap(off[0].say)}${good.length ? `, but ${andList(good.slice(0, 2))}` : ''}.`, enter].filter(Boolean).join(' ') };
    if (good.length) return { head: good.length > 1 ? `${name} looks right for you` : `${name} fits what you told me`, line: [`${cap(andList(good.slice(0, 3)))}.`, enter].filter(Boolean).join(' ') };
    if (way && !(bare && facts.length)) return { head: way.head, line: [aim || (way.sure ? '' : easyEnd()), way.why, aim ? '' : facts[0] ? `${cap(facts[0].say)}.` : ''].filter(Boolean).join(' ') || (way.best.mine ? 'Tell me what matters to you, and I can say if it suits you.' : 'It is not in your plan yet.') };
    if (facts.length) return { head: facts[0].head, line: [`${cap(facts[0].say)}${facts[1] ? `, and ${facts[1].say}` : ''}.`, enter].filter(Boolean).join(' ') };
    return { head: `Tell me a little, and I can judge ${name} for you`, line: enter || 'It publishes no cutoff and few figures, so what you want matters most here.' };
  }
  /** What to aim for, for their branch or a typical seat, as a share of everyone who sits the exam. */
  function aimLine(): string {
    const x = way && placesOf(p, id).find((q) => q.exam === way.best.exam);
    return x && x.exam !== 'MET' && x.share <= 0.5 ? `${x.label ? `For ${x.label} here` : 'For a typical seat here'}, aim for about the top ${share(x.share)}% in ${x.exam}.` : '';
  }
  function howIn(): string {
    const g = admissionGuide(id);
    return g ? `${modeShort(g)}.` : (cutoffsByCollege.get(id) ?? []).some((r) => !r.e) ? 'The cutoffs I have are for seats kept for other students.' : '';
  }
  /** With no score yet: the easiest and the hardest door inside the college itself. */
  function easyEnd(): string {
    const r = (cutoffsByCollege.get(id) ?? []).filter((x) => !x.e && x.k === (p.category ?? 'OPEN') && (x.q === 'A' || (x.q === 'H') === homeStates(p).includes(seatState(c)))).sort((a, b) => Number(b.q !== 'O') - Number(a.q !== 'O'))[0];
    if (!r) return '';
    const v = rowView(r), n = { rank: 'rank ', pct: 'percentile ', mark: '', score390: '', score250: '', score400: '' }[routeByName.get(r.r)?.unit ?? 'rank'];
    return v.an && v.sn && v.an !== v.sn && v.s != null ? `Its easiest ${word} is ${v.an}, which closed at ${n}${fmtNum(v.a)}. ${v.sn} closed at ${n}${fmtNum(v.s)}.` : '';
  }
}

// ---- the exam page ---------------------------------------------------------------------------------------------------

export function examGuide(exam: string, ctx: Ctx): Guidance {
  const p = ctx.s.profile!, today = ctx.today ?? todayISO(), stream = streamOf(p), ours = examsOf(stream).includes(exam), no = (p.notTaking ?? []).includes(exam);
  if (!ours || no) return { verdict: null, way: null, recs: [] };
  const homes = homeStates(p), state = stateOfExam(exam), on = exam in p.scores, others = !!state && !homes.includes(state) && !on;
  const recs = others ? [] : examRecs(exam, ctx, today);
  const mineEx = Object.keys(p.scores).filter((e) => e !== exam), v = compareWith(exam, stream, mineEx, [], 1).map((e) => ({ e, v: examVersus(exam, e, stream)! }))[0];
  const score = scoreRec([exam], ctx, today, 'which colleges it opens for you');
  if (score) recs.push(score);
  const reach = ctx.matches.filter((m) => m.exam === exam && (m.chance === 'Safe' || m.chance === 'Good')).sort((a, b) => nirfSortKey(a.college.id, stream) - nirfSortKey(b.college.id, stream)).map((m) => m.college);
  const show = others ? [] : (reach.length ? reach : exampleColleges(exam, stream)).filter((c) => !ctx.s.shortlist.includes(c.id)).slice(0, 2);
  show.forEach((c, i) => recs.push({ id: `see:${c.id}`, kind: 'college', w: 62 - i * 14, title: `Look at ${shortName(c)}`, why: reach.length ? `Your ${exam} number is inside its last cutoffs.` : `One of the best known colleges that take ${exam}.`, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: c.id } }, alert: collegeAlert(c) }));
  const q = preferenceRec(ctx, today); if (q) recs.push({ ...q, w: q.w > 63 ? Math.min(84, q.w - 6) : 45 });
  if (state && homes.includes(state) && !p.domicile) recs.push({ id: 'domicile', kind: 'profile', w: 57, title: `Check that you count as a ${state} student`, why: `Most ${exam} seats are kept for them.`, cta: 'Check in a minute', act: { t: 'open', screen: { name: 'domicile' } } });
  // An easier exam on top of this one, from the ones that make sense for them.
  const idea = examIdeas(p).map((x) => x.exam).filter((e) => e !== exam).map((e) => ({ e, a: examDifficulty(e, stream), b: examDifficulty(exam, stream) })).find((x) => x.a && x.b && x.a.stream === x.b.stream && gapWord(x.a.score - x.b.score)?.includes('easier'));
  if (idea) { const w = examVersus(idea.e, exam, stream)!; recs.push(...examRecs(idea.e, ctx, today, `${w.head}. ${w.why}`).map((x) => ({ ...x, w: 52 }))); }
  if (examDifficulty(exam, stream)) recs.push({ id: `q:hard:${exam}`, kind: 'question', w: 49, title: `How hard is ${exam} for someone like me?`, why: '', cta: 'Tell me', act: { t: 'answer', text: 'How hard is it?' }, alert: examAlert(exam) });
  recs.push({ id: `q:dates:${exam}`, kind: 'question', w: 33, title: `What are the next ${exam} dates?`, why: '', cta: 'Tell me', act: { t: 'answer', text: 'Important dates' }, alert: examAlert(exam) });
  if (!others && !resultOut(exam, p.scores[exam]) && !(p.scores[exam] && stageOf(p.scores[exam]) === 'result')) recs.push({ id: `q:plan:${exam}`, kind: 'question', w: 40, title: `How should I plan for ${exam} from today?`, why: 'We can make a plan together in the chat.', cta: 'Ask in the chat', act: { t: 'chat', text: `How should I plan for ${exam} from today?` }, alert: examAlert(exam) });
  const opens = examTileLine(exam, stream), form = formNow(exam, today);
  const head = others ? `${exam} is mostly for ${state} students` : p.scores[exam] && stageOf(p.scores[exam]) === 'result' ? `Your ${exam} result is in` : !on ? (state && homes.includes(state) ? `${exam} is ${state}'s own exam, so I would take it` : `${exam} is worth a thought for you`) : pastForm(p.scores[exam]) ? `You are set for ${exam}` : form ? `${exam}: the form comes first` : `${exam} is on your plan`;
  const line = others ? 'Most of its seats are kept for them, so I would put your time into an exam that is open to you.' : [opens && !/take/.test(opens) ? `It can get you into ${opens}.` : '', v ? `${v.v.head}.` : ''].filter(Boolean).join(' ');
  return { verdict: { head, line: line || 'Here is what I would do next.' }, way: null, recs };
}

// ---- Home ------------------------------------------------------------------------------------------------------------

export function homeGuide(ctx: Ctx): Guidance {
  const { s, u } = ctx, p = s.profile!, today = ctx.today ?? todayISO(), stream = streamOf(p), mine = Object.keys(p.scores), recs: Rec[] = [];
  mine.forEach((e) => recs.push(...examRecs(e, ctx, today).filter((r) => !ctx.formAsked || !r.id.startsWith('form:'))));
  examIdeas(p).slice(0, 2).forEach((x, i) => recs.push(...examRecs(x.exam, ctx, today, !x.c ? undefined : stateOfExam(x.exam) && x.c.state !== stateOfExam(x.exam) ? `It is ${stateOfExam(x.exam)}'s own exam.` : `It opens ${shortName(x.c)}${stateOfExam(x.exam) ? `, and is ${stateOfExam(x.exam)}'s own exam` : ''}.`).map((r) => ({ ...r, w: 70 - i * 8 }))));
  // While a card above asks whether they wrote it, how it went can wait.
  const score = scoreRec(mine, ctx, today, 'which colleges are in your reach'); if (score && !(ctx.formAsked && score.id.startsWith('sure:'))) recs.push(score);
  const pref = preferenceRec(ctx, today); if (pref) recs.push({ ...pref, w: Math.max(68, pref.w) });
  const seen = new Set([...s.shortlist, ...s.follows.colleges]);
  // With a score, the best their own branch reaches; before that, what the lists would bring up, but not one that only repeats an exam above.
  const best = betterFits(p, null, ctx.matches), named = new Set(examIdeas(p).slice(0, 2).map((x) => x.c?.id));
  const look = best.length ? best : (ctx.picks?.length ? ctx.picks.filter((c) => !named.has(c.id)).map((c) => ({ c, why: suitLine(p, c, u) })) : starterFor(p).filter((x) => !named.has(x.c.id)).map((x) => ({ c: x.c, why: `${x.why}.` })));
  // With nothing told yet, the college where they have an edge leads; one they saved or that fits shows its edge, if it has one.
  let start = best.length ? null : startAt(ctx);
  const own = start?.how === 'new' ? edgeGroups(p) : [], at0 = start && start.how !== 'new' ? edgeOf(start.c, p) : null;
  if (own.length) { const w = edgeWords(own[0], p, own.length > 1); start = { c: own[0][0].c, why: w.line, how: 'edge', head: w.head, names: own[0].map((e) => e.c) }; }
  const lead = homeVerdict(ctx, today, best.length ? best.map((x) => x.c) : [], start), shown = !!start && lead.first === start.c;
  look.filter((x) => !seen.has(x.c.id) && x.c.id !== lead.first?.id && !(shown && own[0]?.some((e) => e.c.id === x.c.id))).slice(0, 2).forEach(({ c, why }, i) => { recs.push({ id: `see:${c.id}`, kind: 'college', w: (best.length ? 80 : toldCount(u) ? 77 : 64) - i * 12, title: `Look at ${shortName(c)}`, why, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: c.id } }, alert: collegeAlert(c) }); });
  if (s.shortlist.length >= 2) recs.push({ id: 'compare:list', kind: 'here', w: 51, title: 'Put two colleges on your list side by side', why: 'Fees, chances and pay in one view make it easier to choose.', cta: 'Compare', act: { t: 'compare', ids: s.shortlist.slice(-2) } });
  if (!p.domicile && stream === 'Engineering') recs.push({ id: 'domicile', kind: 'profile', w: 46, title: 'Which states count you as their student?', why: 'State seats usually close later, so this can open more colleges.', cta: 'Check in a minute', act: { t: 'open', screen: { name: 'domicile' } } });
  if (p.incomeInr == null) recs.push({ id: 'income', kind: 'profile', w: 42, title: 'See which scholarships fit you', why: 'Your family income and class 12 marks decide most of them.', cta: 'Add them', act: { t: 'ask', ids: mainAsks(p) } });
  if (u.goal.conf < SURE && !['Medical', 'Law'].includes(streamOf(p))) recs.push({ id: 'q:unsure', kind: 'question', w: 38, title: 'I am not sure what to study. Where do I start?', why: 'We can work it out together in the chat.', cta: 'Ask in the chat', act: { t: 'chat', text: 'I am not sure what to study. Where do I start?' } });
  recs.push({ id: 'q:exams', kind: 'question', w: 37, title: 'Which exams should I take?', why: '', cta: 'Tell me', act: { t: 'answer', text: 'Which exams should I take?' } });
  // What still worries them somewhere is taken up again here, with a college that is better on just that.
  const open = worriesOf(p).find((w) => w.a === 'still'), at = open && collegeById.get(open.cid), alt = at && insteadFor(open.kind, p, at, u, ctx.matches);
  if (open && at && alt && !seen.has(alt.c.id)) recs.push({ id: `again:${at.id}`, kind: 'college', w: 86, title: `Look at ${shortName(alt.c)}`, why: `You had a concern about ${worryAt(open.kind, shortName(at))}. ${open.kind === 'fees' ? alt.why.replace(/, against .*/, '.') : alt.why}`, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: alt.c.id } }, alert: collegeAlert(alt.c) });
  return { verdict: lead.v, first: lead.first, way: null, recs, say: lead.due && !toldCount(u) ? undefined : knownSoFar(p, u, shown && own.length > 0), aidAt: lead.names ?? [], ...(shown && own.length ? { edge: { list: own, own: true } } : shown && at0 ? { edge: { list: [[at0]], own: false } } : {}) };
}
/** Home opens with advice, as a college does (Shourya, 31 Dec 2026: Home "with this approach"): where they stand, and what I
 *  would look at first. `best` are the colleges their own number reaches, `start` where to begin without one. */
function homeVerdict(ctx: Ctx, today: string, best: College[], start: Begin | null): { v: Verdict; first?: College; /** The only thing to say is that a result is out. */ due?: boolean; /** The colleges it names. */ names?: College[] } {
  const p = ctx.s.profile!, offer = (p.applications ?? []).find((a) => a.status === 'offer'), at = offer && collegeById.get(offer.c);
  const own = ctx.matches.filter((m) => !otherBranchOnly(p, m)), strong = own.filter((m) => m.chance === 'Safe').length, good = own.filter((m) => m.chance === 'Good').length;
  const n = (x: number, tail: string, one: string) => `${x === 1 ? 'One college' : `${fmtNum(x)} colleges`} ${x === 1 ? one : tail}`;
  if (at) return { names: [at], v: { head: `You have a seat at ${shortName(at)}`, line: strong + good > 1 ? `Before you accept it, compare it with the ${fmtNum(strong + good)} colleges your score can get you.` : 'Before you accept it, check the full cost and the last date to pay.' } };
  if (ctx.matches.length) {
    const names = best.slice(0, 2).map(shortName), rough = Object.values(p.scores).some((x) => x.band);
    return { names: best.slice(0, 2), v: { head: strong ? n(strong, 'are a strong chance for you', 'is a strong chance for you') : good ? n(good, 'are a good chance for you', 'is a good chance for you') : own.length ? n(own.length, 'are possible for you', 'is possible for you') : n(ctx.matches.length, 'are open to you in other branches', 'is open to you in another branch'),
      line: `${names.length ? `I would look at ${andList(names)} first.` : 'Add another exam, and I can look for more.'}${rough ? ' This goes by the range you expect, so it will change with your result.' : ''}` } };
  }
  const due = awaitingScore(p, today).find((e) => !hasNumber(p.scores[e]));
  if (due) return { due: true, v: { head: `Your ${due} result is out`, line: 'Add your rank or score, and I can show you where you can get in.' } };
  if (Object.values(p.scores).some(hasNumber)) return { v: { head: 'No college matches this score yet', line: 'One more exam can open several, so I would add one.' } };
  if (!start) return { v: { head: "Let's find the colleges that suit you", line: 'Tell me what matters to you, and I will narrow them down.' } };
  if (start.how === 'edge') return { first: start.c, names: start.names, v: { head: start.head!, line: start.why } };
  const exam = doorsInto(p, start.c.id).map((d) => d.exam).find((e) => e in p.scores), day = exam && examByName.get(exam)?.examDate, d = day ? daysTo(day, today) : -1;
  return { first: start.c, names: [start.c], v: { head: start.how === 'told' ? `${shortName(start.c)} fits what you told me` : `I would start with ${shortName(start.c)}`, line: `${start.why.replace(/\.$/, '')}.${d > 0 ? ` ${start.why.includes(exam!) ? 'It' : exam} is ${d === 1 ? 'tomorrow' : `in ${fmtNum(d)} days`}.` : ''}` } };
}
interface Begin { c: College; why: string; how: 'saved' | 'told' | 'new' | 'edge'; /** An edge: what it says, and every college it holds for. */ head?: string; names?: College[] }
/** Which kinds of first college say most to a new student; one that is only near comes last. */
const FIRST: Start['kind'][] = ['edge', 'top', 'home', 'worth', 'exam', 'women', 'near'];
/** Where to begin without a number: the college they saved, else the one that has most of what they asked for and least
 *  against it, else the best reason in their first list. */
function startAt(ctx: Ctx): Begin | null {
  const { s, u } = ctx, p = s.profile!, kept = s.shortlist.map((id) => collegeById.get(id)).find(Boolean);
  if (kept) { const w = easiestWay(p, kept.id); return { c: kept, why: `It is on your list${w ? `, and ${w.best.exam} is one way in` : ''}`, how: 'saved' }; }
  if (toldCount(u) || p.likes?.length) {
    // Only one that has something they asked for and nothing against it is said to fit, so low fees never bring up a dear one.
    const mark = (c: College) => { const f = readFit(p, c, u); return f.off.length ? 0 : f.good.length; }, stream = streamOf(p), mine = (c: College) => { const ex = examsForCollege(c.id); return !ex.length || ex.some((e) => e in p.scores); };
    const known = streamPool(stream).filter((c) => mine(c) && !notForThem(c, p)).sort((a, b) => nirfSortKey(a.id, stream) - nirfSortKey(b.id, stream)).slice(0, 80);
    const best = [...new Set([...(ctx.picks ?? []).filter((c) => !notForThem(c, p)), ...known])].map((c) => ({ c, n: mark(c) })).sort((a, b) => b.n - a.n)[0];
    if (best?.n) return { c: best.c, why: suitLine(p, best.c, u), how: 'told' };
  }
  const x = [...starterFor(p)].sort((a, b) => FIRST.indexOf(a.kind) - FIRST.indexOf(b.kind))[0];
  return x ? { c: x.c, why: x.why, how: 'new' } : null;
}
/** The step for a college found because of a worry. */
export const lookAt = (c: College, why: string): Rec => ({ id: `see:${c.id}`, kind: 'college', w: 0, title: `Look at ${shortName(c)}`, why, cta: 'Open it', act: { t: 'open', screen: { name: 'college', id: c.id } }, alert: collegeAlert(c) });
/** Home opens with what I know about them, so it grows from general to personal as they talk to me. */
function knownSoFar(p: Profile, u: Understanding, /** The advice above is already theirs alone, and names their branch. */ edge = false): string | undefined {
  const known = [u.place, u.budget, u.goal, u.kind, ...(edge ? [] : [u.branch])].filter((k) => k.line && k.conf >= 0.3).sort((a, b) => b.conf - a.conf).slice(0, 2).map((k) => `${k.line!.replace(/^After college: (.+)$/, 'You want $1 after college')}.`);
  const w = worriesOf(p)[0], at = w && collegeById.get(w.cid);
  if (at) known.splice(1, 1, `You asked me about ${worryAt(w.kind, shortName(at))}.`);
  return known.length ? known.join(' ') : edge ? undefined : 'My advice is general for now. Tell me what you prefer, and it becomes yours.';
}
/** Why it is on their Home: what it has of what they asked for, else how they get in. */
function suitLine(p: Profile, c: College, u: Understanding): string {
  const g = readFit(p, c, u).good; if (g.length) return `${g[0][0].toUpperCase()}${andList(g.slice(0, 2)).slice(1)}.`;
  const w = easiestWay(p, c.id); return w?.sure ? `${w.head}.` : w ? `You can get in through ${w.best.exam}.` : 'It suits what you told me.';
}

// ---- which ones show -------------------------------------------------------------------------------------------------

const GROUP: Record<RecKind, string> = { step: 'do', outside: 'do', exam: 'do', here: 'here', college: 'college', profile: 'tell', preference: 'tell', thought: 'think', question: 'think' };
/** Up to three: what matters most, then two of other sorts, so a set never reads as three of the same. */
export function nextSet(recs: Rec[], rest: Record<string, string>, done: string[], today = todayISO(), max = 3): Rec[] {
  const list = recs.filter((r, i) => !done.includes(r.id) && !((rest[`rec:${r.id}`] ?? '') > today) && recs.findIndex((x) => x.id === r.id) === i).sort((a, b) => b.w - a.w), out: Rec[] = [];
  for (const r of list) if (!out.some((x) => GROUP[x.kind] === GROUP[r.kind]) && out.length < max) out.push(r);
  for (const r of list) if (!out.includes(r) && out.length < max) out.push(r);
  return out.sort((a, b) => b.w - a.w);
}
/** Whether to offer alerts for it: not when they are on, were turned down before, or none are left. */
export const alertDue = (a: Alert | undefined, s: AppState, rest: Record<string, string>, today = todayISO()): a is Alert =>
  !!a && !(s.follows[a.kind] as (string | number)[]).includes(a.key) && !((rest[`alert:${a.kind}:${a.key}`] ?? '') > today);
export type { AppStatus, Fit };
