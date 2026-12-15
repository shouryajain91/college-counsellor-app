import { describe, expect, it } from 'vitest';
import { routeCuts, suggestChoices } from '../lib/compare';
import { otherBranchOnly } from '../lib/otherBranch';
import { matches } from '../lib/why';
import type { Profile } from '../lib/types';

const DTU = 138;
const asha = (rank: number, branches: string[] = ['Computer Science']): Profile => ({ name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { rank } }, branches, stream: 'Engineering' });

describe('matches use the choice-filling rule', () => {
  it('shows DTU when only some course there is in reach, marked as another branch', () => {
    const p = asha(60000);
    const inChoices = suggestChoices(routeCuts(p, 'JAC Delhi'), []).some((x) => x.c === DTU);
    const m = matches(p).find((x) => x.college.id === DTU);
    expect(inChoices).toBe(true);
    expect(m).toBeTruthy();
    expect(m!.someCourse).toBe(true);
    expect(m!.chance).not.toBe('Unlikely');
    expect(otherBranchOnly(p, m!)).toBeTruthy();
  });

  it('keeps a college unmarked when its usual branch is in reach', () => {
    const p = asha(20000);
    const m = matches(p).find((x) => x.college.id === DTU)!;
    expect(m.someCourse).toBeFalsy();
  });

  it('without a picked branch, shows it unmarked, as the choice list does', () => {
    const p = asha(60000, []);
    const m = matches(p).find((x) => x.college.id === DTU)!;
    expect(m.someCourse).toBe(true);
    expect(otherBranchOnly(p, m)).toBeNull();
  });

  it('leaves out a college where no course is in reach', () => {
    expect(matches(asha(400000)).some((x) => x.college.id === DTU)).toBe(false);
  });
});
