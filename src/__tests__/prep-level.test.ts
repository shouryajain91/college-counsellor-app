import { describe, expect, it } from 'vitest';
import { importCsv } from '../lib/prep/importBank';
import { levelMix, levelOf, levelScores, levelShares, levelSummary } from '../lib/prep/level';
import { BUNDLED } from '../lib/prep/bank';
import type { Question } from '../lib/prep/types';
import fs from 'node:fs';

const q = (subject: string, difficulty?: Question['difficulty'], type: Question['type'] = 'single', level?: string) => ({ subject, difficulty, type, level });

describe('exam level of questions', () => {
  it('matches each question to the exam it is like', () => {
    expect(levelOf(q('Physics', 'easy'))).toBe('Boards');
    expect(levelOf(q('Physics', 'medium'))).toBe('JEE Main and NEET');
    expect(levelOf(q('Mathematics', 'medium'))).toBe('JEE Main');
    expect(levelOf(q('Chemistry', 'hard'))).toBe('JEE Advanced');
    expect(levelOf(q('Biology', 'medium'))).toBe('NEET');
    expect(levelOf(q('Biology', 'hard'))).toBe('NEET');
    expect(levelOf(q('Mathematics', 'hard', 'written'))).toBe('Boards');
    expect(levelOf(q('English', 'easy'))).toBe('CUET');
    expect(levelOf(q('Quantitative Aptitude', 'hard'))).toBe('CLAT and IPMAT');
    expect(levelOf(q('Physics'))).toBe('JEE Main and NEET');
    expect(levelOf(q('Physics', 'easy', 'single', 'JEE Advanced'))).toBe('JEE Advanced');
    expect(levelOf(q('Physics', 'easy', 'single', 'Olympiad'))).toBe('Boards');
  });

  it('says what a set is like and how the student did at each level', () => {
    const set = [...Array(6)].map(() => q('Mathematics', 'medium')).concat([q('Physics', 'easy'), q('Physics', 'easy'), q('Physics', 'easy'), q('Physics', 'hard')]);
    expect(levelMix(set)[0]).toEqual({ level: 'JEE Main', n: 6 });
    expect(levelSummary(set)).toBe('Mostly JEE Main level: 6 of 10. The rest: 3 at boards level and 1 at JEE Advanced level.');
    expect(levelSummary([q('Physics', 'easy'), q('Physics', 'easy')])).toBe('All 2 at boards level.');
    expect(levelShares(set)).toBe('60% JEE Main, 30% boards, 10% JEE Advanced');
    const scores = levelScores(set.map((x, i) => ({ q: x, score: i % 2 ? 1 : 0 })));
    expect(scores.map((s) => s.level)).toEqual(['Boards', 'JEE Main', 'JEE Advanced']);
    expect(scores.find((s) => s.level === 'JEE Main')).toEqual({ level: 'JEE Main', right: 3, total: 6 });
  });

  it('gives every bundled question a level', () => {
    for (const p of BUNDLED) {
      const pack = JSON.parse(fs.readFileSync(new URL(`../data/prep/packs/${p.id}.json`, import.meta.url), 'utf8')) as { questions: Question[] };
      const levels = new Set(pack.questions.map((x) => levelOf(x)));
      // Packs whose questions name their own level (like the NEET-level Biology set) may all share one level.
      if (pack.questions.every((x) => x.level)) expect(levels.size).toBeGreaterThan(0);
      else expect(levels.size).toBeGreaterThan(1);
    }
  });

  it('takes an exam level column from the question file', () => {
    const csv = 'subject,chapter,question,option_a,option_b,answer,solution,exam_level\nPhysics,Optics,Q?,1,2,A,S,JEE Advanced\nPhysics,Optics,Q2?,1,2,A,S,Olympiad';
    const r = importCsv(csv);
    expect(r.questions[0].level).toBe('JEE Advanced');
    expect(r.problems.some((p) => p.message.includes('Exam level "Olympiad"'))).toBe(true);
  });

  it('reads a "level" column as an exam level when it names one, and as a difficulty otherwise', () => {
    const csv = 'subject,chapter,question,option_a,option_b,answer,solution,difficulty,level\nPhysics,Optics,Q?,1,2,A,S,hard,NEET\nPhysics,Optics,Q2?,1,2,A,S,,easy';
    const r = importCsv(csv);
    expect(r.problems).toEqual([]);
    expect([r.questions[0].difficulty, r.questions[0].level]).toEqual(['hard', 'NEET']);
    expect([r.questions[1].difficulty, r.questions[1].level]).toEqual(['easy', undefined]);
  });
});
