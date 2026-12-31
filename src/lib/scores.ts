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

// ---- a range until the result is out (Shourya, 31 Dec 2026) ------------------------------------------------------------
// "we can provide user option to provide ranges (with a suggested range) in pills ... and then ask the user to confirm it
// once the paper has happened and then when result is out. Once the result is out, we will need user to provide exact score".

/** The share of students ahead at the edges of each range; the last one is open. */
const SHARES = [0.01, 0.05, 0.15, 0.3];
/** Where the seats go to a far smaller share of those who sit it, the ranges sit where they are decided. */
const TIGHT: Record<string, number[]> = { 'NEET UG': [0.0025, 0.0075, 0.015, 0.05] };
const STEEP = new Set(['JEE Advanced', 'NEET UG']);
/** For exams whose cutoffs are marks, where last year's closings lie. */
const MARKS: Record<string, number[]> = { TNEA: [190, 175, 150, 120], BITSAT: [300, 250, 220, 180], 'CUET UG': [230, 200, 160, 125], JIPMAT: [300, 240, 200, 150] };
export interface ScoreRange { a: string; /** On the option: "95 to 99". */ label: string; /** In a line: "95 to 99 percentile". */ words: string; /** The number the chances are worked out from. */ value: Partial<ExamScore>; /** Its weaker end; none for the last one. */ edge?: number }
const inr = (n: number) => (n >= 100000 ? `${(n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh` : n.toLocaleString('en-IN'));
const round2 = (n: number) => { const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.max(1, Math.round(n / s) * s); };
const made = new Map<string, ScoreRange[]>();
/** Five broad ranges for an exam, best first, in the words its result uses. Empty when there is nothing to go by. */
export function rangesOf(exam: string): ScoreRange[] {
  const input = examInput(exam), pool = examByName.get(exam)?.pool ?? 0, key = `${exam}|${pool}`, had = made.get(key);
  if (had) return had;
  const out: ScoreRange[] = [];
  if (input && (input.kind === 'score' || input.kind === 'mark')) {
    const max = input.max ?? 200, edges = MARKS[exam] ?? [0.8, 0.65, 0.5, 0.35].map((x) => Math.round((max * x) / 5) * 5);
    [...edges, 0].forEach((lo, i) => {
      const hi = i ? edges[i - 1] : max, label = !i ? `${lo} and above` : lo ? `${lo} to ${hi}` : `Below ${hi}`;
      out.push({ a: String(i + 1), label, words: `${label.replace('Below', 'below')} out of ${max}`, value: { score: Math.round(!i ? lo + (hi - lo) * 0.3 : lo ? (lo + hi) / 2 : hi * 0.85) }, ...(lo ? { edge: lo } : {}) });
    });
  } else if (input?.kind === 'percentile' || exam === 'JEE Main') {
    [...SHARES, 1].forEach((to, i) => {
      const from = i ? SHARES[i - 1] : 0, lo = Math.round(100 - to * 100), hi = Math.round(100 - from * 100), pct = Math.round((100 - (i < 4 ? (from + to) / 2 : 0.42) * 100) * 100) / 100, label = !i ? `${lo} and above` : i < 4 ? `${lo} to ${hi}` : `Below ${hi}`;
      out.push({ a: String(i + 1), label, words: `${label.replace('Below', 'below')} percentile`, value: exam === 'JEE Main' ? { percentile: pct, rank: rankFromPercentile(pct) } : { percentile: pct }, ...(i < 4 ? { edge: lo } : {}) });
    });
  } else if (input && pool >= 1000) {
    const edges = (TIGHT[exam] ?? SHARES).map((x) => round2(pool * x));
    [...edges, 0].forEach((hi, i) => {
      const lo = i ? edges[i - 1] : 0, label = !i ? `Up to ${inr(hi)}` : hi ? `${inr(lo)} to ${inr(hi)}` : `Beyond ${inr(lo)}`;
      out.push({ a: String(i + 1), label, words: `rank ${label.charAt(0).toLowerCase()}${label.slice(1)}`, value: { rank: hi ? round2((lo + hi) / 2) : round2(lo * 1.4) }, ...(hi ? { edge: hi } : {}) });
    });
  }
  made.set(key, out);
  return out;
}
export const rangeOf = (exam: string, a?: string): ScoreRange | undefined => (a ? rangesOf(exam).find((x) => x.a === a) : undefined);
/** The range a number falls in. */
export function rangeFor(exam: string, s: ExamScore | undefined): ScoreRange | undefined {
  if (!s || !hasNumber(s)) return undefined;
  if (s.band) return rangeOf(exam, s.band);
  const list = rangesOf(exam), k = list[0]?.value.score != null ? 'score' : list[0]?.value.percentile != null ? 'percentile' : 'rank';
  const v = k === 'percentile' ? s.percentile ?? (s.rank && exam === 'JEE Main' ? jeeMainPercentile(s.rank) : undefined) : s[k as 'score' | 'rank'];
  if (v == null) return undefined;
  return list.find((x) => x.edge == null || (k === 'rank' ? v <= x.edge : v >= x.edge));
}
/** The score as it is once they pick a range. Saying the same range again keeps a number they typed. */
export function withRange(exam: string, s: ExamScore | undefined, a: string, today = todayISO()): ExamScore {
  const { rank: _r, percentile: _p, score: _s, categoryRank: _c, ...rest } = s ?? {}, r = rangeOf(exam, a);
  if (s && !s.band && hasNumber(s) && rangeFor(exam, s)?.a === a) return { ...s, status: 'upcoming', bandAt: today };
  return r ? { ...rest, ...r.value, status: 'upcoming', band: a, bandAt: today } : { ...s };
}
/** The paper is over and the result is not out, and what they told us is from before it: worth one more look. */
export function confirmDue(exam: string, s: ExamScore | undefined, today = todayISO()): boolean {
  const day = examByName.get(exam)?.examDate;
  return !!day && day < today && hasNumber(s) && s!.status !== 'taken' && !resultOut(exam, s, today) && (s!.bandAt ?? '') <= day;
}
/** "you have 9,000" for a result, "you expect rank 160 to 800" for a range, so a guess is never said as a fact. */
export const mineWords = (exam: string, p: Profile, mine: number): string => {
  const s = p.scores[exam], r = rangeOf(exam, s?.band), n = mine.toLocaleString('en-IN');
  return r ? `you expect ${r.words}` : isExpected(s) ? `you expect ${n}` : `you have ${n}`;
};
/** The best number of the range they gave, in the unit a cutoff uses, or null without a range. */
export function bestEnd(exam: string, p: Profile, unit: string): number | null {
  const s = p.scores[exam], list = rangesOf(exam), i = list.findIndex((x) => x.a === s?.band);
  if (i < 0) return null;
  const e = i ? list[i - 1].edge! : null, pct = list[0].value.percentile != null;
  return unit === 'rank' ? (e == null ? 1 : pct ? rankFromPercentile(e) : e) : e ?? (pct ? 100 : examInput(exam)?.max ?? 200);
}
/** Where I would start, and why: another exam they have a number in, their class 12 marks, else the middle one. */
export function suggestRange(exam: string, p: Profile): { a: string; why: string } | null {
  const list = rangesOf(exam);
  if (!list.length) return null;
  const other = Object.entries(p.scores).find(([e, x]) => e !== exam && hasNumber(x) && rangesOf(e).length), at = other && rangeFor(other[0], other[1]);
  // A shared place carries over between exams most students sit; the few who sit JEE Advanced are all near the top of JEE Main.
  if (at && other && !STEEP.has(exam) && !STEEP.has(other[0])) return { a: at.a, why: `going by your ${other[0]} number` };
  const m = p.class12Pct ?? p.local?.class10Pct ?? p.class10Pct;
  if (m) return { a: STEEP.has(exam) ? (m >= 90 ? '3' : '4') : m >= 95 ? '2' : m >= 85 ? '3' : m >= 70 ? '4' : '5', why: `going by your class ${p.class12Pct ? 12 : 10} marks` };
  return { a: '3', why: 'and change it as your mock tests go' };
}

/** A short line describing the student's number, e.g. "expected rank 18,000". */
export function describeScore(exam: string, s: ExamScore | undefined): string {
  if (!s) return 'not added';
  const pre = isExpected(s) ? 'expected ' : '';
  const n = (x: number) => x.toLocaleString('en-IN');
  const range = rangeOf(exam, s.band);
  if (range) return `${resultOut(exam, s) ? 'your guess was' : 'expected'} ${range.words}`;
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
