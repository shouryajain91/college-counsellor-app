// The admission season a student is headed for (Shourya, 28 Dec 2026: "students who are in 11th will look for admission from
// April 2028 season and students who are in 12th right now will be looking for admission season 27-28.. hence the dates should
// be contextual to student"). A season is named by the year they join college: 2027 is 2027-28.
import type { Profile } from './types';

/** From the class they are in today. A school year starts in April. A Class 12 student joins that summer; from August on, the
 *  colleges' intake for that year is over, so Class 12 means the next one (the same turn as lib/cycleDates). */
export function seasonFor(classLevel: Profile['classLevel'] | undefined, now: Date = new Date()): number {
  const y = now.getFullYear(), m = now.getMonth();
  return classLevel === '11' ? (m >= 3 ? y + 2 : y + 1) : m >= 7 ? y + 1 : y;
}
/** Kept on the profile when they say their class, so it doesn't slip a year when the calendar turns. */
export const joinYear = (p: Pick<Profile, 'classLevel' | 'joinYear'> | null | undefined, now: Date = new Date()): number => p?.joinYear ?? seasonFor(p?.classLevel, now);
export const withClass = (p: Profile, classLevel: Profile['classLevel'], now: Date = new Date()): Profile => ({ ...p, classLevel, joinYear: seasonFor(classLevel, now) });
export const seasonWords = (y: number) => `${y}-${String(y + 1).slice(2)}`;
/** The seasons to pick from: the one Class 12 is headed for, the one after, and the one before for those already in college. */
export function seasonChoices(now: Date = new Date()): { value: number; label: string; sub: string }[] {
  const y = seasonFor('12', now);
  return [
    { value: y, label: seasonWords(y), sub: `Class 12 now, or finished it. Joining college in ${y}` },
    { value: y + 1, label: seasonWords(y + 1), sub: `Class 11 now. Joining college in ${y + 1}` },
    { value: y - 1, label: seasonWords(y - 1), sub: `Already joined a college in ${y - 1}` },
  ];
}
