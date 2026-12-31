// "Your edge" leads Home for a student with no score (lib/edge.ts, components/YourEdge.tsx).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { Home } from '../screens/Home';
import { data, reindex } from '../lib/data';
import { earlyClose, edgeOf, edgesFor } from '../lib/edge';
import { homeGuide } from '../lib/guide';
import { affinityNow } from '../lib/affinityNow';
import { understand } from '../lib/know';
import { getSignals } from '../lib/signals';
import { getState, resetState, setState } from '../lib/store';
import { nirfSortKey } from '../lib/nirf';
import { starterFor } from '../lib/starter';
import { womenOnly } from '../lib/women';
import { shortName } from '../lib/names';
import type { Course, Profile } from '../lib/types';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const as = (p: Profile, more: object = {}) => setState((x) => ({ ...x, profile: p, shortlist: [], follows: { exams: [], colleges: [] }, ...more }));
const home = () => renderToString(<NavContext.Provider value={nav}><Home /></NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const guide = (today = '2026-12-31') => { const s = getState(), a = affinityNow(); return homeGuide({ s, u: understand(s, a.leanings), sig: getSignals(), matches: a.matches, picks: a.picks.map((x) => x.c), today }); };
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Odisha', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: ['Computer Science'] };
const NIT = 'JoSAA (NIT/IIIT/GFTI)', CSE = 'Computer Science and Engineering (4 Years, Bachelor of Technology)', CIVIL = 'Civil Engineering (4 Years, Bachelor of Technology)';
const odisha = () => data.colleges.find((c) => c.state === 'Odisha' && data.cutoffs.some((r) => r.c === c.id && r.r === NIT && r.q === 'H'))!;
const saved = { courses: data.courses, girls: data.girls };
const put = (courses: Course[], girls: Course[] = []) => { data.courses = courses; data.girls = girls; reindex(); };
const row = (q: 'H' | 'O', n: string, v: number): Course => ({ c: odisha().id, r: NIT, k: 'OPEN', q, n, v });
afterEach(() => { data.courses = saved.courses; data.girls = saved.girls; reindex(); resetState(); });

describe('your edge', () => {
  it('finds a college in the student\'s own state where the last seat goes later to them, and differs by state', () => {
    const a = edgesFor(P), b = edgesFor({ ...P, homeState: 'Delhi' });
    expect(a.length).toBeGreaterThan(0); expect(b.length).toBeGreaterThan(0);
    for (const [list, state] of [[a, 'Odisha'], [b, 'Delhi']] as const) for (const e of list) { expect(e.c.state).toBe(state); expect(e.mine / e.others).toBeGreaterThanOrEqual(1.25); }
    expect(a[0].c.id).not.toBe(b[0].c.id);
  });
  it('compares the same course on both sides, in the branch they picked', () => {
    put([row('H', CSE, 9635), row('O', CSE, 4266), row('H', CIVIL, 40000), row('O', CIVIL, 25000)]);
    expect(edgesFor(P).find((x) => x.c.id === odisha().id)).toMatchObject({ mine: 9635, others: 4266, course: CSE, girls: false });
    expect(edgesFor({ ...P, branches: ['Civil'] }).find((x) => x.c.id === odisha().id)).toMatchObject({ mine: 40000, others: 25000 });
  });
  it('counts the girls\' seats only for a girl, and only when they close later', () => {
    put([row('H', CSE, 9635), row('O', CSE, 4266)], [row('H', CSE, 15000)]);
    const at = (p: Profile) => edgesFor(p).find((x) => x.c.id === odisha().id)!;
    expect(at({ ...P, gender: 'female' })).toMatchObject({ mine: 15000, girls: true });
    expect(at(P)).toMatchObject({ mine: 9635, girls: false });
    put([row('H', CSE, 9635), row('O', CSE, 4266)], [row('H', CSE, 9000)]);
    expect(at({ ...P, gender: 'female' })).toMatchObject({ mine: 9635, girls: false });
  });
  it('never sends a boy to a women\'s college, or anyone to a college with no rank', () => {
    for (const homeState of ['Delhi', 'Uttar Pradesh', 'Rajasthan', 'Telangana']) for (const e of edgesFor({ ...P, homeState })) { expect(e.c.name).not.toMatch(/women/i); expect(nirfSortKey(e.c.id, 'Engineering')).toBeLessThanOrEqual(300); }
  });
  it('stops once there is a score, and leaves out exams not taken and a school in another state', () => {
    expect(edgesFor({ ...P, scores: { 'JEE Main': { status: 'taken', rank: 22000 } } })).toEqual([]);
    expect(edgesFor({ ...P, notTaking: ['JEE Main'] })).toEqual([]);
    expect(edgesFor({ ...P, domicile: { school: { c11_12: 'Rajasthan' } } }).filter((e) => e.route === NIT)).toEqual([]);
  });
  it('opens Home with it, and the scholarship, the button and the first list go by the same college', () => {
    put([row('H', CSE, 9635), row('O', CSE, 4266)]); as(P);
    const top = edgesFor(P)[0], g = guide(), h = home();
    expect(g.verdict!.head).toBe(`${shortName(top.c)} is easier for you to get into than for most`);
    expect(g.aidAt!.map((c) => c.id)).toEqual([top.c.id]); expect(g.first!.id).toBe(top.c.id); expect(g.say).toBeUndefined();
    expect(g.recs.map((r) => r.id)).not.toContain(`see:${top.c.id}`);
    expect(h).toContain('Students from Odisha, like you'); expect(h).toContain('who pass Class 12 in Odisha'); expect(h).toContain(`See ${shortName(top.c)}`);
    expect(h.match(/like you/g)).toHaveLength(1);
  });
  it('never opens Home for a boy with a college only for women, also where there is no edge', () => {
    for (const homeState of ['Rajasthan', 'Delhi', 'Tamil Nadu', 'Maharashtra', 'Telangana']) for (const likes of [[], ['state:' + homeState]]) {
      as({ ...P, homeState, likes }); const g = guide(); if (g.first) expect(womenOnly(g.first), g.first.name).toBe(false);
      expect(starterFor(getState().profile!).filter((x) => womenOnly(x.c)).map((x) => x.c.name).join()).toBe('');
    }
    const named = data.colleges.find((c) => /^Banasthali Vidyapith/.test(c.name)); if (named) expect(womenOnly(named)).toBe(true);
  });
  it('gives way to a college they saved, and shows the edge there when there is one', () => {
    const top = edgesFor(P)[0], far = data.colleges.find((c) => c.state === 'Kerala' && /National Institute of Technology/.test(c.name))!;
    as(P, { shortlist: [top.c.id] }); expect(guide().verdict!.head).toBe(`I would start with ${shortName(top.c)}`); expect(guide().edge).toMatchObject({ own: false });
    as(P, { shortlist: [far.id] }); expect(guide().edge).toBeUndefined(); expect(edgeOf(far, P)).toBeNull();
  });
});

describe('a form that closes before the first result', () => {
  const old = data.exams, main = () => data.exams.find((e) => e.name === 'JEE Main')!;
  afterEach(() => { data.exams = old; reindex(); resetState(); });
  const dates = (conf = 'exact') => { data.exams = old.map((e) => (e.name === 'JEE Main' ? { ...main(), conf, dateConfs: undefined, apply: [['2026-10-24', '2026-11-26'], ['2027-01-05', '2027-02-03']], examDate: '2027-01-20', resultDate: '2027-02-12' } : e)); reindex(); };
  it('is found only while it can still be filled, and never on an estimated date', () => {
    dates(); expect(earlyClose(P, 'JEE Main', '2026-12-31')).toMatchObject({ close: '2027-02-03', result: '2027-02-12' });
    expect(earlyClose({ ...P, scores: { 'JEE Main': { status: 'taken', rank: 5 } } }, 'JEE Main', '2026-12-31')).toBeNull();
    expect(earlyClose(P, 'JEE Main', '2027-02-04')).toBeNull();
    dates('estimated'); expect(earlyClose(P, 'JEE Main', '2026-12-31')).toBeNull();
  });
  it('is one of the next steps on Home before the form opens, and part of the form step after', () => {
    dates(); as(P);
    expect(guide('2026-12-31').recs.find((r) => r.id === 'early:JEE Main')!.why).toMatch(/closes on 3 Feb 2027.*comes on 12 Feb 2027/);
    const open = guide('2027-01-06').recs; expect(open.some((r) => r.id === 'early:JEE Main')).toBe(false); expect(open.find((r) => r.id === 'form:JEE Main')!.why).toMatch(/would not wait for it/);
  });
});
