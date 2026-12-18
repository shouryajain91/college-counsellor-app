import { describe, expect, it } from 'vitest';
import { applyDate, admissionYear, examDate, onCycle, parseWhen, rangeWords, stepsOnCycle } from '../lib/cycleDates';

const today = new Date(2026, 11, 18); // 18 Dec 2026
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('cycle dates', () => {
  it('takes December 2026 as the cycle for joining in 2027', () => {
    expect(admissionYear(today)).toBe(2027);
    expect(admissionYear(new Date(2027, 3, 1))).toBe(2027);
  });
  it('reads the date ranges steps are written in', () => {
    const a = parseWhen('19-28 June 2026 (phase 1)')!;
    expect([iso(a.start), iso(a.end)]).toEqual(['2026-06-19', '2026-06-28']);
    const b = parseWhen('2026: 2-11 June')!;
    expect([iso(b.start), iso(b.end)]).toEqual(['2026-06-02', '2026-06-11']);
    const c = parseWhen('Allotment by 10 July; pay tuition and self-report online 10-14 July 2026')!;
    expect([iso(c.start), iso(c.end)]).toEqual(['2026-07-10', '2026-07-14']);
    const d = parseWhen('3 February to 23 March 2026 (extended)')!;
    expect([iso(d.start), iso(d.end)]).toEqual(['2026-02-03', '2026-03-23']);
    expect(parseWhen('As per the notice')).toBeNull();
    expect(parseWhen('Usually June to July')!.hasYear).toBe(false);
  });
  it('moves last cycle\'s dates to this cycle as tentative, and keeps this cycle\'s as they are', () => {
    const t = onCycle('19-28 June 2026 (phase 1)', today)!;
    expect([iso(t.start), iso(t.end), t.tentative, t.status]).toEqual(['2027-06-19', '2027-06-28', true, 'later']);
    expect(t.lastYear).toBe('19-28 June 2026 (phase 1)');
    const j = onCycle('Session 1: 20-28 January 2027; Session 2: 2-7 April 2027', today)!;
    expect([j.tentative, j.status]).toEqual([false, 'later']);
    const closed = onCycle('Session 1 closed 22 November 2026', today)!;
    expect([closed.tentative, closed.status]).toEqual([false, 'past']);
    const usual = onCycle('Usually June to July', today)!;
    expect([iso(usual.start), usual.tentative]).toEqual(['2027-06-01', false]);
  });
  it('marks dates over, open now, in the next 7 days, or later', () => {
    expect(examDate('2026-10-24', '2026-11-26', false, today).status).toBe('past');
    expect(examDate('2026-12-10', '2026-12-30', false, today).status).toBe('now');
    expect(examDate('2026-12-22', null, false, today).status).toBe('soon');
    expect(examDate('2026-12-26', null, false, today).status).toBe('later');
    expect(rangeWords(examDate('2027-02-19', '2027-04-04', true, today))).toMatch(/19 Feb to 4 Apr 2027/);
  });
});

describe('route steps on this cycle', () => {
  it('moves later steps of last cycle with the earlier ones', () => {
    const l = stepsOnCycle(['2026: 2-11 June', '2026: 22-24 July', '28 July to 5 August 2026', 'As per the notice'], today);
    expect(l.map((c) => c && [c.start.getFullYear(), c.tentative, c.status])).toEqual([[2027, true, 'later'], [2027, true, 'later'], [2027, true, 'later'], null]);
  });
  it('keeps this cycle\'s steps and moves the last-cycle steps after them', () => {
    const l = stepsOnCycle(['Session 1 closed 22 November 2026', 'Session 1: 20-28 January 2027', '2026: 2-11 June'], today);
    expect(l.map((c) => c && [c.start.getFullYear(), c.tentative])).toEqual([[2026, false], [2027, false], [2027, true]]);
  });
});

describe('college application windows', () => {
  const today = new Date(2026, 11, 18);
  it('keeps this cycle as it is and moves last cycle forward as tentative', () => {
    const now = applyDate('2026-11-01', '2027-03-31', 2027, today)!;
    expect(now.tentative).toBe(false);
    expect(now.status).toBe('now');
    const old = applyDate('2025-11-01', '2026-03-31', 2026, today)!;
    expect(old.tentative).toBe(true);
    expect(old.start.getFullYear()).toBe(2026);
    expect(old.lastYear).toMatch(/2025/);
    expect(applyDate(null, null, 2027, today)).toBeNull();
  });
});
