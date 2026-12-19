import { renderToString } from 'react-dom/server';
import { setState } from '../lib/store';
import { DomicileCheck } from '../screens/DomicileCheck';
import { describe, expect, it } from 'vitest';
import rules from '../data/domicile-check.json';
import plain from '../data/domicile.json';
import { applyToProfile, checkAll, checkState, CHECK_STATES, linkedStates } from '../lib/domicileCheck';
import { screensForLink } from '../lib/applink';
import type { DomicileAnswers, Profile } from '../lib/types';

const S = (a: string, b = a, c = b, d = c) => ({ c1_5: a, c6_8: b, c9_10: c, c11_12: d });
const none = { ownCert: [], parentCert: [], job: { kind: 'none' as const } };
const states = (a: DomicileAnswers, k: 'medical' | 'engineering' | 'other', v = 'yes') => checkAll(a, {}, k).filter((r) => r.verdict === v).map((r) => r.state);

describe('domicile checker rules', () => {
  it('covers all 36 states and UTs, every way of every stream', () => {
    expect(CHECK_STATES.length).toBe(36);
    const R = rules as Record<string, { streams: Record<string, { routes: { way: number }[] }> }>;
    const P = plain as Record<string, { streams: Record<string, { ways: string[] }> }>;
    for (const s of CHECK_STATES) for (const [k, st] of Object.entries(P[s].streams)) {
      const seen = new Set(R[s].streams[k].routes.map((r) => r.way));
      expect([...st.ways.keys()].filter((i) => !seen.has(i)), `${s} ${k}`).toEqual([]);
    }
    expect(JSON.stringify(rules)).not.toMatch(/https?:\/\//);
  });
  it('a student whose whole life is in one state counts there, except where only tribe or limited seats apply', () => {
    for (const s of CHECK_STATES) for (const k of ['medical', 'engineering'] as const) {
      const r = checkState({ born: s, parentBorn: [s, s], school: S(s), lives: s, livesYears: 25, ownCert: [s], parentCert: [s], job: { kind: 'none' } }, s, k)!;
      if (!['Arunachal Pradesh', 'Ladakh', 'Lakshadweep', 'Mizoram', 'Nagaland'].includes(s)) expect(r.verdict, `${s} ${k}`).toBe('yes');
    }
  });
  it('no answers says nothing about any state', () => {
    for (const k of ['medical', 'engineering'] as const) expect(checkAll({}, {}, k).filter((r) => ['yes', 'can', 'limited', 'maybe'].includes(r.verdict))).toEqual([]);
  });
});

describe('domicile checker cases', () => {
  it('studies in Delhi, lives in UP with a parent holding UP domicile: Delhi and UP (UPGD) for engineering', () => {
    const a = { born: 'Uttar Pradesh', parentBorn: ['Uttar Pradesh', 'Uttar Pradesh'], school: S('Delhi'), lives: 'Uttar Pradesh', livesYears: 10, ...none, parentCert: ['Uttar Pradesh'] };
    expect(states(a, 'engineering')).toEqual(['Delhi', 'Uttar Pradesh']);
    expect(checkState(a, 'Uttar Pradesh', 'engineering')!.routes[0].label).toBe('UPGD');
    // Delhi medical needs classes 11 and 12 in Delhi, which this student has
    expect(states(a, 'medical')).toContain('Delhi');
  });
  it('lives in UP but studied in Delhi, no certificates: UP engineering needs a parent\'s UP domicile certificate', () => {
    const a = { born: 'Delhi', parentBorn: ['Delhi', 'Delhi'], school: S('Delhi'), lives: 'Uttar Pradesh', livesYears: 5, ...none };
    const up = checkState(a, 'Uttar Pradesh', 'engineering')!;
    expect(up.verdict).toBe('can');
    expect(up.get?.who).toBe('parent');
  });
  it('a Bihar student at a Kota school is not a Rajasthan student, and can claim Bihar with a residence certificate', () => {
    const a = { born: 'Bihar', parentBorn: ['Bihar', 'Bihar'], school: S('Bihar', 'Bihar', 'Bihar', 'Rajasthan'), lives: 'Bihar', livesYears: 18, ...none };
    const r = checkAll(a, {}, 'medical');
    expect(['other', 'no']).toContain(r.find((x) => x.state === 'Rajasthan')!.verdict);
    expect(r.find((x) => x.state === 'Bihar')!.verdict).toBe('can');
  });
  it('Telangana local: classes 9 to 12 in Telangana', () => {
    expect(states({ born: 'Telangana', school: S('Telangana'), lives: 'Telangana', livesYears: 17, ...none }, 'engineering')).toEqual(['Telangana']);
    expect(checkState({ school: S('Andhra Pradesh', 'Andhra Pradesh', 'Andhra Pradesh', 'Telangana'), lives: 'Telangana', livesYears: 2, ...none }, 'Telangana', 'engineering')!.verdict).not.toBe('yes');
  });
  it('Keralite through a parent born in Kerala, and Karnataka through 12 years of school', () => {
    expect(states({ born: 'Karnataka', parentBorn: ['Kerala', 'Karnataka'], school: S('Karnataka'), lives: 'Karnataka', livesYears: 17, ...none }, 'medical')).toEqual(['Karnataka', 'Kerala']);
  });
  it('only asks about states the family is tied to', () => {
    const a = { school: { c11_12: 'Maharashtra' }, lives: 'Maharashtra' };
    expect(linkedStates(a)).toEqual(['Maharashtra']);
    expect(checkAll(a, {}, 'engineering').filter((r) => r.verdict !== 'no' && r.verdict !== 'open').map((r) => r.state)).toEqual(['Maharashtra']);
  });
});

describe('domicile checker in the profile', () => {
  const p: Profile = { name: 'A', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'other', scores: {}, branches: [], alsoHome: ['Haryana'], notHome: ['Delhi'] };
  it('adds the states the student counts in to the college lists, and drops a clear no', () => {
    const a = { born: 'Uttar Pradesh', parentBorn: ['Uttar Pradesh', 'Uttar Pradesh'], school: S('Delhi'), lives: 'Uttar Pradesh', livesYears: 10, ...none, parentCert: ['Uttar Pradesh'] };
    const q = applyToProfile(p, a);
    expect(q.alsoHome).toEqual(['Delhi']);
    expect(q.notHome).toEqual([]);
    expect(q.domicile).toBe(a);
  });
  it('opens from a WhatsApp app link', () => {
    expect(screensForLink('https://x.app/app/domicile')).toEqual([{ name: 'home' }, { name: 'domicile' }]);
  });
});

describe('domicile check screen', () => {
  const base: Profile = { name: 'A', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'other', scores: {}, branches: [] };
  it('asks the questions first, pre-filled from the home state', () => {
    setState((x) => ({ ...x, profile: base }));
    const html = renderToString(<DomicileCheck />).replace(/<!-- -->/g, '');
    expect(html).toContain('Which states count you as their student?');
    expect(html).toContain('Classes 11 and 12');
    expect(html).toContain('See my home states');
  });
  it('shows the states the student counts in, with the way that fits', () => {
    const a = { born: 'Uttar Pradesh', parentBorn: ['Uttar Pradesh', 'Uttar Pradesh'], school: S('Delhi'), lives: 'Uttar Pradesh', livesYears: 10, ...none, parentCert: ['Uttar Pradesh'] };
    setState((x) => ({ ...x, profile: applyToProfile(base, a) }));
    const html = renderToString(<DomicileCheck />).replace(/<!-- -->/g, '');
    expect(html).toContain('You count in 2 states');
    expect(html).toContain('UPGD');
    expect(html).toContain('Your college lists now count home-state seats in Uttar Pradesh, Delhi');
  });
});
