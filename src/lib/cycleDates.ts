// Dates on "How to get in", put on the admission cycle that is running now. Shourya, 18 Dec: each date is marked as over,
// in the next 7 days, or later; the dates are this cycle's (in Dec 2026, the cycle whose exams are in 2027); where this
// cycle's dates are not out yet, show last cycle's date as a tentative guide and say so.

/** The year students join college in the cycle running on `today`: from August on, the next year's. */
export function admissionYear(today: Date): number {
  return today.getFullYear() + (today.getMonth() >= 7 ? 1 : 0);
}
/** The cycle for joining in year y runs from 1 August the year before. */
const cycleStart = (y: number) => new Date(y - 1, 7, 1);

export type DateStatus = 'past' | 'soon' | 'now' | 'later';
export interface CycleDate {
  start: Date; end: Date;
  status: DateStatus;
  /** Last cycle's date moved to this cycle: this cycle's date is not out yet. */
  tentative: boolean;
  /** For a tentative date, the date as last cycle had it. */
  lastYear: string | null;
  /** For an exam's own date: reported (tentative, not yet on the official site) rather than estimated. */
  reported?: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = /(?:(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?:st|nd|rd|th)?)?\s+)?\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(?:\s+(\d{1,2})\b(?!\s*(?:-|–)?\s*\d{4}))?(?:,?\s+(20\d{2}))?/gi;

const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** The first and last dates named in a step's "when" text ("19-28 June 2026 (phase 1)", "2026: 2-11 June",
 *  "Allotment by 10 July; fee 10-14 July 2026"). null when it names no month. hasYear is false for "Usually June". */
export function parseWhen(text: string): { start: Date; end: Date; hasYear: boolean } | null {
  const anyYear = /\b(20\d{2})\b/.exec(text)?.[1];
  const hits: { m: number; d1: number | null; d2: number | null; y: number | null }[] = [];
  for (const x of text.matchAll(MONTH_RE)) {
    const m = MONTHS.indexOf(x[3].slice(0, 3).toLowerCase());
    const d1 = x[1] ? +x[1] : x[4] ? +x[4] : null;
    const d2 = x[2] ? +x[2] : null;
    hits.push({ m, d1, d2, y: x[5] ? +x[5] : null });
  }
  if (!hits.length) return null;
  // A date with no year takes the next year named after it, else any year in the text.
  for (let i = 0; i < hits.length; i++) if (hits[i].y == null) hits[i].y = hits.slice(i + 1).find((h) => h.y != null)?.y ?? (anyYear ? +anyYear : null);
  const hasYear = hits.some((h) => h.y != null);
  const base = hasYear ? hits.find((h) => h.y != null)!.y! : 2000;
  const a = hits[0], b = hits[hits.length - 1];
  const ya = a.y ?? base;
  let yb = b.y ?? ya;
  const start = new Date(ya, a.m, a.d1 ?? 1);
  let end = new Date(yb, b.m, b.d2 ?? (b === a ? (a.d2 ?? a.d1 ?? lastDay(ya, a.m)) : (b.d1 ?? lastDay(yb, b.m))));
  if (end < start) { yb += 1; end = new Date(yb, end.getMonth(), end.getDate()); }
  return { start, end, hasYear };
}

export function statusOf(start: Date, end: Date, today: Date): DateStatus {
  const t = startOfDay(today);
  const week = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 7);
  if (end < t) return 'past';
  if (start <= t) return 'now';
  if (start <= week) return 'soon';
  return 'later';
}

const shiftYears = (d: Date, n: number) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());

/** A step's date on this cycle. A date from an earlier cycle moves forward a year at a time and is marked tentative. */
export function onCycle(text: string | null | undefined, today: Date): CycleDate | null {
  if (!text) return null;
  const p = parseWhen(text);
  if (!p) return null;
  const from = cycleStart(admissionYear(today));
  let { start, end } = p;
  if (!p.hasYear) {
    // "Usually June to July": the next such months in this cycle.
    const n = from.getFullYear() - start.getFullYear() + (new Date(from.getFullYear(), start.getMonth(), start.getDate()) < from ? 1 : 0);
    start = shiftYears(start, n); end = shiftYears(end, n);
    return { start, end, status: statusOf(start, end, today), tentative: false, lastYear: null };
  }
  let n = 0;
  while (shiftYears(end, n) < from && n < 5) n++;
  if (n) { start = shiftYears(start, n); end = shiftYears(end, n); }
  return { start, end, status: statusOf(start, end, today), tentative: n > 0, lastYear: n > 0 ? text : null };
}

/** A date from the exam list: dates there are already this cycle's; estimated ones are not out yet. */
export function examDate(from: string, to: string | null, estimated: boolean, today: Date, reported = false): CycleDate {
  const start = new Date(`${from}T00:00:00`);
  const end = to ? new Date(`${to}T00:00:00`) : start;
  return { start, end, status: statusOf(start, end, today), tentative: estimated, lastYear: null, ...(estimated && reported ? { reported: true } : {}) };
}

const fmt = (d: Date, year: boolean) => d.toLocaleDateString('en-IN', year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
/** "19 to 28 Jun 2027", or "Jun 2027" for a tentative month-long guess. */
export function rangeWords(c: CycleDate): string {
  if (c.start.getTime() === c.end.getTime()) return fmt(c.start, true);
  return `${fmt(c.start, c.start.getFullYear() !== c.end.getFullYear())} to ${fmt(c.end, true)}`;
}
export const STATUS_WORDS: Record<DateStatus, string | null> = { past: 'Over', now: 'Open now', soon: 'In the next 7 days', later: null };

/** A route's steps in order, on this cycle. Steps run forward in time, so once one step has to move to this cycle the
 *  steps after it move at least as far (last cycle's August CSAB rounds belong with its June JoSAA rounds). */
export function stepsOnCycle(texts: (string | null | undefined)[], today: Date): (CycleDate | null)[] {
  const from = cycleStart(admissionYear(today));
  let n = 0;
  let prevEnd: Date | null = null;
  return texts.map((text) => {
    if (!text) return null;
    const p = parseWhen(text);
    if (!p) return null;
    if (!p.hasYear) return onCycle(text, today);
    while (shiftYears(p.end, n) < from && n < 5) n++;
    while (prevEnd && shiftYears(p.start, n) < new Date(prevEnd.getFullYear(), prevEnd.getMonth(), prevEnd.getDate() - 90) && n < 5) n++;
    const start = shiftYears(p.start, n), end = shiftYears(p.end, n);
    prevEnd = end;
    return { start, end, status: statusOf(start, end, today), tentative: n > 0, lastYear: n > 0 ? text : null };
  });
}

/** A college's own application window: this cycle's dates as they are; last cycle's moved to this cycle and marked
 *  tentative (Shourya, 18 Dec: show last year's application dates as tentative when this year's are not out). */
export function applyDate(from: string | null, to: string | null, cycle: number, today: Date): CycleDate | null {
  const a = from ?? to;
  if (!a) return null;
  const real = examDate(a, from && to ? to : null, false, today);
  const n = admissionYear(today) - cycle;
  if (n <= 0) return real;
  const start = shiftYears(real.start, n);
  const end = shiftYears(real.end, n);
  return { start, end, status: statusOf(start, end, today), tentative: true, lastYear: rangeWords(real) };
}
