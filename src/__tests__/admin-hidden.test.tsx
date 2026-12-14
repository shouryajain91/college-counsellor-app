import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { setState } from '../lib/store';
import { getUi, PIN_TRIES, resetUi, setUi, tryAdminPin } from '../lib/ui';
import type { Profile as P } from '../lib/types';
import { Admin } from '../screens/Admin';
import { ADMIN_HOLD_MS, Profile } from '../screens/Profile';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: P = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['Computer Science'] };
const render = () => renderToString(<NavContext.Provider value={nav}><Profile /></NavContext.Provider>).replace(/<!-- -->/g, '');

describe('admin is hidden from students', () => {
  afterEach(() => resetUi());
  it('shows no Admin panel row on a student phone', () => {
    resetUi();
    setState((s) => ({ ...s, profile: p }));
    const html = render();
    expect(html).toContain('My colleges and exams');
    expect(html).not.toContain('Admin panel');
    expect(html).toContain('>Admin</button>');
  });
  it('shows the row once the admin PIN was entered on this phone', () => {
    setUi({ adminUnlocked: true });
    setState((s) => ({ ...s, profile: p }));
    expect(render()).toContain('Admin panel');
  });
  it('opens straight into admin on a phone where the PIN was entered, and asks for it elsewhere', () => {
    setState((s) => ({ ...s, profile: p }));
    const admin = () => renderToString(<NavContext.Provider value={nav}><Admin /></NavContext.Provider>).replace(/<!-- -->/g, '');
    resetUi();
    expect(admin()).toContain('Enter the admin PIN');
    setUi({ adminUnlocked: true });
    expect(admin()).not.toContain('Enter the admin PIN');
    expect(admin()).toContain('tap Admin at the bottom of My profile');
  });
  it('opens with a short press and hold on the name', () => {
    expect(ADMIN_HOLD_MS).toBeLessThanOrEqual(1000);
  });
  it('locks the PIN screen after too many wrong tries', () => {
    resetUi();
    const t = 1_000_000;
    for (let i = 1; i < PIN_TRIES; i++) expect(tryAdminPin('0000', '9999', t)).toEqual({ result: 'wrong', left: PIN_TRIES - i });
    expect(tryAdminPin('0000', '9999', t).result).toBe('locked');
    expect(tryAdminPin('9999', '9999', t + 60_000).result).toBe('locked');
    expect(getUi().adminUnlocked).toBeFalsy();
    expect(tryAdminPin('9999', '9999', t + 16 * 60_000)).toEqual({ result: 'ok' });
    expect(getUi().adminUnlocked).toBe(true);
  });
});
