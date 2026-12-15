import { renderToString } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NavContext } from '../components/ui';
import { clearBankCache, loadBank } from '../lib/prep/bank';
import { chapterKey } from '../lib/prep/engine';
import { resetPrep, setPrep } from '../lib/prep/store';
import { setState } from '../lib/store';
import { resetUi, setUi } from '../lib/ui';
import { PrepChapters } from '../screens/prep/PrepChapters';
import { PrepHome } from '../screens/prep/PrepHome';
import { PrepSubject } from '../screens/prep/PrepSubject';
import type { Profile } from '../lib/types';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const student = (classLevel: Profile['classLevel'], stream: Profile['stream'] = 'Engineering'): Profile =>
  ({ name: 'Asha', classLevel, stream, homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [] } as unknown as Profile);

describe('Prep screens with chapter coverage', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T10:00:00+05:30'));
    clearBankCache();
    await loadBank();
  });
  afterEach(() => { resetPrep(); resetUi(); });
  afterAll(() => { vi.useRealTimers(); });

  it('groups a class 11 subject into done, studying now and coming up, with class 12 last', () => {
    setState((x) => ({ ...x, profile: student('11') }));
    const page = html(<PrepSubject subject="Physics" />);
    const at = (s: string) => page.indexOf(s);
    expect(at('Done in class')).toBeGreaterThan(-1);
    expect(at('Gravitation')).toBeGreaterThan(at('Done in class'));
    expect(at('Studying now')).toBeGreaterThan(at('Gravitation'));
    expect(at('Kinetic Theory')).toBeGreaterThan(at('Studying now'));
    expect(at('Coming up')).toBeGreaterThan(at('Kinetic Theory'));
    expect(page).toContain('Expected by January');
    expect(at('Class 12 chapters')).toBeGreaterThan(at('Coming up'));
  });

  it('shows class 11 and class 12 Probability as two chapters', () => {
    setState((x) => ({ ...x, profile: student('12') }));
    const page = html(<PrepSubject subject="Mathematics" />);
    expect(page).toContain('Probability (class 12)');
    expect(page).toContain('Probability (class 11)');
    expect(page).toContain('Class 11 chapters to revise');
  });

  it('asks where the student is in class on Prep home, and shows what they told us once saved', () => {
    setState((x) => ({ ...x, profile: student('11') }));
    expect(html(<PrepHome />)).toContain('Where are you in class?');
    setPrep((p) => ({ ...p, pacing: { board: 'cbse', coaching: 'jee' } }));
    const page = html(<PrepHome />);
    expect(page).toContain('CBSE, JEE coaching');
    expect(page).toContain('Suggested for you');
  });

  it('pre-ticks finished chapters and shows testers how each was guessed', () => {
    setState((x) => ({ ...x, profile: student('11') }));
    setPrep((p) => ({ ...p, pacing: { board: 'cbse', coaching: 'none', notYet: { [chapterKey({ subject: 'Physics', chapter: 'Gravitation', classLevel: '11' })]: '2026-12-10' } } }));
    const page = html(<PrepChapters />);
    expect(page).toContain('Class 11 chapters you have finished');
    expect(page).toMatch(/Laws of Motion<\/span><input type="checkbox" checked=""/);
    expect(page).toMatch(/Gravitation<\/span><input type="checkbox"\/>/);
    expect(page).not.toContain('For testers');
    setUi({ adminUnlocked: true });
    expect(html(<PrepChapters />)).toContain("You said you haven't studied this yet");
  });
});
