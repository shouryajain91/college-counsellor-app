import { describe, expect, it } from 'vitest';
import { costAfterAid } from '../lib/aid';
import { campusFit, checkCond } from '../lib/scholarships';
import type { College, Profile, Scholarship, Tier } from '../lib/types';

const college = (over: Partial<College> = {}): College => ({
  id: 2311, name: 'Amity University', city: 'Gautam Budh Nagar', state: 'Uttar Pradesh', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: 20, ownership: null, kind: 'Other', feeYears: 4, tuitionYear: 400000, ...over,
});
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: {}, branches: [], class12Pct: 94, ...over,
});
const tier = (label: string, value: number, min: number, max: number, campus: string): Tier => ({
  label, type: 'pct_of_fee', value, period: 'year', applies: ['tuition'],
  conds: [['class12_pct', null, min, max, null], ['campus', null, null, null, campus]],
});
// Shaped like scheme 62 in the live data: Noida's own bands, and higher waivers at the other campuses.
const campusWise = (collegeId: number): Scholarship => ({ id: 62, name: 'Class 12 marks (campus-wise)', level: 'college', college_ids: [collegeId], tiers: [
  tier('Noida 95+', 100, 95, 100, 'Noida'), tier('Noida 90-94.99', 50, 90, 94.99, 'Noida'),
  tier('other campuses ~93+', 100, 93, 100, 'other campuses'), tier('other campuses ~88+', 50, 88, 92.99, 'other campuses'),
] });

describe('campus rules are settled from the college', () => {
  it('gives the Noida campus its own level, not the bigger one meant for other campuses', () => {
    const v = costAfterAid(college(), student(), [campusWise(2311)]);
    expect(v.lines).toHaveLength(1);
    expect(v.lines[0].tier.label).toBe('Noida 90-94.99');
    expect(v.lines[0].odds).toBe('Sure');
    expect(v.afterSure).toBe(2000000 - 800000);
  });

  it('gives another campus the other-campus level', () => {
    const jaipur = college({ id: 9001, name: 'Amity University, Jaipur', city: 'Jaipur', state: 'Rajasthan' });
    const v = costAfterAid(jaipur, student(), [campusWise(9001)]);
    expect(v.lines[0].tier.label).toBe('other campuses ~93+');
  });

  it('leaves a named campus within a city to the student, and a rule about their school to check', () => {
    const christ = college({ id: 2478, name: 'Christ University', city: 'Bengaluru', state: 'Karnataka' });
    expect(campusFit('Central Campus, Bengaluru', { college: christ })).toBeNull();
    expect(campusFit('Noida', { college: college() })).toBe(true);
    expect(campusFit('Noida', { college: college({ city: 'Patna', name: 'Amity University, Patna' }) })).toBe(false);
    const ngp: Scholarship = { id: 321, name: 'School student scholarship', level: 'college', college_ids: [2311], tiers: [
      { label: '25%', type: 'pct_of_fee', value: 25, period: 'year', conds: [['campus', null, null, null, 'Studied at NGP School']] }] };
    const v = costAfterAid(college(), student(), [ngp]);
    expect(v.lines[0].odds).toBe('Check');
  });

  it('marks a marks-based level likely, not sure, while the student is still in Class 12', () => {
    const v = costAfterAid(college(), student({ classLevel: '12' }), [campusWise(2311)]);
    expect(v.lines[0].odds).toBe('Likely');
    expect(v.lines[0].why).toMatch(/Class 12 result matches/);
    expect(v.afterSure).toBe(2000000);
    expect(v.afterLikely).toBe(1200000);
  });

  it('does not read a Class 11 student\'s Class 10 marks as Class 12 marks', () => {
    expect(checkCond(['class12_pct', null, 90, 100, null], student({ classLevel: '11', class12Pct: 95 })).ok).toBeNull();
    expect(checkCond(['class10_pct', null, 90, 100, null], student({ classLevel: '11', class12Pct: 95 })).ok).toBe(true);
  });
});
