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

type Post = (body: unknown, pw: string) => Promise<{ status: number; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
const realPost: Post = async (body, pw) => {
  const headers = { 'content-type': 'application/json', 'x-admin': pw };
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.post({ url: DATA_URL, headers, data: body, connectTimeout: 20000, readTimeout: 60000 });
      return { status: r.status, json: typeof r.data === 'string' ? safeJson(r.data) : r.data };
    }
    const r = await fetch(DATA_URL, { method: 'POST', headers, body: JSON.stringify(body) });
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

async function call(body: Record<string, unknown>) {
  const pw = getAdminPassword();
  if (!pw) throw new ReviewError('Enter the server admin password', 'password');
  if (!post) throw new ReviewError('Could not reach college-finder', 'offline');
  const r = await post({ by: 'admin (app)', ...body }, pw);
  if (r.status === 401) throw new ReviewError('Wrong server admin password', 'password');
  if (r.status === 0) throw new ReviewError('Could not reach college-finder. Check the internet and try again', 'offline');
  return r;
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
