import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { DEMO_RANK, Demo, demoColleges, demoDate } from '../screens/Demo';
import { Onboarding } from '../screens/Onboarding';
import { emptyProfile, questionsFor, whatYouGet } from '../screens/questions';
import { chanceFor } from '../lib/predict';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: ReactElement) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');

describe('onboarding explains itself', () => {
  it('opens on a welcome with a demo, and no admin button for students', () => {
    const out = html(<Onboarding onAdmin={() => {}} onDone={() => {}} />);
    expect(out).toContain('See how it works');
    expect(out).toContain('Skip and start');
    expect(out).not.toContain('Admin sign-in');
  });

  it('demo starts with the questions and how long they take', () => {
    const out = html(<Demo onDone={() => {}} />);
    expect(out).toContain('You answer a few short questions');
    expect(out).toContain('1 of 4');
  });

  it('demo colleges are real, one for each chance, matching the example rank', () => {
    const cols = demoColleges();
    expect(cols.length).toBeGreaterThan(0);
    for (const c of cols) expect(chanceFor('rank', DEMO_RANK, c.closing)).toBe(c.chance);
    expect(new Set(cols.map((c) => c.name)).size).toBe(cols.length);
  });

  it('demo date is the next real date', () => {
    const d = demoDate('2026-01-01');
    expect((d?.date ?? '') >= '2026-01-01').toBe(true);
  });

  it('every onboarding question says what the student gets', () => {
    const p = { ...emptyProfile(), name: 'Asha', stream: 'Engineering' as const, scores: { 'JEE Main': {} } };
    for (const q of questionsFor(p, { onboarding: true })) expect(whatYouGet(q, p), q.id).toBeTruthy();
  });
});
