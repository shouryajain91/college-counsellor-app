// Colleges where none of the student's picked branches is within reach but another branch is: a B.Tech seat for them,
// in a branch they didn't ask for. Both lists mark these and let the student keep or leave them out.
import { cutoffsByCollege } from './data';
import { rowView } from './cutoffs';
import { chanceFor, type Prediction } from './predict';
import { branchCut, branchName, inSameGroup, pickedBranches } from './similar';
import { routeStream, streamInfo, streamOf } from './streams';
import type { Profile } from './types';

/** The course within reach when only another branch is, or null: in a picked branch, no picked branch, or not known. */
export function otherBranchOnly(p: Profile, m: Prediction): string | null {
  const keys = pickedBranches(p);
  if (m.someCourse) { // only some course is in reach (lib/why.ts matches): marked unless no branch was picked or it is a picked one,
    if (!keys.length) return null; // as on the choice-filling list
    const name = m.anyName ?? 'another branch';
    return keys.some((key) => inSameGroup(name, routeStream(m.route), key)) ? null : name;
  }
  if (!keys.length || m.anyChance === 'Unlikely') return null;
  const row = cutoffsByCollege.get(m.college.id)?.find((r) => r.r === m.route && r.k === m.category && r.q === m.quota);
  if (!row) return null;
  const stream = routeStream(row.r);
  const listed = rowView(row).courses.length > 0;
  for (const key of keys) {
    // Summary rows only know the headline branch; any other picked branch there is unknown, so nothing is marked.
    if (!listed && key !== streamInfo(stream).headline.key) return null;
    const b = branchCut(row, key);
    if (b.v != null && chanceFor(m.unit, m.mine, b.v) !== 'Unlikely') return null;
  }
  const name = m.anyName ?? 'another branch';
  return keys.some((key) => inSameGroup(name, stream, key)) ? null : name;
}

/** The student's first picked branch, as the lists name it. */
export function firstBranch(p: Profile): string {
  const k = pickedBranches(p)[0];
  return k ? branchName(streamOf(p), k) : 'your picked branch';
}
