import { describe, expect, it } from 'vitest';
import { feeText, seatsText, sortOffered } from '../lib/offered';
import type { OfferedCourse } from '../lib/live';

const base: OfferedCourse = { d: 'B.Tech', n: 'B.Tech Computer Science', y: 4, s: null, sy: null, sc: null, ss: null, f: null, ft: null, fy: null, fv: null, fc: null, fs: null };

describe('course list text', () => {
  it('shows seats with year and how sure', () => {
    expect(seatsText({ ...base, s: 120, sy: '2025-26', sc: 'official' })).toBe('120 seats (2025-26), official');
    expect(seatsText(base)).toBeNull();
  });
  it('shows a yearly and a whole-course fee', () => {
    const t = feeText({ ...base, f: 150000, ft: 6, fy: '2025', fc: 'listed' });
    expect(t).toContain('a year');
    expect(t).toContain('for 4 years');
    expect(t).not.toContain('listed online');
    expect(feeText({ ...base, f: 150000 })).toBeNull();
  });
  it('puts courses with figures first', () => {
    const list = sortOffered([{ ...base, n: 'A' }, { ...base, n: 'B', s: 60, sc: 'listed' }]);
    expect(list.map((c) => c.n)).toEqual(['B', 'A']);
  });
});
