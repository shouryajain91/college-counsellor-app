import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { routeCuts } from '../lib/compare';
import { bundled, data } from '../lib/data';
import { answerState, routeHomeState, shouldAskState } from '../lib/homeStates';
import { applyLive, fetchLive, latestPerQuota } from '../lib/live';
import { quotaApplies } from '../lib/predict';
import { setState } from '../lib/store';
import type { College, Profile } from '../lib/types';
import { Choices } from '../screens/Choices';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const delhi = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { percentile: 95 } }, branches: [], stream: 'Engineering', ...over,
});

// UPTAC as the server holds it: 2026 has only Uttar Pradesh home-state seats; other-state seats were last published for 2025.
const ids = [9101, 9102, 9103];
const rows = ids.flatMap((c, i) => [
  { route: 'UPTAC', college_id: c, program: 'Computer Science and Engineering', quota: 'H', category: 'OPEN', closing: 60000 + i * 40000, unit: 'rank', year: 2026 },
  { route: 'UPTAC', college_id: c, program: 'Computer Science and Engineering', quota: 'O', category: 'OPEN', closing: 80000 + i * 40000, unit: 'rank', year: 2025 },
]);
const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
const fake = (async (url: string) => {
  const u = decodeURIComponent(url);
  const off = /offset=(\d+)/.exec(u)?.[1];
  const page = <T,>(a: T[]) => (off && off !== '0' ? [] : a);
  if (u.includes('/exams?')) return json(page(bundled.exams.map((e) => ({ name: e.name, apply: e.apply, exam_date: e.examDate, result_date: e.resultDate, conf: e.conf, note: e.note, pool: e.pool }))));
  if (u.includes('/scholarships?')) return json(page(bundled.scholarships.map((s) => ({ id: s.id, name: s.name, level: s.level, state: s.state ?? null, college_id: s.college_ids?.[0] ?? null, tiers: [] }))));
  if (u.includes('/calendar_events?')) return json([]);
  const route = /route=eq\.([^&]+)/.exec(u)?.[1];
  const mine = rows.filter((x) => x.route === route);
  if (u.includes('select=year,unit')) return json(mine.length ? [{ year: 2026, unit: 'rank' }] : []);
  if (u.includes('select=year,quota')) {
    const lt = Number(/year=lt\.(\d+)/.exec(u)![1]);
    return json(mine.filter((x) => x.year < lt && u.includes(x.quota)).map((x) => ({ year: x.year, quota: x.quota })).slice(0, 1));
  }
  if (u.includes('/cutoffs?')) {
    const y = Number(/year=eq\.(\d+)/.exec(u)![1]);
    const qq = /quota=eq\.([A-Z])/.exec(u)?.[1];
    return json(page(mine.filter((x) => x.year === y && (!qq || x.quota === qq)).map(({ year: _y, ...r }) => r)));
  }
  if (u.includes('/colleges?')) return json(ids.map((id) => ({ id, name: `AKTU College ${id}`, city: 'Lucknow', state: 'Uttar Pradesh', tier: null, nirf: null, nirf_rank: null, median_salary_lpa: null, placement_pct: null, fee_4yr_lakh: 5 })));
  throw new Error('unexpected ' + u);
}) as unknown as typeof fetch;

describe('more than one home state', () => {
  it('home-state seats open in every state the student counts for', () => {
    const up = { state: 'Uttar Pradesh' } as College;
    expect(quotaApplies('H', ['Delhi'], up)).toBe(false);
    expect(quotaApplies('O', ['Delhi'], up)).toBe(true);
    expect(quotaApplies('H', ['Delhi', 'Uttar Pradesh'], up)).toBe(true);
    expect(quotaApplies('O', ['Delhi', 'Uttar Pradesh'], up)).toBe(false);
  });
  it('asks once per state, and remembers yes and no', () => {
    const p = delhi();
    expect(shouldAskState(p, 'Uttar Pradesh')).toBe(true);
    expect(shouldAskState(p, 'Delhi')).toBe(false);
    expect(shouldAskState(p, null)).toBe(false);
    const yes = answerState(p, 'Uttar Pradesh', true);
    expect(yes.alsoHome).toEqual(['Uttar Pradesh']);
    expect(shouldAskState(yes, 'Uttar Pradesh')).toBe(false);
    expect(shouldAskState(answerState(p, 'Uttar Pradesh', false), 'Uttar Pradesh')).toBe(false);
  });
});

describe('UPTAC for a student from another state', () => {
  it('keeps each quota at its own latest year', () => {
    const r = latestPerQuota([
      { route: 'U', quota: 'H', year: 2026 }, { route: 'U', quota: 'H', year: 2025 }, { route: 'U', quota: 'O', year: 2025 }, { route: 'U', quota: 'O', year: 2024 },
    ]);
    expect(r.map((x) => `${x.quota}${x.year}`)).toEqual(['H2026', 'O2025']);
  });
  it('gets other-state seats from the year they were last published, and is asked about Uttar Pradesh', async () => {
    const p = delhi();
    setState((x) => ({ ...x, profile: p, choices: { route: 'UPTAC', items: [], at: '2026-12-15' } }));
    applyLive(await fetchLive(p, fake));
    expect(routeHomeState('UPTAC')).toBe('Uttar Pradesh');
    const rc = routeCuts(p, 'UPTAC');
    expect(rc.cuts.size).toBe(3);
    expect(data.cutoffs.filter((r) => r.r === 'UPTAC' && r.q === 'O').every((r) => r.y === 2025)).toBe(true);
    expect(data.cutoffs.filter((r) => r.r === 'UPTAC' && r.q === 'H').every((r) => r.y == null)).toBe(true);
    const html = renderToString(<NavContext.Provider value={nav}><Choices /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('Are you also a student of Uttar Pradesh?');
    // Said yes: the 2026 home-state numbers apply instead.
    const both = answerState(p, 'Uttar Pradesh', true);
    expect([...routeCuts(both, 'UPTAC').cuts.values()].map((x) => x.v)).toEqual([60000, 100000, 140000]);
  });
});

describe('Home and the Scholarships page agree', () => {
  it("a college's own scheme counts only when that college is on the student's list or within reach", async () => {
    const { evalAll, myScholarships } = await import('../lib/scholarships');
    const p = delhi();
    const college = evalAll(p).find((r) => r.verdict === 'Eligible' && r.s.level === 'college' && r.s.college_ids?.length);
    if (!college) return;
    const none = { shortlist: [], follows: { colleges: [] } };
    expect(myScholarships(p, none, []).some((r) => r.s.id === college.s.id)).toBe(false);
    expect(myScholarships(p, { shortlist: [college.s.college_ids![0]], follows: { colleges: [] } }, []).some((r) => r.s.id === college.s.id)).toBe(true);
  });
});
