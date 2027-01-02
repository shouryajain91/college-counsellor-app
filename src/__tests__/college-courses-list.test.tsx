import { homeId } from '../lib/sections';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { CoursesOfferedView } from '../components/CoursesOffered';
import { data, reindex, setCollegeCourses } from '../lib/data';
import type { OfferedCourse } from '../lib/live';
import { degreeGroup, feeChipText, groupOffered, seatsChip, sortOffered, yearlyFeeRange } from '../lib/offered';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const oc = (d: string | null, n: string, over: Partial<OfferedCourse> = {}): OfferedCourse => ({ d, n, y: 4, s: null, sy: null, sc: null, ss: null, f: null, ft: null, fy: null, fv: null, fc: null, fs: null, ...over });
const commerce: Profile = { name: 'A', stream: 'Commerce', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'CUET UG': { status: 'taken', score: 230 } }, branches: ['B.Com'] };

// A DU college like Hindu College: arts, commerce and science courses.
const du = [
  oc('BA', 'BA (Hons) Economics', { s: 96, sc: 'official', f: 10485, fc: 'listed' }),
  oc('BA', 'BA (Hons) English', { s: 49, sc: 'official' }),
  oc('BA', 'BA (Hons) History'),
  oc('B.Com', 'B.Com (Hons)', { s: 120, sc: 'official', f: 10485, fc: 'listed' }),
  oc('B.Sc', 'B.Sc (Hons) Physics', { s: 60, sc: 'listed', f: 25000, fc: 'official' }),
  oc('B.Sc', 'B.Sc (Hons) Chemistry'),
  oc('B.Sc', 'B.Sc (Hons) Mathematics'),
];

afterEach(() => { data.courses = []; reindex(); });

describe('courses offered, grouped', () => {
  it('puts each course under its degree, from the name when the degree says nothing', () => {
    expect(degreeGroup(oc('B.E./B.Tech', 'Computer Science'))).toBe('B.Tech / B.E.');
    expect(degreeGroup(oc('B.E.', 'Civil Engineering'))).toBe('B.Tech / B.E.');
    expect(degreeGroup(oc('BBA LLB', 'BBA LLB (Hons)'))).toBe('Law (LLB)');
    expect(degreeGroup(oc('Integrated M.Tech', 'Software Engineering'))).toBe('Integrated and dual degrees');
    expect(degreeGroup(oc('Online', 'B.Com (Hons)'))).toBe('B.Com');
    expect(degreeGroup(oc('', 'Something new'))).toBe('Other courses');
    expect(degreeGroup(oc('BMS', 'Management Studies'))).toBe('BBA / BMS');
    expect(degreeGroup(oc('BA', 'BA (Hons) Economics'))).toBe('BA');
  });

  it("leads with the student's own courses, then the rest by degree", () => {
    const g = groupOffered(du, commerce);
    expect(g.mine?.why).toBe('branch');
    expect(g.mine?.list.map((c) => c.n)).toEqual(['B.Com (Hons)']);
    expect(g.groups.map(([k, l]) => [k, l.length])).toEqual([['B.Sc / BS', 3], ['BA', 3]]);
    // Not sure yet: the stream's degrees lead.
    expect(groupOffered(du, { ...commerce, branches: ['Any'] }).mine).toMatchObject({ why: 'stream' });
    // An engineering student at a college with no B.Tech: no "For you" group.
    expect(groupOffered(du, { ...commerce, stream: 'Engineering', branches: ['Computer Science'] }).mine).toBeNull();
    // A science student's Computer Science never pulls in B.Tech CSE.
    const mixed = [oc('B.Tech', 'B.Tech Computer Science and Engineering'), oc('B.Sc', 'B.Sc Computer Science')];
    expect(groupOffered(mixed, { stream: 'Sciences', branches: ['Computer Science'] }).mine?.list.map((c) => c.n)).toEqual(['B.Sc Computer Science']);
  });

  it('writes seats and fees as short chips', () => {
    expect(seatsChip(oc('B.Tech', 'X', { s: 60, sc: 'listed', sy: '2025-26' }))).toBe('60 seats');
    expect(seatsChip(oc('B.Tech', 'X'))).toBeNull();
    expect(feeChipText(oc('B.Tech', 'X', { f: 120000, fc: 'listed', ft: 4.8 }))).toBe('₹1.2L a year');
    expect(feeChipText(oc('B.Tech', 'X', { ft: 4.8, fc: 'official' }))).toBe('₹4.8L for 4 years');
    expect(yearlyFeeRange(du)).toBe('₹10,485 to ₹25,000');
  });

  it('shows a summary, the open group first, the others folded with counts, and Show all', () => {
    const html = renderToString(<NavContext.Provider value={nav}><CoursesOfferedView list={sortOffered(du)} profile={commerce} /></NavContext.Provider>);
    expect(html).toContain('Courses offered (7)');
    expect(html).toContain('For you');
    expect(html).toContain('Matches what you picked');
    expect(html).toContain('B.Com (Hons)');
    expect(html).toContain('120 seats');
    expect(html).toContain('Official');
    // Folded groups show their name and count, not their courses.
    expect(html).toContain('B.Sc / BS');
    expect(html).not.toContain('B.Sc (Hons) Chemistry');
    expect(html).toContain('Show all 7 courses');
    expect(html).not.toContain('listed online');
    expect(html).toContain('Figures marked Official');
  });

  it('shows a short list whole, with no Show all', () => {
    const html = renderToString(<NavContext.Provider value={nav}><CoursesOfferedView list={du.slice(0, 3)} profile={commerce} /></NavContext.Provider>);
    expect(html).toContain('BA (Hons) History');
    expect(html).not.toContain('Show all');
  });
});

// Hindu College's commerce record (6004) is shown on its one page.
describe('the course a chance is for', () => {
  it('names the course near the top of the college page (Hindu College, commerce)', () => {
    setCollegeCourses(6004, [{ c: 6004, r: 'DU CSAS B.Com (CUET UG)', k: 'OPEN', q: 'A', n: 'B.Com (Hons)', v: 214 }]);
    setState((s) => ({ ...s, profile: commerce }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={homeId(6004)} /></NavContext.Provider>);
    const at = html.indexOf('Your chance is for');
    expect(at).toBeGreaterThan(-1);
    expect(html.slice(at, at + 300)).toContain('B.Com (Hons)');
    // It sits in the first card, above everything else on the page.
    expect(at).toBeLessThan(html.indexOf('What will it cost me?'));
  });
  it('says typical when no course name is known', () => {
    setState((s) => ({ ...s, profile: { ...commerce, branches: ['Any'] } }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={homeId(6004)} /></NavContext.Provider>);
    expect(html).toContain('A typical course here');
  });
});

describe('fees and scholarships block', () => {
  it('writes each fee line in plain words', () => {
    setState((s) => ({ ...s, profile: { ...commerce, stream: 'Design', branches: ['Communication'], scores: {} } }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={1} /></NavContext.Provider>);
    expect(html).toContain('₹13.72 lakh');
    expect(html).toContain('food ₹54,000 a year');
    expect(html).not.toContain('mess ₹');
    expect(html).toContain('What the fee includes');
    expect(html).toContain('Tuition, other college fees (exam, library, labs), hostel and food.');
  });
});
