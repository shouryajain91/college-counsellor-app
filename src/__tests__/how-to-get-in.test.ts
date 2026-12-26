import { describe, expect, it } from 'vitest';
import { commonElig, coursesDiffer, coursesHere, coursesWords, degreeOf, docsShown, groupCourses, leadsTo, leadsToWords, parseRoutes, routeExams, routeFees, routesFor, sourceLine, stepsAfterExam, stepsShown, waysIn, type AdmissionRoute } from '../lib/howIn';

const base = (o: Partial<AdmissionRoute>): AdmissionRoute => ({
  id: 'tg-eapcet', name: 'Telangana EAPCET counselling', kind: 'state_counselling', conf: 'aggregator', own: false, note: null, generic: false,
  who: null, covers: null, all: false, progs: ['CSE'], nprogs: 1, streams: ['engineering'], exams: [], steps: [], docs: [],
  elig: { class12: null, marks: null, domicile: null }, tips: [], checked: '2026-12-16', src: [], ...o,
});

describe('How to get in', () => {
  it('keeps every route for the stream and drops other streams', () => {
    const l = [base({ id: 'a' }), base({ id: 'b', streams: ['law'] }), base({ id: 'c', streams: null })];
    expect(routesFor(l, 'Engineering').map((r) => r.id)).toEqual(['a', 'c']);
    expect(routesFor([base({ id: 'b', streams: ['law'] })], 'Engineering').map((r) => r.id)).toEqual(['b']);
  });
  it('shows no example dates or fees from the general private-university route', () => {
    const r = base({ id: 'private-university', steps: [{ t: 'Register', w: 'NMIMS 2027: Nov', at: 'Portal', d: 'x', fee: 'Rs 2,000' }], docs: ['ABC / APAAR ID (asked by NMIMS 2027)', 'Class 12 marksheet'] });
    expect(stepsShown(r)).toEqual([{ t: 'Register', w: null, at: null, d: null, fee: null }]);
    expect(docsShown(r)).toEqual(['ABC / APAAR ID', 'Class 12 marksheet']);
    expect(sourceLine(r)).toMatch(/usual steps/);
  });
  it('lists each exam once and says which courses', () => {
    const r = base({ exams: [{ e: 'JEE Main', db: 'JEE Main', use: 'first' }, { e: 'JEE Main 2026', db: 'JEE Main', use: 'dup' }, { e: 'Class 12 marks', db: null, use: 'eligibility' }], nprogs: 3, progs: ['a', 'b', 'c'] });
    expect(routeExams(r).map((x) => x.exam)).toEqual(['JEE Main', 'Class 12 marks']);
    expect(coursesWords(r)).toBe('3 courses');
    expect(coursesWords(base({ all: true }))).toBe('All its courses');
  });
  it('reads only well-formed routes', () => {
    expect(parseRoutes(null)).toEqual([]);
    expect(parseRoutes([{ id: 'x', name: 'X', exams: [{ e: 'A' }, null] }, { nope: 1 }])).toHaveLength(1);
  });
});

describe('How to get in exam list', () => {
  it('leaves out B.Arch exams where the college has no B.Arch, and exams the route does not use', () => {
    const r = base({ progs: ['Civil Engineering'], nprogs: 1, exams: [
      { e: 'NATA', db: 'NATA', use: 'Needed for B.Arch; details not confirmed for 2026.' },
      { e: 'TG EAPCET', db: 'TG EAPCET', use: 'EAPCET rank decides allotment.' },
      { e: 'Uni-GAUGE E', db: 'Uni-GAUGE E', use: 'Separate score card (no rank). Not used in COMEDK counselling.' },
    ] });
    expect(routeExams(r).map((x) => x.exam)).toEqual(['TG EAPCET']);
    expect(routeExams({ ...r, progs: ['Architecture'] }).map((x) => x.exam)).toEqual(['NATA', 'TG EAPCET']);
  });
});

describe('How to get in ways', () => {
  const state = base({ id: 'tg-eapcet', exams: [{ e: 'TG EAPCET', db: 'TG EAPCET', use: 'Rank decides' }, { e: 'Intermediate / class 12 marks', db: null, use: 'Eligibility (45% OC).' }],
    elig: { class12: 'Maths, Physics, Chemistry', marks: '45% OC', domicile: 'Local status' } });
  const catB = base({ id: 'tg-bcategory', kind: 'direct_merit', exams: [
    { e: 'NRI quota (class 12 marks)', db: null, use: 'Up to 15% of seats' },
    { e: 'JEE Main', db: 'JEE Main', use: 'Category-B seats go first to JEE Main' },
    { e: 'TG EAPCET', db: 'TG EAPCET', use: 'Then EAPCET rank holders' },
    { e: 'Class 12 marks', db: null, use: 'Any seats left go on class 12 marks' },
  ], elig: { class12: 'Same as EAPCET', marks: '45%', domicile: null },
    steps: [{ t: 'Apply', w: 'July', at: null, d: null, fee: 'Set by each college' }, { t: 'Join', w: null, at: null, d: null, fee: 'Tuition fee' }] });
  it('lists exams first, then class 12 marks, then the NRI quota, each once with every route', () => {
    const w = waysIn([state, catB]);
    expect(w.map((x) => x.label)).toEqual(['TG EAPCET', 'JEE Main', 'Class 12 marks', 'NRI quota']);
    expect(w[0].uses.map((u) => u.route.id)).toEqual(['tg-eapcet', 'tg-bcategory']);
  });
  it('takes class 12 marks used only for eligibility as eligibility, not a way in', () => {
    expect(waysIn([state]).map((x) => x.label)).toEqual(['TG EAPCET']);
  });
  it('shows the eligibility most routes share first, and real step fees only', () => {
    expect(commonElig([catB, state].reverse())).toEqual({ class12: 'Maths, Physics, Chemistry', marks: '45% OC' });
    expect(routeFees(catB)).toEqual([{ t: 'Apply', fee: 'Set by each college' }]);
  });
});

describe('How to get in timeline', () => {
  it('drops steps that repeat the exam dates and keeps qualifying tests off the pills', () => {
    const r = base({ steps: [{ t: 'Apply for TG EAPCET and write the exam', w: null, at: null, d: null, fee: null }, { t: 'Web options', w: 'June', at: null, d: null, fee: null }],
      exams: [{ e: 'KCET', db: 'KCET', use: 'Rank' }, { e: 'Kannada Language Test', db: 'Kannada Language Test', use: 'Qualifying only, pass mark 12/50.' }] });
    expect(stepsAfterExam(r, 'TG EAPCET').map((s) => s.t)).toEqual(['Web options']);
    expect(waysIn([r]).map((w) => w.label)).toEqual(['KCET']);
  });
});

describe('How to get in: JEE Advanced colleges (Shourya, 26 Dec 2026)', () => {
  it('shows one JEE Advanced way at an IIT, with JEE Main as its first step', () => {
    const iit = base({ id: 'josaa-iit', name: 'JoSAA (IITs)', exams: [
      { e: 'JEE Advanced', db: 'JEE Advanced', use: 'Category rank in JEE Advanced decides allotment' },
      { e: 'JEE Main (Paper 1)', db: 'JEE Main', use: 'Qualifier only: top 2.5 lakh may sit JEE Advanced. JEE Main rank is not used for IIT allotment' },
    ] });
    const w = waysIn([iit]);
    expect(w.map((x) => x.label)).toEqual(['JEE Advanced']);
    expect(w[0].first).toBe('JEE Main');
  });
  it('keeps JEE Main as its own way where it gets a seat by itself (best of the two ranks)', () => {
    const iiitb = base({ id: 'own', name: 'IIIT Bangalore', exams: [
      { e: 'JEE Main', db: 'JEE Main', use: 'valid JEE Main score required; merit on best AIR of JEE Main or JEE Advanced' },
      { e: 'JEE Advanced', db: 'JEE Advanced', use: 'AIR may be used instead of JEE Main AIR if better' },
    ] });
    expect(waysIn([iiitb]).map((x) => x.label).sort()).toEqual(['JEE Advanced', 'JEE Main']);
  });
});

describe('How to get in: exams tied to courses', () => {
  const jac = base({ id: 'jac-delhi', name: 'JAC Delhi', progs: ['CSE', 'ECE', 'CSD'], nprogs: 3, exams: [
    { e: 'JEE Main (Paper 1)', db: 'JEE Main', use: 'rank', p: ['CSE', 'ECE', 'CSD'], np: 3, allp: false },
    { e: 'UCEED', db: 'UCEED', use: 'score', p: ['CSD'], np: 1, allp: false },
  ] });
  it('keeps the courses each exam leads to', () => {
    const w = waysIn([jac]);
    expect(w.map((x) => [x.label, x.courses])).toEqual([['JEE Main', ['CSE', 'ECE', 'CSD']], ['UCEED', ['CSD']]]);
    expect(coursesHere(w)).toEqual(['CSE', 'ECE', 'CSD']);
    expect(coursesDiffer(w)).toBe(true);
    expect(w.filter((x) => leadsTo(x, 'CSE')).map((x) => x.label)).toEqual(['JEE Main']);
    expect(leadsToWords(w[0], 3)).toBe('All 3 courses here');
    expect(leadsToWords(w[1], 3)).toBe('CSD');
  });
  it('needs no course pick when every exam leads to every course, or the data has no course lists', () => {
    const same = base({ exams: [{ e: 'A', db: 'A', use: null, p: ['x', 'y'], np: 2 }, { e: 'B', db: 'B', use: null, p: ['x', 'y'], np: 2 }] });
    expect(coursesDiffer(waysIn([same]))).toBe(false);
    const old = base({ exams: [{ e: 'A', db: 'A', use: null }, { e: 'B', db: 'B', use: null }] });
    const w = waysIn([old]);
    expect(w.every((x) => x.allCourses)).toBe(true);
    expect(coursesDiffer(w)).toBe(false);
  });
  it('groups courses by degree', () => {
    expect(groupCourses(['B.Tech CSE', 'B.Des Communication', 'Mechanical Engineering']).map((g) => [g.degree, g.courses.length]))
      .toEqual([['B.Tech / B.E.', 2], ['B.Des', 1]]);
    expect(degreeOf('B.Sc Computer Science')).toBe('B.Sc and BS');
  });
});
