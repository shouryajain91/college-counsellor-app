import { canUse } from './plan';
import { getState, setState } from './store';
import type { AppState } from './types';

type Kind = 'exams' | 'colleges' | 'scholarships';
const listOf = (s: AppState, kind: Kind) => (s.follows[kind] ?? []) as (string | number)[];

/** Follows or unfollows an exam, a college or a scholarship. Returns 'limit' when the free plan has no alerts left. */
export function toggleFollow(kind: Kind, key: string | number): 'on' | 'off' | 'limit' {
  const s = getState();
  if (listOf(s, kind).includes(key)) {
    setState((x) => ({ ...x, follows: { ...x.follows, [kind]: listOf(x, kind).filter((k) => k !== key) } }));
    return 'off';
  }
  if (!canUse(s, 'alerts')) return 'limit';
  setState((x) => ({ ...x, follows: { ...x.follows, [kind]: [...listOf(x, kind), key] } }));
  return 'on';
}

/** Turns alerts on for an exam or college if they aren't on yet. 'limit' when the free plan has no alerts left. */
export function followOn(kind: 'exams' | 'colleges', key: string | number): 'on' | 'already' | 'limit' {
  if ((getState().follows[kind] as (string | number)[]).includes(key)) return 'already';
  return toggleFollow(kind, key) === 'limit' ? 'limit' : 'on';
}

/** Turns alerts off for an exam or college if they are on. */
export function followOff(kind: 'exams' | 'colleges', key: string | number): void {
  if ((getState().follows[kind] as (string | number)[]).includes(key)) toggleFollow(kind, key);
}

/** Shortlists a college or takes it off. Shortlisting also turns on its alerts and taking it off stops them
 *  (Shourya 15 Dec 2026). Returns whether it is now shortlisted. */
export function toggleShortlist(id: number): boolean {
  const on = !getState().shortlist.includes(id);
  setState((x) => ({ ...x, shortlist: on ? [...x.shortlist, id] : x.shortlist.filter((k) => k !== id) }));
  if (on) followOn('colleges', id); else followOff('colleges', id);
  return on;
}

/** Shortlists a college and leaves its alerts as they are, for a place that asks about them next (components/Guide.tsx). */
export const shortlistQuiet = (id: number) => setState((x) => (x.shortlist.includes(id) ? x : { ...x, shortlist: [...x.shortlist, id] }));

/** The toast after a shortlist tap: says whether alerts came with it. */
export function shortlistToast(id: number): string {
  const on = toggleShortlist(id);
  if (!on) return 'Removed from shortlist. Its alerts are off.';
  return getState().follows.colleges.includes(id)
    ? 'Added to your shortlist. You will get its alerts.'
    : 'Added to your shortlist. Your free alerts are used up, so alerts for it are off.';
}

/** Adds a college to the compare tray or takes it out. 'full' when three are already picked. */
export function toggleCompare(id: number): 'on' | 'off' | 'full' {
  const list = getState().compare ?? [];
  if (list.includes(id)) {
    setState((x) => ({ ...x, compare: (x.compare ?? []).filter((k) => k !== id) }));
    return 'off';
  }
  if (list.length >= 3) return 'full';
  setState((x) => ({ ...x, compare: [...(x.compare ?? []), id] }));
  return 'on';
}
