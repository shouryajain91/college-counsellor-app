// Up to two short suggestions on Prep home, from where the student is in class (coverage.ts), their answers and the
// time of year: board revision season, the chapter they're likely studying now, and a done chapter left unpractised.
import { addDays, chapterKey, chapterStats, dayOf, type ChapterRef } from './engine';
import { MONTH_NAME } from './pacing';
import type { ChapterCover, CoverInput } from './coverage';
import type { Attempt, Question } from './types';

export interface Suggestion { text: string; chapter?: ChapterRef }

export function suggestions(cover: Map<string, ChapterCover>, questions: Question[], attempts: Attempt[], input: Pick<CoverInput, 'classLevel'>, subjects: string[], today: string): Suggestion[] {
  const out: Suggestion[] = [];
  const mine = (c: ChapterRef) => subjects.includes(c.subject);
  const month = Number(today.slice(5, 7));
  const stats = chapterStats(questions.filter((q) => subjects.includes(q.subject)), attempts);
  const ref = (c: ChapterRef): ChapterRef => ({ subject: c.subject, chapter: c.chapter, ...(c.classLevel ? { classLevel: c.classLevel } : {}) });

  // Revision season: class 12 from December to February (boards), class 11 in February and March (annual exams).
  const season = (input.classLevel === '12' && [12, 1, 2].includes(month)) || (input.classLevel === '11' && [2, 3].includes(month));
  if (season) {
    const weak = stats.filter((c) => c.strength === 'weak' && cover.get(chapterKey(c))?.state === 'done').sort((a, b) => (a.recentScore ?? 0) - (b.recentScore ?? 0));
    const exams = input.classLevel === '12' ? 'Board exams' : 'Your class 11 exams';
    if (weak.length) out.push({ text: `${exams} are close. ${weak.length} chapter${weak.length === 1 ? ' needs' : 's need'} work, starting with ${weak[0].chapter}.`, chapter: ref(weak[0]) });
    else out.push({ text: `${exams} are close, so your Daily 10 now mixes in every chapter you've studied.` });
  }

  const now = [...cover.values()].find((c) => mine(c) && c.state === 'now' && c.source === 'calendar');
  if (now) out.push({ text: `Studying ${now.chapter} now? Try 10 questions from it.`, chapter: ref(now) });

  const monthAgo = addDays(today, -30);
  const qById = new Map(questions.map((q) => [q.id, q]));
  const lastDay = new Map<string, string>();
  for (const a of attempts) {
    const q = qById.get(a.q);
    if (!q) continue;
    const k = chapterKey(q), d = dayOf(a.at);
    if ((lastDay.get(k) ?? '') < d) lastDay.set(k, d);
  }
  const stale = stats
    .filter((c) => lastDay.has(chapterKey(c)) && cover.get(chapterKey(c))?.state === 'done')
    .map((c) => ({ c, last: lastDay.get(chapterKey(c))! }))
    .filter((x) => x.last < monthAgo)
    .sort((a, b) => a.last.localeCompare(b.last))[0];
  if (stale) out.push({ text: `You haven't practised ${stale.c.chapter} since ${MONTH_NAME[Number(stale.last.slice(5, 7)) - 1]}.`, chapter: ref(stale.c) });

  return out.slice(0, 2);
}
