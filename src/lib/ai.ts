// AI answers in the Counsellor chat (Dec 2026). The app has no AI key of its own: messages go to the college-finder
// server (api/app-chat.mjs), which answers with Claude and applies the API credit limits set for the App in
// college-finder's admin page. Whenever the server says AI chat is off, a limit is reached, or the phone is offline,
// the chat answers from the app's own data on the phone instead (lib/chat.ts reply()), and says why.
// Since Dec 2026 every student with a mobile number uses it, the same counsellor as WhatsApp and the website. On the
// phone, calls go through Capacitor's native HTTP, so the web view's CORS rules can't get in the way.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { forAi } from './private';
import { sectionPage } from './sections';
import type { ChatOpen, Profile } from './types';

export const AI_URL = 'https://college-finder-eosin.vercel.app/api/app-chat';
const TIMEOUT_MS = 45000;

export interface AiAccount { id: string; token: string; phone: string }
export type AiAnswer =
  | { kind: 'ok'; text: string; chips: string[]; colleges?: AiCollege[]; open?: ChatOpen[] }
  | { kind: 'limited'; text: string }
  | { kind: 'signup' } // the saved account is no longer known to the server
  | { kind: 'fail'; why: FallbackWhy };

/** A college the answer talked about, by its id in the college data, so the chat can show its page. */
export interface AiCollege { id: number; name: string }
const OPEN_KINDS = new Set(['exam', 'colleges', 'scholarships']);
/** The answer with the colleges and screens the server offers under it, checked, so a bad value never breaks the chat. */
export function okAnswer(j: { text?: unknown; chips?: unknown; colleges?: unknown; open?: unknown }): AiAnswer {
  const chips = Array.isArray(j.chips) ? j.chips.filter((c): c is string => typeof c === 'string').slice(0, 3) : [];
  const colleges = Array.isArray(j.colleges)
    ? j.colleges.filter((c): c is AiCollege => !!c && typeof c === 'object' && Number.isInteger((c as AiCollege).id) && typeof (c as AiCollege).name === 'string').slice(0, 3)
    : [];
  const open = Array.isArray(j.open)
    ? j.open.filter((o): o is ChatOpen => !!o && typeof o === 'object' && OPEN_KINDS.has((o as ChatOpen).kind) && typeof (o as ChatOpen).label === 'string')
      .map((o) => ({ kind: o.kind, label: o.label.slice(0, 40), ...(typeof o.name === 'string' ? { name: o.name.slice(0, 80) } : {}) })).slice(0, 2)
    : [];
  return { kind: 'ok', text: String(j.text), chips, ...(colleges.length ? { colleges } : {}), ...(open.length ? { open } : {}) };
}

/** Why an answer came from the app's own data instead of the online counsellor. */
export type FallbackWhy = 'offline' | 'off' | 'busy' | 'error' | 'limited' | 'nophone';

type Fetch = typeof fetch;
// Off under the test runner, so tests never reach the real server.
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
let fetcher: Fetch | null = typeof fetch === 'function' && !underTest ? (...a) => fetch(...a) : null;
/** Tests pass their own fetch; null switches AI chat off. */
export function setAiFetch(f: Fetch | null) { fetcher = f; readyAt = 0; ready = false; status = 'offline'; }

const native = () => !underTest && Capacitor.isNativePlatform();
async function nativeCall<T>(method: 'GET' | 'POST', body?: unknown): Promise<{ status: number; json: T | null }> {
  try {
    const r = await CapacitorHttp.request({ url: AI_URL, method, headers: { 'content-type': 'application/json' }, data: body, connectTimeout: 20000, readTimeout: TIMEOUT_MS });
    const json = typeof r.data === 'string' ? (() => { try { return JSON.parse(r.data) as T; } catch { return null; } })() : (r.data as T);
    return { status: r.status, json };
  } catch {
    return { status: 0, json: null };
  }
}

async function post<T>(body: unknown): Promise<{ status: number; json: T | null }> {
  if (native()) return nativeCall<T>('POST', body);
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
let status: 'on' | 'off' | 'offline' = 'offline';
/** Whether AI chat is on for the App right now: on, unavailable on the server (switched off, or its AI can't answer), or not reachable. Asked again at most every 5 minutes (every 30 seconds after a failure). Never throws. */
export async function aiStatus(now = Date.now()): Promise<'on' | 'off' | 'offline'> {
  if (!native() && !fetcher) return 'offline';
  if (now - readyAt < (status === 'offline' ? 30e3 : 5 * 60e3)) return status;
  if (native()) {
    const r = await nativeCall<{ ready?: boolean }>('GET');
    status = r.status === 0 ? 'offline' : r.status === 200 && r.json?.ready ? 'on' : 'off';
  } else {
    try {
      const res = await fetcher!(AI_URL, { method: 'GET' });
      status = res.ok && ((await res.json()) as { ready?: boolean }).ready ? 'on' : 'off';
    } catch {
      status = 'offline';
    }
  }
  ready = status === 'on';
  readyAt = now;
  return status;
}
/** Whether AI chat is switched on for the App right now. */
export async function aiReady(now = Date.now()): Promise<boolean> {
  await aiStatus(now);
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

/** Signs the student up for the counsellor with the number from their profile; a reason when it can't. */
export async function aiRegister(name: string, phone: string): Promise<AiAccount | FallbackWhy> {
  const p = cleanPhone(phone);
  if (!p || name.trim().length < 2) return 'nophone';
  const r = await post<{ id?: string; token?: string }>({ action: 'register', name: name.trim(), phone: p });
  if (r.status === 200 && r.json?.id && r.json.token) return { id: r.json.id, token: r.json.token, phone: p };
  if (r.status === 0) return 'offline';
  if (r.status === 503) { status = 'off'; return 'off'; }
  if (r.status === 429) return 'busy';
  return 'error';
}

/** What the student is told when an answer comes from the app's own data instead of the online counsellor. */
export const FALLBACK_TEXT: Record<FallbackWhy, string> = {
  offline: "You're offline, so answers come from the app's own data. They can't follow your questions the way the online counsellor does.",
  off: "The online counsellor isn't available right now, so answers come from the app's own data. They can't follow your questions the way it does.",
  busy: 'The online counsellor is busy, so this answer comes from the app\'s own data. Try again in a few minutes.',
  error: "The online counsellor didn't answer just now, so this answer comes from the app's own data. Try asking again.",
  limited: "You've used your online counsellor messages for now, so answers come from the app's own data until they reset.",
  nophone: 'Add your mobile number to use the online counsellor, the same one as on WhatsApp and the website. Until then, answers come from the app\'s own data.',
};

/** A student who isn't sure of a stream is sent without one (and without branches), so the counsellor asks which
 *  streams they're considering and what they enjoy, instead of taking the engineering the app shows meanwhile. */
/** The college page a chat was opened from; the server answers questions without a college name about it. */
export interface ChatCollege { id: number; name: string }
/** What the chat was opened to ask about: a college page, or an exam page (30 Dec 2026). */
export type ChatAbout = ChatCollege | { exam: string };
const withAbout = (a?: ChatAbout | null) => {
  if (!a) return {};
  if ('exam' in a) return a.exam ? { exam: { name: a.exam.slice(0, 120) } } : {};
  return Number.isInteger(a.id) ? { college: { id: sectionPage(a.id), name: a.name.slice(0, 120) } } : {}; // the student's own section there
};

export function forServer(profile: Profile | null): Profile | null {
  const q = forAi(profile), p = q?.notes?.length ? { ...q, notes: q.notes.map(({ id, text, at }) => ({ id, text, at })) } : q;
  if (!p?.streamUnsure) return p;
  return { ...p, stream: undefined, branches: [] };
}

export async function aiAsk(acct: AiAccount, text: string, profile: Profile | null, about?: ChatAbout | null): Promise<AiAnswer> {
  const r = await post<{ text?: string; chips?: string[]; limited?: boolean; colleges?: unknown; open?: unknown }>({ action: 'chat', id: acct.id, token: acct.token, text, profile: forServer(profile), ...withAbout(about) });
  if (r.status === 401) return { kind: 'signup' };
  if (r.status === 0) return { kind: 'fail', why: 'offline' };
  if (r.status === 429) return { kind: 'fail', why: 'busy' };
  if (r.status === 503) { status = 'off'; return { kind: 'fail', why: 'off' }; }
  if (r.status !== 200 || !r.json?.text) return { kind: 'fail', why: 'error' };
  if (r.json.limited) return { kind: 'limited', text: r.json.text };
  return okAnswer(r.json);
}

/** The words of a reply that is still being written: the BUTTONS line and markdown stars are hidden, as in the final text. */
export function cleanPartial(t: string): string {
  const cut = t.search(/\n?\s*BUTTONS:/i);
  return (cut >= 0 ? t.slice(0, cut) : t).replace(/\*\*?([^*\n]+)\*\*?/g, '$1').replace(/\*\*/g, '').replace(/\*+$/, '').trimStart();
}

/** Reads the server's live answer (NDJSON lines). Returns null if nothing usable came, so the caller can ask the usual way. */
export async function readLive(res: Response, onWords: (text: string) => void): Promise<AiAnswer | null> {
  if (!res.body || typeof res.body.getReader !== 'function') return null;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', round = -1, words = '', shown = false;
  const handle = (raw: string): AiAnswer | null | undefined => {
    if (!raw.trim()) return undefined;
    let o: { d?: string; r?: number; done?: boolean; text?: string; chips?: unknown; colleges?: unknown; open?: unknown; error?: string };
    try { o = JSON.parse(raw); } catch { return undefined; }
    if (o.error) return { kind: 'fail', why: 'error' }; // the server couldn't answer: asking again would only fail again
    if (o.done) {
      if (typeof o.text !== 'string' || !o.text) return shown ? { kind: 'fail', why: 'error' } : null;
      return okAnswer(o);
    }
    if (typeof o.d === 'string') {
      if (typeof o.r === 'number' && o.r !== round) { round = o.r; words = ''; }
      words += o.d;
      const t = cleanPartial(words);
      if (t) { shown = true; onWords(t); }
    }
    return undefined;
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const r = handle(buf.slice(0, nl)); buf = buf.slice(nl + 1);
        if (r !== undefined) { void reader.cancel().catch(() => {}); return r; }
      }
      if (done) break;
    }
    const last = handle(buf);
    if (last !== undefined) return last;
  } catch { /* cut off */ }
  return shown ? { kind: 'fail', why: 'error' } : null;
}

/**
 * Asks the online counsellor and shows its words as they are written (onWords gets the reply so far).
 * Uses the web view's own fetch, since the native one only hands back whole answers. If that can't reach the server,
 * or the answer isn't live, it asks again the usual way, so the student still gets an answer.
 */
export async function aiAskLive(acct: AiAccount, text: string, profile: Profile | null, onWords: (text: string) => void, about?: ChatAbout | null): Promise<AiAnswer> {
  const f = underTest ? fetcher : typeof fetch === 'function' ? fetch : null;
  if (!f) return aiAsk(acct, text, profile, about);
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  let timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : undefined;
  try {
    const res = await f(AI_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'chat', id: acct.id, token: acct.token, text, profile: forServer(profile), ...withAbout(about), stream: true }), signal: ctl?.signal });
    const type = res.headers?.get?.('content-type') ?? '';
    if (res.status === 200 && type.includes('ndjson')) {
      // a long answer may take longer than the usual wait, as long as words keep coming
      if (timer) { clearTimeout(timer); timer = ctl ? setTimeout(() => ctl.abort(), 120000) : undefined; }
      const live = await readLive(res, onWords);
      if (live) { if (live.kind === 'ok') status = 'on'; return live; }
      return aiAsk(acct, text, profile, about);
    }
    // plain answers: refusals, limits, sign-in or server errors
    let json: { text?: string; chips?: string[]; limited?: boolean; colleges?: unknown; open?: unknown } | null = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    if (res.status === 401) return { kind: 'signup' };
    if (res.status === 429) return { kind: 'fail', why: 'busy' };
    if (res.status === 503) { status = 'off'; return { kind: 'fail', why: 'off' }; }
    if (res.status !== 200 || !json?.text) return { kind: 'fail', why: 'error' };
    if (json.limited) return { kind: 'limited', text: json.text };
    return okAnswer(json);
  } catch {
    // the web view couldn't reach the server (or was cut off before any words): ask the usual way
    return aiAsk(acct, text, profile, about);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Forgets the chat on the server too, when the student taps Clear. */
export function aiClear(acct: AiAccount) {
  void post({ action: 'clear', id: acct.id, token: acct.token });
}

/** The student's whole chat with us as the server keeps it (app, WhatsApp, website), oldest first. null when it can't be read now. */
export async function aiHistory(acct: AiAccount): Promise<{ messages: unknown[]; linked: boolean; canLink: boolean } | null> {
  const r = await post<{ messages?: unknown; linked?: unknown; canLink?: unknown }>({ action: 'history', id: acct.id, token: acct.token });
  if (r.status !== 200 || !r.json || !Array.isArray(r.json.messages)) return null;
  return { messages: r.json.messages, linked: r.json.linked === true, canLink: r.json.canLink === true };
}

/** What the student sends us on WhatsApp to verify their number. It says what it is for and has no code in it (Shourya,
 *  30 Dec 2026): it comes from their own WhatsApp, so the number is theirs, and the server matches it to the app that just asked. */
export const LINK_WORDS = 'Hi College Counsellor, please verify that this is my number, so I can see all my chats with you in one place.';
/** Tells the server the student is about to confirm their number on WhatsApp, and gets the message and our number to send it to.
 *  A server from before 30 Dec 2026 answers with its older "LINK <code>" text, which works too. */
export async function aiLink(acct: AiAccount): Promise<{ text: string; number: string } | null> {
  const r = await post<{ text?: unknown; number?: unknown }>({ action: 'link', id: acct.id, token: acct.token, plain: true });
  const t = r.json?.text, n = r.json?.number;
  if (r.status !== 200 || typeof t !== 'string' || !(/\bverify\b.*\bnumber\b/i.test(t) && t.length <= 220 || /^LINK [A-Z0-9]{6}$/.test(t)) || typeof n !== 'string' || !/^\d{10,15}$/.test(n)) return null;
  return { text: t, number: n };
}

/** An alert the server sent the student (WhatsApp, website notification, or a chat follow-up), kept for the Inbox. */
export interface ServerAlert { id: number; at: string; kind: 'alert' | 'followup'; title: string; body: string; link?: string; app?: string; via: string[]; read: boolean }

/** Every alert the server sent this account, newest first, or null when the server can't be reached. */
export async function aiAlerts(acct: AiAccount): Promise<ServerAlert[] | null> {
  const r = await post<{ items?: unknown }>({ action: 'alerts', id: acct.id, token: acct.token });
  if (r.status !== 200 || !r.json || !Array.isArray(r.json.items)) return null;
  const out: ServerAlert[] = [];
  for (const x of r.json.items as Record<string, unknown>[]) {
    if (!x || typeof x.id !== 'number' || typeof x.title !== 'string' || typeof x.at !== 'string' || Number.isNaN(Date.parse(x.at))) continue;
    out.push({
      id: x.id, at: x.at, kind: x.kind === 'followup' ? 'followup' : 'alert', title: x.title.slice(0, 160), body: typeof x.body === 'string' ? x.body.slice(0, 1000) : '',
      ...(typeof x.link === 'string' && /^https:\/\/\S+$/.test(x.link) ? { link: x.link } : {}),
      ...(typeof x.app === 'string' && /^[a-z]*(\/[A-Za-z0-9_-]+)?$/.test(x.app) ? { app: x.app } : {}),
      via: Array.isArray(x.via) ? x.via.filter((v): v is string => typeof v === 'string').slice(0, 4) : [], read: x.read === true,
    });
  }
  return out;
}

/** Tells the server these Inbox alerts were read, so another phone shows them read too. Never throws. */
export async function aiAlertsRead(acct: AiAccount, ids: number[]): Promise<boolean> {
  if (!ids.length) return true;
  const r = await post({ action: 'alerts_read', id: acct.id, token: acct.token, ids: ids.slice(0, 300) });
  return r.status === 200;
}
