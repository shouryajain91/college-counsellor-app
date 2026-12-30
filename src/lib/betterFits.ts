// Colleges to look at beside the one on the page, each with the reason (30 Dec 2026). With a score: colleges where the
// student's branch is inside last year's cutoffs, or that cost what suits them. With none: good ones that are easier to
// get into. With no college, the best of their own list, for Home. Never more than three, and never one they ruled out.
import { overBy, tooDear, tooFar } from './affinity';
import { collegeVersus } from './collegeVersus';
import { courseLabel, inBranch } from './courses';
import { rowView } from './cutoffs';
import { cutoffsByCollege } from './data';
import { fmtNum } from './format';
import { feeWords } from './fees';
import { shortName } from './names';
import { nirfOf, nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { streamPool } from './pool';
import { homeStates, type Prediction } from './predict';
import { passes } from './getIn';
import { streamInfo, streamOf } from './streams';
import type { College, Cutoff, Profile } from './types';

export interface Fit { c: College; why: string; /** The course that is in reach there. */ course?: string }
export const rowOf = (m: Prediction): Cutoff | undefined => (cutoffsByCollege.get(m.college.id) ?? []).find((r) => r.r === m.route && r.k === m.category && r.q === m.quota);

/** The most wanted course of a branch that the student's number reaches in this row, whatever the college calls it. */
export function bestInBranch(row: Cutoff, p: Profile, branch: string, mine: number): { name: string; v: number } | null {
  const { courses, unit, s, sn } = rowView(row);
  // Only the summary is known: its headline course (computer science) still says something about that branch.
  if (!courses.length) return s != null && branch === streamInfo(streamOf(p)).headline.key && passes(unit, mine, s) ? { name: sn ?? branch, v: s } : null;
  const c = courses.filter((x) => inBranch(x.n, streamOf(p), branch) && passes(unit, mine, x.v)).sort((x, y) => (unit === 'rank' ? x.v - y.v : y.v - x.v))[0];
  return c ? { name: courseLabel(c.n, false), v: c.v } : null;
}
/** Without the closing ranks: the page above may show another category or branch, and two numbers would not agree. */
export const brief = (s: string) => s.split(/(?<=\.) (?=[A-Z])/).filter((x) => !/^(Through|Both are|Last year) /.test(x)).join(' ');
const place = (c: College, p: Profile) => { const n = nirfOf(c.id, streamOf(p))?.badge; return n ? `${n}. ` : ''; };

export function betterFits(p: Profile, c: College | null, matches: Prediction[], opts: { cheaper?: boolean; max?: number } = {}): Fit[] {
  const stream = streamOf(p), max = opts.max ?? 3, rank = (x: College) => nirfSortKey(x.id, stream), branch = p.branches.find((b) => b !== 'Any'), homes = homeStates(p);
  const ok = (x: College) => x.id !== c?.id && !tooFar(x, p) && !tooDear(x, p) && (!opts.cheaper || (x.fee4yLakh != null && x.feeConf !== 'estimate' && !overBy(x, p) && x.fee4yLakh < (c?.fee4yLakh ?? 999)));
  // Close to home and close to this one first, then by standing.
  const near = (x: College) => rank(x) - (x.state === c?.state ? 40 : 0) - (homes.includes(x.state) ? 40 : 0);
  // Their own number decides whenever there is one, also when this college takes another exam.
  if (matches.length) {
    const out: Fit[] = [];
    for (const m of matches.filter((x) => ok(x.college) && !x.estimated && x.anyChance !== 'Unlikely').sort((a, b) => near(a.college) - near(b.college)).slice(0, 120)) {
      const row = rowOf(m); if (!row) continue;
      const got = branch ? bestInBranch(row, p, branch, m.mine) : null;
      if (branch ? !got : m.chance !== 'Safe' && m.chance !== 'Good') continue;
      out.push({ c: m.college, ...(got ? { course: got.name } : {}), why: `${place(m.college, p)}${got ? `${got.name} closed at ${fmtNum(got.v)}, and you have ${fmtNum(m.mine)}.` : 'Your number is inside last year\'s cutoffs.'}${opts.cheaper ? ` It costs ${feeWords(m.college.fee4yLakh!)}.` : ''}` });
      if (out.length === max) break;
    }
    return out;
  }
  if (!c) return [];
  const exams = new Set([...Object.keys(p.scores), ...examsForCollege(c.id)]);
  const pool = streamPool(stream).filter((x) => ok(x) && rank(x) < 300 && examsForCollege(x.id).some((e) => exams.has(e))).sort((a, b) => near(a) - near(b)).slice(0, 14);
  const out: Fit[] = [];
  for (const x of pool) {
    if (opts.cheaper) { out.push({ c: x, why: `${place(x, p)}It costs ${feeWords(x.fee4yLakh!)}, which is inside what suits you.` }); if (out.length === max) break; continue; }
    const v = collegeVersus(p, x.id, c.id);
    if (!v || v.examOnly || v.dir >= 0) continue;
    out.push({ c: x, why: brief(`${v.head}. ${v.why}`) });
    if (out.length === max) break;
  }
  return out;
}
export const namesOf = (l: Fit[]) => l.map((x) => shortName(x.c));
