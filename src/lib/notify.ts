import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { cutoffsByCollege, data, examByName, ROUTE_EXAM } from './data';
import { todayISO } from './format';
import { logReminders } from './inbox';
import { pastForm } from './progress';
import { shortName } from './names';
import { schemeName } from './scholarships';
import { schemeDates } from './schemeDates';
import { joinYear } from './season';
import { PREP_REMINDER_ID } from './prep/ids';
import { eventSource, examSource, hostOf, isUrl, openExternal } from './sources';
import type { AppState, Profile } from './types';

/** source is the page the date comes from, shown as a link beside the date and opened from its reminder. */
export interface TimelineItem { key: string; date: string; title: string; kind: string; conf: string; exam?: string; /** A followed scholarship's id. */ scholarship?: number; why?: string; source?: string }

/** Exams a college admits through, from its counselling routes. */
export function examsForCollege(collegeId: number): string[] {
  const set = new Set<string>();
  for (const c of cutoffsByCollege.get(collegeId) ?? []) {
    const e = ROUTE_EXAM.get(c.r);
    if (e) set.add(e);
  }
  return [...set];
}

export function examTimeline(exam: string): TimelineItem[] {
  const out: TimelineItem[] = [];
  const e = examByName.get(exam);
  const src = examSource(e, exam);
  if (e) {
    // Each date's own conf when the server gives it; the exam's weakest conf otherwise (tester, 21 Dec: an announced
    // exam date read "expected" because the application dates weren't out).
    const dc = e.dateConfs;
    e.apply.forEach(([open, close], i) => {
      const part = e.apply.length > 1 ? ` (window ${i + 1})` : '';
      out.push({ key: `${exam}:ao${i}`, date: open, title: `${exam} applications open${part}`, kind: 'apply_open', conf: dc?.apply?.[i]?.[0] || e.conf, exam, source: src });
      out.push({ key: `${exam}:ac${i}`, date: close, title: `${exam} applications close${part}`, kind: 'apply_close', conf: dc?.apply?.[i]?.[1] || e.conf, exam, source: src });
    });
    if (e.examDate) out.push({ key: `${exam}:ex`, date: e.examDate, title: `${exam} exam day`, kind: 'exam', conf: dc?.exam || e.conf, exam, source: src });
    if (e.resultDate) out.push({ key: `${exam}:rs`, date: e.resultDate, title: `${exam} result`, kind: 'result', conf: dc?.result || e.conf, exam, source: src });
  }
  for (const ev of data.events) {
    if (ev.exams.includes(exam)) out.push({ key: `ev${ev.id}`, date: ev.date, title: ev.label, kind: ev.kind, conf: ev.conf, exam, source: eventSource(ev, examByName) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** A scholarship's form dates for the year the student joins college in. Tentative: moved on from the last round, or only in the news. */
export function schemeTimeline(id: number, p: Pick<Profile, 'classLevel' | 'joinYear'> | null, now = new Date()): TimelineItem[] {
  const s = data.scholarships.find((x) => x.id === id);
  if (!s) return [];
  const d = schemeDates(s, joinYear(p, now), now), name = schemeName(s);
  const url = s.cover?.url ?? s.url, source = isUrl(url) ? url : undefined;
  const item = (key: string, kind: string, words: string, x?: { date: string; tentative: boolean }): TimelineItem[] => (x
    ? [{ key: `sch${id}:${key}`, date: x.date, title: `${words}: ${name}`, kind, conf: x.tentative ? 'tentative' : 'exact', scholarship: id, source }] : []);
  return [...item('ao', 'apply_open', 'Forms open', d.opens), ...item('ac', 'apply_close', 'Last date to apply', d.last)];
}

/** Upcoming dates for everything the student follows, without duplicates. */
export function followedTimeline(s: AppState, from = todayISO()): TimelineItem[] {
  const seen = new Map<string, TimelineItem>();
  // Once the student says they registered for an exam (or wrote it), its form dates are no longer theirs to act on.
  const formDone = (exam: string) => pastForm(s.profile?.scores[exam]);
  const add = (exam: string, why?: string) => {
    for (const it of examTimeline(exam)) {
      if (it.date < from) continue;
      if ((it.kind === 'apply_open' || it.kind === 'apply_close') && formDone(exam)) continue;
      if (!seen.has(it.key)) seen.set(it.key, { ...it, why });
    }
  };
  s.follows.exams.forEach((e) => add(e));
  s.follows.colleges.forEach((id) => {
    const college = data.colleges.find((c) => c.id === id);
    const name = college ? shortName(college) : undefined;
    examsForCollege(id).forEach((e) => add(e, name ? `For ${name}` : undefined));
  });
  for (const id of s.follows.scholarships ?? []) for (const it of schemeTimeline(id, s.profile)) if (it.date >= from) seen.set(it.key, it);
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 2_000_000_000;
};

export const isNative = () => Capacitor.isNativePlatform();

/** A reminder's text: who it is for, then the site the date comes from (a tap opens that page). */
export function reminderBody(it: Pick<TimelineItem, 'why' | 'source'>): string {
  const host = it.source ? hostOf(it.source) : '';
  if (!host) return it.why ?? 'Tap to see the details in College Counsellor.';
  return `${it.why ? `${it.why}. ` : ''}Source: ${host}. Tap to open it.`;
}

/** The page a tapped reminder should open, if it carries one. */
export function urlOfTapped(extra: unknown): string | null {
  const u = (extra as { url?: unknown } | null | undefined)?.url;
  return isUrl(u) ? u : null;
}

/** Opens a reminder's source page when the student taps it. Returns a function that stops listening. */
export function listenForReminderTaps(): () => void {
  if (!isNative()) return () => {};
  const sub = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const url = urlOfTapped(a.notification?.extra);
    if (url) openExternal(url);
  });
  return () => { void sub.then((h) => h.remove()); };
}

/** Plans phone reminders at 9 AM the day before and the day of each followed date. */
export function plannedReminders(items: TimelineItem[], now = new Date()) {
  const out: { id: number; title: string; body: string; at: Date; url?: string; exam?: string; scholarship?: number }[] = [];
  for (const it of items) {
    // A scholarship's form is called open only on an official date; a tentative last date is still worth a reminder, marked so.
    const loose = it.scholarship != null && it.conf !== 'exact';
    if (loose && it.kind === 'apply_open') continue;
    for (const [offset, prefix] of [[-1, 'Tomorrow'], [0, 'Today']] as const) {
      const at = new Date(`${it.date}T09:00:00`);
      at.setDate(at.getDate() + offset);
      if (at <= now) continue;
      out.push({ id: hash(`${it.key}:${offset}`), title: `${prefix}${loose ? ' (Tentative)' : ''}: ${it.title}`, body: `${loose ? "The official date isn't confirmed. Check the page before you count on it. " : ''}${reminderBody(it)}`, at, url: it.source, exam: it.exam, ...(it.scholarship != null ? { scholarship: it.scholarship } : {}) });
    }
  }
  return out.slice(0, 60);
}

export async function syncReminders(s: AppState): Promise<{ scheduled: number; native: boolean }> {
  if (!isNative()) return { scheduled: 0, native: false };
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== 'granted') return { scheduled: 0, native: true };
  }
  // The daily practice reminder (test prep) is kept; only the exam-date reminders are cleared and planned again.
  const pending = (await LocalNotifications.getPending()).notifications.filter((n) => n.id !== PREP_REMINDER_ID);
  if (pending.length) await LocalNotifications.cancel({ notifications: pending.map((n) => ({ id: n.id })) });
  const list = plannedReminders(followedTimeline(s));
  if (list.length) {
    await LocalNotifications.schedule({
      notifications: list.map((r) => ({ id: r.id, title: r.title, body: r.body, schedule: { at: r.at, allowWhileIdle: true }, extra: r.url ? { url: r.url } : undefined })),
    });
  }
  // kept so that each reminder, once it has shown, also sits in the Alerts inbox (lib/inbox.ts)
  logReminders(list);
  return { scheduled: list.length, native: true };
}

export async function showNow(title: string, body: string) {
  if (!isNative()) return;
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return;
  await LocalNotifications.schedule({ notifications: [{ id: hash(title + Date.now()), title, body, schedule: { at: new Date(Date.now() + 1000) } }] });
}
