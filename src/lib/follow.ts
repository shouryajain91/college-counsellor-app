import { canUse } from './plan';
import { getState, setState } from './store';

/** Follows or unfollows an exam or college. Returns 'limit' when the free plan has no alerts left. */
export function toggleFollow(kind: 'exams' | 'colleges', key: string | number): 'on' | 'off' | 'limit' {
  const s = getState();
  const list = s.follows[kind] as (string | number)[];
  if (list.includes(key)) {
    setState((x) => ({ ...x, follows: { ...x.follows, [kind]: (x.follows[kind] as (string | number)[]).filter((k) => k !== key) } }));
    return 'off';
  }
  if (!canUse(s, 'alerts')) return 'limit';
  setState((x) => ({ ...x, follows: { ...x.follows, [kind]: [...(x.follows[kind] as (string | number)[]), key] } }));
  return 'on';
}

export function toggleShortlist(id: number): boolean {
  const on = !getState().shortlist.includes(id);
  setState((x) => ({ ...x, shortlist: on ? [...x.shortlist, id] : x.shortlist.filter((k) => k !== id) }));
  return on;
}
