import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bundled, collegeById, cutoffsByCollege, data, examByName, routeByName } from '../lib/data';
import {
  aggregateCutoffs, applyBundled, getLiveStatus, LIVE_KEY, loadCachedLive, refreshLive, routesFor, toCollege, toScholarship,
  type CutoffRow,
} from '../lib/live';
import { predictCollege } from '../lib/predict';
import type { Profile } from '../lib/types';

const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: '12', homeState: 'Rajasthan', category: 'OBC', gender: 'male',
  scores: { 'JEE Main': { status: 'taken', rank: 20000, categoryRank: 4000 } }, branches: [], ...over,
});

const row = (over: Partial<CutoffRow>): CutoffRow => ({
  route: 'JoSAA (NIT/IIIT/GFTI)', college_id: 9001, program: 'Civil Engineering', quota: 'O', category: 'OPEN', closing: 1000, unit: 'rank', ...over,
});

describe('aggregateCutoffs', () => {
  it('rolls program rows into lenient, typical and CSE closings for ranks', () => {
    const out = aggregateCutoffs([
      row({ program: 'Computer Science and Engineering', closing: 5000 }),
      row({ program: 'Computer Science and Engineering (AI)', closing: 6000 }),
      row({ program: 'Civil Engineering', closing: 30000 }),
      row({ program: 'Mechanical Engineering', closing: 20000 }),
    ]);
    expect(out).toEqual([{ c: 9001, r: 'JoSAA (NIT/IIIT/GFTI)', k: 'OPEN', q: 'O', a: 30000, m: 13000, s: 6000 }]);
  });

  it('shows a typical rank as a whole number when two branches average to a half (26 Dec 2026)', () => {
    const out = aggregateCutoffs([row({ program: 'Mechanical Engineering', closing: 1288933 }), row({ program: 'Electronics and Communication Engineering', closing: 1394378 })]);
    expect(out[0].m).toBe(1341656);
  });

  it('treats a smaller closing as easier for percentiles and folds quota suffixes into the category', () => {
    const out = aggregateCutoffs([
      row({ route: 'Maharashtra CAP', unit: 'pct', quota: 'H', category: 'OBC|H', program: 'Computer Engineering', closing: 98.5 }),
      row({ route: 'Maharashtra CAP', unit: 'pct', quota: 'H', category: 'OBC|O', program: 'Computer Science and Engineering', closing: 97.2 }),
      row({ route: 'Maharashtra CAP', unit: 'pct', quota: 'H', category: 'OBC|S', program: 'Civil Engineering', closing: 80.1 }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ k: 'OBC', q: 'H', a: 80.1, m: 97.2, s: 97.2 });
  });

  it('drops rows the app cannot use', () => {
    const out = aggregateCutoffs([
      row({ category: 'BC-A' }), row({ unit: 'score:999' }), row({ closing: null }), row({ closing: 0 }), row({ quota: 'X' }),
    ]);
    expect(out).toEqual([]);
  });
});

describe('row mapping', () => {
  it('maps a college row', () => {
    const c = toCollege({
      id: 5, name: ' National Institute of Technology  Calicut ', city: 'Kozhikode', state: 'Kerala', tier: 'Tier 2', nirf: 'Rank 101-150',
      nirf_rank: null, median_salary_lpa: '12.5', placement_pct: 104, fee_4yr_lakh: null,
    });
    expect(c).toMatchObject({ name: 'National Institute of Technology Calicut', kind: 'NIT', nirfBand: '101-150', salaryLpa: 12.5, placementPct: 100, fee4yLakh: null });
  });

  it('maps scholarship conditions from objects to the app format', () => {
    const s = toScholarship({
      id: 1, name: 'Merit award', level: 'college', state: null, college_id: 2269,
      tiers: [{ label: 'Top 10', type: 'pct_of_fee', value: 100, period: 'year', cap: null, conds: [{ field: 'rank', exam: 'VITEEE', min: 1, max: 10, text: null }] }],
    });
    expect(s).toEqual({
      id: 1, name: 'Merit award', level: 'college', college_ids: [2269],
      tiers: [{ label: 'Top 10', type: 'pct_of_fee', value: 100, period: 'year', conds: [['rank', 'VITEEE', 1, 10, null]] }],
    });
    expect(toScholarship({ id: 2, name: 'x', level: 'other', state: null, college_id: null, tiers: [] })).toBeNull();
  });

  it('lists the counselling routes for the exams the student entered', () => {
    expect(routesFor(null)).toEqual([]);
    expect(routesFor(student({ scores: { BITSAT: { score: 300 } } }))).toEqual(['BITSAT (own test)']);
  });
});

/** A stand-in for the college-finder server. */
function fakeServer(opts: { fail?: boolean } = {}) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const f = vi.fn(async (input: string, init?: RequestInit) => {
    calls.push({ url: input, headers: (init?.headers ?? {}) as Record<string, string> });
    if (opts.fail) throw new Error('offline');
    const url = new URL(input);
    const table = url.pathname.split('/').pop();
    const offset = Number(url.searchParams.get('offset') ?? 0);
    let body: unknown[] = [];
    if (table === 'exams') body = offset ? [] : [{ name: 'JEE Main', apply: [['2026-11-01', '2026-11-30']], exam_date: '2027-01-22', result_date: null, conf: 'exact', note: 'Session 1', pool: 1300000 }];
    if (table === 'scholarships') body = offset ? [] : [{ id: 7, name: 'Live scheme', level: 'central', state: null, college_id: null, tiers: [{ label: 'All', type: 'fixed_inr', value: 1000, period: 'year', conds: [] }] }];
    if (table === 'cutoffs' && url.searchParams.get('limit') === '1') {
      body = url.searchParams.get('route') === 'eq.JoSAA (NIT/IIIT/GFTI)' ? [{ year: 2026, unit: 'rank' }] : [];
    } else if (table === 'cutoffs') {
      body = offset ? [] : [
        { route: 'JoSAA (NIT/IIIT/GFTI)', college_id: 9001, program: 'Computer Science and Engineering', quota: 'O', category: 'OPEN', closing: 15000, unit: 'rank' },
        { route: 'JoSAA (NIT/IIIT/GFTI)', college_id: 9001, program: 'Civil Engineering', quota: 'O', category: 'OPEN', closing: 45000, unit: 'rank' },
        { route: 'JoSAA (NIT/IIIT/GFTI)', college_id: 9001, program: 'Civil Engineering', quota: 'O', category: 'OBC', closing: 9000, unit: 'rank' },
      ];
    }
    if (table === 'calendar_events') body = offset ? [] : [
      { id: 501, kind: 'counselling_open', date: '2027-06-10', conf: 'estimated', label: 'JoSAA registration opens', exams: ['JEE Main', 'JEE Advanced'] },
      { id: 502, kind: 'allotment', date: 'soon', conf: 'estimated', label: 'Bad date', exams: [] },
    ];
    if (table === 'colleges') body = [{ id: 9001, name: 'National Institute of Technology Testpur', city: 'Testpur', state: 'Goa', tier: 'Tier 2', nirf: 'Rank 50', nirf_rank: 50, median_salary_lpa: 10, placement_pct: 80, fee_4yr_lakh: 6 }];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  return { f: f as unknown as typeof fetch, calls };
}

describe('refreshLive', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; },
    });
    applyBundled();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    applyBundled();
  });

  it('merges live data for the student and keeps the rest of the sample', async () => {
    const { f, calls } = fakeServer();
    const sampleOtherRoutes = bundled.cutoffs.filter((c) => c.r !== 'JoSAA (NIT/IIIT/GFTI)').length;
    const before = getLiveStatus().version;
    await refreshLive(student(), { f, now: new Date('2026-12-11T10:00:00Z') });

    expect(calls.every((c) => c.headers.apikey === LIVE_KEY && !('Authorization' in c.headers))).toBe(true);
    expect(calls.every((c) => !c.url.includes('select=*'))).toBe(true);
    expect(getLiveStatus()).toMatchObject({ source: 'live', at: '2026-12-11T10:00:00.000Z', version: before + 1, loading: false });
    expect(data.exams.map((e) => e.name)).toEqual(['JEE Main']);
    expect(examByName.get('JEE Main')?.examDate).toBe('2027-01-22');
    expect(data.scholarships.map((s) => s.name)).toEqual(['Live scheme']);
    expect(collegeById.get(9001)?.kind).toBe('NIT');
    expect(cutoffsByCollege.get(9001)).toHaveLength(2);
    expect(data.cutoffs.length).toBe(sampleOtherRoutes + 2);
    expect(routeByName.get('JoSAA (NIT/IIIT/GFTI)')?.year).toBe(2026);
    expect(data.events).toEqual([{ id: 501, kind: 'counselling_open', date: '2027-06-10', conf: 'estimated', label: 'JoSAA registration opens', exams: ['JEE Main', 'JEE Advanced'] }]);

    // The new college now shows up in predictions: OBC closing 9000 against category rank 4000.
    const p = predictCollege(student(), 9001);
    expect(p?.chance).toBe('Safe');

    // A saved copy lets the next start use live data straight away, with no network.
    applyBundled();
    expect(collegeById.has(9001)).toBe(false);
    loadCachedLive();
    expect(collegeById.has(9001)).toBe(true);

    // Within a day and for the same exams, nothing is fetched again.
    const again = fakeServer();
    await refreshLive(student(), { f: again.f, now: new Date('2026-12-11T20:00:00Z') });
    expect(again.calls).toHaveLength(0);
  });

  it('keeps the sample when college-finder cannot be reached', async () => {
    const { f } = fakeServer({ fail: true });
    const colleges = data.colleges.length;
    await refreshLive(student(), { f, force: true });
    expect(data.colleges.length).toBe(colleges);
    expect(data.exams).toBe(bundled.exams);
    expect(store['cc-live-v2']).toBeUndefined();
    expect(data.events).toBe(bundled.events);
  });
});
