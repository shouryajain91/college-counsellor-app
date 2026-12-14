import { describe, expect, it } from 'vitest';
import { chapterStats, checkAnswer, dueMistakes, marksFor, mistakes, pickDaily, practiceDays, streak, weeklyTrend, weekOf } from '../lib/prep/engine';
import type { Attempt, Question } from '../lib/prep/types';

const q = (id: string, extra: Partial<Question> = {}): Question => ({
  id, exam: 'Original', subject: 'Physics', chapter: 'Units', type: 'single', marks: 4, negative: 1, text: id, options: ['a', 'b', 'c', 'd'], answer: ['B'], solution: 's', ...extra,
});
const at = (day: string, h = 10) => `${day}T${String(h).padStart(2, '0')}:00:00`;
const att = (qid: string, day: string, score: number, mode: Attempt['mode'] = 'chapter'): Attempt => ({ q: qid, at: new Date(at(day)).toISOString(), score, given: ['A'], secs: 30, mode });

describe('test prep rules', () => {
  it('marks answers', () => {
    expect(checkAnswer(q('a'), ['b'])).toBe(1);
    expect(checkAnswer(q('a'), ['A'])).toBe(0);
    const multi = q('m', { type: 'multi', answer: ['A', 'C'] });
    expect(checkAnswer(multi, ['C', 'A'])).toBe(1);
    expect(checkAnswer(multi, ['A'])).toBe(0);
    const num = q('n', { type: 'numeric', options: undefined, answer: ['2.4', '2.6'] });
    expect(checkAnswer(num, ['2.5'])).toBe(1);
    expect(checkAnswer(num, ['2.7'])).toBe(0);
    expect(checkAnswer(q('n', { type: 'numeric', answer: ['9.8'] }), ['9.80'])).toBe(1);
    expect(marksFor(q('a'), { score: 0, given: ['A'] })).toBe(-1);
    expect(marksFor(q('a'), { score: 0, given: [] })).toBe(0);
  });

  it('brings a mistake back after 1, 3 and 7 days, and counts it mastered after three right in a row', () => {
    const a = [att('x', '2026-12-01', 0)];
    expect(mistakes(a)[0]).toMatchObject({ due: '2026-12-02', mastered: false });
    a.push(att('x', '2026-12-02', 1));
    expect(mistakes(a)[0].due).toBe('2026-12-05');
    a.push(att('x', '2026-12-05', 1));
    expect(mistakes(a)[0].due).toBe('2026-12-12');
    expect(dueMistakes(a, '2026-12-11')).toHaveLength(0);
    a.push(att('x', '2026-12-12', 1));
    expect(mistakes(a)[0].mastered).toBe(true);
    expect(mistakes([att('y', '2026-12-01', 1)])).toHaveLength(0);
  });

  it('rates chapters from recent answers', () => {
    const qs = [q('a'), q('b', { chapter: 'Optics' })];
    const s = chapterStats(qs, [...Array(6)].map((_, i) => att('a', `2026-12-0${i + 1}`, i < 2 ? 1 : 0)));
    expect(s.find((c) => c.chapter === 'Units')).toMatchObject({ strength: 'weak', seen: 1, attempts: 6 });
    expect(s.find((c) => c.chapter === 'Optics')?.strength).toBe('new');
  });

  it('picks the same Daily 10 all day, with due mistakes first and no written questions', () => {
    const qs = [...Array(30)].map((_, i) => q(`q${i}`)).concat(q('w', { type: 'written', options: undefined, answer: [] }));
    const a = [att('q7', '2026-12-10', 0)];
    const one = pickDaily(qs, a, '2026-12-11');
    expect(one).toHaveLength(10);
    expect(one[0]).toBe('q7');
    expect(one).not.toContain('w');
    expect(pickDaily(qs, a, '2026-12-11')).toEqual(one);
    expect(new Set(one).size).toBe(10);
  });

  it('counts the streak, forgiving one missed day a week', () => {
    const days = new Set(['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11']);
    expect(streak(days, '2026-12-11')).toMatchObject({ current: 4, doneToday: true });
    expect(streak(days, '2026-12-12').current).toBe(4);
    expect(streak(new Set(['2026-12-08', '2026-12-11']), '2026-12-11').current).toBe(1);
    const ten = [...Array(10)].map((_, i) => att(`q${i}`, '2026-12-05', 1));
    expect(practiceDays(ten).has('2026-12-05')).toBe(true);
    expect(practiceDays(ten.slice(0, 9)).has('2026-12-05')).toBe(false);
  });

  it('gives a weekly trend for the improvement chart', () => {
    expect(weekOf('2026-12-13')).toBe('2026-12-07');
    const t = weeklyTrend([att('a', '2026-12-01', 0), att('b', '2026-12-02', 1), att('c', '2026-12-09', 1)], '2026-12-11', 3);
    expect(t.map((p) => p.week)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(t.map((p) => p.score)).toEqual([null, 0.5, 1]);
  });
});
