// How a college's course list is written for students: seats and fee for each course, and how sure each figure is.
import { feeAmount, fmtYears } from './fees';
import type { OfferedCourse } from './live';

// Only official figures carry a word; "listed online" on every line was noise (tester, 21 Dec). The page's
// footnote says where unmarked figures come from.
const SURE = { official: ', official', listed: '' } as const;

/** "60 seats" with its year and how sure, or null when no seat figure is known. */
export function seatsText(c: OfferedCourse): string | null {
  if (c.s == null || !c.sc) return null;
  return `${c.s.toLocaleString('en-IN')} seats${c.sy ? ` (${c.sy})` : ''}${SURE[c.sc]}`;
}

/** "₹1.2L a year, ₹4.8L for 4 years" with how sure, or null when no fee is known. */
export function feeText(c: OfferedCourse): string | null {
  if (!c.fc || (c.f == null && c.ft == null)) return null;
  const parts: string[] = [];
  if (c.f != null && c.f > 0) parts.push(`${feeAmount(c.f / 100000)} a year`);
  if (c.ft != null && c.ft > 0) parts.push(`${feeAmount(c.ft)}${c.y ? ` for ${fmtYears(c.y)} years` : ' in all'}`);
  if (!parts.length) return null;
  return `${parts.join(', ')}${c.fy ? ` (${c.fy})` : ''}${SURE[c.fc]}`;
}

/** Courses with a seat or fee figure first, then the rest, each group in name order. */
export function sortOffered(list: OfferedCourse[]): OfferedCourse[] {
  const known = (c: OfferedCourse) => (seatsText(c) || feeText(c) ? 0 : 1);
  return [...list].sort((a, b) => known(a) - known(b) || a.n.localeCompare(b.n));
}
