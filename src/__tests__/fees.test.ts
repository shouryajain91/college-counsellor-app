import { describe, expect, it } from 'vitest';
import { feeAmount, feeChip, feeSourceLine, feeWords } from '../lib/fees';
import { applyFees } from '../lib/live';
import type { College } from '../lib/types';

const college = (over: Partial<College> = {}): College => ({
  id: 1, name: 'Test College', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: null, ownership: null, kind: 'Other', ...over,
});

describe('fee labels', () => {
  it('writes small fees in rupees and the rest in lakh', () => {
    expect(feeAmount(0.0163)).toBe('₹1,630');
    expect(feeAmount(4.6)).toBe('₹4.6L');
    expect(feeWords(12.345)).toBe('₹12.35 lakh');
  });

  it('marks an estimate wherever the fee is shown short', () => {
    expect(feeChip(college({ fee4yLakh: 4.6 }))).toBe('₹4.6L fees');
    expect(feeChip(college({ fee4yLakh: 4.6, feeConf: 'estimate' }))).toBe('About ₹4.6L fees');
    expect(feeChip(college())).toBeNull();
  });

  it('says where a fee comes from, or how it was estimated', () => {
    expect(feeSourceLine(college({ feeConf: 'official', feeSrc: 'KEA fee notice 2025-26' }))).toBe('Official: KEA fee notice 2025-26');
    expect(feeSourceLine(college({ feeConf: 'listed' }))).toBe('Listed online');
    expect(feeSourceLine(college({ feeConf: 'estimate', feeNote: 'Estimated from 12 private colleges in Pune.' }))).toBe('Estimated from 12 private colleges in Pune.');
    expect(feeSourceLine(college({ feeConf: 'estimate' }))).toMatch(/Check with the college/);
    expect(feeSourceLine(college())).toBeNull();
  });
});

describe('applyFees', () => {
  it('fills an estimate only where the college has no fee, and never calls a stored fee an estimate', () => {
    const a = college({ id: 1 });
    const b = college({ id: 2, fee4yLakh: 8 });
    const c = college({ id: 3, fee4yLakh: 5 });
    applyFees([a, b, c], [
      { id: 1, fee_est_lakh: '3.5', fee_conf: 'proxy-low', fee_years: 3, fee_note: 'Estimated from 9 colleges. See https://x.example/y' },
      { id: 2, fee_est_lakh: 2, fee_conf: 'official', fee_years: '4', fee_source: 'Fee notice https://x.example/fees' },
      { id: 3, fee_conf: 'proxy-low' },
    ]);
    expect(a).toMatchObject({ fee4yLakh: 3.5, feeConf: 'estimate', feeYears: 3, feeNote: 'Estimated from 9 colleges. See' });
    expect(b).toMatchObject({ fee4yLakh: 8, feeConf: 'official', feeYears: 4, feeSrc: 'Fee notice' });
    expect(c).toMatchObject({ fee4yLakh: 5, feeConf: 'listed' });
  });

  it('leaves colleges alone when the server has no labels', () => {
    const a = college({ id: 1, fee4yLakh: 6 });
    applyFees([a], []);
    expect(a.feeConf).toBeUndefined();
    expect(a.fee4yLakh).toBe(6);
  });
});
