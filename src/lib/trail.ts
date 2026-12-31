// The student's trail through the app: every screen they opened, in order, tabs included, so Back always returns to the
// screen they were on before (Shourya, 30 Dec 2026). Until build 112 a tab, or a link to a tab ("My colleges" on an exam
// page), threw the trail away and Back went to Home.
import type { Screen } from '../components/ui';

/** visit numbers this opening of the screen (lib/visit.tsx). tab: opened as a bottom tab, so the bar shows. link: a tab
 *  opened by a link inside another screen, so it gets a Back arrow too. */
export type Entry = Screen & { visit?: number; tab?: boolean; link?: boolean };

/** Older screens than this are dropped, oldest first. */
export const MAX_TRAIL = 25;

const TAB_NAMES = new Set(['home', 'colleges', 'exams', 'scholarships', 'noticed', 'chat']);
/** The trail always starts on a tab, so its last Back never leads nowhere: Home goes under anything else. */
const rooted = (st: Entry[]): Entry[] => (TAB_NAMES.has(st[0].name) ? (st[0].tab ? st : [{ ...st[0], tab: true }, ...st.slice(1)]) : [{ name: 'home', visit: newVisit(), tab: true }, ...st]);
const capped = (st: Entry[]): Entry[] => (st.length > MAX_TRAIL ? rooted(st.slice(-MAX_TRAIL + 1)) : st);

let last = 0;
export const newVisit = () => ++last;
/** Numbers a restored trail, so later visits never reuse one of its numbers. */
export const numbered = (list: Entry[]): Entry[] => rooted(list.map((e) => ({ ...e, visit: newVisit() })));

export const pushed = (st: Entry[], s: Screen): Entry[] => capped([...st, { ...s, visit: newVisit() }]);

/** A bottom tab. Tapping the tab the student is on starts it afresh and adds no step for Back. */
export function tabbed(st: Entry[], s: Screen, link = false): Entry[] {
  const top = st[st.length - 1];
  const e: Entry = { ...s, visit: newVisit(), tab: true, ...(link ? { link: true } : {}) };
  if (!link && top?.tab && top.name === s.name) return [...st.slice(0, -1), top.link ? { ...e, link: true } : e];
  return capped([...st, e]);
}

/** A link from a message (WhatsApp, a notification) opened while the app was in use: its page goes on top of where the
 *  student was. On a cold start there is no trail to keep, so the page's own tab goes under it. */
export function linked(st: Entry[] | null, screens: Screen[]): Entry[] {
  if (!st?.length) return numbered(screens);
  const page = screens[screens.length - 1];
  const top = st[st.length - 1];
  if (same(top, page)) return st;
  return TAB_NAMES.has(page.name) ? tabbed(st, page, true) : pushed(st, page);
}

/** Is it the same screen about the same thing? */
export function same(a: Screen, b: Screen): boolean {
  const bare = ({ visit: _v, tab: _t, link: _l, ...x }: Entry) => JSON.stringify(Object.entries(x).filter(([, v]) => v !== undefined).sort());
  return bare(a) === bare(b);
}

/** The tab the bar marks as open. */
export const showsTabs = (st: Entry[]) => st.length === 1 || !!st[st.length - 1]?.tab;
