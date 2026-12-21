import { beforeEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { followPayload } from '../lib/alerts';
import { NavContext, type Nav } from '../components/ui';
import { followedTimeline } from '../lib/notify';
import { applicationOf, applicationsList, hasApplied, progressChecks, saveApplication, setExamStage, snoozeCheck, stageOf } from '../lib/progress';
import { getState, resetState, setState } from '../lib/store';
import { ensureMainExams } from '../lib/streams';
import type { Profile } from '../lib/types';
import { ApplicationCard } from '../components/ApplicationSheet';
import { Saved } from '../screens/Saved';
import { emptyProfile } from '../screens/questions';

const plain = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => plain(renderToString(createElement(NavContext.Provider, { value: nav }, el)));
const student = (over: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), name: 'Test User', homeState: 'Delhi', stream: 'Engineering',
  scores: { 'JEE Main': { status: 'upcoming' }, VITEEE: { status: 'upcoming' }, BITSAT: { status: 'upcoming' } }, ...over });

beforeEach(() => { resetState(); setState((s) => ({ ...s, profile: student() })); });

describe('exam stages', () => {
  test('a stage is unset until the student says, and a result with a number counts as result out', () => {
    expect(stageOf(undefined)).toBeNull();
    expect(stageOf({ status: 'taken' })).toBeNull(); // a default from the dates is not the student's word
    expect(stageOf({ status: 'upcoming', stage: 'registered' })).toBe('registered');
    expect(stageOf({ status: 'taken', percentile: 92 })).toBe('result');
  });
  test('registering keeps the exam, written marks it, not taking it removes it and is remembered', () => {
    setExamStage('VITEEE', 'registered', '2026-12-21');
    expect(getState().profile!.scores.VITEEE).toMatchObject({ status: 'upcoming', stage: 'registered', stageAt: '2026-12-21' });
    setExamStage('JEE Main', 'appeared');
    expect(stageOf(getState().profile!.scores['JEE Main'])).toBe('appeared');
    setExamStage('JEE Main', 'not');
    expect('JEE Main' in getState().profile!.scores).toBe(false);
    expect(getState().profile!.notTaking).toContain('JEE Main');
    // the main exam is not added back once the student said no and has no other engineering exam
    const bare = { ...getState().profile!, scores: {} };
    expect('JEE Main' in ensureMainExams(bare).scores).toBe(false);
  });
});

describe('applications', () => {
  test('saving one shortlists the college, turns its alerts on and records the day', () => {
    const r = saveApplication(1, { status: 'applied', via: 'JEE Advanced' }, new Date('2026-12-21T10:00:00Z'));
    expect(r.shortlisted).toBe(true);
    expect(getState().shortlist).toContain(1);
    expect(getState().follows.colleges).toContain(1);
    expect(applicationOf(getState().profile, 1)).toMatchObject({ c: 1, status: 'applied', via: 'JEE Advanced', appliedOn: '2026-12-21', n: 'Indian Institute of Technology Bombay' });
    expect(hasApplied(getState().profile, 1)).toBe(true);
    saveApplication(1, { status: 'offer' });
    expect(getState().profile!.applications).toHaveLength(1);
    expect(applicationOf(getState().profile, 1)!.appliedOn).toBe('2026-12-21');
  });
  test('planning is not applied, and the list puts offers first', () => {
    saveApplication(9, { status: 'planning' });
    saveApplication(3, { status: 'offer' });
    expect(hasApplied(getState().profile, 9)).toBe(false);
    expect(applicationsList(getState().profile!).map((a) => a.c)).toEqual([3, 9]);
  });
  test('the server is told the stage and the status with the follows', () => {
    setState((s) => ({ ...s, follows: { exams: ['VITEEE', 'BITSAT'], colleges: [] } }));
    setExamStage('VITEEE', 'registered');
    saveApplication(1, { status: 'applied' });
    const f = followPayload(getState());
    expect(f.find((x) => x.key === 'VITEEE')).toEqual({ type: 'exam', key: 'VITEEE', meta: { stage: 'registered' } });
    expect(f.find((x) => x.key === 'BITSAT')).toEqual({ type: 'exam', key: 'BITSAT' });
    expect(f.find((x) => x.type === 'college')!.meta).toMatchObject({ applied: 'applied' });
  });
  test("form dates leave the student's own timeline once they registered", () => {
    setState((s) => ({ ...s, follows: { exams: ['VITEEE'], colleges: [] } }));
    const before = followedTimeline(getState(), '2026-12-01').filter((i) => i.exam === 'VITEEE').map((i) => i.kind);
    expect(before).toContain('apply_close');
    setExamStage('VITEEE', 'registered');
    const after = followedTimeline(getState(), '2026-12-01').filter((i) => i.exam === 'VITEEE').map((i) => i.kind);
    expect(after).not.toContain('apply_close');
    expect(after).toContain('exam');
  });
});

describe('questions on Home', () => {
  test('an open form for an exam they have not registered for is asked, closing soonest first', () => {
    const ids = progressChecks(getState(), new Map(), '2026-12-21').map((c) => c.id);
    expect(ids[0]).toMatch(/^reg:VITEEE:/); // VITEEE forms are open till 31 Mar; BITSAT not open yet; JEE Main between windows
    expect(ids.some((x) => x.startsWith('reg:BITSAT'))).toBe(false);
    setExamStage('VITEEE', 'registered');
    expect(progressChecks(getState(), new Map(), '2026-12-21').some((c) => c.id.startsWith('reg:VITEEE'))).toBe(false);
  });
  test('after exam day it asks whether they wrote it, and Not now puts it off for a week', () => {
    const on = '2027-01-25';
    const c = progressChecks(getState(), new Map(), on).find((x) => x.id.startsWith('sat:JEE Main'));
    expect(c?.title).toBe('Did you write JEE Main?');
    snoozeCheck(c!.id, 7, on);
    expect(progressChecks(getState(), new Map(), on).some((x) => x.id === c!.id)).toBe(false);
    expect(progressChecks(getState(), new Map(), '2027-02-02').some((x) => x.id === c!.id)).toBe(true);
  });
  test("a shortlisted college's open form is asked until they answer, and an old application asks for news", () => {
    setState((s) => ({ ...s, shortlist: [9] }));
    const w = new Map([[9, [{ courses: null, round: null, exam: null, cycle: 2027, conf: 'official', note: null, w: null, from: '2026-12-01', to: '2027-01-31' }]]]);
    expect(progressChecks(getState(), w, '2026-12-21').some((x) => x.id.startsWith('app:9:'))).toBe(true);
    saveApplication(9, { status: 'applied' }, new Date('2026-12-21T10:00:00Z'));
    const later = progressChecks(getState(), w, '2027-01-20');
    expect(later.some((x) => x.id.startsWith('app:9:'))).toBe(false);
    expect(later.find((x) => x.id.startsWith('news:9:'))?.title).toMatch(/^Any news from/);
  });
});

describe('screens', () => {
  test('the college page asks, then shows the status', () => {
    expect(screen(createElement(ApplicationCard, { cid: 1, ways: ['JEE Advanced', 'own'] }))).toContain("Yes, I've applied");
    saveApplication(1, { status: 'called', via: 'own' });
    const html = screen(createElement(ApplicationCard, { cid: 1, ways: ['JEE Advanced', 'own'] }));
    expect(html).toContain("Called for test or interview through the college's own form");
  });
  test('My colleges and exams lists applications and each exam stage', () => {
    saveApplication(1, { status: 'applied' });
    setExamStage('VITEEE', 'registered');
    const html = screen(createElement(Saved));
    expect(html).toContain('My applications (1)');
    expect(html).toContain('Registered');
    expect(html).toContain('Tell us');
  });
});
