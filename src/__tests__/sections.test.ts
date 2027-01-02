import { afterEach, describe, expect, it } from 'vitest';
import { bundledGroups, cutoffPages, homeId, nameOnServer, pagesOf, recordsIn, seatState, sectionPage, sectionsOf, setGroups, setSection } from '../lib/sections';
import { onCurrentPages, pageOf } from '../lib/joined';
import { sectionFor, streamPool } from '../lib/pool';
import { feesFor, oneTrust, parseTrust } from '../lib/trust';
import { applyBundled, loadAcceptedExams, loadAffiliates, loadOfferedCourses, oneList, type OfferedCourse } from '../lib/live';
import { admissionGuide } from '../lib/admission';
import { nirfOf, setLiveNirf } from '../lib/nirf';
import { matchesCollege } from '../lib/names';
import { screensForLink } from '../lib/applink';
import { collegeById, cutoffsByCollege, data, reindex } from '../lib/data';
import { routeHomeState } from '../lib/homeStates';
import { quotaApplies } from '../lib/predict';
import { stateSeatsOf } from '../lib/stateSeats';
import { freshState } from '../lib/store';
import type { AppState, College, Scholarship } from '../lib/types';
import raw from '../data/sections.json';

const at = (section: string | null) => { setSection(section); reindex(); };
const has = (r: RegExp) => (c: College) => (cutoffsByCollege.get(c.id) ?? []).some((k) => r.test(k.r) && !k.e);
/** Three separate colleges of the sample, put together as one for a test. */
function three() {
  setGroups(null); reindex();
  const [a] = data.colleges.filter(has(/JoSAA/)).filter((c) => c.fee4yLakh != null && c.salaryLpa != null), [b] = data.colleges.filter(has(/CLAT/)), [c] = data.colleges.filter(has(/CSAS B\.Com/));
  const was = { a: { ...a }, b: { ...b }, c: { ...c } };
  setGroups({ [a.id]: { Engineering: a.id, Law: b.id, Commerce: c.id } }); reindex();
  return was;
}
afterEach(() => { bundledGroups(); setSection(null); applyBundled(); });

describe('one page for a college with several sections', () => {
  it('shows each student their own section\'s figures under one name, and never another section\'s', () => {
    const n = data.colleges.length, { a, b, c } = three();
    const money = (x: College) => [x.fee4yLakh, x.feeConf, x.feeYears, x.salaryLpa, x.placementPct, x.tuitionYear];
    for (const [s, own] of [['Engineering', a], ['Law', b], ['Commerce', c]] as const) {
      at(s);
      const one = collegeById.get(a.id)!;
      expect([one.name, one.city, one.state]).toEqual([a.name, a.city, a.state]);
      expect(money(one)).toEqual(money(own));
      expect(collegeById.has(b.id) || collegeById.has(c.id)).toBe(false);
      expect(new Set(data.colleges.map((x) => x.id)).size).toBe(data.colleges.length);
      expect(data.colleges.some((x) => x.id === a.id)).toBe(true);
      expect(streamPool(s).some((x) => x.id === a.id)).toBe(true);
      expect(sectionFor(a.id, s)).toBe(s);
    }
    at('Design'); // not taught here: the page that stays speaks
    expect(money(collegeById.get(a.id)!)).toEqual(money(a));
    expect(n).toBeGreaterThan(0);
  });
  it('keeps every section\'s cutoffs apart, and brings them back when the section changes', () => {
    const { a, b, c } = three(), routes = () => [...new Set((cutoffsByCollege.get(a.id) ?? []).filter((k) => !k.e).map((k) => k.r))].sort();
    at('Engineering'); const eng = routes();
    expect(eng.some((r) => /JoSAA/.test(r))).toBe(true);
    at('Law'); expect(routes()).toEqual(['CLAT']);
    at('Commerce'); expect(routes().every((r) => /B\.Com|JIPMAT/.test(r))).toBe(true);
    at('Engineering'); expect(routes()).toEqual(eng);
    expect(data.cutoffs.some((k) => k.c === b.id || k.c === c.id)).toBe(false);
    at(null); expect(routes()).toEqual(expect.arrayContaining([...eng, 'CLAT']));
  });
  it('goes back to the separate pages exactly when nothing is joined', () => {
    setGroups(null); reindex();
    const ids = data.colleges.map((c) => c.id).sort(), cuts = data.cutoffs.length, one = JSON.stringify(data.colleges);
    bundledGroups(); at('Commerce'); at('Sciences');
    setGroups(null); setSection(null); reindex();
    expect(data.colleges.map((c) => c.id).sort()).toEqual(ids);
    expect(data.cutoffs.length).toBe(cuts);
    expect(JSON.stringify(data.colleges)).toBe(one);
    expect(recordsIn(data.colleges)).toBe(data.colleges);
  });
  it('shows nothing where the section\'s own record isn\'t on the phone', () => {
    at('Commerce'); // Manipal University Jaipur: the sample holds only its engineering record
    expect([collegeById.get(2261)!.fee4yLakh, collegeById.get(2261)!.salaryLpa]).toEqual([null, null]);
    expect((cutoffsByCollege.get(2261) ?? []).length).toBe(0);
  });
  it('reads each section\'s own exams, and every section\'s courses and affiliated colleges', async () => {
    const asked: string[] = [];
    const f = (async (u: string) => { asked.push(String(u)); const id = Number(/cid=(\d+)/.exec(String(u))![1]);
      const body = /exam_list/.test(u) ? [{ e: 'CLAT' }] : /course_list/.test(u) ? [{ d: 'BBA', n: 'BBA', y: 3, s: id === 6080 ? 60 : null, sc: id === 6080 ? 'official' : null }] : [{ id: 3063, n: 'Itself', k: 1 }, { id: 6246, n: 'Jain', k: 2 }];
      return new Response(JSON.stringify(body), { status: 200 }); }) as unknown as typeof fetch;
    at('Law');
    await loadAcceptedExams(2261, { f });
    expect(asked.map((u) => /cid=(\d+)/.exec(u)![1])).toEqual(['3063']);
    const list = await loadOfferedCourses(2261, { f });
    expect(list.map((c) => [c.n, c.s])).toEqual([['BBA', 60]]);
    expect((await loadAffiliates(2261, f)).some((x) => x.id === 2261)).toBe(false);
  });
  it('lists a course once, with the official figure', () => {
    const row = (x: Partial<OfferedCourse>): OfferedCourse => ({ d: 'B.Com', n: 'B.Com (Hons)', y: 3, s: null, sy: null, sc: null, ss: null, f: null, ft: null, fy: null, fv: null, fc: null, fs: null, ...x });
    expect(oneList([[row({ s: 60, sc: 'listed', f: 9000, fc: 'listed' })], [row({ n: 'B.Com Hons', s: 120, sc: 'official' })]])).toEqual([row({ s: 120, sc: 'official', f: 9000, fc: 'listed' })]);
  });
});

describe('what the college is as a whole', () => {
  it('has one set of ranks and approvals, and each section\'s own fees', () => {
    at('Commerce');
    setLiveNirf([{ college_id: 2261, list: 'Engineering', year: 2025, rank: 58, band: null }, { college_id: 6080, list: 'University', year: 2025, rank: 58, band: null }]);
    expect(nirfOf(2261, 'Engineering')?.rank).toBe(58);
    expect(nirfOf(2261, 'Commerce')?.list).toBe('University');
    const row = (type: string, courses: string, total: number) => ({ type, courses, total, source: 'x', year: '2026-27' });
    const eng = parseTrust({ naac: { grade: 'A+', part: false }, nba: [{ program: 'Civil', till: '2028-06-30' }], fees: [row('Engineering', 'B.Tech Computer Science', 1900000)] });
    const com = parseTrust({ naac: { grade: 'A+', part: true }, nba: [{ program: 'Civil', till: '2028-06-30' }], fees: [row('Commerce and arts', 'BBA', 442000)] });
    const t = oneTrust([com, eng], 'Commerce');
    expect([t.naac?.part, t.nba.length, feesFor(t, 'Commerce').map((f) => f.total)]).toEqual([false, 1, [442000]]);
    const all = parseTrust({ fees: [row('Engineering', 'B.Tech Computer Science', 1900000), row('Law', 'BBA LLB', 1180000), row('Commerce and arts', 'BBA', 442000)] });
    expect([feesFor(all, 'Commerce'), feesFor(all, 'Law'), feesFor(all, 'Sciences')].map((l) => l.map((f) => f.total))).toEqual([[442000], [1180000], []]);
  });
  it('lists a scholarship once, and keeps a B.Tech one from other students', () => {
    const s = (id: number, c: number, name: string, label = 'All', course?: string): Scholarship => ({ id, name, level: 'college', college_ids: [c], tiers: [{ label, type: 'pct_of_fee', value: 10, period: 'year', conds: course ? [['course', null, null, null, course]] : [] }] });
    data.scholarships = [s(90001, 2261, 'Merit'), s(90002, 6080, 'merit '), s(90003, 2261, 'BTech merit fee'), s(56, 2261, 'Many'), s(341, 3063, 'Rajasthan merit'), s(90004, 2261, 'Girls'), s(90005, 2261, 'Branches', 'PCM 90%', 'CSE or ECE branches only')];
    at('Commerce');
    const mine = () => data.scholarships.filter((x) => x.college_ids?.includes(2261)).map((x) => x.id);
    expect(mine()).toEqual([90001, 341, 90004]);
    at('Engineering');
    expect(mine()).toEqual([90001, 90003, 341, 90004, 90005]);
  });
  it('keeps notes written for one section with that section', () => {
    const id = 2273; // Jamia Millia Islamia: the guide was written for B.Tech
    at('Engineering'); expect(admissionGuide(id)).not.toBeNull();
    at('Law'); expect(admissionGuide(id)).toBeNull();
  });
});

describe('what the student saved on a page that is now part of another', () => {
  it('moves to the one page, once', () => {
    const s = { ...freshState(), shortlist: [6080, 2261, 3063], compare: [3063], follows: { exams: [], colleges: [6080], scholarships: [56, 341] },
      profile: { applications: [{ c: 3063, status: 'applied', at: '2027-01-01' }], heard: [{ t: 'worry', s: 'fees', x: 6080, a: 'still', at: '2027-01-01' }], schemes: [1115] } } as unknown as AppState;
    const n = onCurrentPages(s);
    expect([n.shortlist, n.compare, n.follows.colleges, n.follows.scholarships]).toEqual([[2261], [2261], [2261], [341]]);
    expect([n.profile!.applications![0].c, n.profile!.heard![0].x, n.profile!.schemes]).toEqual([2261, 2261, [340]]);
    expect(onCurrentPages(n)).toEqual(n);
  });
  it('opens from links, search and the server, by any of its names', () => {
    const { a, b } = three();
    at('Law');
    expect(nameOnServer(collegeById.get(a.id)!)).toBe(b.name);
    expect(matchesCollege(collegeById.get(a.id)!, b.name)).toBe(true);
    const name = btoa(String.fromCharCode(...new TextEncoder().encode(b.name))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(screensForLink(`https://x.test/app/college/${name}`)?.[1]).toEqual({ name: 'college', id: a.id });
  });
});

describe('a GGSIPU college outside Delhi', () => {
  it('shows the state it is in, and its home seats are still for Delhi students', () => {
    at('Engineering');
    for (const [id, state] of [[148, 'Uttar Pradesh'], [152, 'Haryana'], [154, 'Uttar Pradesh'], [158, 'Uttar Pradesh'], [162, 'Haryana']] as const) {
      const c = collegeById.get(id);
      if (!c) continue;
      expect([c.state, seatState(c)]).toEqual([state, 'Delhi']);
      expect([quotaApplies('H', 'Delhi', c), quotaApplies('O', 'Delhi', c), quotaApplies('H', state, c), quotaApplies('O', state, c)]).toEqual([true, false, false, true]);
      if ((cutoffsByCollege.get(id) ?? []).some((r) => r.q === 'H')) expect(stateSeatsOf(id)?.state).toBe('Delhi');
    }
    const iit = data.colleges.find((c) => c.state === 'Delhi')!;
    expect([seatState(iit), quotaApplies('H', 'Delhi', iit)]).toEqual(['Delhi', true]);
    expect(routeHomeState('GGSIPU')).toBe('Delhi');
  });
});

describe('the list of joined colleges', () => {
  it('names each record once, under a page that is one of them', () => {
    const pages = raw.pages as unknown as Record<string, Record<string, number>>, seen = new Set<number>();
    for (const [h, by] of Object.entries(pages)) {
      const ids = new Set(Object.values(by));
      expect(ids.has(Number(h)) && ids.size > 1).toBe(true);
      for (const id of ids) { expect(seen.has(id)).toBe(false); seen.add(id); expect(pageOf(id)).toBe(Number(h)); }
    }
    expect(Object.keys(pages).length).toBe(741);
    expect([homeId(3063), sectionsOf(6080), pagesOf(0), cutoffPages(5)]).toEqual([2261, ['Engineering', 'Law', 'Commerce'], [0], [5]]);
    at('Law'); expect([sectionPage(2261), pagesOf(2261)]).toEqual([3063, [3063, 2261, 6080]]);
  });
  it('sends a repeated page to the one page of its college', () => {
    expect([287, 2914, 4021, 5657, 6657, 3648].map(pageOf)).toEqual([374, 2915, 2849, 9108, 374, 158]);
  });
  // Shourya, 29 Dec 2026: "Do not merge", and the pairs to keep until an official document settles them.
  it('never joins the pairs that are to stay apart', () => {
    for (const [a, b] of [[708, 2914], [260, 3170], [224, 5657], [1642, 7536], [148, 215], [226, 9117], [417, 9251], [1065, 1183], [1615, 3307], [1774, 1906], [2464, 9201], [5078, 5305], [6146, 6776], [6177, 6821], [7721, 7722], [7730, 7731], [2848, 2849], [2849, 6197], [4154, 9095], [9067, 9097], [9071, 9072], [8722, 8724], [6789, 2891]]) expect(pageOf(a)).not.toBe(pageOf(b));
  });
});
