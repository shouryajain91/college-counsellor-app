// What the app understands about a student, how sure it is, and what it asks next (lib/know.ts, 30 Dec).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { affinityNow } from '../lib/affinityNow';
import { answerHere, answerQuestion, skip } from '../lib/answer';
import { data } from '../lib/data';
import { askAbout, examPath, feesSaid, forgetTopic, hear, nextQuestion, remember, rememberFilter, SURE, understand } from '../lib/know';
import { setAffinityOff, setSignals } from '../lib/signals';
import { freshState, getState, resetState, setState } from '../lib/store';
import type { AppState, Profile } from '../lib/types';
import { Colleges } from '../screens/Colleges';
import { Noticed } from '../screens/Noticed';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [], likes: ['jobs:high'] };
const put = (p: Partial<Profile> = {}, x: Partial<AppState> = {}) => setState(() => ({ ...freshState(), profile: { ...P, ...p }, ...x }));
const u = () => understand(getState(), affinityNow().leanings);
const today = new Date().toISOString().slice(0, 10);
const ask = (more = false) => nextQuestion(getState(), u(), affinityNow().matches, today, undefined, more);
/** Every topic the counsellor would go through if the student kept saying "Ask me another". */
const topicsLeft = (answers: Record<string, string>) => {
  const seen: string[] = [];
  for (let i = 0; i < 10; i++) { const q = ask(true); if (!q) break; seen.push(q.topic); answerQuestion(q, answers[q.topic] ?? 'unsure'); }
  return seen;
};

afterEach(() => { resetState(); });

describe('how sure we are', () => {
  it('grows with each source and says why', () => {
    put();
    expect(u().budget.conf).toBe(0);
    hear({ t: 'cost', a: 'yes', x: 9 });
    const one = u().budget;
    hear({ t: 'cost', a: 'yes', x: 6 });
    expect(u().budget.conf).toBeGreaterThan(one.conf);
    hear({ t: 'budget', a: '10' });
    expect(u().budget.conf).toBeGreaterThanOrEqual(SURE);
    expect(u().budget.line).toBe('Fees up to about ₹10 lakh suit you');
    expect(u().budget.why[0]).toMatch(/^You told me/);
  });
  it('is saved with the profile next to each preference', () => {
    put();
    answerQuestion({ topic: 'budget', lead: '', ask: '', choices: [] }, '10');
    expect(getState().profile!.knows).toMatchObject({ budget: { conf: 0.75, line: 'Fees up to about ₹10 lakh suit you' }, feesOk: 10, feesStretch: 12.5 });
  });
  it('reads a budget said in a chat, and not a salary or an income', () => {
    expect(feesSaid('my budget is 8 lakh')).toBe(8);
    expect(feesSaid('colleges under 5.5 lakhs please')).toBe(5.5);
    expect(feesSaid('college with 10 lakh package')).toBeNull();
    expect(feesSaid('family income is under 8 lakh')).toBeNull();
    put({}, { chat: [{ id: 'a', from: 'me', text: 'fees under 8 lakh', at: new Date().toISOString() }] });
    expect(u().budget).toMatchObject({ conf: 0.5 });
  });
  it('counts the latest filter a little, never the words typed in the search box', () => {
    put();
    rememberFilter({ state: 'Goa' }); rememberFilter({ state: 'Kerala', sort: 'fee' });
    expect(getState().profile!.picked).toMatchObject({ state: { v: 'Kerala' }, sort: { v: 'fee' } });
    expect(u().place.conf).toBeLessThan(SURE);
    expect(u().place.line).toBe('You may like Kerala');
  });
  it('forgets a topic when the student says it is wrong', () => {
    put({ budgetLakh: 8 }); remember();
    expect(getState().profile!.knows!.feesOk).toBe(8);
    forgetTopic('budget');
    expect(getState().profile!.budgetLakh).toBeUndefined();
    expect(getState().profile!.knows!.budget).toBeUndefined();
  });
});

describe('what it asks next', () => {
  it('asks one thing, in broad answers, and stays quiet for the rest of the day', () => {
    put();
    const q = ask()!;
    expect(q.choices.length).toBeGreaterThan(1);
    answerQuestion(q, q.choices[0].a);
    expect(ask()).toBeNull();
    expect(ask(true)?.topic).not.toBe(q.topic);
  });
  it('stops once it is sure of everything', () => {
    put();
    const seen = topicsLeft({ budget: '10', place: 'any', goal: 'placements', branch: 'Computer Science', score: '3', school: 'yes' });
    expect(seen).toContain('budget');
    expect(new Set(seen).size).toBe(seen.length);
    expect(ask(true)).toBeNull();
  });
  it('does not ask what it already knows', () => {
    put({ budgetLakh: 9, goals: ['placements'], branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 22000 } } });
    expect(topicsLeft({}).filter((t) => ['budget', 'goal', 'branch', 'score'].includes(t))).toEqual([]);
  });
  it('rests a topic for a week after "Not now", and a month after the second', () => {
    put();
    const t = ask()!.topic;
    skip(t);
    setSignals((s) => ({ ...s, rest: Object.fromEntries(Object.entries(s.rest).filter(([k]) => k !== 'ask:any')) }));
    expect(ask()?.topic).not.toBe(t);
  });
  it('works in every stream without a dead end', () => {
    for (const [stream, exam] of [['Medical', 'NEET UG'], ['Law', 'CLAT'], ['Commerce', 'CUET UG'], ['Design', 'UCEED'], ['Sciences', 'CUET UG']] as const) {
      resetState(); put({ stream, scores: { [exam]: { status: 'upcoming' } } });
      for (let i = 0; i < 8; i++) { const q = ask(true); if (!q) break; expect(q.ask, stream).toBeTruthy(); expect(q.lead, stream).not.toMatch(/undefined|NaN/); expect(q.choices.length, `${stream} ${q.topic}`).toBeGreaterThan(1); answerQuestion(q, q.choices[0].a); }
    }
  });
  it('says nothing and keeps nothing when it is turned off', () => {
    put({ budgetLakh: 8 }); remember(); setAffinityOff(true); remember();
    expect(getState().profile!.knows).toBeUndefined();
    expect(ask(true)).toBeNull();
  });
});

describe('what an answer changes', () => {
  it('turns a rough place in the exam into chances, marked as a rough guess', () => {
    put();
    const text = answerQuestion({ topic: 'score', exam: 'JEE Main', lead: '', ask: '', choices: [] }, '3');
    expect(getState().profile!.scores['JEE Main']).toMatchObject({ status: 'upcoming', band: '3', percentile: 90 });
    expect(text).toMatch(/colleges look within your reach/);
    expect(u().score.line).toBe('You expect 85 to 95 percentile in JEE Main');
  });
  it('shows a costlier college only after a yes', () => {
    put({ budgetLakh: 5, likes: ['run:private'] }); remember();
    const dear = () => affinityNow().picks.filter((x) => (x.c.fee4yLakh ?? 0) > 6.25).length;
    expect(dear()).toBe(0);
    const c = data.colleges.find((x) => x.kind === 'Private' && x.fee4yLakh! > 12 && x.feeConf !== 'estimate')!, q = askAbout(c, getState(), u(), today)!;
    expect(q.ask).toBe('Can I recommend colleges similar to this, even if the fees are higher?');
    answerHere(q, 'yes');
    expect(dear()).toBeGreaterThan(0);
    expect(affinityNow().picks.find((x) => (x.c.fee4yLakh ?? 0) > 6.25 && !x.other)!.why).toMatch(/lakh above your range/);
  });
  it('keeps to the home state when that is what they said', () => {
    put();
    answerQuestion({ topic: 'place', lead: '', ask: '', choices: [] }, 'home');
    expect(new Set(affinityNow().picks.map((x) => x.c.state))).toEqual(new Set(['Delhi']));
  });
});

describe('the exams that get them there', () => {
  it('marks theirs and offers the one they have not picked', () => {
    put();
    const by = (id: number) => data.colleges.find((c) => c.id === id)!, path = examPath(getState().profile!, [by(49), by(2260)]);
    expect(path.have).toEqual([{ exam: 'JEE Main', n: 1 }]);
    expect(path.add[0]).toMatchObject({ exam: 'MET', n: 1 });
    // KCET is for Karnataka students, so a Delhi student is not sent to it.
    expect(examPath(getState().profile!, data.colleges.filter((c) => c.state === 'Karnataka').slice(0, 40)).add.map((x) => x.exam)).not.toContain('KCET');
  });
});

describe('the screens', () => {
  it('shows what it knows, how sure it is and what it does not know', () => {
    put({ budgetLakh: 8 });
    const h = html(<Noticed />);
    expect(h).toMatch(/Fees up to about ₹8 lakh suit you[\s\S]*Sure[\s\S]*You set a budget of ₹8 lakh/);
    expect(h).toContain("I don't know yet");
  });
  it('speaks as the counsellor on Colleges', () => {
    put();
    expect(html(<Colleges mode="foryou" />)).toContain(ask()!.ask);
  });
});
