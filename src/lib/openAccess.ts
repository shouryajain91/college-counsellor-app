// One switch that opens every premium feature to every student (27 Dec 2026), kept outside the app so it can be turned
// off without a new build: row 'premium_open' in the database's app_flags table (college-finder db/041).
//   on  -> true  (or no answer yet: a phone that has never reached the server starts open)
//   off -> false (the 7-day trial, the free plan's limits and the Premium page come back as they were)
// The last answer is saved on the phone for the next start. Nothing is written into a student's own plan, so turning it
// off leaves nobody on Premium who hadn't turned it on themselves.
import { useSyncExternalStore } from 'react';
import { LIVE_KEY, LIVE_URL } from './live';

const KEY = 'cc-premium-open';
const START = true;

function read(): boolean {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return v == null ? START : v === '1';
  } catch {
    return START;
  }
}

let open = read();
const listeners = new Set<() => void>();

export const premiumOpen = () => open;
export function setPremiumOpen(v: boolean) {
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* storage unavailable: holds until the app closes */ }
  if (v === open) return;
  open = v;
  listeners.forEach((l) => l());
}
/** Redraws the screen when the switch changes. */
export function usePremiumOpen(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, premiumOpen, premiumOpen);
}

/** Asks the server which way the switch is. Only a clear yes or no changes anything; offline, an error or a missing row
 *  leaves the last answer in place. Never throws. */
export async function refreshPremiumOpen(f: typeof fetch = fetch): Promise<void> {
  try {
    const res = await f(`${LIVE_URL}/app_flags?select=value&key=eq.premium_open`, { headers: { apikey: LIVE_KEY, Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) return;
    const rows = (await res.json()) as { value?: unknown }[];
    const v = Array.isArray(rows) ? rows[0]?.value : undefined;
    if (v === true || v === false) setPremiumOpen(v);
  } catch {
    // offline: keep the last answer
  }
}
