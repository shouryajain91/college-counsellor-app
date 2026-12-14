import { describe, expect, it } from 'vitest';
import { distanceKm, kmFrom, pointOf, placePoints } from '../lib/geo';
import { clusters, entryLine } from '../lib/clusters';
import { streamPool } from '../lib/pool';
import { data } from '../lib/data';
import info from '../data/college-info.json';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'A', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: {}, branches: ['Computer Science'] };

describe('nearby places', () => {
  it('puts Noida, Ghaziabad and Gurugram within 50 km of Delhi, and Jaipur outside', () => {
    const delhi = pointOf({ city: 'New Delhi' })!;
    for (const city of ['Noida', 'Ghaziabad', 'Gurugram', 'Faridabad', 'Sonipat']) expect(distanceKm(delhi, pointOf({ city })!)).toBeLessThan(50);
    expect(distanceKm(delhi, pointOf({ city: 'Jaipur' })!)).toBeGreaterThan(200);
  });
  it('reads messy city names', () => {
    expect(pointOf({ city: 'Gurugram, Haryana' })).toEqual(pointOf({ city: 'Gurgaon' }));
    expect(pointOf({ city: 'Srinagar (Garhwal)' })).not.toEqual(pointOf({ city: 'Srinagar' }));
    expect(pointOf({ city: 'Bilaspur (Chhattisgarh)' })).toBeTruthy();
  });
  it('knows where every bundled college is (medical colleges in smaller towns are matched by city name only)', () => {
    const medical = new Set(Object.entries(info as Record<string, { medical?: unknown }>).filter(([, e]) => e.medical).map(([id]) => Number(id)));
    expect(data.colleges.filter((c) => !medical.has(c.id) && !pointOf(c))).toEqual([]);
    expect(data.colleges.filter((c) => medical.has(c.id) && pointOf(c)).length).toBeGreaterThan(200);
  });
  it('finds a state by its colleges', () => {
    const pool = streamPool('Engineering');
    const pts = placePoints('Delhi', pool);
    const noida = pool.find((c) => /noida|gautam/i.test(c.city) && c.state !== 'Delhi');
    if (noida) expect(kmFrom(noida, pts)!).toBeLessThan(50);
  });
});

describe('college groups', () => {
  it('shows Top in Delhi and Around Delhi for a Delhi student', () => {
    const g = clusters(base);
    expect(g[0].title).toBe('Top in Delhi');
    expect(g[0].colleges.every((c) => c.state === 'Delhi')).toBe(true);
    const near = g.find((x) => x.key === 'near');
    expect(near?.title).toBe('Around Delhi');
    expect(near!.colleges.every((c) => c.state !== 'Delhi' && (near!.km!.get(c.id) ?? 99) <= 50)).toBe(true);
    expect(g.some((x) => x.key === 'budget')).toBe(true);
  });
  it('puts best placements first when the student wants placements, and skips placements for law', () => {
    expect(clusters({ ...base, goals: ['placements'] }).filter((x) => !['home', 'near'].includes(x.key))[0].key).toBe('placements');
    expect(clusters({ ...base, goals: ['ms'] }).filter((x) => !['home', 'near'].includes(x.key))[0].key).toBe('research');
    expect(clusters({ ...base, stream: 'Law' }).some((x) => x.key === 'placements')).toBe(false);
  });
  it('names the course and exam behind the number on a card', () => {
    const iitd = data.colleges.find((c) => c.name === 'Indian Institute of Technology Delhi')!;
    expect(entryLine(iitd, base)).toMatch(/^JEE Advanced.*closed at rank/);
  });
});
