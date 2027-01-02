import { describe, expect, it } from 'vitest';
import { AFTER, byEase, doorsOf, dotName, examsFor, dust, examPlaces, firstNames, homeGroups, lenses, litBy, mapPool, putOn, relight, routeLine, seat, SEATS } from '../lib/collegeMap';
import { streamPool } from '../lib/pool';
import { setSection } from '../lib/sections';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'Isha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };

describe('the opportunity map', () => {
  const pool = mapPool(base), names = firstNames(base, pool), seats = seat(pool, names);
  it('names no college twice and gives each its own place', () => {
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(seats).length).toBe(names.length);
    expect(names.length).toBeLessThanOrEqual(SEATS.length);
    expect(names.length).toBeGreaterThan(9);
  });
  it('puts every named college behind an exam that is on the map', () => {
    for (const id of names) expect(pool.spots.get(id)!.exams.some((e) => pool.exams.includes(e))).toBe(true);
    expect(examPlaces(pool.exams).size).toBe(pool.exams.length);
  });
  it('keeps JEE Main before JEE Advanced, and says both', () => {
    if (pool.exams.includes('JEE Advanced')) expect(pool.exams).toContain(AFTER['JEE Advanced']);
    expect(routeLine(['JEE Advanced'], base)).toBe('Through JEE Main, then JEE Advanced');
  });
  it('lights up colleges that have a preference, leaving lit ones where they were', () => {
    const k = lenses(base, pool).find((l) => l.k === 'jobs:high' && l.n > 5) ?? lenses(base, pool)[0], lit = litBy(base, [k.k]), was = names.filter((id) => lit(pool.spots.get(id)!.c) === 1).length;
    const next = relight(base, pool, seats, [k.k]), now = Object.values(next).filter((id) => lit(pool.spots.get(id)!.c) === 1).length;
    expect(now).toBeGreaterThanOrEqual(was);
    for (const [at, id] of Object.entries(seats)) if (lit(pool.spots.get(id)!.c) === 1) expect(next[+at]).toBe(id);
    expect(new Set(Object.values(next)).size).toBe(Object.values(next).length);
  });
  it('keeps every name short enough for its dot, and every light a real college', () => {
    for (const s of pool.spots.values()) expect(dotName(s.c).length).toBeLessThanOrEqual(26);
    for (const d of dust(pool, names)) expect(pool.spots.has(d.id)).toBe(true);
  });
  it('knows the exams of colleges that publish no cutoff', () => {
    setSection('Engineering'); // as the app does once there is a student
    expect(doorsOf(2272, 'Engineering')).toEqual(expect.arrayContaining(['JEE Main', 'SAT'])); // Plaksha
    for (const id of [2277, 2270, 2284]) expect(doorsOf(id, 'Engineering')).toContain('JEE Main'); // Thapar, IIIT Hyderabad, Shiv Nadar
    expect(doorsOf(2284, 'Engineering')).toContain('CUET UG'); // Shiv Nadar: its own page's fifth way, so the map and the college page agree
    expect(doorsOf(1690, 'Engineering', ['Uni-Gauge-E', 'Uni-GAUGE E']).filter((e) => /gauge/i.test(e))).toEqual(['Uni-GAUGE E']); // one test, one name
    expect(doorsOf(2275, 'Engineering')).not.toContain('JEE Main'); // IIST goes by JEE Advanced, JEE Main is only the step before it
  });
  it('names strong private colleges that NIRF leaves out, first and when they are asked for', () => {
    const stars = pool.order.filter((id) => pool.spots.get(id)!.star), could = stars.filter((id) => pool.spots.get(id)!.exams.some((e) => pool.exams.includes(e)));
    expect(names.filter((id) => stars.includes(id)).length).toBeGreaterThanOrEqual(Math.min(2, could.length));
    const lit = litBy(base, ['run:private']), ask = could.filter((id) => lit(pool.spots.get(id)!.c) === 1), next = Object.values(relight(base, pool, seats, ['run:private']));
    expect(next.filter((id) => ask.includes(id)).length).toBeGreaterThanOrEqual(Math.min(2, ask.length));
  });
  it('puts a college found by name on the map, wherever it ranks, and moves no other', () => {
    setSection('Engineering'); const c = streamPool('Engineering').find((x) => !pool.spots.has(x.id) && !names.includes(x.id) && mapPool(base, {}, [x.id]).spots.has(x.id)) ?? pool.spots.get(pool.order.find((id) => !names.includes(id))!)!.c;
    const now = mapPool(base, {}, [c.id]), next = putOn(now, seats, c.id); expect(now.spots.has(c.id)).toBe(true);
    expect(Object.values(next)).toContain(c.id); for (const [at, id] of Object.entries(seats)) expect(next[+at]).toBe(id);
    let full = next; for (const id of now.order.slice(0, 40)) full = putOn(now, full, id, [c.id]);
    expect(Object.values(full)).toContain(c.id); expect(Object.keys(full).length).toBe(SEATS.length); expect(new Set(Object.values(full)).size).toBe(SEATS.length);
  });
  it('shows other colleges, not the same ones again', () => {
    const second = firstNames(base, pool, [], 1); expect(new Set(second).size).toBe(second.length);
    expect(second.filter((id) => !names.includes(id)).length).toBeGreaterThan(second.length / 2);
  });
  it('shows Home as named groups, each with the same count as on the map and its own place', () => {
    const groups = homeGroups(base, pool), all = lenses(base, pool);
    expect(groups.length).toBeGreaterThan(3); expect(groups.length).toBeLessThanOrEqual(8);
    for (const g of groups) { expect(all.find((l) => l.k === g.k)!.n).toBe(g.n); expect(g.n).toBeGreaterThan(1); }
    expect(new Set(groups.map((g) => `${g.x},${g.y}`)).size).toBe(groups.length);
    expect(homeGroups({ ...base, likes: ['run:private'] }, pool)[0]).toMatchObject({ k: 'run:private', told: true });
  });
  it('works before any exam is picked and in other streams', () => {
    for (const p of [{ ...base, scores: {} }, { ...base, stream: 'Medical', scores: { 'NEET UG': { status: 'upcoming' } } }, { ...base, stream: 'Law', scores: { CLAT: { status: 'upcoming' } } }, { ...base, stream: 'Design', scores: { 'NID DAT': { status: 'upcoming', rank: 480 } } }] as Profile[]) {
      const x = mapPool(p); expect(firstNames(p, x).length).toBeGreaterThan(3); expect(x.exams.length).toBeGreaterThan(0);
    }
  });
});

describe('the other paths to a college', () => {
  const mine = (e: string) => e === 'JEE Main';
  it('brings every exam of the open college onto the map, and keeps theirs', () => {
    const on = examsFor(['JEE Main', 'JEE Advanced', 'BITSAT', 'SRMJEEE', 'AEEE', 'VITEEE'], ['JEE Main', 'SAT', 'ACT'], mine);
    expect(on).toEqual(expect.arrayContaining(['JEE Main', 'SAT', 'ACT'])); expect(on.length).toBe(6); expect(on[0]).toBe('JEE Main');
  });
  it('brings the exam before it too, and moves nothing when all are there', () => {
    expect(examsFor(['JEE Main', 'BITSAT'], ['JEE Advanced'], mine)).toEqual(['JEE Main', 'JEE Advanced']);
    expect(examsFor(['JEE Main', 'BITSAT'], ['BITSAT'], mine)).toEqual(['JEE Main', 'BITSAT']);
  });
  it('puts their own exams first', () => { expect(byEase(['SAT', 'JEE Main'], base)[0]).toBe('JEE Main'); });
});
