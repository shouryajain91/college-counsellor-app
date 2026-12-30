import { describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { Colleges } from '../screens/Colleges';
import { Home } from '../screens/Home';
import { setState } from '../lib/store';
import { emptyProfile, questionsFor } from '../screens/questions';
import { STREAMS, withStream } from '../lib/streams';
import { scoresDue } from '../lib/start';
import { awaitingScore, nextResult, resultOut } from '../lib/scores';

const plain = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const base = () => ({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' });

describe('onboarding does not ask for a score before results are out', () => {
  test('a result still to come gets no score question in onboarding, but stays in the profile', () => {
    const p = withStream(base(), 'Design');
    p.scores = { UCEED: { status: 'upcoming' }, NIFT: { status: 'taken' } };
    expect(scoresDue(p)).toEqual(['NIFT']);
    expect(questionsFor(p).map((q) => q.id)).toContain('score:UCEED');
  });

  test('the exams question says no score is needed yet', () => {
    const p = withStream(base(), 'Engineering');
    p.scores = { 'JEE Main': { status: 'upcoming' } };
    const q = questionsFor(p).find((x) => x.id === 'exams')!;
    expect(q.why(p)).toMatch(/don't need a score now/);
  });

  test('results out is read from the dates unless the student set it', () => {
    expect(resultOut('UCEED', { status: 'taken' })).toBe(true);
    expect(resultOut('UCEED', { status: 'upcoming' })).toBe(false);
    expect(resultOut('UCEED', undefined, '2001-01-01')).toBe(false);
    expect(resultOut('UCEED', { status: 'upcoming' }, '2099-01-01')).toBe(true);
  });
});

describe('For you and Home before results', () => {
  for (const s of STREAMS) {
    test(`${s.id}: no push for a score while results are pending`, () => {
      const p = withStream(base(), s.id);
      for (const e of Object.keys(p.scores)) p.scores[e] = { status: 'upcoming' };
      // the screens read today's date: once every picked exam's result date has passed, asking for a score is right
      if (!Object.keys(p.scores).some((e) => !resultOut(e, undefined))) return;
      setState((x) => ({ ...x, profile: p }));
      const fy = plain(renderToString(createElement(Colleges, { mode: 'foryou' })));
      expect(fy).toContain('No score needed yet');
      expect(fy).not.toContain('Add my score');
      const home = plain(renderToString(createElement(Home)));
      // Home leads with their own edge where there is one (components/YourEdge.tsx), which needs no score either.
      expect(home).toMatch(/No score needed yet|Your edge|Before you wait for your result/);
      expect(home).not.toContain('Add your score');
    });
  }

  test('once a result is out, we ask for the rank', () => {
    const p = withStream(base(), 'Design');
    p.scores = { UCEED: { status: 'taken' } };
    expect(awaitingScore(p)).toEqual(['UCEED']);
    expect(nextResult(p)).toBeUndefined();
    setState((x) => ({ ...x, profile: p }));
    const fy = plain(renderToString(createElement(Colleges, { mode: 'foryou' })));
    expect(fy).toContain('UCEED result is out');
    expect(fy).toContain('Add my score');
    expect(plain(renderToString(createElement(Home)))).toContain('Add your rank');
  });
});
