// The short start (26 Dec 2026, "Simplifying onboarding experience"): three screens of taps, then one optional ask for
// the mobile number. Only what changes a first college list is asked up front. Everything else is asked later, one
// question at a time, on the screen where the answer changes something (components/SharpenCard.tsx).
import { HOME_EXAM } from './chat';
import { todayISO } from './format';
import { examTimeline } from './notify';
import { examInput, resultOut } from './scores';
import { setState } from './store';
import { examsOf, streamInfo, streamOf, type Stream } from './streams';
import type { AppState, Profile } from './types';

export type StartStep = 'you' | 'place' | 'exams' | 'scores' | 'finish';
/** What the student has tapped themselves. Class and category hold a default in the profile, and going on with an
 *  untouched default would give a wrong list without anyone noticing, so both need one tap. */
export interface Asked { class?: boolean; category?: boolean }
/** Where the student is in the start, kept on the phone so a closed app carries on. No `v`: saved by an older build. */
export interface StartState { step: number; draft: Profile; v?: 2; asked?: Asked }

/** Picked exams whose result is out, at most three: the only scores asked for before the first list. Class 11 has none. */
export function scoresDue(p: Profile, today = todayISO()): string[] {
  if (p.classLevel === '11') return [];
  return Object.keys(p.scores).filter((e) => examInput(e) && resultOut(e, p.scores[e], today)).slice(0, 3);
}

export const startSteps = (p: Profile, today = todayISO()): StartStep[] =>
  ['you', 'place', 'exams', ...(scoresDue(p, today).length ? (['scores'] as const) : []), 'finish'];

/** What is still to tap on a step, as the words on the button, or null when the student can go on. */
export function missing(step: StartStep, p: Profile, asked: Asked): string | null {
  if (step === 'you') return !asked.class ? 'Pick your class' : !p.stream ? 'Pick what you want to study' : null;
  if (step === 'place') return !p.homeState ? 'Pick your state' : !asked.category ? 'Pick your category' : null;
  if (step === 'exams') return Object.keys(p.scores).length ? null : 'Pick at least one exam';
  return null;
}

/** Where to carry on. A start saved by an older build (one question a screen) keeps its answers and opens on the first
 *  screen that still needs one. */
export function resumeStart(s: StartState | undefined): { step: number; draft: Profile; asked: Asked } | null {
  if (!s) return null;
  if (s.v === 2) return { step: Math.min(s.step, startSteps(s.draft).length - 1), draft: s.draft, asked: s.asked ?? {} };
  const asked: Asked = { class: s.step > 1, category: s.step > 4 };
  const at = startSteps(s.draft).findIndex((x) => missing(x, s.draft, asked));
  return { step: at < 0 ? startSteps(s.draft).length - 1 : at, draft: s.draft, asked };
}

/** A state's own exams outside engineering (engineering's are HOME_EXAM, shared with the counsellor's advice). */
const STATE_EXAMS: Partial<Record<Stream, Record<string, string[]>>> = {
  Law: { Maharashtra: ['MH CET Law'], 'Andhra Pradesh': ['AP LAWCET'], Telangana: ['TS LAWCET'], Kerala: ['KLEE'], Karnataka: ['KSLU Law Admission Test'] },
  Design: { Maharashtra: ['MAH B.Design CET'] },
  Commerce: { Maharashtra: ['MAH BBA CET'], Delhi: ['GGSIPU CET'], 'West Bengal': ['MAKAUT CET'], Bihar: ['Patna University UG Entrance'] },
  Sciences: { Bihar: ['Patna University UG Entrance'] },
};
export function stateExams(p: Pick<Profile, 'homeState' | 'stream'>): string[] {
  const stream = p.stream ?? 'Engineering';
  const list = stream === 'Engineering' ? HOME_EXAM[p.homeState] : STATE_EXAMS[stream]?.[p.homeState];
  return (list ?? []).filter((e) => examsOf(stream).includes(e));
}

/** The exams shown first: the main ones, the home state's own, the stream's other best-known ones, and any already
 *  picked. The rest sit behind "Show all", so nothing is taken away. */
export function firstExams(p: Profile): string[] {
  const info = streamInfo(streamOf(p));
  const known = info.groups[0][1].some((e) => !info.main.includes(e)) ? info.groups[0][1] : info.groups[1]?.[1] ?? [];
  return [...new Set([...info.main, ...stateExams(p), ...known, ...Object.keys(p.scores)])];
}

const BIG_DATES = new Set(['apply_open', 'apply_close', 'admit_card', 'exam', 'result']);
/** The next date worth showing a new student: a form, admit card, exam or result of an exam they picked. Notices such as
 *  a last day to withdraw stay under Exams, since a new student may not have applied at all. */
export function nextDate(p: Profile, today = todayISO()) {
  return Object.keys(p.scores).flatMap((e) => examTimeline(e)).filter((i) => i.date >= today && BIG_DATES.has(i.kind)).sort((a, b) => a.date.localeCompare(b.date))[0];
}

// ---- asked later ---------------------------------------------------------------------------------------------

export type LaterAsk = 'branch' | 'budget' | 'goals' | 'phone';
const tenDigits = (x: string | undefined) => String(x ?? '').replace(/\D/g, '').length >= 10;

/** The next question worth asking on a screen, or null. Colleges asks what sorts the list; Home asks for the number.
 *  One at a time, and "Not now" rests that screen's questions for a week. */
export function laterAsk(s: Pick<AppState, 'profile' | 'checksSnoozed'>, place: 'colleges' | 'home', today = todayISO()): LaterAsk | null {
  const p = s.profile;
  if (!p || (s.checksSnoozed?.[`ask:${place}`] ?? '') > today) return null;
  if (place === 'home') return tenDigits(p.phone) ? null : 'phone';
  if (!p.branches.length && !p.streamUnsure) return 'branch';
  if (p.budgetLakh == null) return 'budget';
  return p.goals?.length ? null : 'goals';
}

export function restAsk(place: 'colleges' | 'home', days: number, today = todayISO()) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  setState((x) => ({ ...x, checksSnoozed: { ...(x.checksSnoozed ?? {}), [`ask:${place}`]: d.toISOString().slice(0, 10) } }));
}

// ---- the name is optional ------------------------------------------------------------------------------------

export const firstName = (p: Pick<Profile, 'name'> | null | undefined) => (p?.name ?? '').trim().split(/\s+/)[0];
/** "Hi Asha", or "Hi there" when no name was given. */
export const hello = (p: Pick<Profile, 'name'> | null | undefined) => `Hi ${firstName(p) || 'there'}`;
