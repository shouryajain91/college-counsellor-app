// Which chapters a student has most likely studied by today: a best guess per chapter, from their class, board,
// coaching and the date (the teaching calendars in pacing.ts), corrected by what they told us and how they answer.
// Pure functions, so they can be tested without a phone.
import { addDays, chapterKey, type ChapterRef } from './engine';
import { BOARD_LABEL, finishMonth, MONTH_NAME, termMonth, type Board, type CalendarId, type Coaching } from './pacing';
import type { Attempt, Question } from './types';

/** done: studied. now: being taught this month. next: expected next month. later: not expected yet. */
export type CoverState = 'done' | 'now' | 'next' | 'later';
export type Confidence = 'high' | 'medium' | 'low';
export interface ChapterCover extends ChapterRef {
  state: CoverState;
  confidence: Confidence;
  /** Why, in words the student can read. */
  reason: string;
  /** The month (1-12) the chapter is expected to be finished, when a calendar has it. */
  month?: number;
  /** How the guess was made: the student's own word, their answers, a calendar, or a fixed rule. */
  source: 'ticked' | 'not-yet' | 'answers' | 'calendar' | 'rule';
}

/** What the student told Prep about their classes. Saved with their Prep settings. */
export interface Pacing {
  board?: Board;
  coaching?: Coaching;
  /** Their school is ahead (-1) or behind (+1) the usual pace by a month. */
  shift?: -1 | 0 | 1;
  /** Chapters (chapterKey) they ticked as finished, with the day they did. */
  finished?: Record<string, string>;
  /** Chapters they said they haven't studied yet ("Haven't studied this yet" or unticked), with the day they said it. */
  notYet?: Record<string, string>;
  /** Let the Daily 10 include chapters not reached yet. */
  ahead?: boolean;
}

export interface CoverInput {
  classLevel: '11' | '12' | 'other' | undefined;
  homeState?: string;
  /** Board to use when the student hasn't said; from guessBoard(homeState). */
  boardGuess: Board;
  pacing: Pacing;
  questions: Question[];
  attempts: Attempt[];
  today: string;
}

const RANK: Record<CoverState, number> = { done: 3, now: 2, next: 1, later: 0 };
/** A chapter answered this many times at this share right or better counts as done, whatever the calendar says. */
export const ANSWERS_DONE = { count: 4, share: 0.6 };
/** "Haven't studied this yet" holds for at least this many days, and until two months after the calendar month. */
const NOT_YET_DAYS = 60;

const monthOf = (day: string) => Number(day.slice(5, 7));
const endOfMonthAfter = (day: string, finish: number, extra: number) => {
  // The last day of the month `extra` months after the chapter's finish month, in the school year `day` falls in.
  const y = Number(day.slice(0, 4));
  const startYear = monthOf(day) >= 4 ? y : y - 1;
  const finishYear = finish >= 4 ? startYear : startYear + 1;
  const d = new Date(Date.UTC(finishYear, finish - 1 + extra + 1, 0));
  return d.toISOString().slice(0, 10);
};

function calendarState(finish: number, today: string, shift: number): CoverState {
  const cur = termMonth(monthOf(today));
  const f = termMonth(finish) + shift;
  return f < cur ? 'done' : f === cur ? 'now' : f === cur + 1 ? 'next' : 'later';
}

const who = (cal: CalendarId, board: Board) =>
  cal === 'jee' ? 'JEE coaching batches' : cal === 'neet' ? 'NEET coaching batches' : board === 'state' ? 'Most state board schools' : `Most ${BOARD_LABEL[board]} schools`;
const shiftMonth = (m: number, s: number) => ((m - 1 + s + 12) % 12) + 1;

/** Each chapter's state, confidence and reason for one student on one day. */
export function coverage(chapters: ChapterRef[], input: CoverInput): Map<string, ChapterCover> {
  const { classLevel, pacing, today } = input;
  const board = pacing.board ?? input.boardGuess;
  const coaching = pacing.coaching ?? 'none';
  const calConfidence: Confidence = pacing.board && board === 'cbse' && pacing.coaching ? 'medium' : 'low';
  const schoolShift = (board === 'state' ? 1 : 0) + (pacing.shift ?? 0);
  const cals: { id: CalendarId; shift: number }[] = [{ id: 'school', shift: schoolShift }];
  if (coaching === 'jee' || coaching === 'neet') cals.push({ id: coaching, shift: 0 });

  // Answers per chapter, for "answered it well".
  const qById = new Map(input.questions.map((q) => [q.id, q]));
  const answers = new Map<string, number[]>();
  for (const a of input.attempts) {
    const q = qById.get(a.q);
    if (!q) continue;
    const k = chapterKey(q);
    (answers.get(k) ?? answers.set(k, []).get(k)!).push(a.score);
  }

  const out = new Map<string, ChapterCover>();
  for (const ch of chapters) {
    const k = chapterKey(ch);
    const set = (c: Omit<ChapterCover, keyof ChapterRef>) => out.set(k, { ...ch, ...c });

    // The calendar's view first, since "haven't studied yet" runs out relative to it.
    let cal: { state: CoverState; month?: number; reason: string; confidence: Confidence; source: ChapterCover['source'] };
    const cls = ch.classLevel;
    if (classLevel === 'other') cal = { state: 'done', reason: "You've finished class 12", confidence: 'high', source: 'rule' };
    else if (!cls) cal = { state: 'done', reason: 'Not tied to a class', confidence: 'medium', source: 'rule' };
    else if (cls === '11' && classLevel === '12') cal = { state: 'done', reason: 'A class 11 chapter', confidence: 'high', source: 'rule' };
    else if (cls === '12' && classLevel !== '12') cal = { state: 'later', reason: 'A class 12 chapter', confidence: 'high', source: 'rule' };
    else {
      let best: typeof cal | null = null;
      for (const c of cals) {
        const m = finishMonth(c.id, cls, ch.subject, ch.chapter);
        if (m === undefined) continue;
        const month = shiftMonth(m, c.shift);
        const state = calendarState(m, today, c.shift);
        const name = MONTH_NAME[month - 1];
        const reason = state === 'done' ? `${who(c.id, board)} finish this by ${name}`
          : state === 'now' ? `${who(c.id, board)} teach this in ${name}`
            : `Usually taught by ${name}`;
        // The student has seen it if either school or coaching has; for what's ahead, the sooner one counts.
        if (!best || RANK[state] > RANK[best.state] || (state === best.state && best.month !== undefined && termMonth(month) < termMonth(best.month))) {
          best = { state, month, reason, confidence: calConfidence, source: 'calendar' };
        }
      }
      cal = best ?? { state: 'done', reason: 'Not in our teaching calendars', confidence: 'low', source: 'calendar' };
    }

    const ticked = pacing.finished?.[k];
    if (ticked) { set({ state: 'done', confidence: 'high', reason: 'You ticked this as finished', month: cal.month, source: 'ticked' }); continue; }
    const notYet = pacing.notYet?.[k];
    if (notYet) {
      const until = [addDays(notYet, NOT_YET_DAYS), cal.month ? endOfMonthAfter(notYet, cal.month, 2) : ''].sort().pop()!;
      if (today <= until) { set({ state: 'later', confidence: 'high', reason: "You said you haven't studied this yet", month: cal.month, source: 'not-yet' }); continue; }
    }
    const got = answers.get(k);
    if (cal.state !== 'done' && got && got.length >= ANSWERS_DONE.count && got.reduce((x, y) => x + y, 0) / got.length >= ANSWERS_DONE.share) {
      set({ state: 'done', confidence: 'high', reason: "You've been getting these right", month: cal.month, source: 'answers' });
      continue;
    }
    set({ state: cal.state, confidence: cal.confidence, reason: cal.reason, month: cal.month, source: cal.source });
  }
  return out;
}

/** Chapters as refs, one per subject, class and name, from a question list. */
export function chaptersOf(questions: Question[]): ChapterRef[] {
  const seen = new Map<string, ChapterRef>();
  for (const q of questions) {
    const k = chapterKey(q);
    if (!seen.has(k)) seen.set(k, { subject: q.subject, chapter: q.chapter, ...(q.classLevel ? { classLevel: q.classLevel } : {}) });
  }
  return [...seen.values()];
}

/** One line on where the student is, for the counsellor chat and the admin view, e.g.
 *  "Class 11, CBSE (guessed), JEE coaching. Likely done: Chemistry up to Equilibrium; Physics up to Kinetic Theory." */
export function coverageLine(cover: Map<string, ChapterCover>, input: Pick<CoverInput, 'classLevel' | 'boardGuess' | 'pacing'>, order: Record<string, string[]> = {}): string {
  const { classLevel, pacing } = input;
  const who = classLevel === 'other' ? 'Finished class 12' : classLevel ? `Class ${classLevel}` : 'Class not set';
  const board = pacing.board ? BOARD_LABEL[pacing.board] : `${BOARD_LABEL[input.boardGuess]} (guessed)`;
  const coach = pacing.coaching ? { none: 'no coaching', jee: 'JEE coaching', neet: 'NEET coaching', other: 'other coaching' }[pacing.coaching] : 'coaching not asked';
  if (classLevel === 'other' || classLevel === undefined) return `${who}, ${board}, ${coach}.`;
  const subjects = [...new Set([...cover.values()].filter((c) => c.classLevel === classLevel).map((c) => c.subject))];
  const parts = subjects.map((s) => {
    const list = [...cover.values()].filter((c) => c.subject === s && c.classLevel === classLevel);
    const pos = (c: ChapterCover) => { const i = order[s]?.indexOf(c.chapter) ?? -1; return i < 0 ? 999 : i; };
    const done = list.filter((c) => c.state === 'done').sort((a, b) => termMonth(a.month ?? 4) - termMonth(b.month ?? 4) || pos(a) - pos(b));
    if (!done.length) return `${s}: none yet`;
    if (done.length === list.length) return `${s}: all ${list.length}`;
    return `${s}: ${done.length} of ${list.length}, up to ${done[done.length - 1].chapter}`;
  });
  return `${who}, ${board}, ${coach}. Likely done: ${parts.join('; ')}.`;
}
