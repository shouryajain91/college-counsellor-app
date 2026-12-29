import { describe, expect, it } from 'vitest';
import raw from '../data/joined.json';
import { onCurrentPages, pageOf } from '../lib/joined';
import { freshState } from '../lib/store';
import type { AppState, Profile } from '../lib/types';

const [goneText, stays] = Object.entries(raw)[0];
const gone = Number(goneText);

describe('colleges joined into one page', () => {
  it('never points at a page that went too', () => {
    for (const v of Object.values(raw)) expect(String(v) in raw).toBe(false);
  });
  it('moves what the student saved to the page that stays, once', () => {
    const s = {
      ...freshState(), shortlist: [gone, 5, stays], compare: [gone], follows: { exams: ['JEE Main'], colleges: [gone] },
      choices: { route: 'UPTAC', at: '2026-12-15', items: [{ c: gone, course: 'CSE', v: 1, chance: null }] },
      profile: { applications: [{ c: gone, status: 'applied', at: '2026-12-20' }, { c: stays, status: 'planning', at: '2026-12-10' }] } as unknown as Profile,
    } as AppState;
    const out = onCurrentPages(s);
    expect(out.shortlist).toEqual([stays, 5]);
    expect(out.compare).toEqual([stays]);
    expect(out.follows).toEqual({ exams: ['JEE Main'], colleges: [stays] });
    expect(out.choices!.items[0].c).toBe(stays);
    expect(out.profile!.applications!.map((a) => [a.c, a.status])).toEqual([[stays, 'applied']]);
  });
  it('leaves other saved colleges alone', () => {
    const s = { ...freshState(), shortlist: [5, 7] };
    expect(onCurrentPages(s).shortlist).toBe(s.shortlist);
    expect(pageOf(5)).toBe(5);
  });
});
