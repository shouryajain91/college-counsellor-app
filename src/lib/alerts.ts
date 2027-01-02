// Alerts on WhatsApp (Dec 2026). The college-finder server already sends reminders before application deadlines,
// exam days, results and counselling rounds (api/alerts.mjs, a daily job), by WhatsApp to students who opted in.
// The app gives it the student's mobile number, WhatsApp choice and follows through the same routes the website
// uses: /api/student (register) and /api/follow (set follows, WhatsApp on or off).
// Those routes send no CORS headers, so on the phone the call goes through Capacitor's native HTTP, which isn't
// bound by CORS. Phone reminders (lib/notify.ts) are scheduled on the phone itself and need no server.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { data } from './data';
import { examsForCollege } from './notify';
import { schemeName } from './scholarships';
import { joinYear } from './season';
import { nameOnServer } from './sections';
import type { AppState } from './types';
import { applicationOf, stageOf } from './progress';

export const SERVER = 'https://college-finder-eosin.vercel.app';

type Post = (path: string, body: unknown) => Promise<{ status: number; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any

const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
const realPost: Post = async (path, body) => {
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.post({ url: SERVER + path, headers: { 'content-type': 'application/json' }, data: body, connectTimeout: 20000, readTimeout: 20000 });
      return { status: r.status, json: typeof r.data === 'string' ? safeJson(r.data) : r.data };
    }
    const r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, json: safeJson(await r.text()) };
  } catch {
    return { status: 0, json: null };
  }
};
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };
let post: Post | null = underTest ? null : realPost;
/** Tests pass their own; null turns server sync off. */
export function setAlertsPost(p: Post | null) { post = p; }

/** A 10-digit Indian mobile number from what the student typed, or null. */
export function tenDigits(p: string | undefined): string | null {
  const d = String(p ?? '').replace(/\D/g, '').replace(/^(91|0)(?=[6-9]\d{9}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** What the server is told the student follows: exams by name, colleges by name with the exams they admit through. */
export function followPayload(s: AppState) {
  // stage: where the student said they are with the exam; applied: their application's status at the college. The
  // server stops form reminders once an exam is registered or a college applied to (lib/progress.ts).
  const exams = s.follows.exams.map((key) => {
    const stage = stageOf(s.profile?.scores[key]);
    return stage ? { type: 'exam', key, meta: { stage } } : { type: 'exam', key };
  });
  const colleges = s.follows.colleges.flatMap((id) => {
    const c = data.colleges.find((x) => x.id === id);
    const app = applicationOf(s.profile, id);
    return c ? [{ type: 'college', key: nameOnServer(c), meta: { exams: examsForCollege(id).slice(0, 10), ...(app ? { applied: app.status } : {}) } }] : [];
  });
  // A scholarship goes by its id, with the year the student joins college in, whose dates they are told of.
  const season = joinYear(s.profile);
  const schemes = (s.follows.scholarships ?? []).flatMap((id) => {
    const x = data.scholarships.find((y) => y.id === id);
    return x ? [{ type: 'scholarship', key: String(id), meta: { name: schemeName(x), season } }] : [];
  });
  return [...exams, ...colleges, ...schemes].slice(0, 100);
}

/** A short fingerprint of what the server needs to know, to skip sending it again when nothing changed. */
export function alertsKey(s: AppState): string {
  const p = s.profile;
  return JSON.stringify([tenDigits(p?.phone), !!p?.whatsapp, followPayload(s)]);
}

export type SyncResult = { ok: true; account: { id: string; token: string; phone: string } } | { ok: false; why: 'nophone' | 'offline' | 'server' };

/** Sends the phone number, WhatsApp choice and follows to the server. Registers the student there the first time. Never throws. */
export async function syncAlerts(s: AppState): Promise<SyncResult> {
  const p = s.profile;
  const phone = tenDigits(p?.phone);
  if (!p || !phone) return { ok: false, why: 'nophone' };
  if (!post) return { ok: false, why: 'offline' };
  // A new number gets a new record; the AI chat's record is reused when it has the same number.
  const ai = typeof s.ai === 'object' && tenDigits(s.ai.phone) === phone ? { id: s.ai.id, token: s.ai.token, phone } : null;
  let acct = s.account && s.account.phone === phone ? s.account : ai;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!acct) {
      const r = await post('/api/student', { action: 'register', name: p.name.trim() || 'Student', phone });
      if (r.status === 0) return { ok: false, why: 'offline' };
      if (r.status !== 200 || !r.json?.id || !r.json?.token) return { ok: false, why: 'server' };
      acct = { id: String(r.json.id), token: String(r.json.token), phone };
    }
    const f = await post('/api/follow', { action: 'set', id: acct.id, token: acct.token, follows: followPayload(s) });
    if (f.status === 0) return { ok: false, why: 'offline' };
    if (f.status === 403 && attempt === 0) { acct = null; continue; } // the server no longer knows this record: register again
    if (f.status !== 200) return { ok: false, why: 'server' };
    const w = await post('/api/follow', { action: 'whatsapp', id: acct.id, token: acct.token, on: !!p.whatsapp });
    if (w.status === 0) return { ok: false, why: 'offline' };
    if (w.status !== 200) return { ok: false, why: 'server' };
    return { ok: true, account: acct };
  }
  return { ok: false, why: 'server' };
}
