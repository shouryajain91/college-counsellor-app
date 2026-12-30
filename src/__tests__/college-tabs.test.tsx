import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';
import { nextOf, nextWords, type DateEntry } from '../screens/HowToGetIn';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const strip = (s: string) => s.replace(/<!-- -->/g, '');
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const entry = (over: Partial<DateEntry> & { s: Date; e: Date; st: 'now' | 'soon' | 'later' | 'past' }): DateEntry => ({
  title: over.title ?? 'MET form', when: null, notes: [], exam: over.exam ?? 'MET', kind: over.kind ?? 'apply',
  cd: { start: over.s, end: over.e, status: over.st, tentative: false, lastYear: null },
});

describe('college page as answers', () => {
  it('answers the questions in order, asks for the rank when there is no score, and has no tabs', () => {
    const profile: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [] };
    setState((x) => ({ ...x, profile }));
    const html = strip(renderToString(<NavContext.Provider value={nav}><CollegeDetail id={3} /></NavContext.Provider>));
    const at = ['What rank do I need?', 'What will it cost me?', 'Is it worth it?'].map((q) => html.indexOf(q));
    expect(at[0]).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html).toContain('Add my JEE Advanced score');
    expect(html).not.toContain('role="tab"');
    expect(html).toContain('Compare');
    expect(html).toContain('Ask about');
  });
});

describe('next date words', () => {
  const today = at(2026, 12, 18);
  it('says how long a form stays open, and that there is no rush when it is far off', () => {
    const w = nextWords(entry({ s: at(2026, 12, 1), e: at(2027, 3, 15), st: 'now' }), today);
    expect(w.open).toBe(true);
    expect(w.head).toContain('open till');
    expect(w.sub).toContain('no rush today');
  });
  it('says closing soon in the last three days', () => {
    expect(nextWords(entry({ s: at(2026, 12, 1), e: at(2026, 12, 20), st: 'now' }), today).sub).toBe('2 days left, closing soon');
  });
  it('picks an open form before a later one, and never a result', () => {
    const open = entry({ title: 'Open form', s: at(2026, 12, 1), e: at(2027, 1, 10), st: 'now' });
    const later = entry({ title: 'Later form', s: at(2027, 1, 2), e: at(2027, 2, 1), st: 'later' });
    const result = entry({ title: 'Result', kind: 'result', s: at(2026, 12, 19), e: at(2026, 12, 19), st: 'soon' });
    expect(nextOf([result, later, open])?.title).toBe('Open form');
    expect(nextOf([result, later])?.title).toBe('Later form');
  });
});
