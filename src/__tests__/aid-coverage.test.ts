import { describe, expect, it } from 'vitest';
import { costAfterAid, schemesAt } from '../lib/aid';
import { checkCond, coverageAt, evalScholarship, fitsStream } from '../lib/scholarships';
import { splitTerms, termsIn } from '../lib/schemeWords';
import type { College, Coverage, Profile, Scholarship, Tier } from '../lib/types';

const college = (over: Partial<College> = {}): College => ({
  id: 138, name: 'Delhi Technological University', city: 'Delhi', state: 'Delhi', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', feeYears: 4, tuitionYear: 200000, ...over,
});
const iitDelhi = college({ id: 3, name: 'Indian Institute of Technology Delhi' });
const otherDelhi = college({ id: 9999, name: 'Some Delhi College' });
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: 'other', homeState: 'Delhi', category: 'SC', gender: 'female',
  scores: {}, branches: [], incomeInr: 200000, class12Pct: 57, ...over,
});
const tier = (over: Partial<Tier>): Tier => ({ label: '', type: 'pct_of_fee', value: 50, period: 'year', applies: ['tuition'], conds: [], ...over });
const cover = (over: Partial<Coverage>): Coverage => ({ scope: 'kind', who: 'Delhi state universities', yes: [], no: [], ask: [], ...over });

// Delhi's merit-cum-means scheme, as Shourya saw it wrongly offered at IIT Delhi (26 Dec).
const delhi: Scholarship = { id: 204, name: 'Delhi Merit-cum-Means Linked Financial Assistance Scheme', level: 'state', state: 'Delhi', tiers: [
  tier({ label: 'NFSA (food security) card holders', value: 100, conds: [['class12_pct', null, 60, null, null], ['nfsa_card', null, null, null, 'yes']] }),
  tier({ label: 'income up to Rs 2.5 lakh', value: 50, conds: [['class12_pct', null, 60, null, null], ['income_inr', null, null, 250000, null]] }),
], cover: cover({ yes: [138], no: [3], relax: [{ field: 'class12_pct', category: 'SC,ST', min: 55 }] }) };

describe('which colleges a scheme covers', () => {
  it('says yes, no or ask from the official rules', () => {
    expect(coverageAt(delhi, college())).toBe('yes');
    expect(coverageAt(delhi, iitDelhi)).toBe('no');
    expect(coverageAt(delhi, otherDelhi)).toBe('ask');
    expect(coverageAt({ ...delhi, cover: undefined }, iitDelhi)).toBeNull();
    const list: Scholarship = { ...delhi, level: 'central', state: undefined, cover: cover({ scope: 'list', yes: [138], ask: [77] }) };
    expect(coverageAt(list, college())).toBe('yes');
    expect(coverageAt(list, college({ id: 77 }))).toBe('ask');
    expect(coverageAt(list, otherDelhi)).toBe('no');
    expect(coverageAt({ ...delhi, cover: cover({ scope: 'any' }) }, otherDelhi)).toBe('yes');
  });

  it('drops a scheme where the rules leave the college out, and marks an unsure one to check', () => {
    expect(schemesAt(iitDelhi, student(), [delhi])).toEqual([]);
    expect(schemesAt(college(), student(), [delhi]).map((s) => s.id)).toEqual([204]);
    const v = costAfterAid(otherDelhi, student(), [delhi]);
    expect(v.lines[0].odds).toBe('Check');
    expect(v.lines[0].why).toBe('whether this college is covered');
    expect(v.lines[0].counted).toBe(false);
  });

  it('pays for study outside the state only where the scheme says so', () => {
    const away = college({ id: 51, state: 'Telangana' });
    expect(schemesAt(away, student(), [delhi])).toEqual([]);
    const mp: Scholarship = { ...delhi, id: 111, state: 'Delhi', cover: cover({ outside: true, yes: [51] }) };
    expect(schemesAt(away, student(), [mp]).map((s) => s.id)).toEqual([111]);
    expect(coverageAt(mp, college({ id: 52, state: 'Gujarat' }))).toBe('ask');
  });

  it('hides a scheme that gives no new awards', () => {
    expect(fitsStream({ ...delhi, cover: cover({ scope: 'closed' }) }, student())).toBe(false);
  });
});

describe('rules in plain words', () => {
  it('uses the lower marks a scheme sets for SC/ST students', () => {
    const r = evalScholarship(delhi, student(), college());
    expect(r.tiers[1].verdict).toBe('Eligible');
    expect(checkCond(['class12_pct', null, 60, null, null], student(), { scheme: delhi }).why).toBe('55%+ in Class 12 for SC students');
    expect(checkCond(['class12_pct', null, 60, null, null], student({ category: 'OPEN' }), { scheme: delhi }).ok).toBe(false);
    const v = costAfterAid(college(), student(), [delhi]);
    expect(v.lines[0].odds).toBe('Sure');
    expect(v.lines[0].counted).toBe(true);
  });

  it('reads the ration card answer for NFSA and BPL rules', () => {
    const nfsa: Parameters<typeof checkCond>[0] = ['nfsa_card', null, null, null, 'yes'];
    expect(checkCond(nfsa, student()).ok).toBeNull();
    expect(checkCond(nfsa, student()).why).toBe('an NFSA ration card');
    expect(checkCond(nfsa, student({ rationCard: 'nfsa' })).ok).toBe(true);
    expect(checkCond(nfsa, student({ rationCard: 'none' })).ok).toBe(false);
    expect(checkCond(['bpl_card', null, null, null, 'yes'], student({ rationCard: 'both' })).ok).toBe(true);
    expect(checkCond(['bpl_card', null, null, null, 'yes'], student({ rationCard: 'nfsa' })).ok).toBeNull();
  });

  it('names no raw field in a rule it cannot check', () => {
    expect(checkCond(['sibling_enrolled', null, null, null, 'yes'], student()).why).toBe('a brother or sister studying there');
    expect(checkCond(['board', null, null, null, 'AP Board'], student()).why).toBe('AP Board (school board)');
    expect(checkCond(['income_certificate', null, null, null, 'required (limit not in source)'], student()).why).not.toMatch(/_/);
  });

  it('finds the short forms a card shows so each can be spelled out', () => {
    expect(termsIn('Pays tuition for SC/ST students at AICTE-approved colleges, not IITs')).toEqual(['SC', 'ST', 'AICTE', 'IIT']);
    expect(termsIn('SCOPE of the scheme')).toEqual([]);
    expect(splitTerms('IITs and NFSA').filter((x) => x.term).map((x) => x.text)).toEqual(['IITs', 'NFSA']);
  });
});

describe('college-type rules', () => {
  it('are settled by the official list where it names the college', () => {
    const top: Scholarship = { id: 193, name: 'Top Class Education Scheme for SC students', level: 'central', tiers: [
      tier({ value: 100, conds: [['category', null, null, null, 'SC'], ['institution_type', null, null, null, 'notified institutions']] }),
    ], cover: cover({ scope: 'list', yes: [3] }) };
    expect(checkCond(['institution_type', null, null, null, 'notified institutions'], student(), { scheme: top, college: iitDelhi }).ok).toBe(true);
    expect(costAfterAid(iitDelhi, student(), [top]).lines[0].why).not.toMatch(/counts as/);
    expect(schemesAt(college({ id: 4444 }), student(), [top])).toEqual([]);
  });
});
