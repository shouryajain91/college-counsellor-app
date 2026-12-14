// The rules of test prep: checking answers, which mistakes come back when, how strong each chapter is,
// today's Daily 10, the practice streak and the weekly trend. Pure functions of the question list and the
// student's attempts, so they can be tested without a phone.
import type { Attempt, Question } from './types';

/** Local date (YYYY-MM-DD) of a time. */
export const dayOf = (iso: string | Date) => {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
/** Monday of the week a day falls in. */
export const weekOf = (day: string) => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
};

export const isObjective = (q: Question) => q.type !== 'written';

/** Share of marks earned (0..1) for an objective answer. Multi needs exactly the right set; numeric allows a small rounding slack. */
export function checkAnswer(q: Question, given: string[]): number {
  if (q.type === 'single' || q.type === 'multi') {
    const g = [...new Set(given.map((x) => x.trim().toUpperCase()).filter(Boolean))].sort();
    const a = [...q.answer].sort();
    return g.length === a.length && g.every((x, i) => x === a[i]) ? 1 : 0;
  }
  if (q.type === 'numeric') {
    const v = Number(String(given[0] ?? '').trim());
    if (!Number.isFinite(v) || String(given[0] ?? '').trim() === '') return 0;
    const lo = Number(q.answer[0]);
    const hi = Number(q.answer[1] ?? q.answer[0]);
    const slack = Math.max(1e-6, Math.abs(hi) * 1e-3);
    return v >= lo - slack && v <= hi + slack ? 1 : 0;
  }
  return 0;
}

/** Marks for an attempt under the question's marking: full marks when right, minus the negative marks when wrong and attempted. */
export function marksFor(q: Question, a: Pick<Attempt, 'score' | 'given'>): number {
  if (q.type === 'written') return Math.round(a.score * q.marks * 2) / 2;
  if (a.score >= 1) return q.marks;
  return a.given.length ? -q.negative : 0;
}

export const byQuestion = (attempts: Attempt[]) => {
  const m = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const list = m.get(a.q);
    if (list) list.push(a); else m.set(a.q, [a]);
  }
  for (const list of m.values()) list.sort((x, y) => x.at.localeCompare(y.at));
  return m;
};

/** Days until a missed question comes back, by how many times in a row it has been right since it was last wrong. */
export const REVIEW_GAPS = [1, 3, 7];
export const MASTERED_AFTER = REVIEW_GAPS.length;

export interface MistakeInfo { q: string; lastWrong: string; rightInRow: number; due: string; mastered: boolean }

/** Every question the student has got wrong (score below 1), with when it is next due and whether it is now mastered. */
export function mistakes(attempts: Attempt[]): MistakeInfo[] {
  const out: MistakeInfo[] = [];
  for (const [q, list] of byQuestion(attempts)) {
    let lastWrongIdx = -1;
    list.forEach((a, i) => { if (a.score < 1) lastWrongIdx = i; });
    if (lastWrongIdx < 0) continue;
    const after = list.slice(lastWrongIdx + 1);
    let rightInRow = 0;
    for (const a of after) { if (a.score >= 1) rightInRow++; else rightInRow = 0; }
    const lastDay = dayOf(list[list.length - 1].at);
    const gap = REVIEW_GAPS[Math.min(rightInRow, REVIEW_GAPS.length - 1)];
    out.push({ q, lastWrong: list[lastWrongIdx].at, rightInRow, due: addDays(lastDay, gap), mastered: rightInRow >= MASTERED_AFTER });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || b.lastWrong.localeCompare(a.lastWrong));
}

export const dueMistakes = (attempts: Attempt[], today: string) => mistakes(attempts).filter((m) => !m.mastered && m.due <= today);

export type Strength = 'new' | 'weak' | 'average' | 'strong';
export interface ChapterStat { subject: string; chapter: string; total: number; seen: number; attempts: number; recentScore: number | null; strength: Strength }

/** How the student is doing in each chapter, from the last 20 answers there. Fewer than 5 answers counts as new. */
export function chapterStats(questions: Question[], attempts: Attempt[]): ChapterStat[] {
  const qById = new Map(questions.map((q) => [q.id, q]));
  const stats = new Map<string, ChapterStat & { recent: number[] }>();
  const keyOf = (q: Question) => `${q.subject}\u0000${q.chapter}`;
  for (const q of questions) {
    const k = keyOf(q);
    const s = stats.get(k);
    if (s) s.total++;
    else stats.set(k, { subject: q.subject, chapter: q.chapter, total: 1, seen: 0, attempts: 0, recentScore: null, strength: 'new', recent: [] });
  }
  const seen = new Set<string>();
  const sorted = [...attempts].sort((a, b) => a.at.localeCompare(b.at));
  for (const a of sorted) {
    const q = qById.get(a.q);
    if (!q) continue;
    const s = stats.get(keyOf(q))!;
    s.attempts++;
    s.recent.push(a.score);
    if (!seen.has(a.q)) { seen.add(a.q); s.seen++; }
  }
  return [...stats.values()].map(({ recent, ...s }) => {
    const last = recent.slice(-20);
    const score = last.length ? last.reduce((x, y) => x + y, 0) / last.length : null;
    const strength: Strength = last.length < 5 || score === null ? 'new' : score >= 0.75 ? 'strong' : score >= 0.5 ? 'average' : 'weak';
    return { ...s, recentScore: score, strength };
  });
}

/** A repeatable random order, so the same day always gives the same Daily 10. */
export function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return ((h >>> 0) % 1_000_000) / 1_000_000;
  };
}
export function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const DAILY_SIZE = 10;

/** Today's Daily 10: up to 4 mistakes that are due, up to 4 from weak chapters, the rest new questions, then anything left.
 *  Only questions that can be marked on the phone (not written answers). Subjects limits it to the ones the student picked. */
export function pickDaily(questions: Question[], attempts: Attempt[], today: string, opts: { subjects?: string[]; size?: number; seed?: string } = {}): string[] {
  const size = opts.size ?? DAILY_SIZE;
  const pool = questions.filter((q) => isObjective(q) && (!opts.subjects?.length || opts.subjects.includes(q.subject)));
  if (!pool.length) return [];
  const rand = seeded(`${opts.seed ?? ''}|${today}`);
  const inPool = new Set(pool.map((q) => q.id));
  const picked: string[] = [];
  const take = (ids: string[], max: number) => {
    for (const id of ids) {
      if (picked.length >= size || max <= 0) break;
      if (!picked.includes(id) && inPool.has(id)) { picked.push(id); max--; }
    }
  };
  take(dueMistakes(attempts, today).map((m) => m.q), 4);
  const weak = new Set(chapterStats(pool, attempts).filter((c) => c.strength === 'weak').map((c) => `${c.subject}\u0000${c.chapter}`));
  const answered = new Set(attempts.map((a) => a.q));
  const weakQs = shuffle(pool.filter((q) => weak.has(`${q.subject}\u0000${q.chapter}`)), rand);
  take([...weakQs.filter((q) => !answered.has(q.id)), ...weakQs.filter((q) => answered.has(q.id))].map((q) => q.id), 4);
  take(shuffle(pool.filter((q) => !answered.has(q.id)), rand).map((q) => q.id), size);
  take(shuffle(pool, rand).map((q) => q.id), size);
  return picked;
}

/** Days with practice: Daily 10 finished that day, or at least 10 answers. */
export function practiceDays(attempts: Attempt[], dailyDone: Set<string> = new Set()): Set<string> {
  const count = new Map<string, number>();
  for (const a of attempts) {
    const d = dayOf(a.at);
    count.set(d, (count.get(d) ?? 0) + 1);
  }
  const days = new Set(dailyDone);
  for (const [d, n] of count) if (n >= DAILY_SIZE) days.add(d);
  return days;
}

/** Days in a row with practice up to today (or yesterday, if today isn't done yet). One missed day a week (Monday to Sunday) is forgiven. */
export function streak(days: Set<string>, today: string): { current: number; best: number; doneToday: boolean } {
  const doneToday = days.has(today);
  const run = (end: string) => {
    let n = 0;
    let day = end;
    const skipUsed = new Set<string>();
    for (let guard = 0; guard < 4000; guard++) {
      if (days.has(day)) { n++; day = addDays(day, -1); continue; }
      const wk = weekOf(day);
      // A skip counts only between practice days, and once per week.
      if (!skipUsed.has(wk) && n > 0 && days.has(addDays(day, -1))) { skipUsed.add(wk); day = addDays(day, -1); continue; }
      break;
    }
    return n;
  };
  const current = doneToday ? run(today) : run(addDays(today, -1));
  let best = current;
  const sorted = [...days].sort();
  for (const d of sorted) if (!days.has(addDays(d, 1))) best = Math.max(best, run(d));
  return { current, best, doneToday };
}

export interface WeekPoint { week: string; answered: number; score: number | null }

/** Share right per week for the last n weeks (oldest first), to draw the improvement line. */
export function weeklyTrend(attempts: Attempt[], today: string, weeks = 8, filter?: (a: Attempt) => boolean): WeekPoint[] {
  const thisWeek = weekOf(today);
  const out: WeekPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ week: addDays(thisWeek, -7 * i), answered: 0, score: null });
  const idx = new Map(out.map((p, i) => [p.week, i]));
  const sums = out.map(() => 0);
  for (const a of attempts) {
    if (filter && !filter(a)) continue;
    const i = idx.get(weekOf(dayOf(a.at)));
    if (i === undefined) continue;
    out[i].answered++;
    sums[i] += a.score;
  }
  out.forEach((p, i) => { p.score = p.answered ? sums[i] / p.answered : null; });
  return out;
}

/** Average seconds per question over the last 50 answers. */
export function avgSeconds(attempts: Attempt[]): number | null {
  const last = [...attempts].sort((a, b) => a.at.localeCompare(b.at)).slice(-50);
  return last.length ? Math.round(last.reduce((s, a) => s + a.secs, 0) / last.length) : null;
}

/** Score across all answers and over the last 7 days, for the progress header. */
export function summary(attempts: Attempt[], today: string) {
  const weekAgo = addDays(today, -6);
  const recent = attempts.filter((a) => dayOf(a.at) >= weekAgo);
  const avg = (l: Attempt[]) => (l.length ? l.reduce((s, a) => s + a.score, 0) / l.length : null);
  return { answered: attempts.length, distinct: new Set(attempts.map((a) => a.q)).size, score: avg(attempts), week: recent.length, weekScore: avg(recent) };
}

/** Subjects and chapters in syllabus order: the pack's order first, then the order questions appear. With classFirst,
 *  chapters of the student's own class come before the other class's, where a subject has both. */
export function syllabus(questions: Question[], order?: Record<string, string[]>, classFirst?: '11' | '12'): { subject: string; chapters: string[] }[] {
  const subjects: string[] = [];
  const chapters = new Map<string, string[]>();
  for (const q of questions) {
    if (!chapters.has(q.subject)) { subjects.push(q.subject); chapters.set(q.subject, []); }
    const list = chapters.get(q.subject)!;
    if (!list.includes(q.chapter)) list.push(q.chapter);
  }
  return subjects.map((s) => {
    const seen = chapters.get(s)!;
    const pref = (order?.[s] ?? []).filter((c) => seen.includes(c));
    const list = [...pref, ...seen.filter((c) => !pref.includes(c))];
    if (!classFirst) return { subject: s, chapters: list };
    const level = chapterClass(questions, s);
    const other = classFirst === '11' ? '12' : '11';
    // Stable: the student's class first, chapters with no class marked next, the other class last.
    const rank = (c: string) => (level.get(c) === classFirst ? 0 : level.get(c) === other ? 2 : 1);
    return { subject: s, chapters: list.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c) };
  });
}

/** The class each chapter of a subject belongs to, by most of its questions; none when its questions don't say. */
function chapterClass(questions: Question[], subject: string): Map<string, '11' | '12'> {
  const n = new Map<string, { '11': number; '12': number }>();
  for (const q of questions) {
    if (q.subject !== subject || !q.classLevel) continue;
    const x = n.get(q.chapter) ?? { '11': 0, '12': 0 };
    x[q.classLevel]++;
    n.set(q.chapter, x);
  }
  return new Map([...n].map(([c, x]) => [c, x['11'] > x['12'] ? '11' : '12'] as const));
}

/** Whose chapters come first in Prep: a class 11 student's own class, everyone else class 12. */
export const classFirstFor = (classLevel: string | undefined): '11' | '12' => (classLevel === '11' ? '11' : '12');

/** Questions of a chapter in practice order: not yet answered first, then the ones got wrong, then the rest. */
export function chapterOrder(questions: Question[], attempts: Attempt[], subject: string, chapter: string): Question[] {
  const last = new Map<string, number>();
  for (const a of [...attempts].sort((x, y) => x.at.localeCompare(y.at))) last.set(a.q, a.score);
  const rank = (q: Question) => (!last.has(q.id) ? 0 : (last.get(q.id)! < 1 ? 1 : 2));
  return questions
    .filter((q) => q.subject === subject && q.chapter === chapter)
    .map((q, i) => ({ q, i }))
    .sort((a, b) => rank(a.q) - rank(b.q) || (a.q.year ?? 0) - (b.q.year ?? 0) || a.i - b.i)
    .map((x) => x.q);
}

export { addDays, dayDiff };
