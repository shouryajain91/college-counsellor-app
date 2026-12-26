import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { bestOf, compareColleges, insertChoice, moveChoice, orderChoices, suggestChoices, type Choice, type RouteCuts } from '../lib/compare';
import { homeTasks } from '../lib/hometasks';
import { syllabus } from '../lib/prep/engine';
import { buildMock, canBuild, mockMarks, paperPlan, scoreMock } from '../lib/prep/mock';
import type { Question } from '../lib/prep/types';
import { classLevelOf, setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { classChoice, CLASSES } from '../screens/questions';
import { Home } from '../screens/Home';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [], stream: 'Engineering', ...over,
});

describe('no drop-year option', () => {
  it('is gone from sign-up, and an old drop-year profile reads as finished class 12', () => {
    expect(CLASSES.map((c) => c.value)).toEqual(['11', '12']);
    expect(classChoice('other')).toBe('12');
    expect(classLevelOf('dropper')).toBe('other');
    expect(classLevelOf('11')).toBe('11');
    expect(classLevelOf('12')).toBe('12');
    expect(classLevelOf(undefined)).toBe('other');
  });
});

describe('home tiles by stage', () => {
  it('orders what to do by where the student is', () => {
    expect(homeTasks('11', true)).toEqual(['practise', 'explore', 'compare', 'dates', 'scholarships', 'ask']);
    expect(homeTasks('12', true)).toEqual(['dates', 'practise', 'chances', 'compare', 'choices', 'scholarships', 'ask']);
    expect(homeTasks('other', true)).toEqual(['chances', 'compare', 'choices', 'dates', 'scholarships', 'ask', 'practise']);
    expect(homeTasks('11', false)).not.toContain('practise');
  });
  it('shows the tiles on Home', () => {
    setState((x) => ({ ...x, profile: student({ classLevel: 'other', scores: { 'JEE Main': { rank: 5000 } } }) }));
    const html = renderToString(<NavContext.Provider value={nav}><Home /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('What do you want to do?');
    expect(html).toContain('Compare colleges');
    expect(html).toContain('Choice-filling list');
    expect(html).toContain('Counselling dates');
  });
});

describe('compare', () => {
  it('marks the best in each row and leaves equal rows unmarked', () => {
    expect(bestOf([11, 14, null], 'low')).toEqual([0]);
    expect(bestOf([11, 14, 20], 'high')).toEqual([2]);
    expect(bestOf([5, 5], 'low')).toEqual([]);
    expect(bestOf([5, null], 'low')).toEqual([]);
  });
  it('compares IIT Delhi and DTU from the data', () => {
    const rows = compareColleges(student({ scores: { 'JEE Main': { rank: 5000 } } }), [3, 138], true);
    const row = (k: string) => rows.find((r) => r.key === k)!;
    expect(rows.map((r) => r.key)).toEqual(['chance', 'closing', 'fees', 'salary', 'nirf', 'seats', 'place', 'owner', 'distance']);
    expect(row('fees').cells).toEqual(['₹11.07 lakh', '₹14.36 lakh']);
    expect(row('fees').best).toEqual([0]);
    expect(row('salary').best).toEqual([0]);
    expect(row('nirf').cells).toEqual(['#2', '#30']);
    expect(row('nirf').best).toEqual([0]);
    expect(row('place').cells).toEqual(['New Delhi, Delhi', 'New Delhi, Delhi']);
    expect(row('distance').cells).toEqual(['In your state', 'In your state']);
    expect(row('distance').best).toEqual([]);
    // JEE Main rank alone doesn't reach IIT seats; DTU's JAC Delhi seats do.
    expect(row('closing').cells[0]).toBe('No data');
    expect(row('closing').cells[1]).toContain('JAC Delhi');
  });
  it('keeps the chance locked without the predictor', () => {
    const rows = compareColleges(student({ scores: { 'JEE Main': { rank: 5000 } } }), [3, 138], false);
    expect(rows[0]).toMatchObject({ key: 'chance', cells: ['Premium', 'Premium'], best: [], note: 'locked' });
  });
});

describe('choice-filling list', () => {
  const ch = (c: number, v: number, chance: Choice['chance']): Choice => ({ c, course: 'CSE', v, chance });
  it('puts Reach first, then Good, then Safe, hardest first within each', () => {
    const list = [ch(1, 9000, 'Safe'), ch(2, 4500, 'Reach'), ch(3, 5200, 'Good'), ch(4, 4800, 'Reach'), ch(5, 7000, 'Safe')];
    expect(orderChoices(list, 'rank').map((x) => x.c)).toEqual([2, 4, 3, 5, 1]);
    // Scores: higher closing is harder.
    expect(orderChoices([ch(1, 90, 'Good'), ch(2, 95, 'Good')], 'pct').map((x) => x.c)).toEqual([2, 1]);
  });
  it('adds one where it belongs and moves options without reshuffling', () => {
    const list = [ch(2, 4500, 'Reach'), ch(3, 5200, 'Good'), ch(1, 9000, 'Safe')];
    expect(insertChoice(list, ch(9, 6000, 'Good'), 'rank').map((x) => x.c)).toEqual([2, 3, 9, 1]);
    expect(insertChoice(list, ch(2, 4500, 'Reach'), 'rank')).toBe(list);
    expect(moveChoice(list, 2, -1).map((x) => x.c)).toEqual([2, 1, 3]);
    expect(moveChoice(list, 0, -1)).toBe(list);
  });
  it('starts from the shortlist and adds a few per band, never Unlikely ones', () => {
    const cuts = new Map([[10, 3000], [11, 4600], [12, 5100], [13, 5600], [14, 8000], [15, 20000]].map(([id, v]) => [id, { v, course: 'CSE' }]));
    const rc: RouteCuts = { k: 'OPEN', mine: 5000, unit: 'rank', cuts, branch: 'Computer Science' };
    const out = suggestChoices(rc, [14], { Reach: 1, Good: 1, Safe: 2 });
    // 3000 is Unlikely for rank 5000; 4600 Reach; 5100 and 5600 Good; 8000 and 20000 Safe.
    expect(out.map((x) => [x.c, x.chance])).toEqual([[11, 'Reach'], [12, 'Good'], [14, 'Safe'], [15, 'Safe']]);
  });
});

const q = (id: string, subject: string, type: Question['type'], answer: string[], classLevel?: '11' | '12', chapter = 'Ch'): Question => ({
  id, exam: 'Original', subject, chapter, type, marks: 1, negative: 0, text: id, options: type === 'single' ? ['a', 'b', 'c', 'd'] : undefined, answer, solution: '', classLevel,
});

describe('mock tests', () => {
  const single = q('s1', 'Physics', 'single', ['B']);
  const num = q('n1', 'Physics', 'numeric', ['2.5']);
  it('marks JEE Main +4/−1 for single and numeric answers', () => {
    expect(mockMarks('JEE Main', single, ['B'])).toEqual({ marks: 4, right: true });
    expect(mockMarks('JEE Main', single, ['A'])).toEqual({ marks: -1, right: false });
    expect(mockMarks('JEE Main', single, [])).toEqual({ marks: 0, right: null });
    expect(mockMarks('JEE Main', num, ['2.5'])).toEqual({ marks: 4, right: true });
    expect(mockMarks('JEE Main', num, ['3'])).toEqual({ marks: -1, right: false });
    expect(mockMarks('JEE Main', num, [''])).toEqual({ marks: 0, right: null });
  });
  it('marks NEET +4/−1 and CUET +5/−1', () => {
    expect(mockMarks('NEET UG', single, ['A']).marks).toBe(-1);
    expect(mockMarks('CUET UG', single, ['B']).marks).toBe(5);
    expect(mockMarks('CUET UG', single, ['C']).marks).toBe(-1);
  });
  it('adds up the score card by subject', () => {
    const chem = q('c1', 'Chemistry', 'single', ['A']);
    const s = scoreMock('JEE Main', [single, num, chem], { s1: ['B'], n1: ['9'], c1: [] }, { s1: 30, n1: 60, c1: 5 });
    expect(s).toMatchObject({ marks: 3, max: 12, right: 1, wrong: 1, unanswered: 1, accuracy: 0.5, secs: 95 });
    expect(s.subjects.find((x) => x.subject === 'Physics')).toMatchObject({ marks: 3, max: 8, right: 1, wrong: 1, secs: 90 });
  });
  it('makes a 30-question mini paper and skips written questions', () => {
    expect(paperPlan('JEE Main', 'mini', []).reduce((n, p) => n + p.n, 0)).toBe(30);
    expect(paperPlan('NEET UG', 'mini', []).reduce((n, p) => n + p.n, 0)).toBe(30);
    expect(paperPlan('CUET UG', 'mini', ['English', 'Mathematics']).reduce((n, p) => n + p.n, 0)).toBe(30);
    const bank: Question[] = [];
    for (const sub of ['Physics', 'Chemistry', 'Mathematics']) {
      for (let i = 0; i < 12; i++) bank.push(q(`${sub}s${i}`, sub, 'single', ['A']));
      for (let i = 0; i < 4; i++) bank.push(q(`${sub}n${i}`, sub, 'numeric', ['1']));
      bank.push(q(`${sub}w`, sub, 'written', []));
    }
    expect(canBuild('JEE Main', 'mini', [], bank)).toBe(true);
    expect(canBuild('JEE Main', 'full', [], bank)).toBe(false);
    const ids = buildMock('JEE Main', 'mini', [], bank, [], 'x');
    expect(ids.length).toBe(30);
    expect(new Set(ids).size).toBe(30);
    expect(ids.some((id) => id.endsWith('w'))).toBe(false);
  });
});

describe('class 11 chapters first', () => {
  const qs = [q('a', 'Physics', 'single', ['A'], '12', 'Optics'), q('b', 'Physics', 'single', ['A'], '11', 'Kinematics'), q('c', 'Physics', 'single', ['A'], undefined, 'Units')];
  it('puts the student\'s own class first and keeps the pack order otherwise', () => {
    expect(syllabus(qs)[0].chapters).toEqual(['Optics', 'Kinematics', 'Units']);
    expect(syllabus(qs, undefined, '11')[0].chapters).toEqual(['Kinematics', 'Units', 'Optics']);
    expect(syllabus(qs, undefined, '12')[0].chapters).toEqual(['Optics', 'Units', 'Kinematics']);
  });
});

describe('new screens render', () => {
  it('shows the compare table and the choice list start', async () => {
    const { Compare } = await import('../screens/Compare');
    const { Choices } = await import('../screens/Choices');
    setState((x) => ({ ...x, profile: student({ classLevel: 'other', scores: { 'JEE Main': { rank: 5000 } } }), compare: [3, 138], shortlist: [138], choices: undefined }));
    const cmp = renderToString(<NavContext.Provider value={nav}><Compare /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(cmp).toContain('Fees, whole course');
    expect(cmp).toContain('IIT Delhi');
    const chs = renderToString(<NavContext.Provider value={nav}><Choices /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(chs).toContain('How choice filling works');
    expect(chs).toMatch(/Make my .+ list/);
  });
});

describe('screens bring the student back where they started', () => {
  it('choice list asks for a score on the same page and gives the college name its own line', async () => {
    const { Choices } = await import('../screens/Choices');
    setState((x) => ({ ...x, profile: student({ classLevel: 'other', scores: {} }), choices: undefined }));
    const empty = renderToString(<NavContext.Provider value={nav}><Choices /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(empty).toContain('Your list is built from your rank or score');
    expect(empty).toContain('You stay on this page');
    setState((x) => ({ ...x, profile: student({ classLevel: 'other', scores: { 'JEE Main': { rank: 5000 } } }),
      choices: { route: 'GGSIPU', items: [{ c: 3, course: 'Computer Science and Engineering', v: 4200, chance: 'Good' }], at: '2026-12-15' } }));
    const html = renderToString(<NavContext.Provider value={nav}><Choices /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toMatch(/choice-top[\s\S]*choice-no[\s\S]*choice-main[\s\S]*choice-foot[\s\S]*Move up/);
  });
  it('profile opened for one thing says so', async () => {
    const { Profile } = await import('../screens/Profile');
    setState((x) => ({ ...x, profile: student() }));
    const html = renderToString(<NavContext.Provider value={nav}><Profile why="Add your mobile number to get WhatsApp alerts." /></NavContext.Provider>);
    expect(html).toContain('Add your mobile number to get WhatsApp alerts.');
    expect(renderToString(<NavContext.Provider value={nav}><Profile /></NavContext.Provider>)).not.toContain('profile-why');
  });
});
