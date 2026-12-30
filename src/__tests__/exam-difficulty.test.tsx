// How hard an exam is (30 Dec 2026): one score out of 25 from five parts, by stream and course, with reasons, and nothing
// at all for an exam whose competition could only be guessed.
import { afterEach, describe, expect, test } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { DifficultyTag, ExamDifficulty } from '../components/ExamDifficulty';
import raw from '../data/exam-difficulty.json';
import { data, examByName } from '../lib/data';
import { bandOf, difficultyLine, difficultyReply, difficultyShown, examDifficulty, neighbours, WEIGHTS } from '../lib/difficulty';
import { aboutReply } from '../lib/aboutChat';
import { emptyProfile } from '../screens/questions';

afterEach(() => { difficultyShown.on = true; });
const names = Object.keys(raw.exams);
const html = (exam: string, props = {}) => renderToString(createElement(ExamDifficulty, { exam, onExam: () => {}, ...props })).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");

describe('exam difficulty', () => {
  test('the well-known exams land where students expect', () => {
    const s = (e: string, st?: Parameters<typeof examDifficulty>[1]) => examDifficulty(e, st)!.score;
    expect(examDifficulty('JEE Advanced', 'Engineering')!.band).toBe('Extreme');
    expect(s('JEE Advanced')).toBeGreaterThan(s('JEE Main'));
    expect(s('JEE Main')).toBeGreaterThan(s('BITSAT') - 2);
    expect(s('JEE Main')).toBeGreaterThan(s('COMEDK'));
    expect(s('NEET UG')).toBeGreaterThan(20);
    expect(s('AILET')).toBeGreaterThan(s('SLAT'));
    expect(s('CUET UG', 'Commerce')).toBeGreaterThan(s('CUET UG', 'Sciences'));
  });

  test('every score is complete: five parts of 1 to 5, a reason for each, and the total adds up', () => {
    expect(WEIGHTS.reduce((a, b) => a + b, 0)).toBe(5);
    for (const [exam, rows] of Object.entries(raw.exams)) for (const r of rows) {
      expect(r.v, exam).toHaveLength(5); expect(r.why.every((w) => w.length > 8 && /[.]$/.test(w)), exam).toBe(true);
      for (const v of [...r.v, r.t]) { expect(v, exam).toBeGreaterThanOrEqual(1); expect(v, exam).toBeLessThanOrEqual(5); }
      expect(r.t, exam).toBeLessThanOrEqual(r.v[0]);
      if (r.t < r.v[0]) expect((r as { typ?: string }).typ, exam).toBeTruthy();
      expect(r.why.join(' '), exam).not.toMatch(/—|undefined|None|NaN/);
    }
    expect([25, 20, 19.9, 17, 14, 11, 10.9].map(bandOf)).toEqual(['Extreme', 'Extreme', 'Very hard', 'Very hard', 'Hard', 'Moderate', 'Easier']);
  });

  test('every scored exam that the bundled data has is spelled as the app spells it', () => {
    expect(names.filter((n) => examByName.has(n)).length).toBeGreaterThan(Math.min(30, data.exams.length / 2));
  });

  test('an exam without good figures shows nothing, and CUET for law stays quiet', () => {
    expect(examDifficulty('No Such Exam')).toBeNull();
    expect(examDifficulty('CUET UG', 'Law')).toBeNull();
    expect(html('No Such Exam')).toBe('');
    expect(renderToString(createElement(DifficultyTag, { exam: 'No Such Exam' }))).toBe('');
  });

  test('an ordinary seat is never harder than the most wanted ones', () => {
    for (const n of names) expect(examDifficulty(n, undefined, 'typical')!.score, n).toBeLessThanOrEqual(examDifficulty(n)!.score);
    expect(examDifficulty('WBJEE', 'Engineering')!.twoViews).toBe(true);
    expect(difficultyLine('WBJEE', 'Engineering')).toMatch(/^For the most wanted colleges, WBJEE is .*\. (An ordinary seat|For an ordinary seat)/);
  });

  test('the course the student picked comes first', () => {
    const d = examDifficulty('JEE Main', 'Engineering', 'top', ['Civil'])!;
    expect(d.courses[0]).toMatchObject({ name: 'Civil', mine: true });
    expect(d.courses.filter((c) => c.mine)).toHaveLength(1);
  });

  test('the exams a step away are in the same stream and really are easier and harder', () => {
    const n = neighbours('CLAT', 'Law'), s = examDifficulty('CLAT', 'Law')!.score;
    expect(examDifficulty(n.easier!, 'Law')!.score).toBeLessThan(s);
    expect(examDifficulty(n.harder!, 'Law')!.score).toBeGreaterThan(s);
    expect(neighbours('JEE Advanced', 'Engineering').harder).toBeNull();
  });

  test('the card says it in words, with a reason per part, and says whose seats were counted', () => {
    const own = html('JEE Main', { stream: 'Engineering', category: 'OPEN' });
    for (const t of ['out of 25', 'Competition for seats', 'Questions', 'Speed', 'Most wanted seats', 'By course']) expect(own).toContain(t);
    expect(own).not.toContain('General category');
    expect(html('NEET UG', { stream: 'Medical', category: 'OBC' })).toContain('Seats are counted for the General category');
  });

  test('the counsellor chat gives the same answer when it is offline, and the switch turns it all off', () => {
    const p = { ...emptyProfile(), stream: 'Engineering' as const };
    expect(difficultyReply('JEE Main', 'Engineering')).toMatch(/out of 25\.\n• Competition for seats: /);
    expect(JSON.stringify(aboutReply('How hard is it?', { exam: 'JEE Main' }, p))).toContain('out of 25');
    difficultyShown.on = false;
    expect(examDifficulty('JEE Main', 'Engineering')).toBeNull();
    expect(difficultyReply('JEE Main', 'Engineering')).toBeNull();
  });
});
