// Shourya, 31 Dec 2026: "why are colleges like plaksha not showing in recommendations for me?" A student who wants to study
// abroad gets colleges with a real route there, and a good private college nobody ranked can come up too.
import { afterEach, describe, expect, it } from 'vitest';
import { abroadRoute } from '../lib/abroad';
import raw from '../data/abroad.json';
import { affinityTraits, leanClusters, standing } from '../lib/affinity';
import { affinityNow } from '../lib/affinityNow';
import { collegeById, cutoffsByCollege, data } from '../lib/data';
import { readFit } from '../lib/fit';
import { examPath, understand } from '../lib/know';
import { nirfSortKey } from '../lib/nirf';
import { streamPool } from '../lib/pool';
import { getState, resetState, setState } from '../lib/store';
import { readTold } from '../lib/tell';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [], likes: ['run:private'], goals: ['ms'] };
const as = (p: Partial<Profile> = {}) => setState((x) => ({ ...x, profile: { ...base, ...p } }));
afterEach(() => resetState());

describe('a route abroad', () => {
  it('has a page behind every one, and words short enough for a card', () => {
    for (const [id, r] of Object.entries(raw.routes)) { expect(r.src, id).toMatch(/^https?:\/\//); expect(r.t.length, id).toBeLessThanOrEqual(56); expect(['degree', 'semester']).toContain(r.k); }
  });
  it('puts colleges with one in the picks of a student who wants to study abroad, and says what it is', () => {
    as(); const a = affinityNow(), away = a.picks.filter((x) => abroadRoute(x.c.id));
    expect(a.leanings.map((l) => l.key)).toContain('abroad:yes'); expect(away.length).toBeGreaterThanOrEqual(2);
    for (const x of away) if (!x.other) expect(x.why).toContain(abroadRoute(x.c.id)!.t);
    expect(leanClusters(getState().profile!, a.leanings).find((g) => g.key === 'lean:abroad')?.colleges.every((c) => abroadRoute(c.id))).toBe(true);
  });
  it('counts only for students who want it', () => {
    as({ goals: ['placements'] }); expect(affinityNow().leanings.map((l) => l.key)).not.toContain('abroad:yes');
  });
  it('is read from their own words, and not from a no', () => {
    as({ goals: [] }); const p = getState().profile!;
    expect(readTold('Any college which can help me go outside india', p).map((x) => x.k)).toContain('goal:ms');
    expect(readTold('I want to settle in Canada', p).map((x) => x.k)).toContain('goal:ms');
    expect(readTold("I don't want to go abroad", p).map((x) => x.k)).not.toContain('goal:ms');
  });
  it('is said where the counsellor explains why a college suits them', () => {
    as(); const a = affinityNow(), x = a.picks.find((k) => abroadRoute(k.c.id) && !k.other)!, p = getState().profile!;
    expect(readFit(p, x.c, understand(getState(), a.leanings)).good.join(', ')).toMatch(/abroad/);
  });
});

describe('the exams that open a list', () => {
  it('count every exam a college takes, not only the ones with a cutoff', async () => {
    const takes = (await import('../data/college-exams.json')).default as Record<string, string[]>;
    const c = streamPool('Engineering').find((x) => takes[x.id]?.includes('JEE Main') && !cutoffsByCollege.has(x.id)); if (!c) return;
    as(); expect(examPath(getState().profile!, [c]).have).toEqual([{ exam: 'JEE Main', n: 1 }]);
  });
});

describe('a college without a NIRF rank', () => {
  it('stands a little below the ranked ones with the same pay, and one with neither stays at nothing', () => {
    const pool = streamPool('Engineering'), un = pool.filter((c) => c.salaryLpa && nirfSortKey(c.id, 'Engineering') >= 999).sort((a, b) => b.salaryLpa! - a.salaryLpa!)[0];
    if (un) expect(standing(un, 'Engineering')).toBeGreaterThanOrEqual(Math.min(un.salaryLpa!, 30));
    const none = pool.find((c) => !c.salaryLpa && nirfSortKey(c.id, 'Engineering') >= 999); if (none) expect(standing(none, 'Engineering')).toBe(0);
  });
  it('brings up Plaksha for a student who likes private colleges and wants to study abroad', () => {
    const c = collegeById.get(2272); if (!c?.salaryLpa) return;
    as(); expect(affinityTraits(c, getState().profile!)).toMatchObject({ abroad: 'abroad:yes' });
    expect(affinityNow().picks.map((x) => x.c.id)).toContain(2272);
  });
  it('comes up once at most beside scored matches, and says it has no cutoff', () => {
    as({ scores: { 'JEE Main': { status: 'taken', rank: 20000 } } }); const open = affinityNow().picks.filter((x) => /No cutoff/.test(x.why));
    expect(open.length).toBeLessThanOrEqual(1); for (const x of open) expect(cutoffsByCollege.has(x.c.id)).toBe(false); expect(data.colleges.length).toBeGreaterThan(0);
  });
});
