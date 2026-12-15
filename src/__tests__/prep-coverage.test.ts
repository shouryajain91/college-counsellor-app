import { describe, expect, it } from 'vitest';
import { chapterKey, chapterList, chapterStats, pickDaily } from '../lib/prep/engine';
import { chaptersOf, coverage, coverageLine, type CoverInput, type Pacing } from '../lib/prep/coverage';
import { CALENDARS, guessBoard } from '../lib/prep/pacing';
import type { Attempt, Pack, Question } from '../lib/prep/types';
import pcm11 from '../data/prep/packs/class11-pcm-original.json';
import bio11 from '../data/prep/packs/class11-biology-original.json';
import pcm12 from '../data/prep/packs/class12-pcm-original.json';
import bio12 from '../data/prep/packs/class12-biology-original.json';

const packs = [pcm12, bio12, pcm11, bio11] as unknown as Pack[];
const questions: Question[] = packs.flatMap((p) => p.questions);
const chapters = chaptersOf(questions);
const TODAY = '2026-12-15';

const run = (classLevel: CoverInput['classLevel'], pacing: Pacing, extra: Partial<CoverInput> = {}) => {
  const input: CoverInput = { classLevel, boardGuess: guessBoard(extra.homeState), pacing, questions, attempts: [], today: TODAY, ...extra };
  return coverage(chapters, input);
};
const state = (cover: ReturnType<typeof run>, subject: string, chapter: string, classLevel: '11' | '12') => cover.get(chapterKey({ subject, chapter, classLevel }))!;
const att = (q: string, score: number, day = '2026-12-10'): Attempt => ({ q, at: `${day}T10:00:00.000Z`, score, given: ['A'], secs: 30, mode: 'chapter' });

describe('chapter keys keep class 11 and 12 apart', () => {
  it('counts class 11 and class 12 Probability separately', () => {
    const stats = chapterStats(questions, []).filter((c) => c.subject === 'Mathematics' && c.chapter === 'Probability');
    expect(stats.map((c) => c.classLevel).sort()).toEqual(['11', '12']);
    const maths = chapterList(questions, undefined, '11').find((s) => s.subject === 'Mathematics')!.chapters;
    expect(maths.filter((c) => c.chapter === 'Relations and Functions')).toHaveLength(2);
    expect(maths[0].classLevel).toBe('11');
  });

  it('every calendar chapter is a chapter in the question bank, and every bank chapter has a school month', () => {
    const names = new Set(chapters.map((c) => chapterKey(c)));
    for (const cal of Object.values(CALENDARS)) {
      for (const cls of ['11', '12'] as const) {
        for (const [subject, rows] of Object.entries(cal[cls])) for (const [chapter] of rows) expect(names.has(chapterKey({ subject, chapter, classLevel: cls })), `${subject} ${cls} ${chapter}`).toBe(true);
      }
    }
    for (const c of chapters) expect(CALENDARS.school[c.classLevel!][c.subject]?.some(([n]) => n === c.chapter), `${c.subject} ${c.chapter}`).toBe(true);
  });
});

describe('what a student has likely studied on 15 December', () => {
  it('CBSE class 11, no coaching: mechanics done, heat this month, waves later, class 12 later', () => {
    const c = run('11', { board: 'cbse', coaching: 'none' });
    expect(state(c, 'Physics', 'Gravitation', '11')).toMatchObject({ state: 'done', confidence: 'medium' });
    expect(state(c, 'Physics', 'Kinetic Theory', '11').state).toBe('now');
    expect(state(c, 'Physics', 'Waves', '11')).toMatchObject({ state: 'next', month: 1 });
    expect(state(c, 'Chemistry', 'Redox Reactions', '11').state).toBe('now');
    expect(state(c, 'Chemistry', 'Hydrocarbons', '11').state).toBe('later');
    expect(state(c, 'Mathematics', 'Probability', '11').state).toBe('next');
    expect(state(c, 'Mathematics', 'Probability', '12').state).toBe('later');
    expect(state(c, 'Physics', 'Gravitation', '11').reason).toBe('Most CBSE schools finish this by October');
  });

  it('CBSE class 11 with JEE coaching: counts what either school or coaching has finished', () => {
    const c = run('11', { board: 'cbse', coaching: 'jee' });
    // School teaches complex numbers in April; coaching does Waves by December and Limits too.
    expect(state(c, 'Physics', 'Waves', '11').state).toBe('now');
    expect(state(c, 'Mathematics', 'Complex Numbers and Quadratic Equations', '11').state).toBe('done');
    expect(state(c, 'Chemistry', 'Equilibrium', '11').state).toBe('done');
    expect(state(c, 'Chemistry', 'Hydrocarbons', '11').state).toBe('next');
  });

  it('Maharashtra class 11 with no board answer: state board guessed, a month behind, low confidence', () => {
    const c = run('11', {}, { homeState: 'Maharashtra' });
    expect(state(c, 'Physics', 'Mechanical Properties of Fluids', '11')).toMatchObject({ state: 'now', confidence: 'low' });
    expect(state(c, 'Physics', 'Gravitation', '11').state).toBe('done');
    expect(state(c, 'Physics', 'Thermal Properties of Matter', '11').state).toBe('next');
    expect(state(c, 'Physics', 'Gravitation', '11').reason).toBe('Most state board schools finish this by November');
  });

  it('CBSE class 12 PCB: all class 11 done, class 12 biology mostly done, Ecosystem this month', () => {
    const c = run('12', { board: 'cbse', coaching: 'none' });
    expect(state(c, 'Biology', 'The Living World', '11')).toMatchObject({ state: 'done', confidence: 'high' });
    expect(state(c, 'Biology', 'Organisms and Populations', '12').state).toBe('done');
    expect(state(c, 'Biology', 'Ecosystem', '12').state).toBe('now');
    expect(state(c, 'Chemistry', 'Amines', '12').state).toBe('now');
  });

  it('class 12 with NEET coaching: coaching has finished class 12 by November', () => {
    const c = run('12', { board: 'cbse', coaching: 'neet' });
    expect(state(c, 'Biology', 'Ecosystem', '12').state).toBe('done');
    expect(state(c, 'Chemistry', 'Amines', '12').state).toBe('done');
  });

  it('finished class 12: everything done', () => {
    const c = run('other', {});
    expect([...c.values()].every((x) => x.state === 'done')).toBe(true);
  });

  it("the student's own word and answers come before the calendar", () => {
    const waves = questions.filter((q) => q.subject === 'Physics' && q.chapter === 'Waves' && q.classLevel === '11').slice(0, 4).map((q) => att(q.id, 1));
    const key = chapterKey({ subject: 'Physics', chapter: 'Gravitation', classLevel: '11' });
    const hydro = chapterKey({ subject: 'Chemistry', chapter: 'Hydrocarbons', classLevel: '11' });
    const c = run('11', { board: 'cbse', coaching: 'none', notYet: { [key]: '2026-12-01' }, finished: { [hydro]: '2026-12-01' } }, { attempts: waves });
    expect(state(c, 'Physics', 'Gravitation', '11')).toMatchObject({ state: 'later', source: 'not-yet' });
    expect(state(c, 'Chemistry', 'Hydrocarbons', '11')).toMatchObject({ state: 'done', source: 'ticked' });
    expect(state(c, 'Physics', 'Waves', '11')).toMatchObject({ state: 'done', source: 'answers' });
    // "Haven't studied this yet" runs out after two months and two months past the calendar month.
    const later = run('11', { board: 'cbse', coaching: 'none', notYet: { [key]: '2026-12-01' } }, { today: '2027-02-15' });
    expect(state(later, 'Physics', 'Gravitation', '11').source).toBe('calendar');
  });

  it('sums the student up in one line', () => {
    const input = { classLevel: '11' as const, boardGuess: 'cbse' as const, pacing: { board: 'cbse' as const, coaching: 'jee' as const } };
    const line = coverageLine(run('11', input.pacing), input);
    expect(line).toMatch(/^Class 11, CBSE, JEE coaching\. Likely done: /);
    expect(line).toContain('Chemistry: 7 of 9, up to');
  });
});

describe('Daily 10 with coverage', () => {
  it('keeps to chapters the student has reached', () => {
    const cover = run('11', { board: 'cbse', coaching: 'none' });
    const ids = pickDaily(questions, [], TODAY, { subjects: ['Physics', 'Chemistry', 'Mathematics'], cover, classLevel: '11' });
    expect(ids).toHaveLength(10);
    const byId = new Map(questions.map((q) => [q.id, q]));
    for (const id of ids) expect(['done', 'now']).toContain(cover.get(chapterKey(byId.get(id)!))!.state);
    // Two from what they're studying now.
    expect(ids.filter((id) => cover.get(chapterKey(byId.get(id)!))!.state === 'now').length).toBeGreaterThanOrEqual(2);
    // Practise ahead lets later chapters in.
    const all = new Set(Array.from({ length: 20 }, (_, i) => pickDaily(questions, [], TODAY, { subjects: ['Physics'], cover, ahead: true, seed: `s${i}` })).flat());
    expect([...all].some((id) => cover.get(chapterKey(byId.get(id)!))!.state === 'later')).toBe(true);
  });

  it('gives a class 12 student a class 11 revision question', () => {
    const cover = run('12', { board: 'cbse', coaching: 'none' });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const ids = pickDaily(questions, [], TODAY, { subjects: ['Physics'], cover, classLevel: '12' });
    expect(ids.some((id) => byId.get(id)!.classLevel === '11')).toBe(true);
  });
});
