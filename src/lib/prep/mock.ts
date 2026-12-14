// Timed mock tests: which questions go in, how they are marked, and the score card. Pure functions, so they can be
// tested without a phone. Marking follows each exam's own scheme, not the marks stored with the question.
import { checkAnswer, seeded, shuffle } from './engine';
import type { Attempt, QType, Question } from './types';

export type MockExam = 'JEE Main' | 'NEET UG' | 'CUET UG';
export type MockSize = 'mini' | 'full';

export interface MockPattern {
  exam: MockExam;
  /** Question types used and their marks: plus for right, minus taken off for wrong (0 for none). */
  marking: Partial<Record<QType, { plus: number; minus: number }>>;
  /** Questions per subject in the full paper, per type. */
  full: Record<string, Partial<Record<QType, number>>>;
  fullMinutes: number;
  /** Subjects when the student picks them (CUET); otherwise the keys of full. */
  pickSubjects?: boolean;
}

export const MINI = { questions: 30, minutes: 60 };

export const MOCK_PATTERNS: Record<MockExam, MockPattern> = {
  // 20 single-answer and 5 numeric per subject. Since 2025 a wrong numeric answer also loses 1 mark.
  'JEE Main': {
    exam: 'JEE Main', marking: { single: { plus: 4, minus: 1 }, numeric: { plus: 4, minus: 1 } },
    full: { Physics: { single: 20, numeric: 5 }, Chemistry: { single: 20, numeric: 5 }, Mathematics: { single: 20, numeric: 5 } }, fullMinutes: 180,
  },
  'NEET UG': {
    exam: 'NEET UG', marking: { single: { plus: 4, minus: 1 } },
    full: { Physics: { single: 45 }, Chemistry: { single: 45 }, Biology: { single: 90 } }, fullMinutes: 180,
  },
  // One CUET test is 50 questions in 60 minutes; the subjects are the ones the student takes.
  'CUET UG': {
    exam: 'CUET UG', marking: { single: { plus: 5, minus: 1 } }, full: {}, fullMinutes: 60, pickSubjects: true,
  },
};
export const CUET_FULL = 50;
export const MOCK_EXAMS = Object.keys(MOCK_PATTERNS) as MockExam[];

/** Marks for one mock answer: right gets plus, wrong and attempted loses minus, unanswered scores 0. */
export function mockMarks(exam: MockExam, q: Question, given: string[]): { marks: number; right: boolean | null } {
  const m = MOCK_PATTERNS[exam].marking[q.type];
  if (!m) return { marks: 0, right: null };
  if (!given.length || given.every((g) => String(g).trim() === '')) return { marks: 0, right: null };
  const ok = checkAnswer(q, given) >= 1;
  return { marks: ok ? m.plus : m.minus ? -m.minus : 0, right: ok };
}

const usable = (exam: MockExam, q: Question) => !!MOCK_PATTERNS[exam].marking[q.type];

/** How many questions of each subject and type a paper needs. */
export function paperPlan(exam: MockExam, size: MockSize, subjects: string[]): { subject: string; type: QType; n: number }[] {
  const pat = MOCK_PATTERNS[exam];
  const full = pat.pickSubjects
    ? Object.fromEntries(subjects.map((s, i) => [s, { single: Math.floor(CUET_FULL / subjects.length) + (i < CUET_FULL % subjects.length ? 1 : 0) }]))
    : pat.full;
  const plan: { subject: string; type: QType; n: number }[] = [];
  const total = Object.values(full as Record<string, Partial<Record<QType, number>>>).reduce((n, t) => n + Object.values(t).reduce((a: number, b) => a + (b ?? 0), 0), 0);
  for (const [subject, types] of Object.entries(full)) {
    for (const [type, n] of Object.entries(types) as [QType, number][]) {
      plan.push({ subject, type, n: size === 'full' ? n : Math.max(1, Math.round((n * MINI.questions) / total)) });
    }
  }
  if (size === 'mini') {
    // Rounding can leave the mini paper a question or two off 30: trim from or add to the biggest part.
    let diff = MINI.questions - plan.reduce((n, x) => n + x.n, 0);
    const order = [...plan].sort((a, b) => b.n - a.n);
    for (let i = 0; diff !== 0; i = (i + 1) % order.length) { order[i].n += diff > 0 ? 1 : -1; diff += diff > 0 ? -1 : 1; }
  }
  return plan;
}

/** Whether the bank holds enough questions for a paper. */
export function canBuild(exam: MockExam, size: MockSize, subjects: string[], questions: Question[]): boolean {
  if (!subjects.length && MOCK_PATTERNS[exam].pickSubjects) return false;
  return paperPlan(exam, size, subjects).every((p) => questions.filter((q) => q.subject === p.subject && q.type === p.type && usable(exam, q)).length >= p.n);
}

/** The paper: per subject and type, questions not yet answered first, then the rest, shuffled with a seed. Grouped by subject. */
export function buildMock(exam: MockExam, size: MockSize, subjects: string[], questions: Question[], attempts: Attempt[], seed: string): string[] {
  const seen = new Set(attempts.map((a) => a.q));
  const rand = seeded(seed);
  const out: string[] = [];
  for (const p of paperPlan(exam, size, subjects)) {
    const pool = questions.filter((q) => q.subject === p.subject && q.type === p.type && usable(exam, q));
    const fresh = shuffle(pool.filter((q) => !seen.has(q.id)), rand);
    const old = shuffle(pool.filter((q) => seen.has(q.id)), rand);
    out.push(...[...fresh, ...old].slice(0, p.n).map((q) => q.id));
  }
  return out;
}

export interface SubjectScore { subject: string; marks: number; max: number; right: number; wrong: number; unanswered: number; secs: number }
export interface MockScore { marks: number; max: number; right: number; wrong: number; unanswered: number; accuracy: number | null; secs: number; subjects: SubjectScore[] }

/** The score card from the answers given (by question id) and seconds spent on each question. */
export function scoreMock(exam: MockExam, qs: Question[], answers: Record<string, string[]>, secs: Record<string, number> = {}): MockScore {
  const by = new Map<string, SubjectScore>();
  const total: MockScore = { marks: 0, max: 0, right: 0, wrong: 0, unanswered: 0, accuracy: null, secs: 0, subjects: [] };
  for (const q of qs) {
    const s = by.get(q.subject) ?? { subject: q.subject, marks: 0, max: 0, right: 0, wrong: 0, unanswered: 0, secs: 0 };
    by.set(q.subject, s);
    const plus = MOCK_PATTERNS[exam].marking[q.type]?.plus ?? 0;
    const r = mockMarks(exam, q, answers[q.id] ?? []);
    s.max += plus; s.marks += r.marks; s.secs += secs[q.id] ?? 0;
    if (r.right === true) s.right++; else if (r.right === false) s.wrong++; else s.unanswered++;
  }
  total.subjects = [...by.values()];
  for (const s of total.subjects) {
    total.marks += s.marks; total.max += s.max; total.right += s.right; total.wrong += s.wrong; total.unanswered += s.unanswered; total.secs += s.secs;
  }
  total.accuracy = total.right + total.wrong ? total.right / (total.right + total.wrong) : null;
  return total;
}

/** One finished mock, kept for the history on the Progress screen. */
export interface MockRecord { at: string; exam: MockExam; size: MockSize; marks: number; max: number; right: number; wrong: number; unanswered: number; secs: number; subjects: { subject: string; marks: number; max: number }[] }
