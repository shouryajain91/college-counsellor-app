import { describe, expect, it } from 'vitest';
import listed from '../data/college-streams.json';
import streamFile from '../../data/raw/college-streams.json';
import { collegeById, cutoffsByCollege } from '../lib/data';
import { hasStreamCutoff, listedStream, noCutoffYet, streamPool } from '../lib/pool';
import { hasSection, homeId } from '../lib/sections';
import { STREAM_IDS } from '../lib/streams';

const ids = Object.entries(listed as Record<string, string>).map(([id, s]) => [Number(id), s] as const);

describe('colleges with no cutoff yet', () => {
  it('names only the app\'s own streams', () => {
    for (const s of Object.keys(streamFile).filter((k) => !k.startsWith('_'))) expect(STREAM_IDS).toContain(s);
  });
  it('lists every college in college-streams.json in its stream', () => {
    expect(ids.length).toBeGreaterThan(0);
    for (const [id, stream] of ids) {
      // a college with several sections is one college, in the list of each
      const c = collegeById.get(homeId(id))!;
      expect(c).toBeTruthy();
      expect(listedStream(id)).toBe(stream);
      expect(streamPool(stream).some((x) => x.id === homeId(id))).toBe(true);
    }
  });
  it('marks a listed college as "no cutoff yet" only when it has no cutoff in that stream', () => {
    for (const [id, stream] of ids) {
      const c = collegeById.get(homeId(id))!, other = stream === 'Law' ? 'Medical' : 'Law';
      expect(noCutoffYet(c, stream)).toBe(!hasStreamCutoff(c, stream));
      if (!hasSection(id, other)) expect(noCutoffYet(c, other)).toBe(false);
    }
    expect(ids.some(([id, s]) => noCutoffYet(collegeById.get(homeId(id))!, s))).toBe(true);
  });
  it('still lists every college that has a cutoff', () => {
    const pool = new Set(streamPool('Engineering').map((c) => c.id));
    for (const [id, rows] of cutoffsByCollege) if (rows.some((k) => k.r.startsWith('JoSAA'))) expect(pool.has(id)).toBe(true);
  });
  it('keeps the ranges in data/raw/college-streams.json well formed', () => {
    for (const [s, owners] of Object.entries(streamFile)) {
      if (s.startsWith('_')) continue;
      for (const ranges of Object.values(owners as Record<string, string>)) {
        for (const part of ranges.split(',')) {
          expect(part).toMatch(/^\d+(-\d+)?$/);
          const [a, b] = part.split('-').map(Number);
          if (b) expect(b).toBeGreaterThan(a);
        }
      }
    }
  });
});
