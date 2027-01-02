import { describe, expect, it } from 'vitest';
import { routeCuts, routesWithScore, startRoute, suggestChoices } from '../lib/compare';
import { withRange } from '../lib/scores';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'Neel', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };

describe('the choice-filling list after a range is picked on its page', () => {
  it('has no counselling to open on before a number, and one right after a range', () => {
    expect(startRoute(base)).toBeNull();
    for (const a of ['1', '2', '3']) {
      const p = { ...base, scores: { 'JEE Main': withRange('JEE Main', base.scores['JEE Main'], a) } }, r = startRoute(p);
      expect(r).not.toBeNull();
      expect(suggestChoices(routeCuts(p, r!), []).length).toBe(Math.max(...routesWithScore(p).map((x) => suggestChoices(routeCuts(p, x), []).length)));
      expect(suggestChoices(routeCuts(p, r!), []).length).toBeGreaterThan(0);
    }
  });
});
