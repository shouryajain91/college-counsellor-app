// "Your edge" on Home for a student with no score (lib/edge.ts, components/YourEdge.tsx).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { YourEdge } from '../components/YourEdge';
import { data, reindex } from '../lib/data';
import { earlyClose, edgesFor } from '../lib/edge';
import { homeGuide } from '../lib/guide';
import { affinityNow } from '../lib/affinityNow';
import { understand } from '../lib/know';
import { getSignals } from '../lib/signals';
import { getState, resetState, setState } from '../lib/store';
import { nirfSortKey } from '../lib/nirf';
import { shortName } from '../lib/names';
import type { Course, Profile } from '../lib/types';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const card = (p: Profile) => renderToString(<NavContext.Provider value={nav}><YourEdge p={p} fallback={<b>as before</b>} /></NavContext.Provider>).replace(/<!-- -->/g, '');
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Odisha', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: ['Computer Science'] };
const NIT = 'JoSAA (NIT/IIIT/GFTI)', CSE = 'Computer Science and Engineering (4 Years, Bachelor of Technology)', CIVIL = 'Civil Engineering (4 Years, Bachelor of Technology)';
const odisha = () => data.colleges.find((c) => c.state === 'Odisha' && data.cutoffs.some((r) => r.c === c.id && r.r === NIT && r.q === 'H'))!;
const saved = { courses: data.courses, girls: data.girls };
const put = (courses: Course[], girls: Course[] = []) => { data.courses = courses; data.girls = girls; reindex(); };
const row = (q: 'H' | 'O', n: string, v: number): Course => ({ c: odisha().id, r: NIT, k: 'OPEN', q, n, v });
afterEach(() => { data.courses = saved.courses; data.girls = saved.girls; reindex(); });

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
  it('says it in plain words, and the counsellor does not name the same college below it', () => {
    put([row('H', CSE, 9635), row('O', CSE, 4266)]);
    const top = edgesFor(P)[0], h = card(P);
    expect(h).toContain(`${shortName(top.c)} is easier for you to get into than for most`);
    expect(h).toContain('Students from Odisha, like you');
    expect(h).toContain('who pass Class 12 in Odisha');
    setState((x) => ({ ...x, profile: P, follows: { exams: [], colleges: [] } }));
    const st = getState(), a = affinityNow(), g = homeGuide({ s: st, u: understand(st, a.leanings), sig: getSignals(), matches: a.matches, picks: [top.c, ...a.picks.map((x) => x.c)], today: '2026-12-30' });
    expect(g.recs.map((r) => r.id)).not.toContain(`see:${top.c.id}`);
    resetState();
  });
});

describe('when there is no edge', () => {
  const old = data.exams, main = () => data.exams.find((e) => e.name === 'JEE Main')!;
  afterEach(() => { data.exams = old; reindex(); });
  const dates = (conf = 'exact') => { data.exams = old.map((e) => (e.name === 'JEE Main' ? { ...main(), conf, dateConfs: undefined, apply: [['2026-10-24', '2026-11-26'], ['2027-01-05', '2027-02-03']], examDate: '2027-01-20', resultDate: '2027-02-12' } : e)); reindex(); };
  const none: Profile = { ...P, homeState: 'Ladakh' };
  it('warns about a form that closes before the first result, never on an estimated date', () => {
    dates(); expect(earlyClose(none, '2026-12-31')).toMatchObject({ exam: 'JEE Main', close: '2027-02-03', result: '2027-02-12' });
    expect(earlyClose({ ...none, scores: { 'JEE Main': { status: 'taken', rank: 5 } } }, '2026-12-31')).toBeNull();
    expect(earlyClose(none, '2027-02-04')).toBeNull();
    dates('estimated'); expect(earlyClose(none, '2026-12-31')).toBeNull();
  });
  it('keeps Home as it was when there is nothing to say', () => { expect(card({ ...none, stream: 'Law', scores: {} })).toContain('as before'); });
});
