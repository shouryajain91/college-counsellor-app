// Where the student is with each exam and each college application, in their own words (21 Dec 2026, task: "let user
// say which exams they have given and which colleges they have applied, and use it in our flows").
// - Exams: profile.scores[exam].stage is planning, registered or appeared until the result; the result is status
//   'taken' with a number, as before. "Not taking it" takes the exam off and remembers it (profile.notTaking).
// - Colleges: profile.applications, one per college, with a status from planning to joined, the way in and course.
// - Home asks short yes/no questions when a date makes one useful (progressChecks): a form is open or just closed
//   for an exam they haven't said they registered for, an exam day passed, a shortlisted college's form is open, or an
//   application has had no news for three weeks. Each answer is saved where the question is; nothing opens another screen.
// The server gets the stage of each followed exam and the status of each followed college with the follows
// (alerts.ts followPayload), so form reminders stop once a student says they registered or applied, and the chat
// reads both from the synced profile (college-finder lib/app-profile.mjs seedProfile).
import { collegeById, examByName } from './data';
import { followOff, followOn } from './follow';
import { dateSure, todayISO } from './format';
import { applyDate } from './cycleDates';
import type { ApplyWindow } from './live';
import { shortName } from './names';
import { nameOnServer } from './sections';
import { confirmDue, hasNumber } from './scores';
import { getState, setState } from './store';
import type { Application, AppState, AppStatus, ExamScore, ExamStage, Profile } from './types';

// ---- exams ---------------------------------------------------------------------------------------------------

export type Stage = ExamStage | 'result';

export const STAGES: { value: Stage; label: string; short: string }[] = [
  { value: 'planning', label: 'Planning to apply', short: 'Planning' },
  { value: 'registered', label: 'Registered (form filled)', short: 'Registered' },
  { value: 'appeared', label: 'Written, result awaited', short: 'Written' },
  { value: 'result', label: 'Result out', short: 'Result out' },
];
export const stageLabel = (s: Stage | null) => (s ? STAGES.find((x) => x.value === s)!.label : 'Not said yet');
export const stageShort = (s: Stage | null) => (s ? STAGES.find((x) => x.value === s)!.short : 'Tell us');

/** Where the student said they are with an exam. A result with a number counts as result out; null when they haven't said. */
export function stageOf(s: ExamScore | undefined): Stage | null {
  if (!s) return null;
  if (s.status === 'taken' && hasNumber(s)) return 'result';
  if (s.stage) return s.stage;
  if (s.status === 'taken' && s.stageAt) return 'result';
  return null;
}

/** Exams the student has registered for, written or has a result in: the ones that no longer need form reminders. */
export function pastForm(s: ExamScore | undefined): boolean {
  const st = stageOf(s);
  return st === 'registered' || st === 'appeared' || st === 'result';
}

/** Saves where the student is with an exam ('not' = not taking it). Adding an exam this way turns its alerts on. */
/** quiet: leaves its alerts as they are, for a place that asks about them next (components/Guide.tsx). */
export function setExamStage(exam: string, stage: Stage | 'not', today = todayISO(), quiet = false): 'on' | 'already' | 'limit' | 'off' {
  const p = getState().profile;
  if (!p) return 'off';
  const had = exam in p.scores;
  if (stage === 'not') {
    setState((x) => {
      const scores = { ...x.profile!.scores };
      delete scores[exam];
      const notTaking = [...new Set([...(x.profile!.notTaking ?? []), exam])];
      return { ...x, profile: { ...x.profile!, scores, notTaking } };
    });
    followOff('exams', exam);
    return 'off';
  }
  setState((x) => {
    const cur = x.profile!.scores[exam] ?? {};
    const next: ExamScore = stage === 'result'
      ? { ...cur, status: 'taken', stage: cur.stage ?? 'appeared', stageAt: today }
      : { ...cur, status: 'upcoming', stage, stageAt: today };
    return { ...x, profile: { ...x.profile!, scores: { ...x.profile!.scores, [exam]: next }, notTaking: (x.profile!.notTaking ?? []).filter((e) => e !== exam) } };
  });
  return had || quiet ? 'already' : followOn('exams', exam);
}

// ---- colleges ------------------------------------------------------------------------------------------------

export const APP_STATUS: { value: AppStatus; label: string; short: string; tone: 'gray' | 'blue' | 'purple' | 'green' | 'amber' | 'red' }[] = [
  { value: 'planning', label: 'Planning to apply', short: 'Planning to apply', tone: 'gray' },
  { value: 'applied', label: 'Applied', short: 'Applied', tone: 'blue' },
  { value: 'called', label: 'Called for test or interview', short: 'Called', tone: 'purple' },
  { value: 'offer', label: 'Got an offer or a seat', short: 'Offer', tone: 'green' },
  { value: 'waitlist', label: 'Waitlisted', short: 'Waitlisted', tone: 'amber' },
  { value: 'rejected', label: 'Not selected', short: 'Not selected', tone: 'red' },
  { value: 'joined', label: 'Joined (admission fee paid)', short: 'Joined', tone: 'green' },
];
export const appStatusInfo = (s: AppStatus) => APP_STATUS.find((x) => x.value === s)!;
/** Statuses that mean a form has gone in. */
export const SENT: AppStatus[] = ['applied', 'called', 'offer', 'waitlist', 'rejected', 'joined'];

export const applicationOf = (p: Profile | null | undefined, cid: number): Application | undefined => p?.applications?.find((a) => a.c === cid);
const nameFor = (cid: number) => { const c = collegeById.get(cid); return c ? nameOnServer(c) : undefined; };
export const hasApplied = (p: Profile | null | undefined, cid: number) => { const a = applicationOf(p, cid); return !!a && SENT.includes(a.status); };

/**
 * Saves the student's application to a college. A new one also shortlists the college (which turns its alerts on), so
 * its test, result and counselling dates reach them. Returns what happened to the shortlist and alerts.
 */
export function saveApplication(cid: number, patch: Partial<Omit<Application, 'c' | 'at'>> & { status: AppStatus }, now = new Date()): { shortlisted: boolean; alerts: 'on' | 'already' | 'limit' } {
  const s = getState();
  if (!s.profile) return { shortlisted: false, alerts: 'already' };
  const prev = applicationOf(s.profile, cid);
  const next: Application = { ...prev, ...patch, c: cid, n: nameFor(cid) ?? prev?.n, at: now.toISOString() };
  if (!prev?.appliedOn && SENT.includes(next.status) && !next.appliedOn) next.appliedOn = now.toISOString().slice(0, 10);
  if (next.status === 'planning') delete next.appliedOn;
  setState((x) => ({ ...x, profile: { ...x.profile!, applications: [next, ...(x.profile!.applications ?? []).filter((a) => a.c !== cid)] } }));
  const listedBefore = s.shortlist.includes(cid);
  if (!listedBefore) setState((x) => ({ ...x, shortlist: [...x.shortlist, cid] }));
  return { shortlisted: !listedBefore, alerts: followOn('colleges', cid) };
}

export function removeApplication(cid: number) {
  setState((x) => (x.profile ? { ...x, profile: { ...x.profile, applications: (x.profile.applications ?? []).filter((a) => a.c !== cid) } } : x));
}

/** The toast after saving an application: what was saved and what came with it. */
export function applicationToast(cid: number, status: AppStatus, r: { shortlisted: boolean; alerts: 'on' | 'already' | 'limit' }): string {
  const c = collegeById.get(cid);
  const name = c ? shortName(c) : 'this college';
  const what = status === 'planning' ? `Noted: you plan to apply to ${name}.` : `Saved: ${appStatusInfo(status).short.toLowerCase()} at ${name}.`;
  const extra = r.shortlisted && r.alerts === 'on' ? ' It is on your shortlist now, with its alerts on.'
    : r.shortlisted ? ' It is on your shortlist now.'
      : r.alerts === 'on' ? ' Its alerts are on now.' : r.alerts === 'limit' ? ' Your free alerts are used up, so its alerts are off.' : '';
  return what + extra;
}

/** Newest change first; joined and offers ahead of the rest. */
export function applicationsList(p: Profile): Application[] {
  const rank: Record<AppStatus, number> = { joined: 0, offer: 1, called: 2, waitlist: 3, applied: 4, planning: 5, rejected: 6 };
  return [...(p.applications ?? [])].filter((a) => collegeById.has(a.c)).sort((a, b) => rank[a.status] - rank[b.status] || b.at.localeCompare(a.at));
}

// ---- questions on Home ---------------------------------------------------------------------------------------

export type CheckAnswer =
  | { kind: 'stage'; exam: string; stage: Stage | 'not' }
  | { kind: 'app'; cid: number; status: AppStatus }
  | { kind: 'open'; cid: number }
  | { kind: 'snooze'; days: number }
  | { kind: 'never' };
export interface Check { id: string; title: string; sub: string; answers: { label: string; a: CheckAnswer; primary?: boolean }[]; order: number; exam?: string; cid?: number }

const DAY = 86_400_000;
const isoPlus = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const dm = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * The questions worth asking now, most urgent first. windows: each shortlisted college's own application dates
 * (lib/live.ts loadApplyWindows), when loaded. A question the student put off stays away until its day.
 */
export function progressChecks(s: AppState, windows: Map<number, ApplyWindow[]> = new Map(), today = todayISO()): Check[] {
  const p = s.profile;
  if (!p) return [];
  const out: Check[] = [];
  const snoozed = (id: string) => !!s.checksSnoozed?.[id] && s.checksSnoozed[id] > today;

  for (const [exam, sc] of Object.entries(p.scores)) {
    const st = stageOf(sc);
    const e = examByName.get(exam);
    if (!e || st === 'result') continue;
    // A form open now (or one that closed in the last week) for an exam they haven't said they registered for.
    if (st === null || st === 'planning') {
      for (const [open, close] of e.apply) {
        if (!close) continue;
        const left = daysBetween(today, close);
        if (open <= today && left >= 0) {
          out.push({ id: `reg:${exam}:${close}`, exam, order: left, title: `Have you filled the ${exam} form?`,
            sub: `Forms are open till ${dm(close)}${left <= 3 ? `, ${left === 0 ? 'closing today' : `${left} day${left === 1 ? '' : 's'} left`}` : ''}.${e.conf !== 'exact' ? ` Date ${dateSure(e.conf)}, check the official site.` : ''}`,
            answers: [{ label: 'Yes, registered', a: { kind: 'stage', exam, stage: 'registered' }, primary: true }, { label: 'Not yet', a: { kind: 'stage', exam, stage: 'planning' } }, { label: 'Not taking it', a: { kind: 'stage', exam, stage: 'not' } }] });
          break;
        }
        if (left < 0 && left >= -7) {
          out.push({ id: `regd:${exam}:${close}`, exam, order: 20, title: `Did you register for ${exam}?`, sub: `Its forms closed on ${dm(close)}.`,
            answers: [{ label: 'Yes, registered', a: { kind: 'stage', exam, stage: 'registered' }, primary: true }, { label: "No, I'm not taking it", a: { kind: 'stage', exam, stage: 'not' } }] });
          break;
        }
      }
    }
    // The exam day has passed (last 45 days) and they haven't said they wrote it.
    if (e.examDate && st !== 'appeared' && (!hasNumber(sc) || confirmDue(exam, sc, today))) {
      const ago = daysBetween(e.examDate, today);
      if (ago > 0 && ago <= 45 && (!e.resultDate || e.resultDate > today)) {
        out.push({ id: `sat:${exam}:${e.examDate}`, exam, order: 10, title: `Did you write ${exam}?`,
          sub: `It was on ${dm(e.examDate)}.${e.resultDate ? ` Result expected around ${dm(e.resultDate)}.` : ''}`,
          answers: [{ label: 'Yes, I wrote it', a: { kind: 'stage', exam, stage: 'appeared' }, primary: true }, { label: "No, I didn't", a: { kind: 'stage', exam, stage: 'not' } }] });
      }
    }
  }

  // A shortlisted college whose own form is open, with no application yet.
  for (const cid of s.shortlist) {
    const app = applicationOf(p, cid);
    if (app && app.status !== 'planning') continue;
    const c = collegeById.get(cid);
    if (!c) continue;
    for (const w of windows.get(cid) ?? []) {
      const cd = applyDate(w.from, w.to, w.cycle, new Date(`${today}T12:00:00`));
      if (!cd || cd.status !== 'now') continue;
      const close = cd.end.toISOString().slice(0, 10);
      const left = Math.max(0, daysBetween(today, close));
      out.push({ id: `app:${cid}:${close}`, cid, order: left + 1, title: `Have you applied to ${shortName(c)}?`,
        sub: `Its form is open till ${dm(close)}${w.round ? ` (${w.round})` : ''}.`,
        answers: [{ label: 'Yes, applied', a: { kind: 'app', cid, status: 'applied' }, primary: true }, { label: 'Planning to', a: { kind: 'app', cid, status: 'planning' } }, { label: 'Not applying', a: { kind: 'never' } }] });
      break;
    }
  }

  // An application with no news for three weeks.
  for (const a of p.applications ?? []) {
    if (a.status !== 'applied' && a.status !== 'called' && a.status !== 'waitlist') continue;
    const c = collegeById.get(a.c);
    if (!c || daysBetween(a.at.slice(0, 10), today) < 21) continue;
    out.push({ id: `news:${a.c}:${a.at.slice(0, 10)}`, cid: a.c, order: 30, title: `Any news from ${shortName(c)}?`,
      sub: `Your status there: ${appStatusInfo(a.status).short.toLowerCase()} since ${dm(a.at.slice(0, 10))}.`,
      answers: [{ label: 'Update it', a: { kind: 'open', cid: a.c }, primary: true }, { label: 'No news yet', a: { kind: 'snooze', days: 14 } }] });
  }

  return out.filter((x) => !snoozed(x.id)).sort((a, b) => a.order - b.order);
}

/** Puts a question off: 'never' for good (a year), else for the days given (7 for Not now). */
export function snoozeCheck(id: string, days: number, today = todayISO()) {
  setState((x) => ({ ...x, checksSnoozed: { ...(x.checksSnoozed ?? {}), [id]: isoPlus(today, days) } }));
}
