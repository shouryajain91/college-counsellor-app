import { describe, expect, it } from 'vitest';
import { costAfterAid, missingFields, rupees, saving, schemesAt, tuitionUnknown } from '../lib/aid';
import { checkCond } from '../lib/scholarships';
import type { College, Profile, Scholarship, Tier } from '../lib/types';

const college = (over: Partial<College> = {}): College => ({
  id: 7, name: 'Test Institute of Technology', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', feeYears: 4, ...over,
});
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Maharashtra', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', percentile: 96 } }, branches: [], incomeInr: 250000, class12Pct: 88, ...over,
});
const tier = (over: Partial<Tier>): Tier => ({ label: '', type: 'pct_of_fee', value: 50, period: 'year', conds: [], ...over });

const merit: Scholarship = { id: 1, name: 'JEE Main percentile scholarship', level: 'college', college_ids: [7], tiers: [
  tier({ label: '95+', value: 50, conds: [['percentile', 'JEE Main', 95, 100, null]] }),
  tier({ label: '99+', value: 100, conds: [['percentile', 'JEE Main', 99, 100, null]] }),
] };
const otherCollege: Scholarship = { id: 2, name: 'Elsewhere', level: 'college', college_ids: [99], tiers: [tier({})] };
const ebc: Scholarship = { id: 3, name: 'State EBC fee scheme', level: 'state', state: 'Maharashtra', tiers: [
  tier({ value: 50, conds: [['income_inr', null, null, 800000, null]] }),
] };
const pragati: Scholarship = { id: 4, name: 'AICTE Pragati Scholarship for Girls (degree)', level: 'central', tiers: [
  tier({ type: 'fixed_inr', value: 50000, conds: [['gender', null, null, null, 'female'], ['income_inr', null, null, 800000, null]] }),
] };
const defence: Scholarship = { id: 5, name: 'Defence ward waiver', level: 'college', college_ids: [7], tiers: [
  tier({ value: 25, conds: [['defence_ward', null, null, null, 'yes']] }),
] };
const gujarat: Scholarship = { id: 6, name: 'Gujarat scheme', level: 'state', state: 'Gujarat', tiers: [tier({})] };
const all = [merit, otherCollege, ebc, pragati, defence, gujarat];

describe('cost after scholarships', () => {
  it('takes only this college, central schemes and the home state when the college is in it', () => {
    expect(schemesAt(college(), student(), all).map((s) => s.id).sort()).toEqual([1, 3, 4, 5]);
    expect(schemesAt(college({ state: 'Karnataka' }), student(), all).map((s) => s.id).sort()).toEqual([1, 4, 5]);
  });

  it('works savings out over the course, on tuition when known', () => {
    expect(saving(tier({ value: 50 }), college()).save).toBe(400000);
    expect(saving(tier({ value: 50 }), college()).upTo).toBe(true);
    expect(saving(tier({ value: 50 }), college({ tuitionYear: 150000 }))).toEqual({ save: 300000, upTo: false });
    expect(saving(tier({ type: 'fixed_inr', value: 50000 }), college()).save).toBe(200000);
    expect(saving(tier({ type: 'unknown', value: null }), college()).save).toBeNull();
  });

  it('counts one college and one government scheme, sure before likely', () => {
    const v = costAfterAid(college({ tuitionYear: 200000 }), student(), all);
    const byId = new Map(v.lines.map((l) => [l.s.id, l]));
    expect(byId.get(1)!.odds).toBe('Sure');
    expect(byId.get(1)!.tier.label).toBe('95+');
    expect(byId.get(3)!.odds).toBe('Sure');
    expect(byId.get(4)!.odds).toBe('Apply'); // Pragati picks among applicants, so it never lowers the cost
    expect(byId.get(5)!.odds).toBe('Check'); // defence family not answered
    expect(v.lines.filter((l) => l.counted).map((l) => l.s.id).sort()).toEqual([1, 3]);
    expect(v.afterSure).toBe(0); // 50% + 50% of the course fee
    expect(missingFields(v.lines, student())).toEqual(new Set(['defence']));
  });

  it('marks a scheme on an estimated score as likely, and drops what the student fails', () => {
    const p = student({ scores: { 'JEE Main': { status: 'upcoming', percentile: 99.5 } }, incomeInr: 1500000 });
    const v = costAfterAid(college({ tuitionYear: 200000 }), p, all);
    const m = v.lines.find((l) => l.s.id === 1)!;
    expect(m.odds).toBe('Likely');
    expect(m.tier.label).toBe('99+');
    expect(v.lines.some((l) => l.s.id === 3)).toBe(false);
    expect(v.afterSure).toBe(800000);
    expect(v.afterLikely).toBe(0);
  });

  it('reads the new profile answers', () => {
    expect(checkCond(['defence_ward', null, null, null, 'yes'], student({ defenceWard: true })).ok).toBe(true);
    expect(checkCond(['defence_ward', null, null, null, 'ward of a martyr'], student({ defenceWard: true })).ok).toBeNull();
    expect(checkCond(['defence_ward', null, null, null, 'ward of a martyr'], student({ defenceWard: false })).ok).toBe(false);
    expect(checkCond(['govt_school', null, null, null, 'Class 6-12 in govt schools'], student({ govtSchool: true })).ok).toBe(true);
    expect(checkCond(['class12_pcm_pct', null, 85, 100, null], student({ class12PcmPct: 80 })).ok).toBe(false);
    expect(checkCond(['class12_pcm_pct', null, 85, 100, null], student()).ok).toBeNull();
  });

  it('keeps "up to" tuition waivers and college-type rules out of the figure', () => {
    const tfw: Scholarship = { id: 8, name: 'Tuition waiver', level: 'central', tiers: [
      tier({ value: 100, conds: [['income_inr', null, null, 800000, null], ['institution_type', null, null, null, 'AICTE-approved']] }),
    ] };
    const quota: Scholarship = { id: 9, name: 'Quota waiver', level: 'central', tiers: [tier({ value: 100, conds: [['admission_route', null, null, null, 'TFW seat']] })] };
    const v = costAfterAid(college(), student({ gender: 'male' }), [tfw, quota]);
    const t = v.lines.find((l) => l.s.id === 8)!;
    expect(t.odds).toBe('Likely');
    expect(t.why).toBe('if the college counts as AICTE-approved');
    expect(t.upTo).toBe(true);
    expect(t.counted).toBe(false);
    expect(v.lines.find((l) => l.s.id === 9)!.odds).toBe('Check');
    expect(v.afterLikely).toBe(800000);
    expect(tuitionUnknown(v)).toBe(true);
  });

  it('says rupees the way the app does', () => {
    expect(rupees(320000)).toBe('₹3.2 lakh');
    expect(rupees(45000)).toBe('₹45,000');
  });
});
