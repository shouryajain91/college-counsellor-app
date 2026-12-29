// Colleges that were listed twice now have one page. What a student saved under the page that went (shortlist, follows,
// applications, choice list, compare) is moved to the page that stays. src/data/joined.json: page that went -> page that stays.
import raw from '../data/joined.json';
import type { AppState } from './types';

const to = raw as Record<string, number>;

/** The page this college has now. */
export const pageOf = (id: number): number => to[String(id)] ?? id;

const list = (ids: number[]): number[] => (Array.isArray(ids) && ids.some((x) => pageOf(x) !== x) ? [...new Set(ids.map(pageOf))] : ids);

/** The same saved data with every college on the page it has now. Unchanged data comes back as it was. */
export function onCurrentPages(s: AppState): AppState {
  const out = { ...s };
  if (s.shortlist) out.shortlist = list(s.shortlist);
  if (s.compare) out.compare = list(s.compare);
  if (s.follows?.colleges) {
    const colleges = list(s.follows.colleges);
    if (colleges !== s.follows.colleges) out.follows = { ...s.follows, colleges };
  }
  if (s.choices?.items?.some((x) => pageOf(x.c) !== x.c)) {
    out.choices = { ...s.choices, items: s.choices.items.map((x) => ({ ...x, c: pageOf(x.c) })) };
  }
  if (s.profile?.applications?.some((a) => pageOf(a.c) !== a.c)) {
    const seen = new Set<number>();
    // Newest first, as they are kept: the first one for a college wins.
    const applications = s.profile.applications.map((a) => ({ ...a, c: pageOf(a.c) })).filter((a) => !seen.has(a.c) && !!seen.add(a.c));
    out.profile = { ...s.profile, applications };
  }
  return out;
}
