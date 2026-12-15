// The student's test prep record on this phone: answers, today's Daily 10, reminder time, loaded packs and reports.
// Kept apart from the main app state so prep can change without touching it.
import { useSyncExternalStore } from 'react';
import { dayOf } from './engine';
import type { Attempt, PackMeta, PrepState, Report } from './types';
import type { MockRecord } from './mock';

const KEY = 'college-counsellor:prep:v1';
/** Answers kept on the phone; the oldest go first past this. */
export const MAX_ATTEMPTS = 20000;

const fresh = (): PrepState => ({ attempts: [], imported: [], reports: [] });

function load(): PrepState {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!s) return fresh();
    const p = JSON.parse(s) as Partial<PrepState>;
    return { ...fresh(), ...p, attempts: Array.isArray(p.attempts) ? p.attempts : [], imported: Array.isArray(p.imported) ? p.imported : [], reports: Array.isArray(p.reports) ? p.reports : [], mocks: Array.isArray(p.mocks) ? p.mocks : [] };
  } catch {
    return fresh();
  }
}

let prep: PrepState = load();
const listeners = new Set<() => void>();

export const getPrep = () => prep;

export function setPrep(fn: (s: PrepState) => PrepState) {
  prep = fn(prep);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(prep));
  } catch {
    /* storage full or unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function resetPrep() {
  setPrep(() => fresh());
}

export function usePrep<T>(sel: (s: PrepState) => T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => sel(prep),
    () => sel(prep),
  );
}

export function recordAttempt(a: Attempt) {
  setPrep((s) => ({ ...s, attempts: [...s.attempts, a].slice(-MAX_ATTEMPTS) }));
}

export function setDaily(date: string, ids: string[]) {
  setPrep((s) => ({ ...s, daily: { date, ids } }));
}

/** Saves the exams the student is preparing for. Today's Daily 10 is picked again if none of it was answered yet. */
export function setExams(exams: string[], examSubjects: Record<string, string[]>, today: string) {
  setPrep((s) => {
    const started = s.attempts.some((a) => a.mode === 'daily' && dayOf(a.at) === today);
    return { ...s, exams, examSubjects, daily: started ? s.daily : undefined };
  });
}

export function setReminder(r: PrepState['reminder']) {
  setPrep((s) => ({ ...s, reminder: r }));
}

export function reportQuestion(q: string, note: string, where: { subject?: string; chapter?: string } = {}) {
  const r: Report = { q, at: new Date().toISOString(), note: note.trim().slice(0, 500), subject: where.subject, chapter: where.chapter };
  setPrep((s) => ({ ...s, reports: [...s.reports, r].slice(-200) }));
}

/** Marks reports as received by the server (matched by question and time). */
export function markReportsSent(sent: { q: string; at: string }[]) {
  const key = new Set(sent.map((r) => `${r.q}|${r.at}`));
  setPrep((s) => ({ ...s, reports: s.reports.map((r) => (key.has(`${r.q}|${r.at}`) ? { ...r, sent: true } : r)) }));
}

export function setImported(list: PackMeta[]) {
  setPrep((s) => ({ ...s, imported: list }));
}

/** Saves a finished mock test and its answers. Answered questions count as attempts, so wrong ones join the mistakes. */
export function recordMock(m: MockRecord, attempts: Attempt[]) {
  setPrep((s) => ({ ...s, attempts: [...s.attempts, ...attempts].slice(-MAX_ATTEMPTS), mocks: [...(s.mocks ?? []), m].slice(-100) }));
}

/** Saves the student's board, coaching and chapter ticks. Today's Daily 10 is picked again if none of it was answered yet. */
export function setPacing(fn: (p: NonNullable<PrepState['pacing']>) => NonNullable<PrepState['pacing']>, today: string) {
  setPrep((s) => {
    const started = s.attempts.some((a) => a.mode === 'daily' && dayOf(a.at) === today);
    return { ...s, pacing: fn(s.pacing ?? {}), daily: started ? s.daily : undefined };
  });
}

/** "Haven't studied this yet" on a question: the chapter stays out of practice for a while (coverage.ts says how long). */
export function markNotYet(key: string, today: string) {
  setPrep((s) => {
    const finished = { ...(s.pacing?.finished ?? {}) };
    delete finished[key];
    return { ...s, pacing: { ...s.pacing, finished, notYet: { ...(s.pacing?.notYet ?? {}), [key]: today } } };
  });
}
