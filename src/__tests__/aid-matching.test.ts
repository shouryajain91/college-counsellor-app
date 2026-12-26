// The matching faults Shourya asked to have fixed (26 Dec): awards counted for more than they pay, marks read as
// percentiles, grade rules blocking an award at entry, groups the profile doesn't know, and one UT spelled two ways.
import { describe, expect, it } from 'vitest';
import { costAfterAid, missingFields, saving, schemesAt } from '../lib/aid';
import { categoryFit, checkCond, describeTier, evalScholarship, evalTier, isRenewal } from '../lib/scholarships';
import { stateName } from '../lib/data';
import { toCollege, toScholarship } from '../lib/live';
import type { College, Cond, Profile, Scholarship, Tier } from '../lib/types';

const college = (over: Partial<College> = {}): College => ({
  id: 7, name: 'Test Institute of Technology', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', feeYears: 4, tuitionYear: 200000, ...over,
});
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: 'other', homeState: 'Maharashtra', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 4000, percentile: 99 } }, branches: [], incomeInr: 250000, class12Pct: 88, ...over,
});
const tier = (over: Partial<Tier>): Tier => ({ label: '', type: 'pct_of_fee', value: 50, period: 'year', conds: [], applies: ['tuition'], ...over });
const cond = (field: string, over: Partial<{ exam: string; min: number; max: number; text: string }> = {}): Cond => [field, over.exam ?? null, over.min ?? null, over.max ?? null, over.text ?? null];
const own = (tiers: Tier[], over: Partial<Scholarship> = {}): Scholarship => ({ id: 1, name: 'Merit scholarship', level: 'college', college_ids: [7], tiers, ...over });

describe('an award counts for as long as it is paid', () => {
  it('counts a first-year or one-time award once', () => {
    expect(saving(tier({ type: 'fixed_inr', value: 10000, period: 'first_year' }), college()).save).toBe(10000);
    expect(saving(tier({ type: 'fixed_inr', value: 10000, period: 'one_time' }), college()).save).toBe(10000);
    expect(saving(tier({ type: 'fixed_inr', value: 10000, period: 'semester' }), college()).save).toBe(80000);
    expect(saving(tier({ value: 50, period: 'first_year' }), college()).save).toBe(100000);
    expect(saving(tier({ type: 'inr_per_month', value: 1000, period: 'first_year' }), college()).save).toBe(10000);
  });
  it('takes a one-time share of fees on the first semester, not the whole course', () => {
    expect(saving(tier({ value: 50, period: 'one_time' }), college()).save).toBe(50000);
    expect(saving(tier({ value: 50, period: 'semester' }), college()).save).toBe(400000);
  });
  it('reads a fee set per semester twice a year', () => {
    expect(saving(tier({ type: 'fee_becomes_inr', value: 75000, period: 'semester' }), college()).save).toBe(200000);
    expect(saving(tier({ type: 'fee_becomes_inr', value: 75000 }), college()).save).toBe(500000);
    expect(saving(tier({ type: 'fee_becomes_inr', value: 75000, period: 'first_year' }), college()).save).toBe(125000);
  });
  it('keeps hostel money out of the course fee, but not a stipend', () => {
    const v = costAfterAid(college(), student(), [own([tier({ type: 'fixed_inr', value: 60000, applies: ['hostel_room', 'mess'] })])]);
    expect(v.lines[0].odds).toBe('Sure');
    expect(v.lines[0].counted).toBe(false);
    expect(v.afterLikely).toBe(800000);
    expect(costAfterAid(college(), student(), [own([tier({ type: 'fixed_inr', value: 60000, applies: ['living'] })])]).afterSure).toBe(560000);
  });
  it('says the amount in plain words', () => {
    expect(describeTier(tier({ type: 'fixed_inr', value: 10000, period: 'first_year' }))).toBe('₹10,000 in first year');
    expect(describeTier(tier({ type: 'fixed_inr', value: 10000, period: 'one_time' }))).toBe('₹10,000 once');
    expect(describeTier(tier({ type: 'in_kind', value: null, label: 'A laptop' }))).not.toMatch(/loan/i);
  });
});

describe('awards picked among applicants', () => {
  const top: Scholarship = { id: 2, name: 'Top Class Education Scheme for SC students', level: 'central', tiers: [tier({ value: 100, conds: [cond('category', { text: 'SC' })] })] };
  it('never lower the cost', () => {
    const v = costAfterAid(college(), student({ category: 'SC' }), [top]);
    expect(v.lines[0].odds).toBe('Apply');
    expect(v.lines[0].counted).toBe(false);
    expect(v.afterLikely).toBe(v.fee);
  });
  it('includes a college level that goes to a set number of students', () => {
    const at = (label: string) => costAfterAid(college(), student(), [own([tier({ value: 100, label })])]).lines[0].odds;
    expect(at('JEE rank up to 5,000, top 3 students')).toBe('Apply');
    expect(at('12th 80 or more (5 awards)')).toBe('Apply');
    expect(at('Class 12, 90% or more')).toBe('Sure');
  });
  it('does not mistake other words for a trust\'s name', () => {
    expect(costAfterAid(college(), student(), [own([tier({})], { name: 'Public school students scholarship' })]).lines[0].odds).toBe('Sure');
  });
});

describe('grade rules for later years', () => {
  const keep = tier({ value: 50, conds: [cond('rank', { exam: 'JEE Main', max: 5000 }), cond('cgpa_continuing', { min: 7.5, text: 'CGPA of 7.5 each year' })] });
  const won = tier({ value: 50, conds: [cond('cgpa_continuing', { text: 'First in the programme, CGPA 8.5 or more' })] });
  it('no longer block an award the student qualifies for on entry', () => {
    expect(isRenewal(keep.conds[1], keep)).toBe(true);
    const r = evalTier(keep, student());
    expect(r.verdict).toBe('Eligible');
    expect(r.reasons).toContain('to keep it: CGPA of 7.5 each year');
    const v = costAfterAid(college(), student(), [own([keep])]);
    expect(v.lines[0].odds).toBe('Likely'); // the later years hang on grades nobody has yet
    expect(v.lines[0].counted).toBe(true);
    expect(v.afterSure).toBe(800000);
    expect(v.afterLikely).toBe(400000);
  });
  it('still hold back an award won on college results', () => {
    expect(isRenewal(won.conds[0], won)).toBe(false);
    expect(costAfterAid(college(), student(), [own([won])]).lines[0].odds).toBe('Check');
    const second = tier({ conds: [cond('class12_pct', { min: 80 }), cond('year_of_study', { text: 'Second year onwards' }), cond('cgpa_continuing', { text: 'CGPA 8 each year' })] });
    expect(costAfterAid(college(), student(), [own([second])]).lines[0].odds).toBe('Check');
  });
  it('lets a bigger likely award take the place of a small sure one, never both', () => {
    const small = own([tier({ value: 10, period: 'first_year' })], { id: 9, name: 'Welcome waiver' });
    const v = costAfterAid(college(), student(), [own([keep]), small]);
    expect(v.afterSure).toBe(780000);
    expect(v.afterLikely).toBe(400000);
    expect(v.lines.find((l) => l.s.id === 9)!.replaced).toBe(true);
  });
});

describe('rules the profile cannot settle', () => {
  it('does not read Class 12 marks as a board percentile', () => {
    const r = checkCond(cond('class12_board_percentile', { min: 80, max: 100 }), student({ class12Pct: 95 }));
    expect(r.ok).toBeNull();
    expect(r.why).toBe('whether you are in the top 20% of your Class 12 board');
    const csss: Scholarship = { id: 3, name: 'State merit scheme', level: 'central', tiers: [tier({ conds: [cond('class12_board_percentile', { min: 80 })] })] };
    expect(missingFields(costAfterAid(college(), student({ class12Pct: undefined }), [csss]).lines, student({ class12Pct: undefined })).size).toBe(0);
  });
  it('asks about groups it does not know, instead of ruling the student out', () => {
    expect(categoryFit('Minority', 'OPEN')).toBe('Minority');
    expect(categoryFit('SC, ST, Muslim', 'OPEN')).toBe('Muslim');
    expect(categoryFit('SC, ST, Muslim', 'SC')).toBe(true);
    expect(categoryFit('SBC, VJNT (non-creamy)', 'OBC')).toBe('SBC or VJNT (non-creamy)');
    expect(categoryFit('SBC, VJNT (non-creamy)', 'SC')).toBe(false);
    expect(categoryFit('OC, BC', 'OPEN')).toBe(true);
    expect(categoryFit('OC, BC', 'OBC')).toBe(true);
    expect(categoryFit('OBC (BC, MBC, DNC)', 'OBC')).toBe(true);
    expect(categoryFit('OBC (BC, MBC, DNC)', 'OPEN')).toBe(false);
    expect(categoryFit('OBC (Category-1)', 'OBC')).toBe('OBC (Category-1)');
    expect(categoryFit('Not SC, ST or OBC', 'ST')).toBe(false);
    expect(categoryFit('Not SC, ST or OBC', 'OPEN')).toBe(true);
    expect(categoryFit('EWS', 'OPEN')).toBe(false);
    expect(categoryFit('SC,ST', 'EWS')).toBe(false);
    expect(checkCond(cond('category', { text: 'Jain' }), student()).ok).toBeNull();
  });
  it('leaves a course outside the student\'s stream words to check', () => {
    expect(costAfterAid(college(), student(), [own([tier({ conds: [cond('course', { text: 'B.Pharm' })] })])]).lines[0].odds).toBe('Check');
    expect(checkCond(cond('course', { text: 'undergraduate programmes' }), student()).ok).toBe(true);
    expect(checkCond(cond('course', { text: 'MTech' }), student()).ok).toBe(false);
  });
  it('gives the day scholars\' level only to day scholars', () => {
    const rule = cond('category', { text: 'ST' });
    const s = own([tier({ type: 'fixed_inr', value: 9000, conds: [rule, cond('hosteller', { text: 'yes' })] }), tier({ type: 'fixed_inr', value: 5000, conds: [rule] })]);
    const r = evalScholarship(s, student({ category: 'ST', hosteller: true }), college());
    expect(r.tiers.map((t) => t.verdict)).toEqual(['Eligible', 'Not eligible']);
    expect(evalScholarship(s, student({ category: 'ST', hosteller: false }), college()).best!.tier.value).toBe(5000);
  });
  it('puts all of the fee ahead of a grant with a bigger number', () => {
    const s = own([tier({ type: 'fixed_inr', value: 45000, period: 'one_time' }), tier({ value: 100 })]);
    expect(evalScholarship(s, student(), college()).best!.tier.value).toBe(100);
  });
});

describe('Puducherry', () => {
  it('is one place however it is spelled', () => {
    expect(stateName('Puducherry')).toBe('Pondicherry');
    expect(stateName('Punjab')).toBe('Punjab');
    const c = toCollege({ id: 1, name: 'X', city: 'Puducherry', state: 'Puducherry', tier: null, nirf: null, nirf_rank: null, median_salary_lpa: null, placement_pct: null, fee_4yr_lakh: 4 });
    expect(c.state).toBe('Pondicherry');
    const s = toScholarship({ id: 5, name: 'Fee help', level: 'state', state: 'Puducherry', college_id: null, tiers: [] })!;
    expect(schemesAt(c, student({ homeState: 'Pondicherry' }), [s])).toHaveLength(1);
    expect(checkCond(cond('domicile_state', { text: 'Odisha, Puducherry' }), student({ homeState: 'Pondicherry' })).ok).toBe(true);
  });
});
