// What the affinity (lib/affinity.ts) remembers beyond what the app already saves: the student's own choices about it, and,
// only if they say yes to it, what they searched, which college and exam pages they opened, and what they tapped there.
// It lives on this phone only: nothing here is synced (lib/sync.ts SECTIONS), sent to the server or given to the AI, and
// "Delete my data on this phone" clears it (lib/store.ts resetState). Searches are kept as the state, kind or college
// they name, never as the words typed, and a scholarship only as "one was opened", never which one.
import { useSyncExternalStore } from 'react';

const KEY = 'college-counsellor:signals:v1';
/** Opened pages and searches older than this are dropped. */
export const KEEP_DAYS = 90;
const MAX = 200;

/** Whether this build can remember searches, pages and taps at all. Off in the live app: most students are under 18, so
 *  counting them waits for a decision. The preview build offers it (scripts/preview-affinity). */
declare const __COUNT_OPENS__: boolean;
let opensBuilt = typeof __COUNT_OPENS__ !== 'undefined' && __COUNT_OPENS__;
export const opensOffered = () => opensBuilt;
/** Tests. */
export function setOpensBuilt(v: boolean) { opensBuilt = v; }

/** On a college page: its fees, scholarships, cutoffs, admission steps, own site, sharing it, colleges like it. Elsewhere: an
 *  exam's page, "See all" on a group of colleges, and any scholarship (which one is not kept). */
export type CollegeTap = 'fees' | 'aid' | 'cutoffs' | 'steps' | 'site' | 'share' | 'similar';
export type TapKey = CollegeTap | 'scheme' | `exam:${string}` | `group:${string}`;
export interface Signals {
  v: 1;
  /** The student turned the whole thing off: lists go back to the usual order. */
  off?: boolean;
  /** The student's answer to counting searches, opened pages and taps. Unset until they answer. */
  opensOn?: boolean;
  /** Leanings the student said are not them. */
  not: string[];
  /** Questions put off or answered here: id -> the day they may come back (YYYY-MM-DD). */
  rest: Record<string, string>;
  /** One entry per college per day. */
  opens: { c: number; at: string }[];
  /** What a search named, or a filter picked (f): trait keys (state:Karnataka, kind:NIT), or one college. */
  searches: { t?: string[]; c?: number; f?: true; at: string }[];
  /** What they tapped or opened besides college pages: see TapKey. */
  taps: { k: TapKey; c?: number; at: string }[];
  /** Nothing saved, followed or said before this time counts: set by "Forget all this". */
  since?: string;
}
const fresh = (): Signals => ({ v: 1, not: [], rest: {}, opens: [], searches: [], taps: [] });

function load(): Signals {
  try {
    const t = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return t ? { ...fresh(), ...(JSON.parse(t) as Signals) } : fresh();
  } catch {
    return fresh();
  }
}
let sig = load();
const listeners = new Set<() => void>();
export const getSignals = () => sig;
export function setSignals(fn: (s: Signals) => Signals) {
  sig = fn(sig);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(sig)); } catch { /* storage full */ }
  listeners.forEach((l) => l());
}
export function resetSignals() {
  sig = fresh();
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
export const useSignals = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getSignals, getSignals);

const counting = () => opensBuilt && !!sig.opensOn && !sig.off;
const keep = <T extends { at: string }>(list: T[], now: Date) => list.filter((x) => now.getTime() - Date.parse(x.at) < KEEP_DAYS * 864e5).slice(-MAX);

/** The student opened a college's page. Counted once a day, however often they come back to it. */
export function noteOpen(c: number, now = new Date()) {
  if (!counting()) return;
  const day = now.toISOString().slice(0, 10);
  if (sig.opens.some((x) => x.c === c && x.at.slice(0, 10) === day)) return;
  setSignals((s) => ({ ...s, opens: keep([...s.opens, { c, at: now.toISOString() }], now) }));
}
/** The student searched, and it named something we know, or picked a filter (f). Each place, kind or college counts once
 *  a day as a search and once as a filter, so trying one filter with others doesn't make it look like a habit. */
export function noteSearch(x: { t?: string[]; c?: number; f?: true }, now = new Date()) {
  if (!counting()) return;
  const day = now.toISOString().slice(0, 10), had = sig.searches.filter((y) => y.at.slice(0, 10) === day && !!y.f === !!x.f);
  const t = (x.t ?? []).filter((k) => !had.some((y) => y.t?.includes(k))), c = x.c != null && !had.some((y) => y.c === x.c) ? x.c : undefined;
  if (!t.length && c == null) return;
  setSignals((s) => ({ ...s, searches: keep([...s.searches, { ...(t.length ? { t } : {}), ...(c != null ? { c } : {}), ...(x.f ? { f: true as const } : {}), at: now.toISOString() }], now) }));
}
/** The student tapped something that says what they care about. Counted once a day for each thing (a few times for
 *  scholarships, since which one it was is not kept). */
export function noteTap(k: TapKey, c?: number, now = new Date()) {
  if (!counting()) return;
  const day = now.toISOString().slice(0, 10);
  if (sig.taps.filter((x) => x.k === k && x.c === c && x.at.slice(0, 10) === day).length >= (k === 'scheme' ? 3 : 1)) return;
  setSignals((s) => ({ ...s, taps: keep([...s.taps, { k, ...(c != null ? { c } : {}), at: now.toISOString() }], now) }));
}
/** The student came to a screen (App.tsx). */
export function noteScreen(s: { name: string; id?: number; exam?: string; cluster?: string }) {
  if (s.name === 'college' && s.id != null) noteOpen(s.id);
  else if (s.name === 'similar' && s.id != null) noteTap('similar', s.id);
  else if (s.name === 'exam' && s.exam) noteTap(`exam:${s.exam}`);
  else if (s.name === 'colleges' && s.cluster) noteTap(`group:${s.cluster}`);
}
/** Turning it off also drops what was kept. */
export const setOpensOn = (on: boolean) => setSignals((s) => (on ? { ...s, opensOn: true } : { ...s, opensOn: false, opens: [], searches: [], taps: [] }));
export const setAffinityOff = (off: boolean) => setSignals((s) => ({ ...s, off }));
export const notMe = (key: string) => setSignals((s) => ({ ...s, not: [...new Set([...s.not, key])] }));
export const meAfterAll = (key: string) => setSignals((s) => ({ ...s, not: s.not.filter((k) => k !== key) }));
/** Forget the opened pages, searches, taps and everything said in chats so far. Saved colleges stay, since they are the
 *  student's own list, and still count. */
export const forgetAll = (now = new Date()) => setSignals((s) => ({ ...s, opens: [], searches: [], taps: [], since: now.toISOString() }));
export const restQuestion = (id: string, days: number, now = new Date()) =>
  setSignals((s) => ({ ...s, rest: { ...s.rest, [id]: new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10) } }));
