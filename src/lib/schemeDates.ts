// One scheme's dates for the season the student joins college in, as days: when forms open, the last date to apply, and what
// comes after (scholarship_awards.after). Where the season's own dates aren't out, the last round's are moved on by whole
// years and marked tentative, like the ribbon (lib/scholarships.ts roundTag). The sheet, the Alerts screen and the phone
// reminders all read the dates here, so they never differ.
import { roundFor } from './scholarships';
import type { Scholarship } from './types';

export interface SchemeDate { /** YYYY-MM-DD */ date: string; /** Moved on from an earlier round, or only in the news. */ tentative: boolean }
export interface SchemeDates {
  opens?: SchemeDate; last?: SchemeDate; after: (SchemeDate & { what: string })[];
  /** The round the dates were moved on from ("2026-27"), when they were. */
  from?: string; news: boolean;
}
/** The round scholarship_awards.after belongs to. */
const AFTER_ROUND = 2026;
const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
/** The same day some years on; 29 February becomes the 28th. */
export function yearsOn(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number), last = new Date(y + n, m, 0).getDate();
  return `${y + n}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function schemeDates(s: Scholarship, season: number, now: Date = new Date()): SchemeDates {
  const none: SchemeDates = { after: [], news: false };
  const x = roundFor(s, season);
  if (!x || ['all_year', 'admission', 'varies', 'own', 'unknown'].includes(x.r.state)) return none;
  const start = Number(x.r.year.slice(0, 4)), { ahead } = x, news = x.r.basis === 'news';
  // The same turns as the ribbon: a season is over by June of the next year, and a likely round that would be past says nothing.
  if (!ahead && now >= new Date(start + 1, 5, 1)) return none;
  const on = (d?: string): SchemeDate | undefined => (isDay(d) ? { date: ahead ? yearsOn(d, ahead) : d, tentative: ahead > 0 || news } : undefined);
  const opens = on(x.r.opens), last = on(x.r.last);
  if (ahead && ((!opens && !last) || (last && last.date < iso(now)))) return none;
  const shift = season - AFTER_ROUND;
  const after = shift < 0 || start !== AFTER_ROUND ? [] : (s.awards?.after ?? [])
    .map((a) => ({ what: a.what, date: shift ? yearsOn(a.date, shift) : a.date, tentative: shift > 0 || a.basis === 'news' }))
    .filter((a) => !last || a.date > last.date).sort((a, b) => a.date.localeCompare(b.date));
  return { ...(opens ? { opens } : {}), ...(last ? { last } : {}), after, news, ...(ahead ? { from: x.r.year } : {}) };
}

/** Whether following it can bring a dated alert: not for what is given at admission, is open all
 *  year, or has its dates set by each state or by the student's own joining day. */
export function canFollow(s: Scholarship, season: number): boolean {
  const r = roundFor(s, season)?.r;
  if (r && ['all_year', 'admission', 'varies', 'own'].includes(r.state)) return false;
  return s.level !== 'college' || !!(r?.last || r?.opens);
}
