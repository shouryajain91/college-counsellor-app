// What the lists that learn (lib/affinity.ts) remember beyond what the app already saves: only the student's own choices
// about them. No page, search, filter or tap is recorded (Shourya, 30 Dec 2026: ask the student to add a preference on the
// page instead of storing what they view). A preference they add is in their profile (lib/prefs.ts).
// It lives on this phone only, and "Delete my data on this phone" clears it (lib/store.ts resetState).
import { useSyncExternalStore } from 'react';

const KEY = 'college-counsellor:signals:v1';
export interface Signals {
  v: 1;
  /** The student turned the whole thing off: lists go back to the usual order. */
  off?: boolean;
  /** Leanings the student said are not them. */
  not: string[];
  /** Questions put off or answered here: id -> the day they may come back (YYYY-MM-DD). */
  rest: Record<string, string>;
  /** How often a topic was put off with "Not now". */
  skips?: Record<string, number>;
  /** Nothing said in a chat before this time counts: set by "Forget what I said in chats". */
  since?: string;
}
const fresh = (): Signals => ({ v: 1, not: [], rest: {} });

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

export const setAffinityOff = (off: boolean) => setSignals((s) => ({ ...s, off }));
export const notMe = (key: string) => setSignals((s) => ({ ...s, not: [...new Set([...s.not, key])] }));
export const meAfterAll = (key: string) => setSignals((s) => ({ ...s, not: s.not.filter((k) => k !== key) }));
/** Forget everything said in chats so far. Saved colleges and preferences stay: they are the student's own lists. */
export const forgetChats = (now = new Date()) => setSignals((s) => ({ ...s, since: now.toISOString() }));
export const restQuestion = (id: string, days: number, now = new Date()) =>
  setSignals((s) => ({ ...s, rest: { ...s.rest, [id]: new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10) } }));
