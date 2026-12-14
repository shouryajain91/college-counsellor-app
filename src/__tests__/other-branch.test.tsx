import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { routeCuts, suggestChoices } from '../lib/compare';
import { otherBranchOnly } from '../lib/otherBranch';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { matches } from '../lib/why';
import { Choices } from '../screens/Choices';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const student = (rank: number, branches: string[], over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { rank } }, branches, stream: 'Engineering', ...over,
});
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');

describe('colleges with seats only in other branches', () => {
  it('the choice list marks them when the picked branch is out of reach there, and can leave them out', () => {
    const p = student(20000, ['Computer Science']);
    const rc = routeCuts(p, 'JoSAA (NIT/IIIT/GFTI)');
    const marked = [...rc.cuts.values()].filter((x) => x.o);
    expect(marked.length).toBeGreaterThan(0);
    // A marked college's own CSE number is out of reach, so the other branch is shown instead.
    for (const x of marked) expect(x.course).not.toMatch(/Computer Science/);
    const kept = suggestChoices(rc, []);
    expect(kept.some((x) => x.o)).toBe(true);
    expect(suggestChoices(rc, [], undefined, false).some((x) => x.o)).toBe(false);
  });
  it('nothing is marked without a picked branch, or where the picked branch is unknown', () => {
    expect([...routeCuts(student(20000, []), 'JoSAA (NIT/IIIT/GFTI)').cuts.values()].some((x) => x.o)).toBe(false);
    // Summary rows only know Computer Science, so an Electronics pick marks nothing rather than guessing.
    expect([...routeCuts(student(20000, ['Electronics']), 'JoSAA (NIT/IIIT/GFTI)').cuts.values()].some((x) => x.o)).toBe(false);
  });
  it('the colleges list marks the same kind of college', () => {
    const p = student(20000, ['Computer Science']);
    const all = matches(p);
    const other = all.filter((m) => otherBranchOnly(p, m));
    expect(other.length).toBeGreaterThan(0);
    expect(other.length).toBeLessThan(all.length);
    expect(all.filter((m) => otherBranchOnly(student(20000, []), m))).toHaveLength(0);
  });
  it('asks the student once, then keeps a note with the way back', () => {
    const items = [
      { c: 3, course: 'Computer Science and Engineering', v: 4200, chance: 'Good' as const },
      { c: 4, course: 'Civil Engineering', v: 9000, chance: 'Safe' as const, o: 1 as const },
    ];
    setState((x) => ({ ...x, profile: student(5000, ['Computer Science']), choices: { route: 'GGSIPU', items, at: '2026-12-15' } }));
    const ask = html(<Choices />);
    expect(ask).toContain('1 option is in other branches');
    expect(ask).toContain('Leave them out');
    expect(ask).toMatch(/choice-other[\s\S]*Other branch[\s\S]*Civil Engineering/);
    setState((x) => ({ ...x, profile: student(5000, ['Computer Science'], { otherBranches: 'keep' }) }));
    const kept = html(<Choices />);
    expect(kept).not.toContain('other-prompt');
    expect(kept).toContain('1 option in other branches, not Computer Science');
    setState((x) => ({ ...x, profile: student(5000, ['Computer Science'], { otherBranches: 'hide' }), choices: { route: 'GGSIPU', items: items.slice(0, 1), at: '2026-12-15' } }));
    expect(html(<Choices />)).toContain('Show them');
  });
});

