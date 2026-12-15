import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { followOff, followOn, shortlistToast, toggleShortlist } from '../lib/follow';
import { getState, setState } from '../lib/store';
import { Saved } from '../screens/Saved';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const reset = () => setState((s) => ({
  ...s,
  shortlist: [], follows: { exams: [], colleges: [] },
  plan: { ...s.plan, premiumUntil: new Date(Date.now() + 864e5).toISOString() },
  profile: { name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { rank: 5000 } }, branches: [], stream: 'Engineering' },
}));

describe('shortlisting turns on alerts', () => {
  it('follows a college when it is shortlisted and stops when it is removed', () => {
    reset();
    expect(toggleShortlist(3)).toBe(true);
    expect(getState().follows.colleges).toContain(3);
    expect(toggleShortlist(3)).toBe(false);
    expect(getState().follows.colleges).not.toContain(3);
  });

  it('says in the toast that alerts came with the shortlist', () => {
    reset();
    expect(shortlistToast(138)).toContain('You will get its alerts');
    expect(shortlistToast(138)).toContain('Its alerts are off');
  });

  it('turns exam alerts on and off once each', () => {
    reset();
    expect(followOn('exams', 'BITSAT')).toBe('on');
    expect(followOn('exams', 'BITSAT')).toBe('already');
    followOff('exams', 'BITSAT');
    followOff('exams', 'BITSAT');
    expect(getState().follows.exams).not.toContain('BITSAT');
  });

  it('shows thin rows with a remove button at the right', () => {
    reset();
    toggleShortlist(3);
    const out = renderToString(<NavContext.Provider value={nav}><Saved /></NavContext.Provider>);
    expect(out).toContain('slim-row');
    expect(out).toMatch(/aria-label="Remove IIT Delhi"/);
    expect(out).toContain('Getting alerts');
  });
});
