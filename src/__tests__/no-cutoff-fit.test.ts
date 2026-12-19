import { describe, expect, it } from 'vitest';
import { fitsWithoutCutoff } from '../lib/why';
import type { College, Profile } from '../lib/types';

const college = (id: number, over: Partial<College> = {}): College => ({
  id, name: 'Test College', city: 'Hyderabad', state: 'Telangana', tier: '', nirf: null, nirfBand: null,
  salaryLpa: 12, placementPct: null, fee4yLakh: 14, ownership: null, kind: 'Other', ...over,
});
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Telangana', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 5000 } }, branches: [], ...over,
});

describe('why a college fits when it publishes no cutoff', () => {
  it('says there is no cutoff first, then sets the score against the reported closing rank', () => {
    const f = fitsWithoutCutoff(student(), college(2270), ['JEE Main']); // IIIT Hyderabad: reported closing ranks only
    expect(f.lead).toMatch(/publishes no cutoff, so we can't give you a chance/);
    const rough = f.reasons.find((r) => r.kind === 'chance')!;
    expect(rough.text).toContain('about 6,304');
    expect(rough.tone).not.toBe('warn');
    const far = fitsWithoutCutoff(student({ scores: { 'JEE Main': { status: 'taken', rank: 200000 } } }), college(2270), ['JEE Main']);
    expect(far.reasons.find((r) => r.kind === 'chance')!.tone).toBe('warn');
  });

  it('checks the class 12 rule and keeps the reasons that do not depend on getting in', () => {
    const f = fitsWithoutCutoff(student({ class12Pct: 55, budgetLakh: 20 }), college(2270), ['JEE Main']);
    expect(f.reasons.some((r) => r.tone === 'warn' && r.text.includes('60%'))).toBe(true);
    expect(f.reasons.some((r) => r.kind === 'budget' && r.tone === 'good')).toBe(true);
    expect(f.reasons.some((r) => r.kind === 'home')).toBe(true);
    expect(f.reasons.some((r) => r.kind === 'salary')).toBe(true);
  });

  it('asks for the college\'s own test when the student has no score in it', () => {
    const f = fitsWithoutCutoff(student(), college(2331, { state: 'Odisha' }), []); // KIIT picks by KIITEE
    expect(f.reasons.some((r) => r.text.includes("You'd need to take KIITEE"))).toBe(true);
    expect(f.reasons.some((r) => r.text.includes('Rough guide, not a cutoff'))).toBe(true);
  });

  it('falls back to the plain no-cutoff note for colleges with no researched guide', () => {
    const f = fitsWithoutCutoff(student({ scores: { 'MHT-CET': { status: 'taken', percentile: 95 } } }), college(999999), ['MHT-CET']);
    expect(f.lead).toMatch(/No cutoff is published/);
    expect(f.reasons[0].text).toContain('MHT-CET');
  });
});
