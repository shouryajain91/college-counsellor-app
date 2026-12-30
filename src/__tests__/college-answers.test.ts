import { describe, expect, it } from 'vitest';
import { setCollegeCourses } from '../lib/data';
import type { College, Cutoff, Profile } from '../lib/types';
import { ownChances, passes, pickRungs, trySpec, type Rung } from '../lib/getIn';
import { feeBySeat, feeRange, feesFor, mainFee, naacOld, naacWhen, nbaLines, parseTrust, pricedWith } from '../lib/trust';

const rungs = (n: number): Rung[] => Array.from({ length: n }, (_, i) => ({ name: `B${i}`, v: 5000 + i * 3000 }));

describe('can I get in', () => {
  it('reads ranks as lower is better, percentiles and marks as higher', () => {
    expect(passes('rank', 100, 100)).toBe(true);
    expect(passes('rank', 101, 100)).toBe(false);
    expect(passes('pct', 98, 97.5)).toBe(true);
    expect(passes('mark', 90, 91)).toBe(false);
  });
  it('shows five courses with the hardest, the easiest and the student\'s own', () => {
    const got = pickRungs(rungs(18), 'B7');
    expect(got).toHaveLength(5);
    expect(got.map((r) => r.name)).toEqual(expect.arrayContaining(['B0', 'B7', 'B17']));
    expect(pickRungs(rungs(3), null)).toHaveLength(3);
  });
  it('gives the slider a range that covers every closing, in both directions', () => {
    const r = trySpec(rungs(18), 'rank');
    expect(r.min).toBeLessThanOrEqual(5000);
    expect(r.max).toBeGreaterThanOrEqual(56000);
    expect(r.start).toBeGreaterThan(r.min);
    const p = trySpec([{ name: 'a', v: 99.2 }, { name: 'b', v: 91 }], 'pct');
    expect(p.min).toBeLessThan(91);
    expect(p.max).toBe(100);
  });
});

const fee = (over: object) => ({ courses: 'B.Tech (all branches)', type: 'Engineering', years: 4, quota: 'all', year: '2026-27', first: 250000, total: 1100000, tuition: 170000, parts: [{ name: 'Tuition fee', amount: 170000 }, { name: 'Joining fee', amount: 1000, per: 'once' }], source: 'Sample Site', official: false, ...over });
describe('can I trust it, and fees with sources', () => {
  it('survives an empty or broken answer', () => {
    for (const x of [null, undefined, {}, [], 'no', { naac: {}, nba: 'x', fees: [{}], hostel: [{}] }]) {
      const t = parseTrust(x);
      expect(t.naac ?? null).toBeNull();
      expect(t.fees).toEqual([]);
      expect(t.hostel).toEqual([]);
    }
  });
  it('names one fee only when it holds for everyone, and a range when it differs by course', () => {
    expect(mainFee(parseTrust({ fees: [fee({})] }), 'Engineering')?.total).toBe(1100000);
    expect(mainFee(parseTrust({ fees: [fee({ quota: 'management' })] }), 'Engineering')).toBeNull();
    const two = parseTrust({ fees: [fee({}), fee({ courses: 'B.Tech CSE', total: 1900000 }), fee({ year: '2025-26', total: 900000 })] });
    expect(feesFor(two, 'Engineering')).toHaveLength(2);
    expect(feeRange(two, 'Engineering')?.low.total).toBe(1100000);
    expect(feeRange(two, 'Engineering')?.high.total).toBe(1900000);
  });
  it('lists what each seat pays when one fee does not hold for everyone', () => {
    const t = parseTrust({ fees: [fee({ quota: 'government (KCET)', total: 529640 }), fee({ quota: 'COMEDK', total: 1326840 }), fee({ quota: 'management', total: null, first: null, tuition: 700000 }), fee({ quota: 'management', total: null, first: null, tuition: 3600000 })] });
    expect(feeBySeat(t, 'Engineering').map((x) => [x.seat, x.total ?? x.first])).toEqual([['Government seats (KCET)', 529640], ['COMEDK', 1326840], ['Management seats', 700000]]);
    expect(feeBySeat(parseTrust({ fees: [fee({}), fee({ total: 1 })] }), 'Engineering')).toEqual([]);
  });
  it('uses that one fee for every figure on the page, and leaves the college alone without it', () => {
    const c = { id: 1, fee4yLakh: 14.4 } as College;
    expect(pricedWith(c, parseTrust({ fees: [fee({})] }), 'Engineering')).toMatchObject({ fee4yLakh: 11, feeYears: 4, tuitionYear: 170000 });
    expect(pricedWith(c, parseTrust({}), 'Engineering')).toBe(c);
  });
  it('never shows a B.Tech fee to a law student', () => {
    expect(feesFor(parseTrust({ fees: [fee({})] }), 'Law')).toEqual([]);
  });
  it('lists running NBA approvals, bachelor\'s first, and drops lapsed ones', () => {
    const t = parseTrust({ naac: { grade: 'A+', cgpa: 3.47, on: '2025-06-14', part: false }, nba: [
      { program: 'Civil Engineering', level: 'UG', till: '2027-06-30' }, { program: 'Power Systems', level: 'PG', till: '2028-06-30' }, { program: 'Old Engineering', level: 'UG', till: '2025-06-30' }] });
    expect(nbaLines(t, new Date(2026, 11, 30))).toEqual([{ till: 'June 2027', courses: 'Civil Engineering' }]);
    expect(naacWhen(t.naac!)).toBe('June 2025');
    expect(naacOld(t.naac!, new Date(2026, 11, 30))).toBe(false);
    expect(naacOld({ ...t.naac!, on: '2019-07-15' }, new Date(2026, 11, 30))).toBe(true);
  });
});

describe('which fees speak for the page', () => {
  it('leaves out master\'s courses, knows an ordinary seat by any name, and puts MBBS first at a medical college', () => {
    const t = parseTrust({ fees: [fee({ quota: 'General category' }), fee({ courses: 'M.Tech (all)', total: 300000 })] });
    expect(mainFee(t, 'Engineering')?.total).toBe(1100000);
    const med = parseTrust({ fees: [fee({ courses: 'B.Sc (Hons) Nursing', type: 'Medical', total: 2420 }), fee({ courses: 'MBBS', type: 'Medical', total: 6790 })] });
    expect(mainFee(med, 'Medical')?.total).toBe(6790);
  });
  it('shows one fee when every course costs the same', () => {
    const t = parseTrust({ fees: [fee({ courses: 'BBA' }), fee({ courses: 'B.Com' })].map((x) => ({ ...x, type: 'Commerce and arts' })) });
    expect(feeRange(t, 'Commerce')).toBeNull();
    expect(mainFee(t, 'Commerce')?.total).toBe(1100000);
  });
  it('lists seats Indian students get before NRI and foreign ones', () => {
    const t = parseTrust({ fees: [fee({ quota: 'NRI', total: 4000000 }), fee({ quota: 'SC / ST', total: 300000 }), fee({ quota: 'general' })] });
    expect(feeBySeat(t, 'Engineering').map((x) => x.seat)).toEqual(['General seats', 'SC / ST', 'NRI']);
  });
});

describe('the chance named on the page', () => {
  it('is for each branch the student picked, by that branch\'s own closing', () => {
    setCollegeCourses(138, [['Computer Science and Engineering', 14806], ['Mechanical Engineering', 57589], ['Bio-Technology', 88822]].map(([n, v]) => ({ c: 138, r: 'JAC Delhi', k: 'OPEN', q: 'H', n: n as string, v: v as number })));
    const row = { c: 138, r: 'JAC Delhi', k: 'OPEN', q: 'H', m: 44534, s: 14806, a: 88822 } as unknown as Cutoff;
    const got = ownChances(row, { branches: ['Computer Science', 'Mechanical'] } as Profile, 30000);
    expect(got[0].name).toContain('Computer Science');
    expect(['Reach', 'Unlikely']).toContain(got[0].chance);
    expect(got[1]?.chance).toBe('Safe');
  });
});
