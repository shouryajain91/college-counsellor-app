// Shourya, 30 Dec 2026: the counsellor leads. Advice first, the easiest exam into a college, up to three recommendations of
// different sorts, alerts after each, then the next ones.
import { createElement, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AidCard } from '../components/AidCard';
import { doorExams } from '../lib/accepted';
import type { WayIn } from '../lib/howIn';
import { Guide } from '../components/Guide';
import { Home } from '../screens/Home';
import { NavContext, type Nav } from '../components/ui';
import { aidLead, tieOf } from '../lib/aidLead';
import { affinityNow } from '../lib/affinityNow';
import { admissionGuide } from '../lib/admission';
import { collegeById, cutoffsByCollege, data, examByName, EXAM_INPUTS } from '../lib/data';
import { doorsInto, easiestWay } from '../lib/easiestWay';
import { alertDue, collegeGuide, examGuide, homeGuide, nextSet, type Ctx } from '../lib/guide';
import { answerQuestion } from '../lib/answer';
import { affinityTraits } from '../lib/affinity';
import { readFit } from '../lib/fit';
import { dressed, liveLine, openTo, outcome, withAnswer } from '../lib/options';
import { askRange, hear, questionOn, understand } from '../lib/know';
import { concernsAt, ease, insteadFor } from '../lib/worry';
import { confirmDue, rangeFor, rangesOf, suggestRange, withRange } from '../lib/scores';
import { ScoreSheet } from '../screens/ScoreSheet';
import { shortName } from '../lib/names';
import { setExamStage } from '../lib/progress';
import { setListedStreams } from '../lib/streams';
import { keepBoth, toggleScheme } from '../lib/follow';
import { Saved } from '../screens/Saved';
import { getSignals, setAffinityOff } from '../lib/signals';
import { getState, resetState, setState } from '../lib/store';
import type { Profile } from '../lib/types';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const base: Profile = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };
const as = (p: Partial<Profile> = {}, more: object = {}) => setState((x) => ({ ...x, profile: { ...base, ...p }, follows: { exams: [], colleges: [] }, ...more }));
const ctx = (): Ctx => { const s = getState(), a = affinityNow(); return { s, u: understand(s, a.leanings), sig: getSignals(), matches: a.matches, picks: a.picks.map((x) => x.c), today: '2026-12-30' }; };
const dtu = () => collegeById.get(138)!;
afterEach(() => { resetState(); setAffinityOff(false); });

describe('the advice', () => {
  it('names a better college for their branch, or a way into this one, by what they said matters', () => {
    if (!collegeById.has(138)) return;
    as({ branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 900000 } } });
    expect(collegeGuide(dtu(), ctx()).verdict!.head).toMatch(/out of reach/);
    as({ scores: { 'JEE Main': { status: 'taken', rank: 500 } } });
    expect(collegeGuide(dtu(), ctx()).verdict!.head).toMatch(/in your reach/);
  });
  it('has something to say at every college in every stream', () => {
    for (const [stream, exam] of [['Engineering', 'JEE Main'], ['Medical', 'NEET UG'], ['Law', 'CLAT'], ['Design', 'NIFT'], ['Commerce', 'CUET UG'], ['Sciences', 'CUET UG']] as const) {
      as({ stream, scores: { [exam]: { status: 'upcoming' } } });
      const c = ctx();
      for (const x of data.colleges.slice(0, 60)) { const g = collegeGuide(x, c); expect(g.verdict?.head).toBeTruthy(); expect(g.recs.length).toBeGreaterThan(0); expect(JSON.stringify([g.verdict, g.recs])).not.toMatch(/undefined|NaN/); }
    }
  });
});

describe('the easiest way in', () => {
  it('leaves out exams they turned down and exams for other states', () => {
    as({ notTaking: ['BITSAT'] });
    for (const c of data.colleges.slice(0, 200)) { const d = doorsInto(getState().profile!, c.id).map((x) => x.exam); expect(d).not.toContain('BITSAT'); if (c.state === 'Karnataka') expect(d).not.toContain('KCET'); }
  });
  it('is the exam they already have a good number in', () => {
    as({ scores: { 'JEE Main': { status: 'taken', rank: 300 } } });
    const two = data.colleges.find((c) => doorsInto(getState().profile!, c.id).length > 1 && doorsInto(getState().profile!, c.id).some((d) => d.exam === 'JEE Main' && d.chance === 'Safe'));
    if (two) expect(easiestWay(getState().profile!, two.id)).toMatchObject({ best: { exam: 'JEE Main' }, sure: true });
  });
});

describe('SAT as a way in', () => {
  const takes = ['ACT', 'JEE Main', 'SAT'], P = () => getState().profile!;
  // A college with no cutoffs of its own, like Plaksha.
  const bare = () => data.colleges.find((c) => !cutoffsByCollege.get(c.id)?.length && !doorsInto(P(), c.id).length)!;
  it("names every exam the college's own pages name, the stream's own first", () => {
    setListedStreams([{ name: 'ACT', streams: ['International test'] }]); as(); const c = bare(), w = easiestWay(P(), c.id, takes, '2026-12-31')!;
    expect(doorsInto(P(), c.id, takes, '2026-12-31').map((d) => d.exam)).toEqual(['JEE Main', 'SAT', 'ACT']);
    expect(w.best.exam).toBe('JEE Main'); expect(w.head).toBe(`You can get into ${shortName(c)} through JEE Main, SAT or ACT`); expect(w.why).toMatch(/Stay with JEE Main.*SAT or ACT score counts here too/);
    expect(collegeGuide(c, { ...ctx(), accepted: takes }).way?.others.map((d) => d.exam)).toEqual(['SAT', 'ACT']);
  });
  it('starts a student with no exam on the stream\'s own one, and leaves SAT out where it is not taken or was turned down', () => {
    as({ scores: {} }); const c = bare();
    expect(easiestWay(P(), c.id, ['SAT', 'JEE Main'], '2026-12-31')).toMatchObject({ best: { exam: 'JEE Main' }, others: [{ exam: 'SAT' }] });
    expect(easiestWay(P(), c.id, ['JEE Main'], '2026-12-31')!.head).toMatch(/JEE Main is the way into/);
    as({ notTaking: ['SAT'] }); expect(doorsInto(P(), c.id, ['JEE Main', 'SAT'], '2026-12-31').map((d) => d.exam)).toEqual(['JEE Main']);
  });
});

describe('every way in, and the easier one', () => {
  const P = () => getState().profile!, way = (over: Partial<WayIn>): WayIn => ({ key: 'x', label: 'CUET UG', db: 'CUET UG', kind: 'exam', uses: [{ route: {} as never, use: null }], courses: [], ncourses: 0, allCourses: false, ...over });
  const bare = () => data.colleges.find((c) => !cutoffsByCollege.get(c.id)?.length && !doorsInto(P(), c.id).length)!;
  it("takes an exam of another stream where the college's own route names it for this one's courses", () => {
    expect(doorExams(['JEE Main'], [way({ courses: ['B.Tech CSE'] })], 'Engineering').map((x) => x.e)).toEqual(['JEE Main', 'CUET UG']);
    expect(doorExams(['JEE Main'], [way({ courses: ['BBA', 'B.Sc Physics'] })], 'Engineering').map((x) => x.e)).toEqual(['JEE Main']);
    expect(doorExams(['JEE Main'], [way({ allCourses: true, uses: [{ route: {} as never, use: 'accepted for scholarships (FAQ), not stated as admission route' }] })], 'Engineering').map((x) => x.e)).toEqual(['JEE Main']);
    expect(doorExams(['JEE Main', 'NATA', 'INMO'], [way({ db: 'NEET UG', courses: ['Food Technology'] })], 'Engineering').map((x) => x.e)).toEqual(['JEE Main']);
    expect(doorExams([], [way({ db: 'SUAT', courses: ['BA LLB'] })], 'Law').map((x) => x.e)).toEqual(['SUAT']);
    expect(doorExams(['OJEE', 'JEE Main'], [way({ db: 'OJEE', courses: ['B.Tech Lateral Entry'], allCourses: true })], 'Engineering').map((x) => x.e)).toEqual(['JEE Main']);
    expect(doorExams(['CUET UG'], [way({ db: 'CLAT', courses: ['BBA'] }), way({ db: 'MHT CET', courses: ['B.Com'] })], 'Commerce').map((x) => x.e)).toEqual(['CUET UG']);
    expect(doorExams(['NIFT'], [way({ db: 'SAT', courses: ['Fashion Design'] })], 'Design', ['SAT']).map((x) => x.e)).toEqual(['NIFT']);
  });
  it('says when an exam only fills the seats that are left', () => {
    as(); const c = bare(), named = doorExams(['JEE Main'], [way({ courses: ['Information Technology'], uses: [{ route: {} as never, use: 'Merit in special rounds for B.Tech; main basis for those other courses' }] })], 'Engineering');
    expect(named[1]).toEqual({ e: 'CUET UG', late: true }); const w = easiestWay(P(), c.id, named, '2026-12-31')!;
    expect(w.best.exam).toBe('JEE Main'); expect(w.why).toMatch(/Seats left after the main rounds go by CUET UG/); expect(w.easier).toBeFalsy();
  });
  it('turns to another exam when their number in one is out of reach', () => {
    as({ homeState: 'Maharashtra', scores: { 'JEE Main': { status: 'taken', rank: 900000 } } });
    const c = data.colleges.find((x) => { const d = doorsInto(P(), x.id, [], '2026-12-31'); return d.some((y) => y.chance === 'Unlikely') && d.some((y) => y.exam === 'MHT CET'); }); if (!c) return;
    const w = easiestWay(P(), c.id, [], '2026-12-31')!; expect(w).toMatchObject({ best: { exam: 'MHT CET' }, easier: true }); expect(w.head).toMatch(/MHT CET can still get you into/);
    expect(collegeGuide(c, { ...ctx(), today: '2026-12-31' }).verdict!.head).toMatch(/MHT CET can still get you into/);
  });
  it('shows the easier exam without a tap', () => {
    as({ homeState: 'Maharashtra' }); const at = ctx(), c = data.colleges.filter((x) => x.state === 'Maharashtra' && x.salaryLpa).slice(0, 40).find((x) => { const g = collegeGuide(x, at); return g.way?.easier && g.verdict!.head !== g.way.head; }); if (!c) return;
    expect(screen(createElement(Guide, { on: { college: c.id } }))).toMatch(/Easiest way in for you/);
  });
});

describe('what it recommends', () => {
  it('shows up to three of different sorts, then others once those are done', () => {
    as(); const g = collegeGuide(dtu() ?? data.colleges[0], ctx()), a = nextSet(g.recs, {}, []), b = nextSet(g.recs, {}, a.map((r) => r.id));
    expect(a).toHaveLength(3); expect(new Set(a.map((r) => r.kind)).size).toBeGreaterThan(1);
    expect(b.some((r) => a.some((x) => x.id === r.id))).toBe(false);
  });
  it('keeps a "Not now" away until its day', () => {
    as(); const g = homeGuide(ctx()), first = nextSet(g.recs, {}, [])[0];
    expect(nextSet(g.recs, { [`rec:${first.id}`]: '2999-01-01' }, []).some((r) => r.id === first.id)).toBe(false);
  });
  it('asks what matters more once, and then follows it', () => {
    as({ branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 30000 } } });
    const at = data.colleges.find((c) => collegeGuide(c, ctx()).recs.some((r) => r.id === 'first'));
    if (!at) return;
    hear({ t: 'first', a: 'college' });
    const g = collegeGuide(at, ctx());
    expect(g.recs.some((r) => r.id === 'first')).toBe(false);
    expect(g.verdict!.line).toMatch(/You said the college matters more/);
  });
  it('helps decide once there is a seat, and stops pushing forms', () => {
    const c = dtu() ?? data.colleges[0];
    as({ applications: [{ c: c.id, status: 'offer', at: '2026-12-29T00:00:00Z' }] });
    const g = collegeGuide(c, ctx());
    expect(g.verdict!.head).toMatch(/You have a seat/); expect(g.recs.some((r) => r.id.startsWith('form:') || r.id.startsWith('add:'))).toBe(false);
  });
  it('says nothing on an exam they turned down', () => { as({ scores: {}, notTaking: ['JEE Main'] }); expect(examGuide('JEE Main', ctx()).recs).toEqual([]); });
});

describe('alerts after a step', () => {
  it('are offered once, and an exam added here waits for the yes', () => {
    as({ scores: {} }); setExamStage('BITSAT', 'planning', '2026-12-30', true);
    expect(getState().follows.exams).toEqual([]);
    const a = { kind: 'exams' as const, key: 'BITSAT', name: 'BITSAT', what: 'x' };
    expect(alertDue(a, getState(), {})).toBe(true);
    expect(alertDue(a, getState(), { 'alert:exams:BITSAT': '2999-01-01' })).toBe(false);
    setState((s) => ({ ...s, follows: { ...s.follows, exams: ['BITSAT'] } }));
    expect(alertDue(a, getState(), {})).toBe(false);
  });
});

describe('on the page', () => {
  it('leads with the advice, and is gone when they turned it off', () => {
    as(); const el = createElement(Guide, { on: { college: (dtu() ?? data.colleges[0]).id } });
    expect(screen(el)).toContain('What I would tell you');
    setAffinityOff(true); expect(screen(el)).toBe('');
  });
});

describe('with no score, or no cutoff', () => {
  const none = { scores: {} as Profile['scores'], branches: [] };
  it('asks what matters first when nothing is told, on a college and on Home', () => {
    as(none); const c = dtu() ?? data.colleges[0];
    for (const g of [collegeGuide(c, ctx()), homeGuide(ctx())]) {
      const q = g.recs.find((r) => r.id === 'pref:matters');
      expect(q?.choices?.length).toBeGreaterThan(3); expect(q!.w).toBeGreaterThanOrEqual(90);
    }
  });
  it('then judges the college by it, and stops asking the same thing', () => {
    as({ ...none, likes: ['run:govt'] });
    const govt = data.colleges.find((c) => c.kind === 'NIT') ?? data.colleges.find((c) => c.kind === 'IIT')!, priv = data.colleges.find((c) => c.ownership === 'Private' && c.kind === 'Private');
    expect(collegeGuide(govt, ctx()).verdict!.head).toMatch(/fits what you told me|looks right for you/);
    if (priv) expect(collegeGuide(priv, ctx()).verdict!.line).toMatch(/private, and you prefer government/);
    expect(collegeGuide(govt, ctx()).recs.some((r) => r.id === 'pref:matters')).toBe(false);
  });
  it('suggests other colleges by what they are better in, without a rank', () => {
    as({ ...none, likes: ['fee:low'] });
    const near = data.colleges.slice(0, 80).flatMap((c) => collegeGuide(c, ctx()).recs.filter((r) => r.id.startsWith('see:')));
    expect(near.length).toBeGreaterThan(5); for (const r of near) expect(r.why).toMatch(/^It .+[.]$/);
  });
  it('says so when low fees were asked for and the college is dear, and when a suggestion is harder', () => {
    as({ ...none, likes: ['fee:low'] });
    const dear = data.colleges.find((c) => (c.fee4yLakh ?? 0) > 15 && c.feeConf !== 'estimate')!;
    expect(collegeGuide(dear, ctx()).verdict!.head).toMatch(/except on fees|may not suit you/);
  });
  it('leads with what is good about a college that publishes no cutoff, and how it picks students', () => {
    as(none);
    const bare = data.colleges.filter((c) => admissionGuide(c.id) && !(cutoffsByCollege.get(c.id) ?? []).some((r) => !r.e));
    const said = bare.map((c) => collegeGuide(c, ctx()).verdict!);
    expect(said.length).toBeGreaterThan(3);
    for (const v of said) expect(v.head + v.line).not.toMatch(/undefined|NaN|null/);
    expect(said.filter((v) => /(^|[.] )(Picks|Several|Mostly) /.test(v.line)).length).toBeGreaterThan(said.length / 2);
  });
});

describe('what worries them', () => {
  const said = (a: string, k: string, x: number) => ({ t: 'worry' as const, a, s: k, x, at: '2026-12-30T10:00:00Z' });
  it('is asked after the advice, once for a college, and not after applying', () => {
    const c = dtu() ?? data.colleges[0], talk = () => collegeGuide(c, ctx()).recs.find((r) => r.id === `talk:${c.id}`);
    as({ likes: ['fee:low'] }); const q = talk()!;
    expect(q.choices!.map((x) => x.a)).toEqual(expect.arrayContaining(['fees', 'none', 'other'])); expect(q.choices!.length).toBeLessThanOrEqual(6);
    as({ heard: [said('ok', 'fees', c.id)] }); expect(talk()).toBeUndefined();
    as({ applications: [{ c: c.id, status: 'applied', at: '2026-12-01' } as never] }); expect(talk()).toBeUndefined();
  });
  it('gets an answer at every college, and never an empty one', () => {
    as(); const p = getState().profile!, x = ctx();
    for (const c of data.colleges.slice(0, 120)) { const tips = collegeGuide(c, x).tips; for (const k of ['fees', 'in', 'branch', 'prep', 'far', 'jobs', 'trust', 'family', 'bond'] as const) {
      const e = ease(k, p, c, { u: x.u, schemes: 1, ...tips });
      expect(e.lines.length).toBeGreaterThan(0); expect(`${e.head} ${e.lines.join(' ')}`).not.toMatch(/undefined|NaN|null/);
    } }
  });
  it('that stays open brings up a college that is better on just that, and the next college answers it first', () => {
    const c = [...data.colleges].filter((x) => x.fee4yLakh != null && x.feeConf !== 'estimate').sort((a, b) => b.fee4yLakh! - a.fee4yLakh!)[3];
    as({ heard: [said('still', 'fees', c.id)] }); const x = ctx(), p = getState().profile!, alt = insteadFor('fees', p, c, x.u, x.matches);
    expect(alt!.c.fee4yLakh!).toBeLessThan(c.fee4yLakh!);
    expect(collegeGuide(alt!.c, x).verdict!.you).toMatch(/^You had a concern about fees\. This one costs about .*less than /);
    const home = homeGuide(x); expect(home.say).toMatch(/You asked me about the fees at /); expect(home.recs.find((r) => r.id.startsWith('again:'))!.w).toBeGreaterThan(80);
    as({ homeState: 'Ladakh' }); expect(homeGuide(ctx()).say).toMatch(/^My advice is general for now/);
    // Their own edge is not general advice (lib/edge.ts).
    as(); const mineToo = homeGuide(ctx()); if (mineToo.edge?.own) expect(mineToo.say).toBeUndefined();
  });
});

describe('the options of a question', () => {
  const ask = (t: 'budget' | 'place' | 'goal') => { const s = getState(); return dressed(questionOn(t, s, understand(s), ctx().matches)!, s.profile!); };
  it('say how many colleges fall in each, and one is suggested with a reason', () => {
    as({ scores: {} }); const q = collegeGuide(dtu() ?? data.colleges[0], ctx()).recs.find((r) => r.id === 'pref:matters')!;
    const pool = openTo(getState().profile!), low = q.choices!.find((c) => c.a === 'fee:low')!;
    expect(low.n).toBe(pool.filter((c) => affinityTraits(c, getState().profile!).fee === 'fee:low').length);
    expect(q.choices!.filter((c) => c.best)).toHaveLength(1); expect(q.why).toMatch(/^I would start with /);
  });
  it('can be picked together, and what they leave is counted before and after', () => {
    as({ scores: {} }); const s = getState(), q = ask('place'), few = outcome(s, withAnswer(s.profile!, q, ['home'])).n, more = outcome(s, withAnswer(s.profile!, q, ['home', 'near'])).n;
    expect(q.multi).toBe(true); expect(more).toBeGreaterThan(few); expect(liveLine(s, q, ['home', 'near'])).toMatch(new RegExp(`^${more.toLocaleString('en-IN')} colleges out of .* fit these`));
    expect(answerQuestion(q, ['home', 'near'])).toMatch(new RegExp(`^Thank you\\. ${more.toLocaleString('en-IN')} of the `));
    expect(liveLine(getState(), ask('budget'), ['5'])).toMatch(/fits? this and your earlier choices/);
    answerQuestion(ask('budget'), ['5', '10']); expect(understand(getState()).fees.ok).toBe(10);
    answerQuestion(ask('goal'), ['placements', 'ms']); expect(getState().profile!.goals).toEqual(['placements', 'ms']);
  });
  it('are counted fast enough to open at once', () => {
    as({ scores: {} }); ask('goal'); const t = performance.now();
    for (let i = 0; i < 5; i++) { as({ scores: {}, likes: i ? ['fee:low'] : [] }); ask('budget'); ask('place'); outcome(getState(), getState().profile!); }
    expect((performance.now() - t) / 5).toBeLessThan(400);
  });
  it('never use a word that sounds casual', () => {
    as(); const x = ctx(); for (const c of data.colleges.slice(0, 40)) { const g = collegeGuide(c, x); expect([g.verdict?.head, g.verdict?.line, ...g.recs.flatMap((r) => [r.title, r.why, r.cta, ...(r.choices ?? []).map((y) => y.label)])].join(' ')).not.toMatch(/honest|worr(y|ied)|frankly/i); }
  });
});

// Shourya, 31 Dec 2026: "scholarship bit should come out and not hide behind the cost question".
describe('scholarships lead the college page', () => {
  it('says money only as far as the rules allow, and asks only for what would settle it', () => {
    for (const more of [{}, { incomeInr: 300000, class12Pct: 90 }] as Partial<Profile>[]) {
      as(more);
      let some = 0;
      for (const c of data.colleges.slice(0, 120)) {
        const a = aidLead(c, getState().profile!); if (!a) continue;
        some++;
        expect(`${a.was ?? ''} ${a.big} ${a.what} ${a.why}`).not.toMatch(/undefined|NaN|null|  \w.*undefined|I need/);
        if (/you may get/.test(a.what)) { expect(a.ask).toBe(true); expect(a.why).toMatch(/^Tell me .*(income|marks|graduate).*check it for you\.$/); }
        if (more.incomeInr) expect(a.why).not.toMatch(/income/);
      }
      expect(some).toBeGreaterThan(50);
    }
  });
  it('keeps the college and the scholarship with one tap, on My list, and lets them go again', () => {
    as({ incomeInr: 300000, class12Pct: 90 });
    const c = data.colleges.find((x) => aidLead(x, getState().profile!)?.s)!, a = aidLead(c, getState().profile!)!, card = () => screen(<AidCard a={a} c={c} name="it" onAll={() => {}} />);
    expect(card()).toMatch(/Save it with it|Save both/);
    keepBoth(c.id, a.s);
    expect(getState().shortlist).toContain(c.id);
    expect(getState().profile!.schemes).toEqual([a.s!.id]);
    expect(card()).toContain('Both are on your list.');
    expect(screen(<Saved />)).toContain('Saved scholarships (1)');
    keepBoth(c.id, a.s);
    expect(getState().profile!.schemes).toEqual([a.s!.id]);
    toggleScheme(a.s!);
    expect(getState().profile!.schemes).toEqual([]);
    expect(getState().follows.scholarships ?? []).not.toContain(a.s!.id);
    expect(getState().shortlist).toContain(c.id);
  });
  it('is not suggested a second time by the counsellor below it', () => {
    as();
    for (const c of data.colleges.slice(0, 60)) expect(collegeGuide(c, { ...ctx(), schemes: 3 }).recs.some((r) => r.id === 'income' || r.id.startsWith('aid:'))).toBe(false);
  });
});

// Shourya, 31 Dec 2026: ranges to tap until the result is out, "ask the user to confirm it once the paper has happened", and
// the exact score once the result is out.
describe('a score before its result', () => {
  it('is asked as five broad ranges in every exam, with one suggested, and each keeps its own number', () => {
    as({ class12Pct: 82 });
    for (const { exam } of EXAM_INPUTS) {
      const list = rangesOf(exam); if (!list.length) continue;
      expect(list, exam).toHaveLength(5);
      expect(new Set(list.map((x) => x.label)).size).toBe(5);
      for (const x of list) expect(rangeFor(exam, { status: 'upcoming', ...x.value })?.a, `${exam} ${x.label}`).toBe(x.a);
      expect(list.map((x) => x.a)).toContain(suggestRange(exam, getState().profile!)!.a);
      expect(askRange(exam, getState().profile!).choices.filter((x) => x.best)).toHaveLength(1);
    }
  });
  it('is checked once more after the paper, then asked for exactly once the result is out', () => {
    const e = examByName.get('JEE Main')!, was = { ...e }, day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    try {
      Object.assign(e, { examDate: day(-3), resultDate: day(20) });
      as({ scores: { 'JEE Main': withRange('JEE Main', { status: 'upcoming' }, '2', day(-30)) } });
      const rec = () => collegeGuide(dtu() ?? data.colleges[0], { ...ctx(), today: day(0) }).recs, sure = rec().find((r) => r.id === 'sure:JEE Main')!;
      expect(confirmDue('JEE Main', getState().profile!.scores['JEE Main'])).toBe(true);
      expect(sure.title).toMatch(/^How did JEE Main go/);
      expect(sure.choices!.find((x) => x.best)).toMatchObject({ a: '2', tag: 'You said this before' });
      if (sure.act.t === 'topic') answerQuestion(sure.act.q, ['3']);
      expect(getState().profile!.scores['JEE Main']).toMatchObject({ band: '3', status: 'upcoming', bandAt: day(0) });
      expect(rec().some((r) => r.id === 'sure:JEE Main')).toBe(false);
      Object.assign(e, { resultDate: day(-1) });
      const exact = rec().find((r) => r.id === 'score:JEE Main')!;
      expect(exact.title).toBe('Add your JEE Main result'); expect(exact.why).toMatch(/exact number.*You expected 85 to 95 percentile/); expect(exact.act.t).toBe('score');
      expect(screen(<ScoreSheet open only={['JEE Main']} onClose={() => {}} />)).not.toContain('class="sr"');
    } finally { Object.assign(e, was); }
  });
  it('is never said back as a result, and leaves the top of the range open', () => {
    as({ scores: { 'JEE Main': withRange('JEE Main', undefined, '3', '2026-12-30') } });
    for (const c of data.colleges.slice(0, 150)) { const g = collegeGuide(c, ctx()), t = JSON.stringify([g.verdict, g.recs]); expect(t).not.toMatch(/you have \d/); }
    expect(collegeGuide(dtu() ?? data.colleges[0], ctx()).verdict!.head).not.toMatch(/out of reach/);
  });
  it('keeps a number they typed when they say it still holds', () => {
    expect(withRange('JEE Main', { status: 'upcoming', percentile: 96.4 }, '2', '2027-01-30')).toEqual({ status: 'upcoming', percentile: 96.4, bandAt: '2027-01-30' });
    expect(withRange('JEE Main', { status: 'upcoming', percentile: 96.4 }, '3', '2027-01-30')).toMatchObject({ band: '3', percentile: 90 });
  });
});

// Shourya, 31 Dec 2026: "For questions on colleges like IIT, the biggest point will be Will I get in? rather than fees concern".
describe('the concerns offered', () => {
  it('start with getting in at an IIT, and with the fees at a costly private college', () => {
    as({ scores: { 'JEE Main': { status: 'upcoming' }, 'JEE Advanced': { status: 'upcoming' } } });
    const p = getState().profile!, iit = data.colleges.filter((c) => /^Indian Institute of Technology/.test(c.name) && (cutoffsByCollege.get(c.id) ?? []).length).slice(0, 5);
    for (const c of iit) { const k = concernsAt(p, c).map((x) => x.k); expect(k[0], c.name).toBe('in'); if (k.includes('fees')) expect(k.indexOf('fees')).toBeGreaterThan(1); }
    const dear = [...data.colleges].filter((c) => c.kind === 'Private' && c.fee4yLakh != null).sort((a, b) => b.fee4yLakh! - a.fee4yLakh!)[0];
    as({ heard: [{ t: 'budget', a: '5', at: '2026-12-30T10:00:00Z' }] });
    if (dear) expect(concernsAt(getState().profile!, dear)[0].k).toBe('fees');
  });
});

describe('Home opens like a college page', () => {
  it('has advice for a student of every stream, with no score, a range or a result', () => {
    for (const [stream, exam] of [['Engineering', 'JEE Main'], ['Medical', 'NEET UG'], ['Law', 'CLAT'], ['Design', 'NIFT'], ['Commerce', 'CUET UG'], ['Sciences', 'CUET UG']] as const)
      for (const x of [{ status: 'upcoming' as const }, withRange(exam, { status: 'upcoming' }, '3'), { status: 'taken' as const, rank: 9000 }]) {
        as({ stream, scores: { [exam]: x } }); const g = homeGuide(ctx());
        expect(g.verdict!.head).toBeTruthy(); expect(g.verdict!.line).toMatch(/[.]$/); expect(JSON.stringify([g.verdict, g.say])).not.toMatch(/undefined|NaN|\.\./);
        if (g.first) expect(g.recs.some((r) => r.id === `see:${g.first!.id}`)).toBe(false); // named on top, so not again below
      }
  });
  it('says a college fits only when nothing they told me speaks against it', () => {
    for (const likes of [['fee:low', 'jobs:high'], ['run:govt'], ['state:Delhi'], ['fee:low']]) { as({ likes }); const g = homeGuide(ctx()); if (/fits what you told me/.test(g.verdict!.head)) { const f = readFit(getState().profile!, g.first!, ctx().u); expect(f.off).toEqual([]); expect(f.good.length).toBeGreaterThan(0); } }
  });
  it('says the seat they were offered first, and that a range is only a range', () => {
    as({ applications: [{ c: dtu()?.id ?? data.colleges[0].id, status: 'offer', at: '2026-12-29T00:00:00Z' }], scores: { 'JEE Main': { status: 'taken', rank: 9000 } } });
    expect(homeGuide(ctx()).verdict!.head).toMatch(/^You have a seat at /);
    as({ scores: { 'JEE Main': withRange('JEE Main', { status: 'upcoming' }, '2') } });
    if (ctx().matches.length) expect(homeGuide(ctx()).verdict!.line).toMatch(/goes by the range you expect/);
  });
  it('shows the advice, then the scholarship, then one step, and none of it once they turned it off', () => {
    if (!collegeById.has(138)) return;
    as({}, { shortlist: [138] }); const h = screen(createElement(Home));
    expect(h.indexOf('gd-home')).toBeGreaterThan(0); expect(h.indexOf('aidc')).toBeGreaterThan(h.indexOf('gd-home')); expect(h).toMatch(/DTU's own scholarship|A scholarship for many colleges|Scholarships at DTU/); expect(h).not.toContain('No score needed yet');
    setAffinityOff(true); expect(screen(createElement(Home))).not.toContain('gd-home');
  });
  it('ties the scholarship to a college the advice names, and says when it is for many', () => {
    const students: Partial<Profile>[] = [{}, { scores: { 'JEE Main': { status: 'taken' as const, rank: 9000 } } }, { scores: { 'JEE Main': { status: 'taken' as const, rank: 60000 } }, branches: ['Computer Science'], homeState: 'Karnataka' }, { likes: ['fee:low'] }, { stream: 'Medical', scores: { 'NEET UG': { status: 'upcoming' as const } } }];
    for (const p of students) {
      as(p); const g = homeGuide(ctx()); expect(g.aidAt).toBeDefined();
      for (const c of g.aidAt!) expect(`${g.verdict!.head} ${g.verdict!.line}`).toContain(shortName(c));
    }
    const own = data.scholarships.find((s) => s.level === 'college' && s.college_ids?.length === 1)!, wide = data.scholarships.find((s) => s.level === 'central')!;
    expect(tieOf(own, 'DTU').head).toBe("DTU's own scholarship"); expect(tieOf(wide, 'DTU')).toMatchObject({ kind: 'many', head: 'A scholarship for many colleges' }); expect(tieOf(wide, 'DTU').line).toMatch(/other colleges it covers/);
  });
});
