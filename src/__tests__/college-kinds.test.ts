import { describe, expect, it } from 'vitest';
import listed from '../data/college-streams.json';
import { coverSummary } from '../lib/covers';
import { applyOwn, applyQuality, toCoverage } from '../lib/live';
import { ownerWords, runByGovt, runPrivately } from '../lib/owner';
import { coverageAt } from '../lib/scholarships';
import type { College, Coverage, KindRule, Profile, Scholarship } from '../lib/types';

const idIn = (stream: string) => Number(Object.entries(listed as Record<string, string>).find(([, s]) => s === stream)![0]);
const college = (over: Partial<College> = {}): College => ({
  id: 900001, name: 'Test College', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null,
  salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', ...over,
});
const scheme = (kinds: KindRule[] | undefined, over: Partial<Coverage> = {}, s: Partial<Scholarship> = {}): Scholarship => ({
  id: 1, name: 'Test Scheme', level: 'state', state: 'Maharashtra', tiers: [],
  cover: { scope: 'kind', who: 'Government colleges in Maharashtra', yes: [], no: [], ask: [], kinds, ...over }, ...s,
});
const govt: KindRule[] = [{ o: 'GSA', fit: 'yes' }, { o: 'PU', fit: 'no' }];

describe('schemes that cover kinds of college', () => {
  it('settle by who runs the college, and ask only where that is not known', () => {
    expect(coverageAt(scheme(govt), college({ own: 'G' }))).toBe('yes');
    expect(coverageAt(scheme(govt), college({ own: 'A' }))).toBe('yes');
    expect(coverageAt(scheme(govt), college({ own: 'U' }))).toBe('no');
    expect(coverageAt(scheme(govt), college())).toBe('ask');
    expect(coverageAt(scheme(govt), college({ own: 'C' }))).toBe('ask');
    expect(coverageAt(scheme(undefined), college({ own: 'G' }))).toBe('ask');
  });
  it('keep to the colleges the rules settle by name first', () => {
    const c = college({ own: 'P' });
    expect(coverageAt(scheme(govt, { yes: [c.id] }), c)).toBe('yes');
    expect(coverageAt(scheme(govt, { ask: [c.id] }), c)).toBe('ask');
    expect(coverageAt(scheme(govt, { no: [c.id] }), { ...c, own: 'G' })).toBe('no');
  });
  it('take the first line that fits: stream, approval, rank and name', () => {
    const med = idIn('Medical'), com = idIn('Commerce');
    const s = scheme([{ s: ['medical'], name: 'dental', fit: 'no' }, { s: ['medical'], fit: 'yes' }, { t: 1, fit: 'yes' }, { nirf: 1, fit: 'yes' }]);
    expect(coverageAt(s, college({ id: med, name: 'City Dental College' }))).toBe('no');
    expect(coverageAt(s, college({ id: med }))).toBe('yes');
    expect(coverageAt(s, college({ id: com }))).toBe('ask');
    expect(coverageAt(s, college({ id: com, tech: true }))).toBe('yes');
    expect(coverageAt(s, college({ id: com, nirf: 40 }))).toBe('yes');
  });
  it('apply outside the state only where a line says so', () => {
    const goa = college({ state: 'Goa', own: 'G' });
    expect(coverageAt(scheme(govt), goa)).toBe('no');
    expect(coverageAt(scheme(govt, { outside: true }), goa)).toBe('ask');
    const all = scheme([{ o: 'GC', at: 'all', fit: 'yes' }, { o: 'PU', at: 'out', fit: 'no' }], { outside: true });
    expect(coverageAt(all, goa)).toBe('yes');
    expect(coverageAt(all, college({ own: 'G' }))).toBe('yes');
    expect(coverageAt(all, college({ state: 'Goa', own: 'P' }))).toBe('no');
    expect(coverageAt(all, college({ own: 'P' }))).toBe('ask');
  });
  it('count the colleges on the scholarship page', () => {
    const p = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Maharashtra', category: 'OPEN', gender: 'female', scores: {}, branches: [] } as unknown as Profile;
    const pool = [college({ id: 900001, own: 'G' }), college({ id: 900002, own: 'P' }), college({ id: 900003, own: 'A' })];
    expect(coverSummary(scheme(govt), p, [], [], pool)!.head).toBe('Works at 2 engineering colleges in Maharashtra');
    expect(coverSummary(scheme(govt), p, [], [], [...pool, college({ id: 900004 })])!.head).toBe('Works at 2 engineering colleges in Maharashtra, and maybe 1 more');
  });
});

describe('who runs a college', () => {
  it('is read from the server, one row for each kind', () => {
    const cs = [college({ id: 1 }), college({ id: 2 }), college({ id: 3 })];
    applyOwn(cs, [{ own: 'G', tech: true, ids: [1, 99] }, { own: 'U', tech: false, ids: [2] }, { own: 'X', tech: false, ids: [3] }]);
    expect(cs.map((c) => [c.own, c.tech])).toEqual([['G', true], ['U', undefined], [undefined, undefined]]);
    expect(cs.map(ownerWords)).toEqual(['State government', 'Private university', null]);
  });
  it('goes before the older data', () => {
    const c = college({ own: 'A', ownership: 'Private', kind: 'Private' });
    expect([ownerWords(c), runByGovt(c), runPrivately(c)]).toEqual(['Government-aided', false, false]);
    expect([runByGovt(college({ ownership: 'Public/Government' })), runPrivately(college({ ownership: 'Private' }))]).toEqual([true, true]);
  });
  it('adds the quality tests it meets, and a rule can ask for any of them', () => {
    const cs = [college({ id: 1 }), college({ id: 2, own: 'G' }), college({ id: 3 })];
    applyQuality(cs, [{ q: 'a', ids: [1] }, { q: 'n', ids: [1, 2, 2] }, { q: 'bad', ids: [3] }]);
    expect(cs.map((c) => c.q)).toEqual(['an', 'n', undefined]);
    const s = scheme([{ o: 'G', q: 'nb', fit: 'yes' }, { q: 'ao', fit: 'yes' }]);
    expect(cs.map((c) => coverageAt(s, c))).toEqual(['yes', 'yes', 'ask']);
    expect(coverageAt(scheme([{ q: 'ao', fit: 'yes' }]), cs[1])).toBe('ask');
  });
  it('drops scheme rules it cannot read', () => {
    const row = { scheme_id: 1, scope: 'kind', who: 'x', not_who: null, study: null, apply: null, note: null, outside: null, yes_ids: null, no_ids: null, ask_ids: null, url: null, url_official: null, list_url: null, relax: null, checked_on: null };
    expect(toCoverage({ ...row, kinds: [{ o: 'G', fit: 'yes' }, { fit: 'maybe' }, null] })!.kinds).toEqual([{ o: 'G', fit: 'yes' }]);
    expect(toCoverage(row)!.kinds).toBeUndefined();
    expect(toCoverage({ ...row, kinds: [{ fit: 'yes', newTest: 1 }], quality_kinds: [{ q: 'a', fit: 'yes' }] })!.kinds).toEqual([{ q: 'a', fit: 'yes' }]);
  });
});
