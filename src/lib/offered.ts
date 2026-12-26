// How a college's course list is written for students: seats and fee for each course, and how sure each figure is.
import { feeAmount, fmtYears } from './fees';
import type { OfferedCourse } from './live';
import { inBranch } from './courses';
import { streamOf, type Stream } from './streams';
import type { Profile } from './types';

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

// ---- the course list on a college page, grouped (tester, 21 Dec: "visual presentation to be improved") ----------

/** Degree groups, tried on the listed degree first and then on the course name. */
const DEGREE_GROUPS: [RegExp, string][] = [
  [/ll\.?\s?b/i, 'Law (LLB)'],
  [/^(integrated|dual)|^bs-?ms|\+\s*m\.?\s?(tech|ba|des|ca|sc|s)\b|-\s?mca\b/i, 'Integrated and dual degrees'],
  [/^mbbs/i, 'MBBS'],
  [/^bds\b/i, 'BDS'],
  [/^b\.?\s?tech|^b\.?\s?e\.?(?=[\s/(]|$)|bachelor of (technology|engineering)/i, 'B.Tech / B.E.'],
  [/^b\.?\s?arch|bachelor of architecture/i, 'B.Arch'],
  [/^b\.?\s?des|bachelor of design/i, 'B.Des'],
  [/^b\.?\s?plan|bachelor of planning/i, 'B.Plan'],
  [/^b\.?\s?pharm|bachelor of pharmacy/i, 'B.Pharm'],
  [/^b\.?\s?sc|^bs\b|bachelor of science/i, 'B.Sc / BS'],
  [/^b\.?\s?com|bachelor of commerce/i, 'B.Com'],
  [/^bba|^bms\b|^bbm\b|bachelor of (business|management)/i, 'BBA / BMS'],
  [/^bca\b|bachelor of computer applications?/i, 'BCA'],
  [/^b\.?\s?a\.?(?=[\s(]|$)|bachelor of arts/i, 'BA'],
  [/^bfa\b|^bva\b|fine arts|visual arts/i, 'BFA / BVA'],
  [/^b\.?\s?voc/i, 'B.Voc'],
];
/** Degree words that say nothing about the course. */
const VAGUE_DEGREE = /^(online|global|bachelor|b\.?|ug|)$/i;
export const OTHER_GROUP = 'Other courses';

const matchGroup = (s: string) => DEGREE_GROUPS.find(([re]) => re.test(s.trim()))?.[1] ?? null;

/** The degree group a course goes under: "B.Tech / B.E.", "B.Com", "Law (LLB)"... */
export function degreeGroup(c: Pick<OfferedCourse, 'd' | 'n'>): string {
  const d = (c.d ?? '').trim();
  return (d && matchGroup(d)) || matchGroup(c.n) || (d && !VAGUE_DEGREE.test(d) ? d : OTHER_GROUP);
}

/** The degrees each stream's students come for, used when their picked branch matches nothing here. */
const STREAM_GROUPS: Record<Stream, string[]> = {
  Engineering: ['B.Tech / B.E.'], Medical: ['MBBS', 'BDS'], Design: ['B.Des'], Law: ['Law (LLB)'],
  Sciences: ['B.Sc / BS'], Commerce: ['B.Com', 'BBA / BMS'],
};
/** Groups a picked branch may match in, so "Computer Science" for a science student never pulls in B.Tech CSE. */
function branchGroupOk(group: string, stream: Stream): boolean {
  if (stream === 'Engineering') return group === 'B.Tech / B.E.' || group === 'Integrated and dual degrees';
  if (stream === 'Law') return group === 'Law (LLB)';
  if (stream === 'Medical') return group === 'MBBS' || group === 'BDS';
  return !['B.Tech / B.E.', 'Law (LLB)', 'MBBS', 'BDS'].includes(group);
}

export interface OfferedGroups {
  /** The student's own courses, shown first and open; null when the college has none of them. */
  mine: { why: 'branch' | 'stream'; list: OfferedCourse[] } | null;
  /** Every other course under its degree, biggest group first. */
  groups: [string, OfferedCourse[]][];
}

/** Splits a college's courses into the student's own (their picked branches, else their stream's degrees) and the
 *  rest by degree. Order inside each part is kept (courses with figures first, from sortOffered). */
export function groupOffered(list: OfferedCourse[], profile: Pick<Profile, 'stream' | 'branches'> | null): OfferedGroups {
  const stream = streamOf(profile as Profile | null);
  const keys = (profile?.branches ?? []).filter((b) => b !== 'Any');
  const withGroup = list.map((c) => ({ c, g: degreeGroup(c) }));
  const byBranch = keys.length
    ? withGroup.filter(({ c, g }) => branchGroupOk(g, stream) && keys.some((k) => k === g || inBranch(c.n, stream, k)))
    : [];
  const mineSet = new Set((byBranch.length ? byBranch : withGroup.filter(({ g }) => STREAM_GROUPS[stream].includes(g))).map(({ c }) => c));
  const groups = new Map<string, OfferedCourse[]>();
  for (const { c, g } of withGroup) {
    if (mineSet.has(c)) continue;
    groups.set(g, [...(groups.get(g) ?? []), c]);
  }
  const sorted = [...groups.entries()].sort((a, b) => (a[0] === OTHER_GROUP ? 1 : 0) - (b[0] === OTHER_GROUP ? 1 : 0) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return { mine: mineSet.size ? { why: byBranch.length ? 'branch' : 'stream', list: list.filter((c) => mineSet.has(c)) } : null, groups: sorted };
}

/** The seat chip: "60 seats". Null when no seat figure is known. */
export function seatsChip(c: OfferedCourse): string | null {
  if (c.s == null || !c.sc || c.s <= 0) return null;
  return `${c.s.toLocaleString('en-IN')} seats`;
}

/** The fee chip: "₹1.2L a year", else the whole-course fee "₹4.8L for 4 years". Null when no fee is known. */
export function feeChipText(c: OfferedCourse): string | null {
  if (!c.fc) return null;
  if (c.f != null && c.f > 0) return `${feeAmount(c.f / 100000)} a year`;
  if (c.ft != null && c.ft > 0) return `${feeAmount(c.ft)}${c.y ? ` for ${fmtYears(c.y)} years` : ' in all'}`;
  return null;
}

/** Lowest and highest yearly fee across the list, for the summary at the top; null with fewer than one figure. */
export function yearlyFeeRange(list: OfferedCourse[]): string | null {
  const fees = list.filter((c) => c.fc && c.f != null && c.f > 0).map((c) => c.f!);
  if (!fees.length) return null;
  const lo = Math.min(...fees);
  const hi = Math.max(...fees);
  const a = feeAmount(lo / 100000);
  return lo === hi ? a : `${a} to ${feeAmount(hi / 100000)}`;
}
