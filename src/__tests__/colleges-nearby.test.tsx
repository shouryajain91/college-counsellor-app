import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { setState } from '../lib/store';
import { resetUi, setUi } from '../lib/ui';
import type { Profile } from '../lib/types';
import { Colleges } from '../screens/Colleges';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: Profile = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: {}, branches: ['Computer Science'] };
const render = (mode: 'foryou' | 'explore') => renderToString(<NavContext.Provider value={nav}><Colleges mode={mode} /></NavContext.Provider>);

describe('college list', () => {
  it('shows groups when there is no score yet', () => {
    resetUi();
    setState((s) => ({ ...s, profile: p }));
    const html = render('foryou');
    expect(html).toContain('Top in Delhi');
    expect(html).toContain('Around Delhi');
    expect(html).toContain('km from Delhi');
  });
  it('shows each no-score group as a sideways row of short cards with See all (26 Dec 2026)', () => {
    resetUi();
    setState((s) => ({ ...s, profile: p }));
    const html = render('foryou');
    expect(html).toContain('aria-label="Top in Delhi"');
    expect((html.match(/class="carousel card-row"/g) ?? []).length).toBeGreaterThan(1);
    expect(html).toContain('row-compact');
    expect(html).toMatch(/See all \d+/);
    const page = renderToString(<NavContext.Provider value={nav}><Colleges mode="foryou" cluster="home" /></NavContext.Provider>);
    expect(page).toContain('Top in Delhi');
    expect(page).not.toContain('card-row');
  });
  it('adds colleges within 50 km to a search for Delhi', () => {
    setUi({ explore: { q: 'delhi', kind: 'All', state: '', exam: '', near: true } });
    setState((s) => ({ ...s, profile: p }));
    const html = render('explore');
    expect(html.replace(/<!-- -->/g, "")).toMatch(/Includes \d+ colleges? within 50 km of Delhi/);
  });
});
