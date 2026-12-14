// Sends a student's "Report a problem" notes to the college-finder server (POST /api/data, action prep_report), so the
// admin can see which questions students say are wrong. A note stays on the phone, marked unsent, until the server has
// it, and is tried again the next time Prep opens. No sign-in or password: the server only stores the note.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { DATA_URL } from '../review';
import { APP_BUILD } from '../updates';
import { getPrep, markReportsSent } from './store';
import type { Report } from './types';

type Send = (body: Record<string, unknown>) => Promise<number>;
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
const realSend: Send = async (body) => {
  const headers = { 'content-type': 'application/json' };
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.request({ url: DATA_URL, method: 'POST', headers, data: body, connectTimeout: 15000, readTimeout: 20000 });
      return r.status;
    }
    const r = await fetch(DATA_URL, { method: 'POST', headers, body: JSON.stringify(body) });
    return r.status;
  } catch {
    return 0;
  }
};
let send: Send | null = underTest ? null : realSend;
/** Tests pass their own; null means the server can't be reached. */
export function setReportSend(s: Send | null) { send = s; }

export const reportBody = (r: Report) => ({
  action: 'prep_report', question_id: r.q, note: r.note, subject: r.subject, chapter: r.chapter, app_build: APP_BUILD || undefined,
});

let flushing: Promise<number> | null = null;

/** Sends the notes the server doesn't have yet. Returns how many went. Safe to call often. */
export function flushReports(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    const todo = getPrep().reports.filter((r) => !r.sent && /^[A-Za-z0-9._-]+$/.test(r.q) && r.note.trim());
    if (!send || !todo.length) return 0;
    const done: Report[] = [];
    for (const r of todo.slice(-20)) {
      const status = await send(reportBody(r));
      if (status === 200 || status === 400) done.push(r); // 400: the server won't take it; don't retry forever
      else break; // offline or limited: try again later
    }
    if (done.length) markReportsSent(done);
    return done.length;
  })().finally(() => { flushing = null; });
  return flushing;
}
