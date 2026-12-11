// AI answers in the Counsellor chat (Dec 2026). The app has no AI key of its own: messages go to the college-finder
// server (api/app-chat.mjs), which answers with Claude and applies the API credit limits set for the App in
// college-finder's admin page. Whenever the server says AI chat is off, a limit is reached, or the phone is offline,
// the chat answers from the app's own data on the phone instead (lib/chat.ts reply()).
import type { Profile } from './types';

export const AI_URL = 'https://college-finder-eosin.vercel.app/api/app-chat';
const TIMEOUT_MS = 45000;

export interface AiAccount { id: string; token: string; phone: string }
export type AiAnswer =
  | { kind: 'ok'; text: string; chips: string[] }
  | { kind: 'limited'; text: string }
  | { kind: 'signup' } // the saved account is no longer known to the server
  | { kind: 'fail' };

type Fetch = typeof fetch;
// Off under the test runner, so tests never reach the real server.
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
let fetcher: Fetch | null = typeof fetch === 'function' && !underTest ? (...a) => fetch(...a) : null;
/** Tests pass their own fetch; null switches AI chat off. */
export function setAiFetch(f: Fetch | null) { fetcher = f; readyAt = 0; ready = false; }

async function post<T>(body: unknown): Promise<{ status: number; json: T | null }> {
  if (!fetcher) return { status: 0, json: null };
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : undefined;
  try {
    const res = await fetcher(AI_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl?.signal });
    let json: T | null = null;
    try { json = (await res.json()) as T; } catch { /* not JSON */ }
    return { status: res.status, json };
  } catch {
    return { status: 0, json: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let ready = false, readyAt = 0;
/** Whether AI chat is switched on for the App right now. Asked again at most every 5 minutes. Never throws. */
export async function aiReady(now = Date.now()): Promise<boolean> {
  if (!fetcher) return false;
  if (now - readyAt < 5 * 60e3) return ready;
  try {
    const res = await fetcher(AI_URL, { method: 'GET' });
    ready = res.ok && !!((await res.json()) as { ready?: boolean }).ready;
  } catch {
    ready = false;
  }
  readyAt = now;
  return ready;
}

/** A 10-digit Indian mobile number as +91XXXXXXXXXX, or null. */
export function cleanPhone(p: string): string | null {
  const d = p.replace(/\D/g, '').replace(/^(91|0)(?=[6-9]\d{9}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

export async function aiSignUp(name: string, phone: string): Promise<AiAccount | string> {
  const p = cleanPhone(phone);
  if (!p) return 'Enter a 10-digit mobile number.';
  if (name.trim().length < 2) return 'Add your name in your profile first.';
  const r = await post<{ id?: string; token?: string; error?: string }>({ action: 'register', name: name.trim(), phone: p });
  if (r.status === 200 && r.json?.id && r.json.token) return { id: r.json.id, token: r.json.token, phone: p };
  if (r.status === 429) return 'Too many tries. Please wait a bit and try again.';
  return "Couldn't turn on AI answers just now. Check your internet and try again.";
}

export async function aiAsk(acct: AiAccount, text: string, profile: Profile | null): Promise<AiAnswer> {
  const r = await post<{ text?: string; chips?: string[]; limited?: boolean }>({ action: 'chat', id: acct.id, token: acct.token, text, profile });
  if (r.status === 401) return { kind: 'signup' };
  if (r.status !== 200 || !r.json?.text) return { kind: 'fail' };
  if (r.json.limited) return { kind: 'limited', text: r.json.text };
  return { kind: 'ok', text: r.json.text, chips: Array.isArray(r.json.chips) ? r.json.chips.filter((c) => typeof c === 'string').slice(0, 3) : [] };
}

/** Forgets the chat on the server too, when the student taps Clear. */
export function aiClear(acct: AiAccount) {
  void post({ action: 'clear', id: acct.id, token: acct.token });
}
