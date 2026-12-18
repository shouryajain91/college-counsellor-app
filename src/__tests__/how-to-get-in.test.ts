import { describe, expect, it } from 'vitest';
import { coursesWords, docsShown, parseRoutes, routeExams, routesFor, sourceLine, stepsShown, type AdmissionRoute } from '../lib/howIn';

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
