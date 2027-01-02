import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse, reply } from '../lib/chat';
import { data } from '../lib/data';
import { setPremiumOpen } from '../lib/openAccess';
import { activateDemoPremium, canUse, consume, planStatus } from '../lib/plan';
import { chanceFor, predictAll, predictCollege, quotaApplies } from '../lib/predict';
import { checkCond, evalAll } from '../lib/scholarships';
import { recordsIn } from '../lib/sections';
import { freshState } from '../lib/store';
import type { Profile } from '../lib/types';

const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: '12', homeState: 'Rajasthan', category: 'OPEN', gender: 'female', scores: {}, branches: [], ...over,
});

describe('data snapshot', () => {
  it('has the reference data', () => {
    // 32 of the records are second sections of a college, shown on its one page.
    expect([recordsIn(data.colleges).length, data.colleges.length]).toEqual([834, 802]);
    expect(recordsIn(data.cutoffs).length).toBe(3731);
    expect(data.exams.length).toBe(50);
    expect(data.scholarships.length).toBe(37);
    for (const c of data.cutoffs) expect(data.colleges.some((x) => x.id === c.c)).toBe(true);
  });
});

describe('chanceFor', () => {
  it('handles ranks, where lower is better', () => {
    expect(chanceFor('rank', 800, 1000)).toBe('Safe');
    expect(chanceFor('rank', 1000, 1000)).toBe('Good');
    expect(chanceFor('rank', 1100, 1000)).toBe('Reach');
    expect(chanceFor('rank', 1300, 1000)).toBe('Unlikely');
  });
  it('handles percentiles and scores, where higher is better', () => {
    expect(chanceFor('pct', 99, 97.5)).toBe('Safe');
    expect(chanceFor('pct', 97.5, 97.5)).toBe('Good');
    expect(chanceFor('pct', 96.8, 97.5)).toBe('Reach');
    expect(chanceFor('pct', 90, 97.5)).toBe('Unlikely');
    expect(chanceFor('score390', 300, 285)).toBe('Safe');
    expect(chanceFor('mark', 190, 196)).toBe('Unlikely');
  });
});

describe('predictor', () => {
  it('applies home and other state quotas', () => {
    const c = data.colleges[0];
    expect(quotaApplies('A', 'Anywhere', c)).toBe(true);
    expect(quotaApplies('H', c.state, c)).toBe(true);
    expect(quotaApplies('O', c.state, c)).toBe(false);
  });
  it('gives a top JEE Advanced rank good chances at IITs', () => {
    const preds = predictAll(student({ scores: { 'JEE Advanced': { rank: 50 } } }));
    expect(preds.length).toBeGreaterThan(10);
    expect(preds.every((p) => p.route === 'JoSAA (IIT)')).toBe(true);
    expect(preds.filter((p) => p.chance === 'Safe').length).toBeGreaterThan(5);
  });
  it('a weaker rank gets fewer safe options than a stronger one', () => {
    const safe = (rank: number) => predictAll(student({ scores: { 'JEE Main': { rank } } })).filter((p) => p.chance === 'Safe').length;
    expect(safe(2000)).toBeGreaterThan(safe(200000));
  });
  it('uses the category rank on the category row', () => {
    const iit = data.colleges.find((c) => c.kind === 'IIT')!;
    const open = predictCollege(student({ scores: { 'JEE Advanced': { rank: 9000 } } }), iit.id);
    const obc = predictCollege(student({ category: 'OBC', scores: { 'JEE Advanced': { rank: 9000, categoryRank: 1500 } } }), iit.id);
    expect(open && obc).toBeTruthy();
    const order = ['Safe', 'Good', 'Reach', 'Unlikely'];
    expect(order.indexOf(obc!.chance)).toBeLessThanOrEqual(order.indexOf(open!.chance));
  });
  it('returns nothing without a score', () => {
    expect(predictAll(student())).toHaveLength(0);
  });
});

describe('scholarships', () => {
  it('marks missing details as unknown, not as a fail', () => {
    const r = checkCond(['income_max', null, null, 250000, null], student());
    expect(r.ok).toBeNull();
  });
  it('matches a home state inside a list of states', () => {
    const cond = ['domicile_state', null, null, null, 'Assam, Manipur, Tripura'] as Parameters<typeof checkCond>[0];
    expect(checkCond(cond, student({ homeState: 'Manipur' })).ok).toBe(true);
    expect(checkCond(cond, student({ homeState: 'Bihar' })).ok).toBe(false);
  });
  it('checks a course list against the stream', () => {
    const sci = ['course', null, null, null, 'BSc, BS or Integrated MSc in natural and basic sciences'] as Parameters<typeof checkCond>[0];
    const engMed = ['course', null, null, null, 'BE/BTech or MBBS'] as Parameters<typeof checkCond>[0];
    expect(checkCond(sci, student({ stream: 'Medical' })).ok).toBe(false);
    expect(checkCond(sci, student({ stream: 'Sciences' })).ok).toBe(true);
    expect(checkCond(engMed, student({ stream: 'Medical' })).ok).toBe(true);
    expect(checkCond(engMed, student({ stream: 'Engineering' })).ok).toBe(true);
    expect(checkCond(engMed, student({ stream: 'Law' })).ok).toBe(false);
  });
  it('keeps state schemes to students of that state', () => {
    const res = evalAll(student({ homeState: 'Kerala', incomeInr: 100000, class12Pct: 92 }));
    for (const r of res) if (r.s.level === 'state' && r.s.state && r.s.state !== 'Kerala') expect(r.verdict).toBe('Not eligible');
  });
  it('finds more matches for a low-income high scorer', () => {
    const n = (p: Profile) => evalAll(p).filter((r) => r.verdict === 'Eligible').length;
    expect(n(student({ incomeInr: 150000, class12Pct: 95 }))).toBeGreaterThanOrEqual(n(student({ incomeInr: 5000000, class12Pct: 60 })));
  });
});

describe('chat', () => {
  it('reads exam, rank, category, state and budget', () => {
    const p = parse('JEE Main rank 25k OBC from Rajasthan, CSE under 15 lakh');
    expect(p).toMatchObject({ exam: 'JEE Main', rank: 25000, category: 'OBC', homeState: 'Rajasthan', budgetLakh: 15, headline: true, intent: 'recommend' });
  });
  it('reads a percentile', () => {
    expect(parse('MHT CET 96.5 percentile')).toMatchObject({ exam: 'MHT CET', percentile: 96.5 });
  });
  it('suggests colleges and offers to save the details', () => {
    const r = reply('JEE Main rank 15000 general', student());
    expect(r.colleges?.length).toBeGreaterThan(0);
    expect(r.chips).toContain('Save these details');
  });
  it('answers date questions', () => {
    expect(reply('when is JEE Main exam date', student()).text).toMatch(/JEE Main|don't have/);
  });
});

describe('freemium plan', () => {
  // The plan as it works when premium isn't open to everyone (lib/openAccess.ts).
  beforeEach(() => setPremiumOpen(false));
  afterEach(() => setPremiumOpen(true));
  const day = 86400000;
  it('starts in the trial with everything open', () => {
    const now = new Date('2026-12-11T10:00:00');
    const s = freshState(now);
    expect(planStatus(s, now).tier).toBe('trial');
    expect(canUse(s, 'predictor', now)).toBe(true);
  });
  it('moves to the free plan with daily limits after the trial', () => {
    const start = new Date('2026-12-01T10:00:00');
    const now = new Date(start.getTime() + 8 * day);
    let s = freshState(start);
    expect(planStatus(s, now).tier).toBe('free');
    expect(canUse(s, 'predictor', now)).toBe(false);
    for (let i = 0; i < s.settings.freeSearchesPerDay; i++) s = consume(s, 'searches', now);
    expect(canUse(s, 'search', now)).toBe(false);
    expect(canUse(s, 'chat', now)).toBe(true);
    const tomorrow = new Date(now.getTime() + day);
    expect(canUse(s, 'search', tomorrow)).toBe(true);
  });
  it('limits follows on the free plan', () => {
    const start = new Date('2026-12-01T10:00:00');
    const now = new Date(start.getTime() + 8 * day);
    const s = { ...freshState(start), follows: { exams: ['JEE Main', 'BITSAT', 'COMEDK'], colleges: [] } };
    expect(canUse(s, 'alerts', now)).toBe(false);
  });
  it('test-mode premium unlocks everything', () => {
    const start = new Date('2026-12-01T10:00:00');
    const now = new Date(start.getTime() + 8 * day);
    const s = activateDemoPremium(freshState(start), 'monthly', now);
    expect(planStatus(s, now).tier).toBe('premium');
    expect(canUse(s, 'scholarshipPredictor', now)).toBe(true);
  });
});

describe('chat with a state exam', () => {
  it('assumes the exam state when no home state is known', () => {
    const r = reply('MHT CET 97 percentile', null);
    expect(r.colleges?.length).toBeGreaterThan(0);
    expect(r.text).toContain('Maharashtra (assumed)');
  });
});
