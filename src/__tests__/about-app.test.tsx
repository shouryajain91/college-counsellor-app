import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { setState } from '../lib/store';
import { resetUi } from '../lib/ui';
import { needsNewApp } from '../lib/updates';
import type { Profile as P } from '../lib/types';
import { About, updateLine } from '../screens/About';
import { Profile } from '../screens/Profile';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: P = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['Computer Science'] };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');
const base = { build: 41, nextBuild: null };

describe('About this app', () => {
  it('is in My profile for every student, not only admins', () => {
    resetUi();
    setState((s) => ({ ...s, profile: p }));
    expect(html(<Profile />)).toContain('About this app');
  });
  it('shows the build and a way to check for updates', () => {
    const out = html(<About />);
    expect(out).toContain('College Counsellor');
    expect(out).toMatch(/Build (\d+|dev)/);
    expect(out).toContain('Check for updates');
  });
  it('says plainly where the update stands', () => {
    expect(updateLine({ ...base, result: 'none' })).toContain('newest version');
    expect(updateLine({ ...base, result: 'queued', nextBuild: 42 })).toBe('Build 42 is downloaded and ready to install.');
    expect(updateLine({ ...base, result: 'apk', nextBuild: 50 })).toContain('new app');
    expect(updateLine({ ...base, result: 'failed' })).toContain("Couldn't check");
    expect(updateLine({ ...base, result: 'checking' })).toContain('Checking');
  });
  it('spots a newer build that needs the new app installed', () => {
    const m = { build: 50, native: '1.2', url: 'x' };
    expect(needsNewApp(m, 41, '1.1')).toBe(true);
    expect(needsNewApp({ ...m, native: '1.1' }, 41, '1.1')).toBe(false);
    expect(needsNewApp({ ...m, build: 40 }, 41, '1.1')).toBe(false);
    expect(needsNewApp(null, 41, '1.1')).toBe(false);
  });
});
