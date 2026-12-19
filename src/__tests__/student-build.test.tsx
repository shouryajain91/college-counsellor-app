// The app students download is built without staff tools (lib/staff.ts): no admin link, no way into admin, and
// privacy words that say where details really go.
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/staff', () => ({ STAFF: false, adminOn: () => false }));

import { NavContext } from '../components/ui';
import { setState } from '../lib/store';
import { setUi } from '../lib/ui';
import { showPrepTab } from '../lib/prep/bank';
import type { Profile as P } from '../lib/types';
import { Profile } from '../screens/Profile';
import { Privacy, PRIVACY_SECTIONS } from '../screens/Privacy';
import { CORE_QUESTIONS } from '../screens/questions';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: P = { name: 'Asha', stream: 'Engineering', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['Computer Science'] };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');

describe("the students' app", () => {
  it('has no admin link or admin row, even on a phone that once opened admin', () => {
    setUi({ adminUnlocked: true });
    setState((s) => ({ ...s, profile: p }));
    const h = html(<Profile />);
    expect(h).not.toContain('>Admin</button>');
    expect(h).not.toContain('Admin panel');
    expect(h).toContain('Privacy: where your details go');
  });
  it('shows no testers-only prep to students', () => {
    setUi({ adminUnlocked: true });
    expect(showPrepTab('other', undefined)).toBe(false);
  });
  it('no longer says personal details stay on the phone once they are sent', () => {
    const name = CORE_QUESTIONS.find((q) => q.id === 'name')!;
    expect(name.why(p)).not.toMatch(/unless you turn on AI/);
    expect(html(<Profile />)).not.toMatch(/stays on your phone\./);
  });
  it('names every service that gets student details', () => {
    const all = PRIVACY_SECTIONS.flatMap((s) => s.lines).join(' ');
    for (const s of ['Vercel', 'Supabase', 'Anthropic', 'Vyapar One', 'Meta', 'GitHub']) expect(all).toContain(s);
    expect(html(<Privacy />)).toContain('Delete my data on this phone');
    expect(html(<Privacy />)).toContain('Test User');
  });
});
