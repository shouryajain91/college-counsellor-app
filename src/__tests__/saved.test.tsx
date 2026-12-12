import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { setState } from '../lib/store';
import { Saved } from '../screens/Saved';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };

describe('my colleges and exams', () => {
  it('lists shortlisted colleges by short name and the exams picked', () => {
    setState((s) => ({
      ...s,
      profile: { name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { rank: 5000 } }, branches: [], stream: 'Engineering' },
      shortlist: [3, 138],
    }));
    const out = renderToString(<NavContext.Provider value={nav}><Saved /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(out).toContain('Shortlisted colleges (2)');
    expect(out).toContain('IIT Delhi');
    expect(out).toContain('DTU');
    expect(out).toContain('Your exams (1)');
    expect(out).toContain('JEE Main');
  });
});
