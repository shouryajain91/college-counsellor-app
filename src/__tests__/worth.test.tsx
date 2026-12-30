// Good colleges and exams for a student who never picked the exam (lib/worth.ts, 30 Dec).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { ExamIdeas } from '../components/Counsellor';
import { NavContext, type Nav } from '../components/ui';
import { affinityNow } from '../lib/affinityNow';
import { shortName } from '../lib/names';
import { starterFor } from '../lib/starter';
import { freshState, getState, resetState, setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { examIdeas, formOpen, stateOfExam, worthFor } from '../lib/worth';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const up = (...e: string[]) => Object.fromEntries(e.map((x) => [x, { status: 'upcoming' as const }]));
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Tamil Nadu', category: 'OPEN', gender: 'female', scores: up('JEE Main'), branches: [] };
const pairs = (x: Partial<Profile> = {}) => worthFor({ ...P, ...x }).map((w) => `${w.exam}: ${shortName(w.c)}`);

afterEach(() => { resetState(); });

describe('colleges behind an exam they never picked', () => {
  it('shows Anna University to a Tamil Nadu student, then BITS', () => {
    expect(pairs().slice(0, 2)).toEqual(['TNEA: Anna University', 'BITSAT: BITS Pilani']);
    expect(worthFor(P)[0].why).toMatch(/Goes by class 12 marks through TNEA$/);
    expect(starterFor(P).map((x) => shortName(x.c))).toEqual(expect.arrayContaining(['Anna University', 'BITS Pilani']));
  });
  it('puts the state\'s own exam first, and never another state\'s', () => {
    for (const [homeState, exam] of [['Maharashtra', 'MHT CET'], ['Karnataka', 'KCET'], ['Kerala', 'KEAM'], ['West Bengal', 'WBJEE'], ['Telangana', 'TG EAPCET']]) {
      const l = worthFor({ ...P, homeState });
      expect(l[0].exam, homeState).toBe(exam);
      expect(l.every((w) => !stateOfExam(w.exam) || stateOfExam(w.exam) === homeState), homeState).toBe(true);
    }
  });
  it('leaves out exams they picked, turned down or can no longer apply for', () => {
    expect(pairs({ scores: up('JEE Main', 'TNEA'), notTaking: ['BITSAT'] }).join()).not.toMatch(/TNEA|BITSAT/);
    for (const w of worthFor({ ...P, stream: 'Law', scores: up('CLAT') })) expect(formOpen(w.exam, P)).toBe(true);
  });
  it('keeps to the fees and the places they told us', () => {
    for (const w of worthFor({ ...P, budgetLakh: 6 })) expect(w.c.fee4yLakh ?? 0).toBeLessThanOrEqual(7.5);
    expect(new Set(worthFor({ ...P, knows: { scope: 'home' } }).map((w) => w.c.state))).toEqual(new Set(['Tamil Nadu']));
  });
  it('adds up to two for a student with a score, whose matches come only from that exam', () => {
    setState(() => ({ ...freshState(), profile: { ...P, likes: ['jobs:high'], scores: { 'JEE Main': { status: 'taken', rank: 22000 } } } }));
    const x = affinityNow().picks.filter((k) => k.needs);
    expect(x).toHaveLength(2);
    expect(x.every((k) => !k.pred && !(k.needs! in getState().profile!.scores))).toBe(true);
  });
  it('names the state\'s own exam on the Exams tab even with no ranked college to show', () => {
    expect(examIdeas({ ...P, homeState: 'Andhra Pradesh' })[0]).toMatchObject({ exam: 'AP EAPCET' });
    expect(examIdeas({ ...P, homeState: 'Delhi' }).map((x) => x.exam)).not.toContain('AP EAPCET');
  });
  it('lists the exams on the Exams tab', () => {
    setState(() => ({ ...freshState(), profile: P }));
    const h = renderToString(<NavContext.Provider value={nav}><ExamIdeas /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(h).toMatch(/TNEA[\s\S]*Goes by class 12 marks, with no test\. Opens Anna University[\s\S]*BITSAT/);
  });
});
