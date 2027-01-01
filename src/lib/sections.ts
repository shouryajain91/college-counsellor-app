// One page for a college that teaches in more than one section (Engineering, Commerce, Law...). Before, each section had a
// page of its own, so a fee or salary on a page was always that section's. On one page they still have to be: a B.Com
// student must never see the B.Tech fee. Each section's own figures are kept here and put on the college for the student's
// section, so lists, budgets, compare and the page itself all read the right one.
import { data, reindex, setCutoffFilter } from './data';
import { routeInStream, type Stream } from './streams';
import type { College } from './types';

const MONEY = ['fee4yLakh', 'feeConf', 'feeYears', 'feeSrc', 'feeNote', 'tuitionYear', 'salaryLpa', 'placementPct'] as const;
type Money = Partial<Pick<College, (typeof MONEY)[number]>>;
/** One section's own figures at a college. What it does not have stays unknown: never another section's figure. */
export interface SectionRow extends Money { id: number; section: string; usp?: string[]; /** The cutoff routes that fill this section's seats. */ routes?: string[] }

let rows = new Map<number, Map<string, SectionRow>>();
let now: string | null = null;
/** Each college's figures before a section's were put on it. */
const before = new WeakMap<College, Money>();

const figures = (c: Money): Money => Object.fromEntries(MONEY.map((k) => [k, c[k]])) as Money;
function put(c: College, m: Money) {
  const to = c as unknown as Record<string, unknown>;
  for (const k of MONEY) {
    if (m[k] != null) to[k] = m[k];
    else if (k === 'fee4yLakh' || k === 'salaryLpa' || k === 'placementPct') to[k] = null;
    else delete to[k];
  }
}

/** Puts the student's section on the colleges that have more than one. Every other college stays as it is. */
export function applySections(colleges: College[] = data.colleges): void {
  for (const c of colleges) {
    const had = before.get(c), mine = rows.get(c.id);
    if (!mine) { if (had) { put(c, had); before.delete(c); } continue; }
    if (!had) before.set(c, figures(c));
    put(c, (now ? mine.get(now) : undefined) ?? before.get(c)!);
  }
}

/** The sections read from the server. None (an older server): every page works as before. */
export function setSections(list: SectionRow[] | null | undefined): void {
  rows = new Map();
  for (const r of list ?? []) {
    const at = rows.get(r.id) ?? new Map<string, SectionRow>();
    at.set(r.section, r);
    rows.set(r.id, at);
  }
  for (const [id, at] of rows) if (at.size < 2) rows.delete(id);
}

/** A B.Com student is told there is no cutoff here, never shown the B.Tech one: only the routes into their section count. */
setCutoffFilter((k) => {
  const at = now ? rows.get(k.c)?.get(now) : undefined;
  return !at || (at.routes ? at.routes.includes(k.r) : routeInStream(k.r, now as Stream));
});

/** The student's section changed (or the app started). */
export function setStudentSection(stream: string | null): void {
  if (stream === now) return;
  now = stream;
  if (rows.size) { applySections(); reindex(); }
}

/** True when this one page covers the section. */
export const hasSection = (id: number, stream: string): boolean => rows.get(id)?.has(stream) ?? false;
/** Every section on a college's one page; none for a college with one section. */
export const sectionsOf = (id: number): string[] => [...(rows.get(id)?.keys() ?? [])];
/** What stands out about the college for this section, when its own lines are known. */
export const sectionUsp = (id: number, stream: string): string[] | undefined => (hasSection(id, stream) ? rows.get(id)!.get(stream)!.usp ?? [] : undefined);
/** The student's own section here, when the page covers several and theirs is one of them. */
export const mySection = (id: number): string | null => (now && hasSection(id, now) ? now : null);
