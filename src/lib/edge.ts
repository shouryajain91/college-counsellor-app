// "Your edge" on Home, for a student with no score yet (Shourya, 30 Dec 2026: every student's dream college is the same, so
// start from the student). One college where the last seat goes much later to this student than to most, because of where
// they finish school and, for a girl, the seats kept for girls. It asks nothing: state, category, gender and branch are
// known from the sign-up. It is the advice Home opens with (lib/guide.ts), so the scholarship under it is about the same college.
import { tooDear, tooFar } from './affinity';
import { branchHeadline, inBranch, parseCourse } from './courses';
import { coursesByRow, cutoffsByCollege, data, dataVersion, ROUTE_EXAM, routeByName, rowKey } from './data';
import { fmtNum, todayISO } from './format';
import { shortName } from './names';
import { nirfSortKey } from './nirf';
import { examTimeline } from './notify';
import { homeStates } from './predict';
import { stageOf } from './progress';
import { branchName, pickedBranches } from './similar';
import { hasNumber } from './scores';
import { routeInStream, streamInfo, streamOf } from './streams';
import type { College, Course, Profile } from './types';

export interface Edge {
  c: College; route: string; exam: string; /** The branch in the student's words, and the course the numbers are for. */ branch: string; course: string | null; year: number;
  /** The last rank that got a seat: for this student, and for students from other states on seats open to all. */ mine: number; others: number;
  /** The seats behind it: kept for the state, or for girls from the state. */ girls: boolean;
}
/** How much later the seats must close before it is worth saying (the same bar as the first list, lib/starter.ts). */
const EDGE = 1.25;
const WOMEN = /\b(women|girls|mahila)\b/i;
/** Where the state a student counts for is where they pass class 12, not where they live. */
export const bySchool = (route: string) => /^(JoSAA|JAC Delhi|GGSIPU)/.test(route);

/** The plain course of the branch that both sides have, so the two numbers are about the same seat. */
function pair(home: Course[], other: Course[], p: Profile, key: string): [Course, Course] | null {
  const stream = streamOf(p), first = branchHeadline(home, 'rank', stream, key);
  const both = home.filter((x) => inBranch(x.n, stream, key) && !parseCourse(x.n).variant && other.some((y) => y.n === x.n)).sort((a, b) => a.v - b.v);
  const pick = both.find((x) => x.n === first?.n) ?? both[0];
  return pick ? [pick, other.find((y) => y.n === pick.n)!] : null;
}

function edgeAt(c: College, p: Profile): Edge | null {
  const stream = streamOf(p), rows = (cutoffsByCollege.get(c.id) ?? []).filter((r) => !r.e && r.k === p.category && routeInStream(r.r, stream) && routeByName.get(r.r)?.unit === 'rank');
  const key = pickedBranches(p)[0] ?? streamInfo(stream).headline.key, no = new Set(p.notTaking ?? []), school = p.domicile?.school?.c11_12;
  let best: Edge | null = null;
  for (const h of rows) {
    const exam = ROUTE_EXAM.get(h.r);
    if (h.q !== 'H' || !exam || !p.scores[exam] || no.has(exam) || (bySchool(h.r) && school && school !== c.state)) continue;
    const o = rows.find((r) => r.r === h.r && r.q === 'O') ?? rows.find((r) => r.r === h.r && r.q === 'A');
    if (!o) continue;
    const year = h.y ?? routeByName.get(h.r)!.year, courses = pair(coursesByRow.get(rowKey(h)) ?? [], coursesByRow.get(rowKey(o)) ?? [], p, key);
    // Without the course lists only the headline branch has a number.
    const plain = !courses && key === streamInfo(stream).headline.key && h.s != null && o.s != null ? [h.s, o.s] : null;
    if (!courses && !plain) continue;
    let mine = courses ? courses[0].v : plain![0];
    const others = courses ? courses[1].v : plain![1];
    const g = p.gender === 'female' && courses ? (data.girls ?? []).find((x) => x.c === c.id && x.r === h.r && x.k === p.category && x.q === 'H' && x.n === courses[0].n) : undefined;
    const girls = !!g && g.v > mine; if (girls) mine = g!.v;
    if (mine / others >= EDGE && mine / others > (best ? best.mine / best.others : 0)) best = { c, route: h.r, exam, branch: branchName(stream, key), course: courses ? courses[0].n : null, year, mine, others, girls };
  }
  return best;
}

let last: { p: Profile; v: number; out: Edge[] } | null = null;
/** The student's edges, the one that says most first: colleges in the top 100 before the rest, then a well-ranked college with a wide gap. */
export function edgesFor(p: Profile): Edge[] {
  if (last?.p !== p || last.v !== dataVersion) last = { p, v: dataVersion, out: build(p) };
  return last.out;
}
function build(p: Profile): Edge[] {
  if (scored(p)) return [];
  const homes = homeStates(p), stream = streamOf(p), rank = (id: number) => nirfSortKey(id, stream), worth = (e: Edge) => (rank(e.c.id) <= 100 ? 10 : 0) + Math.log(e.mine / e.others) / (1 + rank(e.c.id) / 100);
  // An easy seat at a college with no rank to its name is no news, and a women's college is only for girls.
  return data.colleges.filter((c) => homes.includes(c.state) && rank(c.id) <= 300 && (p.gender === 'female' || !WOMEN.test(c.name)) && !tooFar(c, p) && !(c.fee4yLakh != null && tooDear(c, p)))
    .flatMap((c) => { const e = edgeAt(c, p); return e ? [e] : []; }).sort((a, b) => worth(b) - worth(a)).slice(0, 3);
}
/** The edge at one college they already chose or that fits what they told me, if there is one. */
export const edgeOf = (c: College, p: Profile): Edge | null => (scored(p) || !homeStates(p).includes(c.state) || (p.gender !== 'female' && WOMEN.test(c.name)) ? null : edgeAt(c, p));
const scored = (p: Profile) => Object.values(p.scores).some(hasNumber);

/** Said in a sentence, for whoever reads the advice without the bars. */
export function edgeWords(e: Edge, p: Profile): { head: string; line: string } {
  return { head: `${shortName(e.c)} is easier for you to get into than for most`, line: `The last ${e.branch} seat in ${e.year} went to ${rankWord(e, p)} ${fmtNum(e.mine)} for ${groupOf(e, p)}, and ${fmtNum(e.others)} for ${e.girls ? 'other states, on seats open to all' : 'students from other states'}.` };
}
/** JoSAA ranks each category apart. */
export const rankWord = (e: Edge, p: Profile) => (p.category !== 'OPEN' && e.route.startsWith('JoSAA') ? `${p.category} rank` : 'rank');
export const groupOf = (e: Edge, p: Profile) => `${p.category === 'OPEN' ? '' : `${p.category} `}${e.girls ? 'girls' : 'students'} from ${e.c.state}`;

export interface Early { close: string; closeConf: string; result: string; resultConf: string }
/** An exam's form that shuts before the student sees a result from the sitting before it: waiting for that result loses the next try. */
export function earlyClose(p: Profile, exam: string, today = todayISO()): Early | null {
  if (!p.scores[exam] || stageOf(p.scores[exam]) === 'result' || p.notTaking?.includes(exam)) return null;
  const dates = examTimeline(exam), close = dates.find((x) => x.kind === 'apply_close' && x.date >= today), sat = !!close && dates.some((x) => x.kind === 'exam' && x.date < close.date);
  const result = sat ? dates.find((x) => x.kind === 'result' && x.date > close!.date) : undefined;
  // An estimated date can't carry a warning.
  return close && result && [close, result].every((x) => x.conf === 'exact' || x.conf === 'tentative') ? { close: close.date, closeConf: close.conf, result: result.date, resultConf: result.conf } : null;
}
