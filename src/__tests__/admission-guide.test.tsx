import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { admissionGuide, guideSourceNote, modeShort } from '../lib/admission';
import { compareColleges } from '../lib/compare';
import { cutoffsByCollege } from '../lib/data';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: Profile = {
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 20000 } }, branches: ['Any'],
};

describe('colleges that pick by their own test, an interview or marks', () => {
  it('says how each one picks, in a few words', () => {
    const vit = admissionGuide(2269)!;
    expect(modeShort(vit)).toBe('Picks by its own test, VITEEE');
    expect(modeShort(admissionGuide(2478)!)).toBe('Picks by its own test, Christ University Entrance Test');
    expect(modeShort(admissionGuide(2307)!)).toBe('Picks by its own test, NMIMS-CET');
  });

  it('shows how it picks and a rough guide on the college page, marked as not a cutoff, with where it came from', () => {
    const id = 2269; // VIT Vellore: no published cutoff, picks by VITEEE rank.
    expect((cutoffsByCollege.get(id) ?? []).length).toBe(0);
    setState((x) => ({ ...x, profile: p }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={id} /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('How it picks');
    expect(html).toContain('VITEEE');
    expect(html).toContain('Rough guide');
    expect(html).toContain('not a cutoff');
    expect(html).toMatch(/Collegedunia/);
    expect(html).not.toContain('https://');
  });

  it('says plainly when no typical score is known, rather than guessing one', () => {
    const g = admissionGuide(2283)!; // Symbiosis Institute of Technology: SITEEE, JEE Main or a state CET, no cutoff.
    expect(g.guide).toBeNull();
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={2283} /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('No cutoff or typical score is published');
  });

  it('names official numbers as the college\'s own', () => {
    const lpu = admissionGuide(2305)!;
    expect(guideSourceNote(lpu)).toContain("the college's own pages");
  });

  it('says how it picks in compare, instead of No data', () => {
    const rows = compareColleges(p, [2269, 2283], true);
    expect(rows.find((r) => r.key === 'closing')!.cells[0]).toBe('No cutoff. Picks by its own test, VITEEE');
  });
});

describe('the colleges list', () => {
  it('says how a college picks beside its missing cutoff, instead of "No cutoff yet"', async () => {
    const { Colleges } = await import('../screens/Colleges');
    setState((x) => ({ ...x, profile: p }));
    const html = renderToString(<NavContext.Provider value={nav}><Colleges mode="explore" /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toMatch(/No cutoff · Picks by its own test, [A-Z]/);
  });
});
