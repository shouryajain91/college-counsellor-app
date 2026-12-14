// Exam and college updates waiting for the admin's OK (Dec 2026). The college-finder server finds new exam dates and
// college facts and stores each as a proposal (data_proposals); nothing changes until the admin approves it. The
// website does this on /data-admin.html; this is the same list inside the app's admin screen, through the same
// server route (/api/data, actions proposals_list and proposal_decide) and the same server admin password, which is
// kept only on this phone. On the phone the call goes through Capacitor's native HTTP, which isn't bound by CORS.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { SERVER } from './alerts';

export const DATA_URL = `${SERVER}/api/data`;
const KEY = 'college-counsellor:admin-pw:v1';

export interface Proposal {
  id: number; created_at: string; origin: string; exam: string; target_table: string; target_key: string | null;
  field: string; before_value: unknown; new_value: unknown; event: { label?: string; tuition_per_year?: number } | null;
  quote: string | null; source_url: string | null; official: boolean; status: string; note?: string | null;
}
export type Decided = { ok: true; applied: boolean; alerted: number | null } | { ok: false; error: string };

export const APPROVE_URL = `${SERVER}/api/approve`;
type Post = (body: unknown, pw: string, url?: string, method?: 'GET' | 'POST') => Promise<{ status: number; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
const realPost: Post = async (body, pw, url = DATA_URL, method = 'POST') => {
  const headers = { 'content-type': 'application/json', 'x-admin': pw };
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.request({ url, method, headers, data: method === 'POST' ? body : undefined, connectTimeout: 20000, readTimeout: 60000 });
      return { status: r.status, json: typeof r.data === 'string' ? safeJson(r.data) : r.data };
    }
    const r = await fetch(url, { method, headers, body: method === 'POST' ? JSON.stringify(body) : undefined });
    return { status: r.status, json: safeJson(await r.text()) };
  } catch {
    return { status: 0, json: null };
  }
};
let post: Post | null = underTest ? null : realPost;
/** Tests pass their own; null means the server can't be reached. */
export function setReviewPost(p: Post | null) { post = p; }

export function getAdminPassword(): string {
  try { return (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || ''; } catch { return ''; }
}
export function setAdminPassword(pw: string) {
  try { if (typeof localStorage !== 'undefined') { if (pw) localStorage.setItem(KEY, pw); else localStorage.removeItem(KEY); } } catch { /* storage unavailable */ }
}

export class ReviewError extends Error { constructor(msg: string, readonly kind: 'password' | 'offline' | 'server') { super(msg); } }

async function call(body: Record<string, unknown>, url?: string, method?: 'GET' | 'POST') {
  const pw = getAdminPassword();
  if (!pw) throw new ReviewError('Enter the server admin password', 'password');
  if (!post) throw new ReviewError('Could not reach college-finder', 'offline');
  const r = await post(url === APPROVE_URL ? body : { by: 'admin (app)', ...body }, pw, url, method);
  if (r.status === 401) throw new ReviewError('Wrong server admin password', 'password');
  if (r.status === 0) throw new ReviewError('Could not reach college-finder. Check the internet and try again', 'offline');
  return r;
}

/** A student's report on a practice question, as the server keeps it (db/020_prep_reports.sql on college-finder). */
export interface PrepReport { id: number; created_at: string; question_id: string; subject: string | null; chapter: string | null; note: string; app_build: number | null; status: string }

/** Questions students said are wrong, still open, newest first. */
export async function listPrepReports(): Promise<PrepReport[]> {
  const r = await call({ action: 'prep_reports_list', status: 'open' });
  if (r.status !== 200 || !Array.isArray(r.json?.reports)) throw new ReviewError(r.json?.error || `Server error (${r.status})`, 'server');
  return r.json.reports as PrepReport[];
}

/** Closes every open report on one question: fixed in the bank, or not a problem. */
export async function decidePrepReport(questionId: string, status: 'fixed' | 'not_a_problem'): Promise<boolean> {
  try {
    const r = await call({ action: 'prep_report_decide', question_id: questionId, status });
    return r.status === 200 && !!r.json?.ok;
  } catch {
    return false;
  }
}

/** Groups reports by question, the most reported first. */
export function groupPrepReports(list: PrepReport[]) {
  const m = new Map<string, PrepReport[]>();
  for (const r of list) m.set(r.question_id, [...(m.get(r.question_id) ?? []), r]);
  return [...m].map(([q, rs]) => ({ q, reports: rs, last: rs[0].created_at })).sort((a, b) => b.reports.length - a.reports.length || (a.last < b.last ? 1 : -1));
}

/** Updates still waiting for a decision, newest first. */
export async function listPending(): Promise<Proposal[]> {
  const r = await call({ action: 'proposals_list', status: 'pending' });
  if (r.status !== 200 || !Array.isArray(r.json?.proposals)) throw new ReviewError(r.json?.error || `Server error (${r.status})`, 'server');
  return r.json.proposals as Proposal[];
}

/** Approve (applies it; it goes live with the next data publish) or skip one update. The same change found on other
 *  sites is decided together by the server. */
export async function decide(id: number, approve: boolean): Promise<Decided> {
  try {
    const r = await call({ action: 'proposal_decide', id, approve });
    if (r.status === 200 && r.json?.ok) return { ok: true, applied: r.json.status === 'applied', alerted: r.json.alerted?.students ?? null };
    if (r.status === 404) return { ok: false, error: 'Already decided' };
    const err = (Array.isArray(r.json?.errors) && r.json.errors[0]) || r.json?.error || `Server error (${r.status})`;
    return { ok: false, error: String(err) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const FIELD: Record<string, string> = {
  fee_4yr_lakh: '4-year fee, all-in (₹ lakh)', median_salary_lpa: 'Median salary (₹ L/yr)', placement_pct: 'Placed %',
  apply: 'Application window', exam_date: 'Exam date', result_date: 'Result date', sessions: 'Sessions', note: 'Note', date: 'Date',
};
/** What changes, in words: the event's own label, or the field. */
export const whatChanges = (p: Proposal) => p.event?.label || FIELD[p.field] || p.field.replace(/_/g, ' ');
/** A stored value as text: null as a dash, lists joined, date ranges with an arrow. */
export function showValue(v: unknown): string {
  if (v == null || v === '') return '–';
  if (Array.isArray(v)) return v.map((x) => (Array.isArray(x) ? x.join(' → ') : String(x))).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
/** Where the update came from, in words. */
export const foundBy = (p: Proposal) => (p.origin === 'notice' ? 'from a notice the watcher found' : p.target_table === 'colleges' ? 'from the yearly college check' : 'from the weekly search');

// Exam and college alerts waiting for the admin's OK before they go to following students (watch_events). The
// website lists them on /admin.html, through /api/approve with the same password. Reports of one event from several
// sites come as one group; Send or Skip acts on the whole group.
export interface AlertGroup {
  id: number; title: string; url: string | null; kind: string; exams: string[]; colleges: string[]; created_at: string;
  source: string | null; outlet: string | null; outlets?: string[]; reports?: { id: number; title: string; url: string | null; outlet: string | null }[];
}
/** Alerts waiting for a Send or Skip, newest first. */
export async function listAlerts(): Promise<AlertGroup[]> {
  const r = await call({}, APPROVE_URL, 'GET');
  if (r.status !== 200 || !Array.isArray(r.json?.pending)) throw new ReviewError(r.json?.error || `Server error (${r.status})`, 'server');
  return r.json.pending as AlertGroup[];
}
/** Send an alert to the students who follow its exam or college, or skip it. */
export async function decideAlert(id: number, send: boolean): Promise<{ ok: true; sentTo: number | null } | { ok: false; error: string }> {
  try {
    const r = await call({ action: send ? 'send' : 'skip', id }, APPROVE_URL, 'POST');
    if (r.status === 200 && r.json?.ok) return { ok: true, sentTo: typeof r.json.sent_to === 'number' ? r.json.sent_to : null };
    if (r.status === 409) return { ok: false, error: 'Already sent or skipped' };
    return { ok: false, error: String(r.json?.error || `Server error (${r.status})`) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
const KIND: Record<string, string> = { admit_card: 'Admit card', answer_key: 'Answer key', result: 'Result', allotment: 'Seat allotment', schedule: 'Dates', new_rule: 'Rule change' };
export const alertKind = (a: AlertGroup) => KIND[a.kind] || a.kind.replace(/_/g, ' ');

export type BulkResult =
  | { kind: 'alert'; id: number; ok: true; sentTo: number | null } | { kind: 'update'; id: number; ok: true; applied: boolean; alerted: number | null }
  | { kind: 'alert' | 'update'; id: number; ok: false; error: string };
/** Decide many at once, one after another (alerts first, then data updates): yes = Send / Approve, no = Skip.
 *  The server decides the same change reported by several sites together, so a later one may come back as
 *  "Already decided"; that counts as done. */
export async function decideMany(sel: { alerts: number[]; updates: number[] }, yes: boolean, onEach?: (r: BulkResult, done: number, total: number) => void): Promise<BulkResult[]> {
  const total = sel.alerts.length + sel.updates.length, out: BulkResult[] = [];
  for (const id of sel.alerts) {
    const r = await decideAlert(id, yes);
    const x: BulkResult = r.ok ? { kind: 'alert', id, ok: true, sentTo: r.sentTo } : { kind: 'alert', id, ok: false, error: r.error };
    out.push(x); onEach?.(x, out.length, total);
  }
  for (const id of sel.updates) {
    const r = await decide(id, yes);
    const x: BulkResult = r.ok ? { kind: 'update', id, ok: true, applied: r.applied, alerted: r.alerted } : { kind: 'update', id, ok: false, error: r.error };
    out.push(x); onEach?.(x, out.length, total);
  }
  return out;
}

/** An announcement to every student's app (or those in the audience), through the server. Each app fetches it on launch. */
export async function sendAnnouncement(a: { title: string; body: string; link?: string; audience?: { streams?: string[]; classes?: string[] } }): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  try {
    const r = await call({ action: 'announce_send', ...a });
    if (r.status === 200 && r.json?.ok) return { ok: true, id: Number(r.json.id) };
    return { ok: false, error: r.status === 503 || r.status === 500 || r.status === 404 ? 'The server is not ready for announcements yet' : r.json?.error || `Server error (${r.status})` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not send' };
  }
}
