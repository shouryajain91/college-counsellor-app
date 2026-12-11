import { data } from '../lib/data';
import { CHANCE_ORDER, predictCollege } from '../lib/predict';
import { defaultStatus, describeScore, isExpected, rankFor, rankFromPercentile } from '../lib/scores';
import type { Profile } from '../lib/types';
import { matches, topReasons, whyFits } from '../lib/why';
import { CORE_QUESTIONS, TAIL_QUESTIONS, emptyProfile, questionsFor } from '../screens/questions';

const student = (over: Partial<Profile> = {}): Profile => ({
  ...emptyProfile(), name: 'Asha Rao', homeState: 'Rajasthan', exams: ['JEE Main'],
  scores: { 'JEE Main': { status: 'taken', rank: 20000 } }, branches: ['Computer Science'], budgetLakh: 10, ...over,
} as Profile);

describe('scores', () => {
  test('percentile turns into an approximate rank', () => {
    expect(rankFromPercentile(99, 1400000)).toBe(14000);
    expect(rankFromPercentile(100, 1400000)).toBe(1);
    expect(rankFor('JEE Main', { percentile: 99 })).toBeGreaterThan(0);
    expect(rankFor('JEE Main', { rank: 500, percentile: 99 })).toBe(500);
    expect(rankFor('KCET', { percentile: 99 })).toBeUndefined();
  });
  test('an exam whose result is in the future defaults to an expected score', () => {
    expect(defaultStatus('JEE Main', '2000-01-01')).toBe('upcoming');
    expect(defaultStatus('JEE Main', '2999-01-01')).toBe('taken');
    expect(isExpected({ status: 'upcoming' })).toBe(true);
    expect(isExpected({ status: 'taken' })).toBe(false);
  });
  test('describes expected scores as expected', () => {
    expect(describeScore('JEE Main', { status: 'upcoming', rank: 18000 })).toMatch(/expected/i);
  });
});

describe('cutoff data', () => {
  test('every row has a typical-branch closing no easier than the easiest branch', () => {
    const hi = new Set(data.routes.filter((r) => r.unit !== 'rank').map((r) => r.name));
    for (const c of data.cutoffs) {
      expect(Number.isFinite(c.m)).toBe(true);
      if (hi.has(c.r)) expect(c.m).toBeGreaterThanOrEqual(c.a - 0.001);
      else expect(c.m).toBeLessThanOrEqual(c.a + 0.001);
    }
  });
});

describe('why a college fits', () => {
  test('matches leave out unlikely colleges and put stronger chances first', () => {
    const m = matches(student());
    expect(m.length).toBeGreaterThan(5);
    expect(m.every((p) => p.chance !== 'Unlikely')).toBe(true);
    for (let i = 1; i < m.length; i++) expect(CHANCE_ORDER.indexOf(m[i].chance)).toBeGreaterThanOrEqual(CHANCE_ORDER.indexOf(m[i - 1].chance));
  });
  test('the first reason is always the chance, and says when the score is an estimate', () => {
    const p = student({ scores: { 'JEE Main': { status: 'upcoming', rank: 20000 } } });
    const pred = matches(p)[0];
    const r = whyFits(p, pred);
    expect(r[0].kind).toBe('chance');
    expect(r[0].text).toMatch(/expected/i);
    expect(topReasons(p, pred).length).toBeLessThanOrEqual(3);
  });
  test('budget is mentioned for and against', () => {
    const cheap = student({ budgetLakh: 50 });
    const tight = student({ budgetLakh: 1 });
    const pred = matches(cheap).find((x) => x.college.fee4yLakh != null)!;
    expect(whyFits(cheap, pred).some((r) => r.kind === 'budget' && r.tone === 'good')).toBe(true);
    const pred2 = predictCollege(tight, pred.college.id)!;
    expect(whyFits(tight, pred2).some((r) => r.kind === 'budget' && r.tone === 'warn')).toBe(true);
  });
});

describe('profile questions', () => {
  test('every question explains why it matters', () => {
    const p = student();
    for (const q of questionsFor(p)) expect(q.why(p).length).toBeGreaterThan(20);
  });
  test('one score question per chosen exam, between the core and tail questions', () => {
    const p = student({ scores: { 'JEE Main': {}, KCET: {} } });
    const qs = questionsFor(p);
    expect(qs.length).toBe(CORE_QUESTIONS.length + 2 + TAIL_QUESTIONS.length);
    expect(qs[CORE_QUESTIONS.length].id).toBe('score:JEE Main');
  });
  test('the score question asks for an expected score before results', () => {
    const p = student({ scores: { 'JEE Main': { status: 'upcoming' } } });
    const q = questionsFor(p).find((x) => x.id === 'score:JEE Main')!;
    expect(q.title(p)).toMatch(/expect/i);
  });
});
