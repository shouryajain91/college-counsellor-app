import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { branchHeadline, courseLabel, easiestCourse, engineeringGroup, parseCourse } from '../lib/courses';
import { preferredCourse, rowView } from '../lib/cutoffs';
import { cutoffsByCollege, data, reindex, setCollegeCourses } from '../lib/data';
import { toCourses } from '../lib/live';
import { predictCollege } from '../lib/predict';
import { setState } from '../lib/store';
import type { Course, Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

// IIT Delhi (college 3), JoSAA 2026, General seats, as published (gender-neutral).
const IITD: [string, number][] = [
  ['Computer Science and Engineering (4 Years, Bachelor of Technology)', 128],
  ['Computer Science and Engineering (5 Years, Bachelor and Master of Technology (Dual Degree))', 212],
  ['Mathematics and Computing (4 Years, Bachelor of Technology)', 338],
  ['Electrical Engineering (4 Years, Bachelor of Technology)', 612],
  ['Abu Dhabi Campus - Computer Science and Engineering (4 Years, Bachelor of Technology)', 1788],
  ['Mechanical Engineering (4 Years, Bachelor of Technology)', 2205],
  ['Civil Engineering (4 Years, Bachelor of Technology)', 4901],
  ['Design (4 Years, Bachelor of Technology)', 12730],
];
const iitd = (k: Course['k'] = 'OPEN'): Course[] => IITD.map(([n, v]) => ({ c: 3, r: 'JoSAA (IIT)', k, q: 'A', n, v }));

const profile = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Advanced': { status: 'taken', rank: 900 } }, branches: ['Computer Science'], ...over,
});

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };

afterEach(() => {
  data.courses = [];
  reindex();
});

describe('course names', () => {
  it('splits the degree and campus off a published name', () => {
    expect(parseCourse('Abu Dhabi Campus - Computer Science and Engineering (4 Years, Bachelor of Technology)')).toMatchObject({
      name: 'Computer Science and Engineering', degree: 'B.Tech', years: 4, campus: 'Abu Dhabi campus', variant: true,
    });
    expect(parseCourse('Computer Science and Engineering (5 Years, Bachelor and Master of Technology (Dual Degree))')).toMatchObject({ degree: 'B.Tech + M.Tech', variant: true });
    expect(parseCourse('B.Tech Computer Science & Engg').name).toBe('Computer Science and Engineering');
    expect(parseCourse('Computer Science And Engg(Artificia L Intelligence And Machine Learning)').name).toContain('Artificial Intelligence');
    expect(courseLabel('Abu Dhabi Campus - Computer Science and Engineering (4 Years, Bachelor of Technology)')).toBe('Abu Dhabi campus: Computer Science and Engineering');
  });

  it('sorts courses into branch groups', () => {
    expect(engineeringGroup('Computer Science and Engineering (AI and Machine Learning)')).toBe('Computer Science');
    expect(engineeringGroup('Information Technology')).toBe('Computer Science');
    expect(engineeringGroup('Mathematics and Computing (4 Years, Bachelor of Technology)')).toBe('Computer Science');
    expect(engineeringGroup('CSDS')).toBe('Computer Science');
    expect(engineeringGroup('Electronics and Communication Engineering')).toBe('Electronics');
    expect(engineeringGroup('Electronics Engineering (VLSI Design and Technology)')).toBe('Electronics');
    expect(engineeringGroup('Electrical and Electronics Engineering')).toBe('Electrical');
    expect(engineeringGroup('Mechatronics Engineering')).toBe('Mechanical');
    expect(engineeringGroup('Civil Engineering (Tamil Medium)')).toBe('Civil');
    expect(engineeringGroup('Chemical Engineering with Data Analytics (4 Years, Bachelor of Technology)')).toBe('Chemical');
    expect(engineeringGroup('Agricultural Engineering with Data Analytics (4 Years, Bachelor of Technology)')).toBe('Biotech');
    expect(engineeringGroup('Metallurgical and Materials Engineering (4 Years, Bachelor of Technology)')).toBe('Materials');
  });

  it("picks IIT Delhi's own Computer Science and Engineering, not the Abu Dhabi campus", () => {
    const head = branchHeadline(iitd(), 'rank', 'Engineering', 'Computer Science')!;
    expect(head.v).toBe(128);
    expect(courseLabel(head.n)).toBe('Computer Science and Engineering');
    expect(easiestCourse(iitd(), 'rank')!.v).toBe(12730);
  });
});

describe('cutoff rows with course data', () => {
  it('names the course behind the headline and the easiest numbers', () => {
    setCollegeCourses(3, iitd());
    const row = cutoffsByCollege.get(3)!.find((r) => r.r === 'JoSAA (IIT)' && r.k === 'OPEN')!;
    const v = rowView(row);
    expect(v.s).toBe(128);
    expect(v.sn).toBe('Computer Science and Engineering');
    expect(v.an).toBe('Design');
    expect(preferredCourse(row, profile({ branches: ['Mechanical'] }))!.course.v).toBe(2205);
    const pred = predictCollege(profile(), 3)!;
    expect(pred.cseClosing).toBe(128);
    expect(pred.cseName).toBe('Computer Science and Engineering');
  });

  it('shows the exact course and every branch on the college page', () => {
    setCollegeCourses(3, iitd());
    setState((x) => ({ ...x, profile: profile() }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={3} /></NavContext.Provider>);
    expect(html).toContain('Computer Science and Engineering');
    expect(html).toContain('128');
    expect(html).toContain('Abu Dhabi campus: Computer Science and Engineering');
    expect(html).not.toContain('Typical');
  });

  it('turns live rows into courses, keeping the easier closing for a repeated course', () => {
    const out = toCourses([
      { route: 'JoSAA (IIT)', college_id: 3, program: 'Civil Engineering', quota: 'A', category: 'OPEN', closing: 4901, unit: 'rank' },
      { route: 'JoSAA (IIT)', college_id: 3, program: 'Civil Engineering', quota: 'A', category: 'OPEN|S', closing: 5100, unit: 'rank' },
      { route: 'JoSAA (IIT)', college_id: 3, program: null, quota: 'A', category: 'OPEN', closing: 1, unit: 'rank' },
    ]);
    expect(out).toEqual([{ c: 3, r: 'JoSAA (IIT)', k: 'OPEN', q: 'A', n: 'Civil Engineering', v: 5100 }]);
  });
});
