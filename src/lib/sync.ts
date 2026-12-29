// The student's app data saved on the college-finder server (Dec 2026), so a second phone or a reinstall gets it back.
// It is saved against the student's server account (state.account, made when they add their mobile number, see
// alerts.ts), through /api/data actions app_sync_load / app_sync_save (college-finder lib/app-sync.mjs).
// The saved copy is split into sections, each with the time it last changed on a phone; when two phones differ, the
// newer section wins, and practice answers and mock tests from both are kept (matched by question and time).
// A new phone gets the account back with the restore code shown in My profile, or a WhatsApp code, never by the
// mobile number alone. Announcements from the counsellor come from the same server (fetchAnnouncements).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { SERVER, tenDigits } from './alerts';
import { getPrep, setPrep, MAX_ATTEMPTS } from './prep/store';
import type { Attempt, PrepState } from './prep/types';
import type { MockRecord } from './prep/mock';
import { onCurrentPages } from './joined';
import { getState, setState } from './store';
import type { AppState, InboxItem, Profile } from './types';
import { shareable, withLocal } from './private';

export const DATA_PATH = '/api/data';
/** Answers sent to the server; the phone keeps more. */
export const SYNC_ATTEMPTS = 2000;
const META_KEY = 'college-counsellor:sync:v1';

type Post = (path: string, body: unknown) => Promise<{ status: number; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };
const underTest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST;
const realPost: Post = async (path, body) => {
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.post({ url: SERVER + path, headers: { 'content-type': 'application/json' }, data: body, connectTimeout: 20000, readTimeout: 30000 });
      return { status: r.status, json: typeof r.data === 'string' ? safeJson(r.data) : r.data };
    }
    const r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, json: safeJson(await r.text()) };
  } catch {
    return { status: 0, json: null };
  }
};
let post: Post | null = underTest ? null : realPost;
/** Tests pass their own; null means the server can't be reached. */
export function setSyncPost(p: Post | null) { post = p; }

// ---- what is saved ---------------------------------------------------------------------------------------------

export const SECTIONS = ['profile', 'shortlist', 'follows', 'choices', 'compare', 'prepSettings', 'attempts', 'mocks'] as const;
export type SectionName = (typeof SECTIONS)[number];
export interface Doc { v: 1; sections: Partial<Record<SectionName, { at: string; data: unknown }>> }

/** Each section's data as it is on this phone. */
export function localSections(s: AppState = getState(), p: PrepState = getPrep()): Record<SectionName, unknown> {
  return {
    profile: shareable(s.profile),
    shortlist: s.shortlist,
    follows: followsOf(s.follows),
    choices: s.choices ?? null,
    compare: s.compare ?? [],
    prepSettings: { exams: p.exams ?? null, examSubjects: p.examSubjects ?? null, reminder: p.reminder ?? null, ...(p.pacing ? { pacing: p.pacing } : {}) },
    attempts: p.attempts.slice(-SYNC_ATTEMPTS),
    mocks: p.mocks ?? [],
  };
}

/** Follows as they are saved: scholarships only once there is one, so a phone that just got this build doesn't count as
 *  having changed its follows and win over a newer copy. */
const followsOf = ({ scholarships, ...f }: AppState['follows']): AppState['follows'] => (scholarships?.length ? { ...f, scholarships } : f);

const attemptKey = (a: Pick<Attempt, 'q' | 'at'>) => `${a.q}|${a.at}`;
/** Both phones' answers, without repeats, oldest first. */
export function mergeAttempts(a: Attempt[], b: Attempt[], max = MAX_ATTEMPTS): Attempt[] {
  const seen = new Map<string, Attempt>();
  for (const x of [...a, ...b]) if (x && typeof x.q === 'string' && typeof x.at === 'string' && !seen.has(attemptKey(x))) seen.set(attemptKey(x), x);
  return [...seen.values()].sort((x, y) => x.at.localeCompare(y.at)).slice(-max);
}
export function mergeMocks(a: MockRecord[], b: MockRecord[]): MockRecord[] {
  const seen = new Map<string, MockRecord>();
  for (const x of [...a, ...b]) if (x && typeof x.at === 'string' && !seen.has(x.at)) seen.set(x.at, x);
  return [...seen.values()].sort((x, y) => x.at.localeCompare(y.at)).slice(-200);
}

/** Two saved copies made into one: per section the newer wins; answers and mock tests are joined. */
export function mergeDocs(local: Doc, remote: Doc | null | undefined): Doc {
  if (!remote || !remote.sections) return local;
  const out: Doc = { v: 1, sections: {} };
  for (const k of SECTIONS) {
    const l = local.sections[k], r = remote.sections[k];
    if (k === 'attempts' || k === 'mocks') {
      if (!l && !r) continue;
      const join = k === 'attempts' ? mergeAttempts((l?.data as Attempt[]) ?? [], (r?.data as Attempt[]) ?? [], SYNC_ATTEMPTS) : mergeMocks((l?.data as MockRecord[]) ?? [], (r?.data as MockRecord[]) ?? []);
      out.sections[k] = { at: [l?.at ?? '', r?.at ?? ''].sort().pop()!, data: join };
    } else {
      const win = !l ? r : !r ? l : r.at > l.at ? r : l;
      if (win) out.sections[k] = win;
    }
  }
  return out;
}

// ---- what this phone knows about the saved copy -----------------------------------------------------------------

interface Meta {
  /** The server's updated_at when this phone last loaded or saved. */
  base: string | null;
  /** Which account the base belongs to. */
  account: string | null;
  /** When each section last changed on this phone, and what it looked like then. */
  at: Partial<Record<SectionName, string>>;
  sig: Partial<Record<SectionName, string>>;
  /** What was last saved, so nothing is sent when nothing changed. */
  sent: string | null;
  /** The restore code, kept on this phone so it can be shown again (the server has only its hash). */
  code?: string;
  /** The newest announcement this phone has. */
  lastAnnouncement?: number;
}
const freshMeta = (): Meta => ({ base: null, account: null, at: {}, sig: {}, sent: null });
export function getSyncMeta(): Meta {
  try { const t = typeof localStorage !== 'undefined' ? localStorage.getItem(META_KEY) : null; return t ? { ...freshMeta(), ...JSON.parse(t) } : freshMeta(); } catch { return freshMeta(); }
}
function putMeta(m: Meta) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* storage full */ } }
export function resetSyncMeta() { try { if (typeof localStorage !== 'undefined') localStorage.removeItem(META_KEY); } catch { /* ignore */ } }

const isEmpty = (v: unknown): boolean => v == null || (Array.isArray(v) ? v.length === 0 : typeof v === 'object' ? Object.values(v as object).every(isEmpty) : false);

/** This phone's copy, with each section's time moved on when it changed since the last look. */
export function localDoc(now = new Date().toISOString()): Doc {
  const m = getSyncMeta(), secs = localSections(), doc: Doc = { v: 1, sections: {} };
  for (const k of SECTIONS) {
    const sig = JSON.stringify(secs[k] ?? null), first = m.sig[k] === undefined;
    // on the first look, an empty section (a new phone) is the oldest there is, so a saved copy always wins over it
    if (m.sig[k] !== sig) { m.sig[k] = sig; m.at[k] = first && isEmpty(secs[k]) ? '' : now; }
    doc.sections[k] = { at: m.at[k] ?? '', data: secs[k] };
  }
  putMeta(m);
  return doc;
}

/** Puts a saved copy onto this phone: the sections that are newer than what the phone has, and both phones' answers. */
export function applyDoc(doc: Doc) {
  const m = getSyncMeta(), cur = localDoc(), merged = mergeDocs(cur, doc);
  const take = (k: SectionName) => { const sec = merged.sections[k]; return sec && sec.at !== cur.sections[k]?.at ? sec : null; };
  const profile = take('profile'), shortlist = take('shortlist'), follows = take('follows'), choices = take('choices'), compare = take('compare');
  if (profile || shortlist || follows || choices || compare) {
    // A copy saved by an older build can still name a page that has since been joined to another.
    setState((s) => onCurrentPages({
      ...s,
      ...(profile && profile.data ? { profile: withLocal(profile.data as Profile, s.profile) } : {}),
      ...(shortlist && Array.isArray(shortlist.data) ? { shortlist: shortlist.data as number[] } : {}),
      ...(follows && follows.data ? { follows: follows.data as AppState['follows'] } : {}),
      ...(choices ? { choices: (choices.data as AppState['choices']) ?? undefined } : {}),
      ...(compare && Array.isArray(compare.data) ? { compare: compare.data as number[] } : {}),
    }));
  }
  const ps = take('prepSettings')?.data as { exams: string[] | null; examSubjects: Record<string, string[]> | null; reminder: PrepState['reminder'] | null; pacing?: PrepState['pacing'] } | undefined;
  const ra = (doc.sections?.attempts?.data as Attempt[]) ?? [], rm = (doc.sections?.mocks?.data as MockRecord[]) ?? [];
  setPrep((p) => ({
    ...p,
    ...(ps ? { exams: ps.exams ?? undefined, examSubjects: ps.examSubjects ?? undefined, reminder: ps.reminder ?? undefined, ...(ps.pacing ? { pacing: ps.pacing } : {}) } : {}),
    attempts: ra.length ? mergeAttempts(p.attempts, ra) : p.attempts,
    mocks: rm.length ? mergeMocks(p.mocks ?? [], rm) : p.mocks,
  }));
  // what the phone now has counts as seen, with the times the sections came with
  const after = localSections(), m2 = { ...getSyncMeta() };
  for (const k of SECTIONS) { m2.sig[k] = JSON.stringify(after[k] ?? null); if (merged.sections[k]) m2.at[k] = merged.sections[k]!.at; }
  putMeta({ ...m2, code: m.code ?? m2.code });
}

// ---- talking to the server ---------------------------------------------------------------------------------------

/** The server account to save against: the alerts account, or the AI chat's. */
export function accountOf(s: AppState = getState()): { id: string; token: string; phone: string } | null {
  if (s.account) return s.account;
  if (s.ai && typeof s.ai === 'object') return s.ai;
  return null;
}

export type SyncResult = 'saved' | 'unchanged' | 'noaccount' | 'offline' | 'server' | 'toobig';
let running: Promise<SyncResult> | null = null;

/** Loads the saved copy when this phone hasn't yet (or pull is set), joins it with this phone's, and saves. Never throws. */
export function syncNow(opts: { pull?: boolean } = {}): Promise<SyncResult> {
  if (running) return running;
  running = doSync(opts).finally(() => { running = null; });
  return running;
}
async function doSync({ pull = false }: { pull?: boolean }): Promise<SyncResult> {
  const acct = accountOf();
  if (!acct) return 'noaccount';
  if (!post) return 'offline';
  let m = getSyncMeta();
  if (m.account !== acct.id) { m = { ...freshMeta(), code: m.account ? undefined : m.code, lastAnnouncement: m.lastAnnouncement, at: m.at, sig: m.sig }; m.account = acct.id; putMeta(m); }
  if (pull || !m.base) {
    const r = await post(DATA_PATH, { action: 'app_sync_load', id: acct.id, token: acct.token });
    if (r.status === 0) return 'offline';
    if (r.status !== 200) return 'server';
    if (r.json?.state) applyDoc(r.json.state as Doc);
    putMeta({ ...getSyncMeta(), base: r.json?.updated_at ?? null });
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const doc = localDoc(), body = JSON.stringify(doc);
    m = getSyncMeta();
    if (m.base && m.sent === body) return 'unchanged';
    const r = await post(DATA_PATH, { action: 'app_sync_save', id: acct.id, token: acct.token, state: doc, base: m.base, device: deviceLabel() });
    if (r.status === 0) return 'offline';
    if (r.status === 413) return 'toobig';
    if (r.status === 409 && r.json?.state) { applyDoc(r.json.state as Doc); putMeta({ ...getSyncMeta(), base: r.json.updated_at ?? null }); continue; }
    if (r.status !== 200) return 'server';
    putMeta({ ...getSyncMeta(), base: r.json?.updated_at ?? null, sent: body });
    return 'saved';
  }
  return 'server';
}
const deviceLabel = () => (Capacitor.isNativePlatform() ? `${Capacitor.getPlatform()} app` : 'web');

/** A new restore code for this account. The old one stops working. */
export async function makeRestoreCode(): Promise<{ ok: true; code: string } | { ok: false; why: 'noaccount' | 'offline' | 'server' }> {
  const acct = accountOf();
  if (!acct) return { ok: false, why: 'noaccount' };
  if (!post) return { ok: false, why: 'offline' };
  const r = await post(DATA_PATH, { action: 'app_restore_code', id: acct.id, token: acct.token });
  if (r.status === 0) return { ok: false, why: 'offline' };
  if (r.status !== 200 || typeof r.json?.code !== 'string') return { ok: false, why: 'server' };
  putMeta({ ...getSyncMeta(), account: acct.id, code: r.json.code });
  void syncNow();
  return { ok: true, code: r.json.code };
}
/** Shows a code as two groups of four, easier to copy down. */
export const showCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c);

export async function whatsappCodesOn(): Promise<boolean> {
  if (!post) return false;
  const r = await post(DATA_PATH, { action: 'app_restore_info' });
  return r.status === 200 && !!r.json?.whatsapp;
}
export async function sendWhatsappCode(phone: string): Promise<'sent' | 'badphone' | 'toomany' | 'offline' | 'server'> {
  const d = tenDigits(phone);
  if (!d) return 'badphone';
  if (!post) return 'offline';
  const r = await post(DATA_PATH, { action: 'app_restore_otp', phone: d });
  return r.status === 200 ? 'sent' : r.status === 0 ? 'offline' : r.status === 429 ? 'toomany' : 'server';
}

export type RestoreResult = 'ok' | 'badphone' | 'nocode' | 'wrong' | 'toomany' | 'offline' | 'server';
/** Gets an account back on this phone with its mobile number and the restore code (or a WhatsApp code). */
export async function restoreAccount(phone: string, code: string, kind: 'code' | 'whatsapp' = 'code'): Promise<RestoreResult> {
  const d = tenDigits(phone);
  if (!d) return 'badphone';
  const c = code.replace(/[^A-Za-z0-9]/g, '');
  if (kind === 'code' ? c.length !== 8 : !/^\d{6}$/.test(c)) return 'nocode';
  if (!post) return 'offline';
  const r = await post(DATA_PATH, { action: 'app_restore', phone: d, ...(kind === 'code' ? { code: c.toUpperCase() } : { otp: c }) });
  if (r.status === 0) return 'offline';
  if (r.status === 429) return 'toomany';
  if (r.status === 403) return 'wrong';
  if (r.status !== 200 || !r.json?.id || !r.json?.token) return 'server';
  const account = { id: String(r.json.id), token: String(r.json.token), phone: d };
  setState((s) => ({ ...s, account }));
  putMeta({ ...freshMeta(), account: account.id, base: r.json.updated_at ?? null, code: kind === 'code' ? c.toUpperCase() : undefined, lastAnnouncement: getSyncMeta().lastAnnouncement });
  if (r.json.state) applyDoc(r.json.state as Doc);
  // the phone number in the profile is the one the account was found by
  setState((s) => (s.profile && !tenDigits(s.profile.phone) ? { ...s, profile: { ...s.profile, phone: d } } : s));
  putMeta({ ...getSyncMeta(), sent: JSON.stringify(localDoc()) });
  return 'ok';
}

// ---- announcements ---------------------------------------------------------------------------------------------

export interface Announcement { id: number; at: string; title: string; body: string; link: string | null }

/** New announcements from the counsellor into the Alerts inbox. Returns those that were new; notify shows each on the phone. */
export async function fetchAnnouncements(notify?: (title: string, body: string) => unknown): Promise<Announcement[]> {
  if (!post) return [];
  const s = getState(), m = getSyncMeta(), since = m.lastAnnouncement ?? 0;
  const r = await post(DATA_PATH, { action: 'announcements', since, stream: s.profile?.stream ?? 'Engineering', class_level: s.profile?.classLevel ?? null });
  if (r.status !== 200 || !Array.isArray(r.json?.items)) return [];
  const have = new Set(s.inbox.map((i) => i.id));
  const items = (r.json.items as Announcement[]).filter((a) => a && typeof a.id === 'number' && typeof a.title === 'string' && !have.has(`ann-${a.id}`));
  if (items.length) {
    const add: InboxItem[] = items.map((a) => ({ id: `ann-${a.id}`, at: a.at || new Date().toISOString(), title: a.title.slice(0, 120), body: String(a.body || '').slice(0, 1000), from: 'admin', ...(a.link && /^https:\/\/\S+$/.test(a.link) ? { link: a.link } : {}) }));
    setState((x) => ({ ...x, inbox: [...add.reverse(), ...x.inbox].slice(0, 300) }));
  }
  const last = Number(r.json.last) || Math.max(since, ...items.map((a) => a.id));
  putMeta({ ...getSyncMeta(), lastAnnouncement: Math.max(since, last) });
  // a new install gets the last two weeks into the inbox without a burst of phone notifications
  if (notify && since > 0) {
    if (items.length <= 3) items.forEach((a) => notify(a.title, a.body || 'Open College Counsellor to read it.'));
    else notify(`${items.length} new messages from your counsellor`, 'Open Alerts in College Counsellor to read them.');
  }
  return items;
}
