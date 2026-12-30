import { EXAM_INPUTS, examByName } from './data';
import { todayISO } from './format';
import type { ExamScore, Profile } from './types';

export type InputKind = 'rank' | 'percentile' | 'mark' | 'score';
export const examInput = (exam: string) => EXAM_INPUTS.find((e) => e.exam === exam);

/** Whether an exam's result is still to come, from its dates. Students can override this. */
export function defaultStatus(exam: string, today = todayISO()): 'taken' | 'upcoming' {
  const e = examByName.get(exam);
  const result = e?.resultDate ?? e?.examDate;
  return result && result > today ? 'upcoming' : 'taken';
}

export const isExpected = (s: ExamScore | undefined) => s?.status === 'upcoming';

/** JEE Main candidates, for turning a percentile into an approximate rank. */
export function jeeMainPool(): number {
  return examByName.get('JEE Main')?.pool ?? 1400000;
}
/** Approximate CRL rank from a JEE Main percentile: the share of candidates who scored higher. */
export function rankFromPercentile(pct: number, pool = jeeMainPool()): number {
  return Math.max(1, Math.round(((100 - pct) / 100) * pool));
}

/** The other way round: the percentile a JEE Main rank works out to. */
export const jeeMainPercentile = (rank: number, pool = jeeMainPool()): number => Math.round((100 - (rank / pool) * 100) * 100) / 100;

/** The rank to compare with cutoffs: the rank if given, otherwise one estimated from the percentile (JEE Main only). */
export function rankFor(exam: string, s: ExamScore | undefined): number | undefined {
  if (!s) return undefined;
  if (s.rank) return s.rank;
  if (exam === 'JEE Main' && s.percentile) return rankFromPercentile(s.percentile);
  return undefined;
}

/** Range and step for the expected-score slider of each kind of exam. */
export function sliderSpec(exam: string): { kind: InputKind; min: number; max: number; step: number; log?: boolean; unit: string } {
  const input = examInput(exam);
  const k = input?.kind ?? 'rank';
  if (k === 'percentile') return { kind: k, min: 50, max: 100, step: 0.01, unit: 'percentile' };
  if (k === 'mark') return { kind: k, min: 100, max: 200, step: 0.25, unit: 'marks out of 200' };
  if (k === 'score') {
    const max = input?.max ?? 390;
    return { kind: k, min: Math.round(max / 4), max, step: max <= 250 ? 0.5 : 1, unit: `out of ${max}` };
  }
  const pool = examByName.get(exam)?.pool ?? 200000;
  return { kind: 'rank', min: 1, max: Math.max(1000, pool), step: 1, log: true, unit: 'rank' };
}

/** A short line describing the student's number, e.g. "expected rank 18,000". */
export function describeScore(exam: string, s: ExamScore | undefined): string {
  if (!s) return 'not added';
  const pre = isExpected(s) ? 'expected ' : '';
  const n = (x: number) => x.toLocaleString('en-IN');
  if (s.band) return `about the top ${s.band}%`;
  if (s.rank) return `${pre}rank ${n(s.rank)}`;
  if (s.percentile) return `${pre}${s.percentile} percentile${exam === 'JEE Main' ? ` (about rank ${n(rankFromPercentile(s.percentile))})` : ''}`;
  if (s.score) return `${pre}score ${n(s.score)}`;
  return 'not added';
}

export const hasNumber = (s: ExamScore | undefined) => !!(s && (s.rank || s.percentile || s.score));
export const anyExpected = (p: Profile) => Object.values(p.scores).some((s) => isExpected(s) && hasNumber(s));

/** Whether an exam's result is out: the student said so, or its result date has passed (a stored 'upcoming' goes stale). */
export const resultOut = (exam: string, s?: ExamScore, today = todayISO()) => s?.status === 'taken' || defaultStatus(exam, today) === 'taken';

/** Picked exams with cutoffs whose results are out but that have no rank or score yet: the only ones worth asking about. */
export function awaitingScore(p: Profile, today = todayISO()): string[] {
  return Object.keys(p.scores).filter((e) => examInput(e) && resultOut(e, p.scores[e], today) && (!hasNumber(p.scores[e]) || !!p.scores[e].band));
}

/** The next result among picked exams with cutoffs that are still to come, earliest first. */
export function nextResult(p: Profile, today = todayISO()): { exam: string; date: string } | undefined {
  return Object.keys(p.scores)
    .filter((e) => examInput(e) && !resultOut(e, p.scores[e], today))
    .map((exam) => {
      const x = examByName.get(exam);
      return { exam, date: (x?.resultDate ?? x?.examDate) as string };
    })
    .filter((x) => x.date && x.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}
