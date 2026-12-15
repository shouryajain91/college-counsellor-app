import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { collegeById, cutoffsByCollege, estimatedRows } from '../lib/data';
import { estimateMissing, estimateNote, estimateQuotas, noCutoffNote } from '../lib/estimate';
import { predictCollege, softenChance } from '../lib/predict';
import { setState } from '../lib/store';
import type { College, Cutoff, Profile, Route } from '../lib/types';
import { whyFits } from '../lib/why';
import { CollegeDetail } from '../screens/CollegeDetail';

const routes = new Map<string, Route>([
  ['UPTAC', { name: 'UPTAC', unit: 'rank', year: 2026 }],
  ['AP EAPCET', { name: 'AP EAPCET', unit: 'rank', year: 2025 }],
]);
const college = (id: number, over: Partial<College> = {}): College => ({
  id, name: `College ${id}`, city: 'X', state: 'Andhra Pradesh', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: null, ownership: null, kind: 'Private', ...over,
});

describe('estimated cutoffs', () => {
  it('fills a missing quota from the same college and how the two quotas usually differ', () => {
    const rows: Cutoff[] = [];
    for (let i = 1; i <= 10; i++) {
      rows.push({ c: i, r: 'UPTAC', k: 'OPEN', q: 'H', a: 2000 * i, m: 1000 * i, s: null });
      rows.push({ c: i, r: 'UPTAC', k: 'OPEN', q: 'O', a: 3200 * i, m: 1600 * i, s: null });
    }
    rows.push({ c: 99, r: 'UPTAC', k: 'OPEN', q: 'H', a: 10000, m: 5000, s: null });
    const est = estimateQuotas(rows, routes);
    expect(est).toHaveLength(1);
    expect(est[0]).toMatchObject({ c: 99, q: 'O', e: 'quota', m: 8000 });
    expect(estimateNote(est[0])).toContain('home-state seats');
  });

  it('works out a cutoff only for colleges that list a state exam the app can check, and marks it', () => {
    const colleges: College[] = [];
    const rows: Cutoff[] = [];
    // Better pay, harder to get in: closing rank falls as salary rises.
    for (let i = 1; i <= 30; i++) {
      const sal = 3 + i;
      colleges.push(college(i, { salaryLpa: sal }));
      rows.push({ c: i, r: 'AP EAPCET', k: 'OPEN', q: 'H', a: 200000 / sal, m: 100000 / sal, s: null });
    }
    colleges.push(college(100, { salaryLpa: 20 }), college(101, { salaryLpa: 20 }), college(102, { salaryLpa: 5 }));
    const est = estimateMissing(colleges, rows, routes, { 100: ['AP EAPCET', 'JEE Main'], 101: ['JEE Main'], 102: ['AP EAPCET'] });
    expect(est.map((r) => r.c).sort()).toEqual([100, 102]);
    const hi = est.find((r) => r.c === 100)!, lo = est.find((r) => r.c === 102)!;
    expect(hi).toMatchObject({ r: 'AP EAPCET', k: 'OPEN', q: 'H', e: 'model', s: null });
    expect(hi.m).toBeLessThan(lo.m);
    expect(hi.m).toBeGreaterThan(2500);
    expect(hi.m).toBeLessThan(10000);
    expect(estimateNote(hi)).toMatch(/Estimated: this college publishes no AP EAPCET closing/);
  });

  it('never leaves an estimate looking as sure as a published cutoff', () => {
    expect(softenChance('Safe', 'quota')).toBe('Good');
    expect(softenChance('Good', 'quota')).toBe('Good');
    expect(softenChance('Safe', 'model')).toBe('Good');
    expect(softenChance('Good', 'model')).toBe('Reach');
    expect(softenChance('Safe', undefined)).toBe('Safe');
  });

  it('shows the estimate on the college page, in the chance and in the reasons, marked as Estimated', () => {
    // NIT Srinagar publishes only other-state JoSAA seats in the sample, so a Jammu and Kashmir student gets an estimate.
    const id = 48;
    expect(estimatedRows.some((r) => r.c === id && r.q === 'H' && r.e === 'quota')).toBe(true);
    const p: Profile = {
      name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Jammu and Kashmir', category: 'OPEN', gender: 'female',
      scores: { 'JEE Main': { status: 'taken', rank: 20000 } }, branches: ['Any'],
    };
    setState((x) => ({ ...x, profile: p }));
    const pred = predictCollege(p, id)!;
    expect(pred.estimated).toBe('quota');
    expect(pred.chance).not.toBe('Safe');
    expect(whyFits(p, pred)[0].text).toContain('our estimate');
    const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={id} /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('Estimated');
    expect(html).toContain('how the two usually differ');
    // Published rows stay as they were: the estimate is only added where nothing is published.
    expect((cutoffsByCollege.get(id) ?? []).filter((r) => !r.e).every((r) => r.q === 'O')).toBe(true);
  });

  it('says plainly why a college has no cutoff, rather than leaving it blank', () => {
    expect(collegeById.get(2277)).toBeTruthy();
    expect(noCutoffNote(2277, [])).toMatch(/does not say which entrance exam/);
    expect(noCutoffNote(2271, [])).toMatch(/admits through JEE Main.*rather than guess/);
    expect(noCutoffNote(2282, [])).toMatch(/class 12 marks/);
    expect(noCutoffNote(1, [], true)).toMatch(/not open to you/);
  });
});
