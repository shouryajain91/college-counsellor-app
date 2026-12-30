// How hard an exam is (30 Dec 2026): steps from Easier to Extreme and reasons, one exam or college against another in words, never a score, and nothing
// at all for an exam whose competition could only be guessed.
import { afterEach, describe, expect, test } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { DifficultyTag, ExamDifficulty } from '../components/ExamDifficulty';
import raw from '../data/exam-difficulty.json';
import { data, examByName } from '../lib/data';
import { collegeVersus, easiestFirst, hardestAndEasiest } from '../lib/collegeVersus';
import { bandOf, compareWith, difficultyLine, difficultyReply, difficultyShown, examDifficulty, examVersus, seatStep, shareAt, WEIGHTS } from '../lib/difficulty';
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

  test('courses go from harder to easier to get, and the student\'s pick is marked', () => {
    const d = examDifficulty('JEE Main', 'Engineering', 'top', ['Civil'])!;
    expect(d.courses.find((c) => c.mine)?.name).toBe('Civil');
    expect(d.courses.find((c) => c.name.startsWith('Computer'))?.place).toBe('top');
    expect(d.courses.find((c) => c.name === 'Civil')?.place).toBe('low');
  });

  test('one exam against another says which is easier and why, the same way from both sides', () => {
    const v = examVersus('COMEDK', 'JEE Main', 'Engineering')!;
    expect(v.head).toMatch(/^COMEDK is (a little |much )?easier than JEE Main$/);
    expect(v.why).toMatch(/^There is less competition for its top seats/);
    expect(examVersus('JEE Main', 'COMEDK', 'Engineering')!.head).toMatch(/harder than COMEDK$/);
    expect(examVersus('CLAT', 'JEE Main', 'Engineering')).toBeNull();
    for (const s of ['Engineering', 'Law', 'Design', 'Commerce', 'Sciences'] as const) for (const a of names) for (const b of names) {
      const x = examVersus(a, b, s), y = examVersus(b, a, s);
      if (!x) continue;
      expect(x.head.includes('easier'), x.head).toBe(y!.head.includes('harder'));
      expect(x.why, x.head).toMatch(/^[A-Z].{12,}[.]$/);
      expect(x.head + x.why).not.toMatch(/undefined|out of 25/);
    }
  });

  test("the student's own exams are compared first", () => {
    expect(compareWith('JEE Main', 'Engineering', ['BITSAT', 'NEET UG', 'JEE Main'], ['COMEDK'])).toEqual(['BITSAT', 'COMEDK', expect.any(String)]);
    expect(compareWith('No Such Exam', 'Engineering', [], [])).toEqual([]);
  });

  test('the page shows steps and words, never a score', () => {
    for (const n of names) {
      const h = html(n, { profile: { ...emptyProfile(), category: 'OBC', scores: {} } });
      expect(h, n).toContain('on a line from Easier to Extreme');
      expect(h, n).not.toMatch(/out of 25|\bof 5\b|score of/);
      expect(h, n).not.toContain(examDifficulty(n)!.score.toFixed(1) + '<');
    }
    expect(html('NEET UG', { stream: 'Medical', profile: { ...emptyProfile(), category: 'OBC' } })).toContain('Seats are counted for the General category');
  });

  test('two colleges through one exam: the one that filled later is easier, with last year\'s closings as the reason', () => {
    const p = { ...emptyProfile(), stream: 'Engineering' as const, homeState: 'Delhi', branches: ['Computer Science'] };
    const v = collegeVersus(p, 39, 49)!;
    expect(v.head).toMatch(/Raipur.* is (a little )?easier to get into than NIT/);
    expect(v.why).toMatch(/^There is less competition for it\. Through JEE Main, its last Computer Science seat went at rank [\d,]+ last year, against [\w ,]*rank [\d,]+ at NIT .*\. Both are still hard to get into\.$/);
    expect(collegeVersus(p, 49, 39)).toMatchObject({ dir: 1 });
    expect(collegeVersus(p, 49, 49)).toBeNull();
    const o = easiestFirst(p, [3, 49, 2260])!; // IIT Delhi, NIT Trichy, Manipal: three exams
    expect(o.ids).toEqual([2260, 49, 3]);
    expect(o.steps).toHaveLength(2);
    expect(o.steps[1].why).toContain('takes JEE Main');
    // nobody says how many sit BITSAT, so only the exams are compared and the colleges get no order
    expect(collegeVersus(p, 2257, 49)).toMatchObject({ examOnly: true });
    expect(easiestFirst(p, [2257, 49])).toBeNull();
    // with their own category's seats
    expect(collegeVersus({ ...p, category: 'OBC' }, 39, 49)!.why).toContain(' for OBC');
    expect(hardestAndEasiest(p, [49, 39, 3], 'JEE Main')!.dir).toBe(-1);
  });

  test('a closing turns into the right share of students', () => {
    expect(shareAt('CLAT', 'rank', 72631)).toBe(1);
    expect(shareAt('Maharashtra CAP', 'pct', 98)).toBeCloseTo(0.02);
    expect(shareAt('DU CSAS (CUET UG)', 'score250', 230)).toBeCloseTo(0.005);
    expect(shareAt('BITSAT (own test)', 'score390', 300)).toBeNull();
    expect([0.001, 0.01, 0.3, 0.9].map(seatStep)).toEqual([5, 4.5, 2, 1]);
  });

  test('the counsellor chat gives the same answer when it is offline, and the switch turns it all off', () => {
    const p = { ...emptyProfile(), stream: 'Engineering' as const };
    expect(difficultyReply('JEE Main', 'Engineering')).toMatch(/very hard.*\n• Competition: /);
    expect(JSON.stringify(aboutReply('How hard is it?', { exam: 'JEE Main' }, p))).toContain('Competition');
    expect(JSON.stringify(aboutReply('How hard is it?', { exam: 'JEE Main' }, p))).not.toContain('out of 25');
    difficultyShown.on = false;
    expect(examDifficulty('JEE Main', 'Engineering')).toBeNull();
    expect(difficultyReply('JEE Main', 'Engineering')).toBeNull();
  });
});
