import { afterEach, describe, expect, test } from 'vitest';
import { getLiveStatus, loadCollegeCourses } from '../lib/live';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
};
afterEach(() => store.clear());

describe('opening a college page does not redraw it for ever', () => {
  test('a saved course list is applied once, and never redraws the whole screen', async () => {
    const at = new Date('2026-12-12T08:00:00Z');
    store.set('cc-courses-v1', JSON.stringify({ '9#OPEN': { at: at.toISOString(), courses: [{ c: 9, r: 'JoSAA', p: 'Computer Science and Engineering (4 Years, Bachelor of Technology)', k: 'OPEN', v: 120, u: 'rank', q: 'A' }] } }));
    const before = getLiveStatus();
    const now = new Date('2026-12-12T09:00:00Z');
    await loadCollegeCourses(9, null, { now });
    const mid = getLiveStatus();
    expect(mid.courses).toBe(before.courses + 1);
    expect(mid.version).toBe(before.version);
    // the page opens again (or redraws): nothing changes, so no new redraw is asked for
    for (let i = 0; i < 5; i++) await loadCollegeCourses(9, null, { now });
    expect(getLiveStatus()).toEqual(mid);
  });

  test('a freshly read course list redraws only the college page', async () => {
    const before = getLiveStatus();
    const f = (async () => ({ ok: true, status: 200, headers: new Headers({ 'content-range': '0-0/1' }),
      json: async () => [{ route: 'JoSAA', college_id: 11, program: 'Civil Engineering (4 Years, Bachelor of Technology)', quota: 'AI', category: 'OPEN', closing: 9000, unit: 'rank', year: 2025 }] })) as unknown as typeof fetch;
    await loadCollegeCourses(11, null, { f, now: new Date('2026-12-12T09:00:00Z') });
    const after = getLiveStatus();
    expect(after.version).toBe(before.version);
    await loadCollegeCourses(11, null, { f, now: new Date('2026-12-12T09:05:00Z') });
    expect(getLiveStatus().courses).toBe(after.courses);
  });
});
