// What the affinity (lib/affinity.ts) remembers beyond what the app already saves: the student's own choices about it, and,
// only if they turn it on, which college pages they opened and which places and kinds they searched for.
// It lives on this phone only: nothing here is synced (lib/sync.ts SECTIONS), sent to the server or given to the AI, and
// "Delete my data on this phone" clears it (lib/store.ts resetState). Searches are kept as the state, kind or college
// they name, never as the words typed.
import { useSyncExternalStore } from 'react';

const KEY = 'college-counsellor:signals:v1';
/** Opened pages and searches older than this are dropped. */
export const KEEP_DAYS = 90;
const MAX = 200;

/** Whether this build can remember opened pages and searches at all. Off in the live app: most students are under 18, so
 *  counting what they open waits for a decision. COUNT_OPENS=1 builds a copy that offers it, for the preview. */
declare const __COUNT_OPENS__: boolean;
let opensBuilt = typeof __COUNT_OPENS__ !== 'undefined' && __COUNT_OPENS__;
export const opensOffered = () => opensBuilt;
/** Tests. */
export function setOpensBuilt(v: boolean) { opensBuilt = v; }

export interface Signals {
  v: 1;
  /** The student turned the whole thing off: lists go back to the usual order. */
  off?: boolean;
  /** The student said yes to counting opened pages and searches. */
  opensOn?: boolean;
  /** Leanings the student said are not them. */
  not: string[];
  /** Questions put off or answered here: id -> the day they may come back (YYYY-MM-DD). */
  rest: Record<string, string>;
  /** One entry per college per day. */
  opens: { c: number; at: string }[];
  /** What a search or filter named: trait keys (state:Karnataka, kind:NIT), or one college. */
  searches: { t?: string[]; c?: number; at: string }[];
  /** Nothing saved, followed or said before this time counts: set by "Forget all this". */
  since?: string;
}
const fresh = (): Signals => ({ v: 1, not: [], rest: {}, opens: [], searches: [] });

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
/** The student searched or filtered, and it named something we know. */
export function noteSearch(x: { t?: string[]; c?: number }, now = new Date()) {
  if (!counting() || (!x.t?.length && x.c == null)) return;
  const same = JSON.stringify([x.t ?? [], x.c ?? 0]), day = now.toISOString().slice(0, 10);
  if (sig.searches.some((y) => JSON.stringify([y.t ?? [], y.c ?? 0]) === same && y.at.slice(0, 10) === day)) return;
  setSignals((s) => ({ ...s, searches: keep([...s.searches, { ...x, at: now.toISOString() }], now) }));
}
/** Turning it off also drops what was kept. */
export const setOpensOn = (on: boolean) => setSignals((s) => (on ? { ...s, opensOn: true } : { ...s, opensOn: false, opens: [], searches: [] }));
export const setAffinityOff = (off: boolean) => setSignals((s) => ({ ...s, off }));
export const notMe = (key: string) => setSignals((s) => ({ ...s, not: [...new Set([...s.not, key])] }));
export const meAfterAll = (key: string) => setSignals((s) => ({ ...s, not: s.not.filter((k) => k !== key) }));
/** Forget the opened pages, searches and everything said in chats so far. Saved colleges stay, since they are the
 *  student's own list, and still count. */
export const forgetAll = (now = new Date()) => setSignals((s) => ({ ...s, opens: [], searches: [], since: now.toISOString() }));
export const restQuestion = (id: string, days: number, now = new Date()) =>
  setSignals((s) => ({ ...s, rest: { ...s.rest, [id]: new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10) } }));
