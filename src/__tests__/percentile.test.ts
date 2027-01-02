import { describe, expect, it } from 'vitest';
import { cutoffNA, litBy, mapPool } from '../lib/collegeMap';
import { examHomeState } from '../lib/homeStates';
import { closingLine, closingOf, inRange, ranges } from '../lib/percentile';
import { setSection } from '../lib/sections';
import { reindex } from '../lib/data';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'Isha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'taken', rank: 30000 } }, branches: [] };
const student = { ...base, scores: { 'JEE Main': { status: 'upcoming' as const } } };

describe('percentile ranges on the map', () => {
  setSection('Engineering'); reindex();
  const pool = mapPool(student), list = [...pool.spots.values()].map((x) => x.c), rs = ranges(student, list);
  it('puts each college with a closing percentile in one range, and none without', () => {
    const known = list.filter((c) => closingOf(student, c).pct != null);
    expect(rs.reduce((n, r) => n + r.n, 0)).toBe(known.length);
    for (const c of known) expect(rs.filter((r) => inRange([r.k], closingOf(student, c))).length).toBe(1);
  });
  it('lights colleges in the range and those with no cutoff, which it marks', () => {
    const on = [rs[0].k], lit = litBy(student, on);
    for (const c of list) { const x = closingOf(student, c); expect(lit(c) === 1).toBe(x.pct == null || inRange(on, x)); expect(cutoffNA(student, on, c)).toBe(x.pct == null); }
    for (const c of list) expect(cutoffNA(student, [], c)).toBe(false);
  });
  it('marks their own range', () => { expect(ranges(base, list).filter((r) => r.mine).map((r) => r.label)).toEqual(['95 to 99']); });
  it('never calls a missing cutoff a percentile', () => {
    for (const c of list.slice(0, 200)) { const x = closingOf(student, c); expect(closingLine(c, x).startsWith('Cutoff NA')).toBe(x.pct == null); }
  });
  it('remembers which state an exam belongs to until the data changes', () => {
    const first = examHomeState('WBJEE'); expect(examHomeState('WBJEE')).toBe(first); reindex(); expect(examHomeState('WBJEE')).toBe(first);
  });
});
