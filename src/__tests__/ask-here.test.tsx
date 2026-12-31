// A nudge for information opens just that question over the same page (lib/askHere.ts), never My profile to search in.
import { readdirSync, readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AskHere, stepsOf } from '../components/AskHere';
import { NavContext, type Nav } from '../components/ui';
import { aidResult, mainAsks } from '../lib/aidAsk';
import { askDone, askHere } from '../lib/askHere';
import { data } from '../lib/data';
import { resetState, setState } from '../lib/store';
import type { Profile } from '../lib/types';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };
const show = () => renderToString(<NavContext.Provider value={nav}><AskHere /></NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const files = Object.fromEntries((readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__')).map((f) => [f, readFileSync(`src/${f}`, 'utf8')]));
afterEach(() => { askDone(); resetState(); });

describe('asking in place', () => {
  it('sends nobody to My profile to find where to answer', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50);
    for (const [name, text] of Object.entries(files)) expect(/name: 'profile', why:/.test(text), name).toBe(false);
  });
  it('shows nothing until something is asked, then only that question', () => {
    setState((s) => ({ ...s, profile: P })); expect(show()).toBe('');
    askHere({ ids: ['income', 'marks'] }); const h = show();
    expect(h).toContain("What is your family's yearly income?"); expect(h).toContain('1 of 2'); expect(h).toContain('Skip this one'); expect(h).not.toContain('Class 12?');
    askHere({ ids: ['exams'] }); expect(show()).toContain('entrance exams are you taking?');
    askHere({ ids: ['score:JEE Main'] }); expect(show()).toContain('JEE Main');
    askHere({ ids: [] }); expect(show()).toContain('JEE Main');
  });
  it('puts the ones that are no for most students on one card, and drops what it cannot ask', () => {
    expect(stepsOf(['income', 'ration', 'sports', 'marks', 'nonsense'])).toEqual([{ id: 'income' }, { id: 'marks' }, { set: ['ration', 'sports'] }]);
    expect(stepsOf(['ration'])).toEqual([{ id: 'ration' }]);
  });
  it('asks only what is missing, and says what the answers came to', () => {
    expect(mainAsks(P)).toEqual(['income', 'marks']); expect(mainAsks({ ...P, incomeInr: 300000 })).toEqual(['marks']);
    setState((s) => ({ ...s, profile: P })); const p = { ...P, incomeInr: 200000, class12Pct: 92 };
    expect(aidResult(p, null)).toMatch(/^You can go for (one scholarship|\d+ scholarships)/);
    const seen = data.scholarships.map((x) => aidResult(p, x)); for (const t of seen) { expect(t).toMatch(/[.]$/); expect(t).not.toMatch(/undefined|\.\.|null/); }
    expect(seen.some((t) => /^Yes, /.test(t))).toBe(true); expect(seen.some((t) => /is not open to you/.test(t))).toBe(true);
  });
});
