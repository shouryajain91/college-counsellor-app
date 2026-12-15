import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { admissionGuide, directColleges, minClass12, roughChance } from '../lib/admission';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const base: Profile = {
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 40000 } }, branches: ['Any'],
};

describe('colleges you apply to directly', () => {
  it('lists colleges with no cutoff that pick by their own test, an application or marks', () => {
    const ids = directColleges(base).map((d) => d.c.id);
    expect(ids).toContain(2269); // VIT Vellore: VITEEE
    expect(ids).toContain(2283); // Symbiosis Institute of Technology
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives a rough chance only from real JEE Main closing ranks, never Safe', () => {
    const jamia = admissionGuide(2273)!; // closing ranks up to 55,603 in a spot round
    expect(roughChance(jamia, 1000)!.chance).toBe('Good');
    expect(roughChance(jamia, 1000)!.ref.value).toBe(55603);
    expect(roughChance(jamia, 200000)!.chance).toBe('Unlikely');
    // Chandigarh University's 50,000 is the rank that skips its own test, not a closing rank.
    expect(roughChance(admissionGuide(2303)!, 1000)).toBeNull();
  });

  it('leaves out a college that is out of reach on the rough chance', () => {
    const far = { ...base, scores: { 'JEE Main': { status: 'taken' as const, rank: 900000 } } };
    const ids = directColleges(far).map((d) => d.c.id);
    expect(ids).not.toContain(2270); // IIIT Hyderabad
    expect(ids).toContain(2269); // VIT has no JEE Main closing rank, so it stays
  });

  it('reads the class 12 minimum and leaves out a college whose rule the student misses', () => {
    expect(minClass12(admissionGuide(2269)!)).toBe(60);
    const low = directColleges({ ...base, class12Pct: 55 }).map((d) => d.c.id);
    expect(low).not.toContain(2269);
    expect(low).toContain(2283); // 45%
  });

  it('shows nothing for another stream', () => {
    expect(directColleges({ ...base, stream: 'Medical' })).toEqual([]);
  });

  it('shows the section under matches, saying these aren\'t in counselling', async () => {
    const { Colleges } = await import('../screens/Colleges');
    setState((x) => ({ ...x, profile: base }));
    const html = renderToString(<NavContext.Provider value={nav}><Colleges mode="foryou" /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('Colleges you apply to directly');
    expect(html).toContain('part of counselling');
    expect(html).toMatch(/Picks by its own test, VITEEE/);
    expect(html).not.toContain('https://');
  });
});
