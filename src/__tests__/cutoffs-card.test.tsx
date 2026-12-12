import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { data, reindex, setCollegeCourses } from '../lib/data';
import { cutsFromCourses, cutsFromRows, groupMates, nearBand, similarColleges } from '../lib/similar';
import { cutoffsByCollege } from '../lib/data';
import { setState } from '../lib/store';
import type { Course, Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';
import { Similar } from '../screens/Similar';

const IITD: [string, number][] = [
  ['Computer Science and Engineering (4 Years, Bachelor of Technology)', 128],
  ['Mathematics and Computing (4 Years, Bachelor of Technology)', 338],
  ['Computer Science and Engineering (5 Years, Bachelor and Master of Technology (Dual Degree))', 212],
  ['Electrical Engineering (4 Years, Bachelor of Technology)', 612],
  ['Electronics Engineering (VLSI Design and Technology) (4 Years, Bachelor of Technology)', 900],
  ['Mechanical Engineering (4 Years, Bachelor of Technology)', 2205],
  ['Civil Engineering (4 Years, Bachelor of Technology)', 4901],
];
const iitd = (): Course[] => IITD.map(([n, v]) => ({ c: 3, r: 'JoSAA (IIT)', k: 'OPEN', q: 'A', n, v }));
const profile = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Advanced': { status: 'taken', rank: 900 } }, branches: ['Computer Science', 'Mechanical', 'Civil'], ...over,
});
const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const strip = (s: string) => s.replace(/<!-- -->/g, '');
const page = () => strip(renderToString(<NavContext.Provider value={nav}><CollegeDetail id={3} /></NavContext.Provider>));

afterEach(() => { data.courses = []; reindex(); });

describe('cutoffs card on a college page', () => {
  it('shows a number for every branch the student picked', () => {
    setCollegeCourses(3, iitd());
    setState((x) => ({ ...x, profile: profile() }));
    const html = page();
    expect(html).toContain('Your branches');
    expect(html).toContain('128');
    expect(html).toContain('2,205');
    expect(html).toContain('4,901');
    expect(html).toContain('Mechanical Engineering');
  });

  it('says so when the college has no course in a picked branch', () => {
    setCollegeCourses(3, iitd().filter((c) => !/Civil/.test(c.n)));
    setState((x) => ({ ...x, profile: profile() }));
    expect(page()).toContain('No Civil');
  });

  it('opens to the other branches in the same group', () => {
    setCollegeCourses(3, iitd());
    setState((x) => ({ ...x, profile: profile({ branches: ['Computer Science'] }) }));
    const row = cutoffsByCollege.get(3)!.find((r) => r.r === 'JoSAA (IIT)' && r.k === 'OPEN' && r.q === 'A')!;
    const mates = groupMates(row, ['Computer Science']);
    expect(mates[0].courses.map((c) => c.v)).toEqual([128, 212, 338]);
    const html = page();
    expect(html).toContain('2 more in Computer Science');
    expect(html).toContain('Mathematics and Computing');
    expect(html).toContain('Colleges with a similar cutoff');
  });

  it('treats AI as part of Computer Science when grouping', () => {
    setCollegeCourses(3, iitd());
    const row = cutoffsByCollege.get(3)!.find((r) => r.r === 'JoSAA (IIT)' && r.k === 'OPEN' && r.q === 'A')!;
    expect(groupMates(row, ['AI', 'Computer Science']).length).toBe(1);
  });
});

describe('colleges with a similar cutoff', () => {
  it('keeps colleges within the band, closest first, and leaves this college out', () => {
    const p = profile();
    const courses: Course[] = [
      ...iitd(),
      { c: 1, r: 'JoSAA (IIT)', k: 'OPEN', q: 'A', n: 'Mechanical Engineering (4 Years, Bachelor of Technology)', v: 1900 },
      { c: 5, r: 'JoSAA (IIT)', k: 'OPEN', q: 'A', n: 'Mechanical Engineering (4 Years, Bachelor of Technology)', v: 3000 },
      { c: 0, r: 'JoSAA (IIT)', k: 'OPEN', q: 'A', n: 'Mechanical Engineering (4 Years, Bachelor of Technology)', v: 9000 },
    ];
    const cuts = cutsFromCourses(courses, 'rank', 'Engineering', 'Mechanical');
    const hits = similarColleges(cuts, 'rank', 2205, { exclude: 3, q: 'A', profile: p });
    expect(hits.map((h) => h.college.id)).toEqual([1, 5]);
    expect(hits[0].course).toBe('Mechanical Engineering');
  });

  it('uses the headline numbers it already has when course lists cannot be read', () => {
    const cuts = cutsFromRows('JoSAA (IIT)', 'OPEN', 'A', 'Computer Science');
    expect(cuts.get(1)?.v).toBe(67);
    const hits = similarColleges(cuts, 'rank', 128, { exclude: 3, q: 'A', profile: profile() });
    expect(hits.every((h) => h.v >= nearBand('rank', 128)[0] && h.v <= nearBand('rank', 128)[1])).toBe(true);
    expect(hits.some((h) => h.college.id === 3)).toBe(false);
  });

  it('opens a page that names the college and its number', () => {
    setCollegeCourses(3, iitd());
    setState((x) => ({ ...x, profile: profile({ branches: ['Computer Science'] }) }));
    const html = strip(renderToString(<NavContext.Provider value={nav}><Similar id={3} route="JoSAA (IIT)" branch="Computer Science" /></NavContext.Provider>));
    expect(html).toContain('Similar cutoffs');
    expect(html).toContain('128');
  });
});

describe('reading one route at every college', () => {
  it('keeps the latest year and the asked category only', async () => {
    const { fetchRouteCourses } = await import('../lib/live');
    let asked = '';
    const f = (async (url: string) => {
      asked = url;
      return { ok: true, status: 200, json: async () => [
        { route: 'JoSAA (IIT)', college_id: 1, program: 'Mechanical Engineering', quota: 'A', category: 'OPEN', closing: 1900, unit: 'rank', year: 2026 },
        { route: 'JoSAA (IIT)', college_id: 1, program: 'Mechanical Engineering', quota: 'A', category: 'OPEN', closing: 1700, unit: 'rank', year: 2025 },
        { route: 'JoSAA (IIT)', college_id: 5, program: 'Civil Engineering', quota: 'A', category: 'OPEN|S', closing: 7000, unit: 'rank', year: 2026 },
      ] };
    }) as unknown as typeof fetch;
    const out = await fetchRouteCourses('JoSAA (IIT)', 'OPEN', f);
    expect(asked).toContain('route=eq.JoSAA%20(IIT)');
    expect(out.map((c) => c.v)).toEqual([1900, 7000]);
  });
});
