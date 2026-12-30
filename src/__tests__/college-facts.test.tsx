import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { collegeFacts } from '../lib/info';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const law: Profile = { name: 'A', stream: 'Law', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['BA LLB'] };

describe('college pages beyond placements', () => {
  it('has law facts for NLU Delhi', () => {
    const f = collegeFacts(3021, 'Law')!;
    expect(f.streamRank).toBe(2);
    expect(f.intake).toBe(120);
    expect(f.yrs).toBe(5);
  });
  it('leads a law page with the law rank and seats, not salary', () => {
    setState((s) => ({ ...s, profile: law }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={3021} /></NavContext.Provider>);
    expect(html).toMatch(/NIRF (law|Law)/);
    expect(html).toContain('seats a year');
    expect(html).toContain('What stands out?');
    expect(html).not.toContain('middle salary');
  });
  it('keeps salary for engineering', () => {
    setState((s) => ({ ...s, profile: { ...law, stream: 'Engineering', branches: ['Computer Science'] } }));
    const html = renderToString(<NavContext.Provider value={nav}><CollegeDetail id={3} /></NavContext.Provider>);
    expect(html).toContain('middle salary a year');
  });
});
