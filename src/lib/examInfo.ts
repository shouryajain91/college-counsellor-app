// What an exam opens up, for the exam page and the onboarding exam picker (tester, 21 Dec: "Info around 245 colleges
// accept this exam, tough, easy, similar to JEE etc will help deciding which to take. Abhi its just dates").
// Every line here comes from college-finder's own data, never from a guess:
//  - how many colleges take it: each college's accepted exams (admission pages, not NRI-only seats) plus colleges with
//    closing ranks on the exam's counselling routes, active colleges, same-name duplicates once
//  - example colleges: those with closing ranks for the exam first, then best NIRF rank for the stream
//  - how hard: only for a rank exam with closing ranks at 5+ colleges: the rank by which General seats at half of
//    those colleges were gone, and what share of the students who take it that is (exams.pool)
//  - colleges that also take another exam: shared colleges, counted
// The bundled copy (data/exam-overview.json, pulled 22 Dec) works offline; the read-only rpc exam_overview, when the
// server has it, replaces it with fresh numbers (lib/live.ts loadExamOverview).
import { closedToViewer } from './women';
import raw from '../data/exam-overview.json';
import { collegeById, data, EXAM_INPUTS, examByName } from './data';
import { shortName } from './names';
import { pageOf } from './joined';
import { NIRF_ORDER, nirfOf, nirfSortKey } from './nirf';
import { examStreams, openTest, otherField, type Stream } from './streams';
import type { College } from './types';

export interface OverviewCollege { id: number; name: string; city: string; state: string; /** has closing ranks for this exam */ k?: number }
export interface ExamOverview {
  /** Colleges in the app that take the exam. */
  n: number;
  top?: OverviewCollege[];
  /** Other exams the same colleges take, with how many of them. */
  also?: { e: string; n: number }[];
  /** route: the main counselling route; median: the rank by which General seats at half of `colleges` were gone. */
  hard?: { route: string; year: number; colleges: number; median: number; /** home-state seats only: the route has no others */ home?: number };
}

const bundled = (raw as unknown as { at: string; exams: Record<string, ExamOverview> }).exams;
/** Fresh copies read from the server this session (or saved on the phone), by exam name. */
const live = new Map<string, ExamOverview>();

export function setLiveOverview(exam: string, o: ExamOverview | null | undefined) {
  if (o && typeof o.n === 'number') live.set(exam, o);
}
export const examOverview = (exam: string): ExamOverview | null => onePage(live.get(exam) ?? bundled[exam] ?? null);
/** Its colleges once each, on the page they have now. */
function onePage(o: ExamOverview | null): ExamOverview | null {
  if (!o?.top || o.top.every((x, i) => pageOf(x.id) === x.id && o.top!.findIndex((y) => pageOf(y.id) === x.id) === i)) return o;
  const top = new Map<number, OverviewCollege>();
  for (const x of o.top) { const id = pageOf(x.id), had = top.get(id); top.set(id, had ? { ...had, ...(x.k ? { k: 1 } : {}) } : { ...x, id }); }
  return { ...o, top: [...top.values()] };
}
/** Tests only. */
export const resetLiveOverview = () => live.clear();

/** The counselling routes whose cutoffs belong to this exam, main route first (what the rpc needs). */
export const routesOfExam = (exam: string): string[] => EXAM_INPUTS.find((x) => x.exam === exam)?.routes ?? [];

/** 14 lakh, 1.8 lakh, 60,000, 850. */
export function roughCount(n: number): string {
  if (n >= 100000) {
    const l = Math.round(n / 10000) / 10;
    return `${l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)} lakh`;
  }
  if (n >= 10000) return (Math.round(n / 1000) * 1000).toLocaleString('en-IN');
  if (n >= 1000) return (Math.round(n / 100) * 100).toLocaleString('en-IN');
  return String(n);
}

const COURSES: Record<Stream, string> = {
  Engineering: 'engineering (B.Tech, B.E.)',
  Medical: 'medicine (MBBS, BDS)',
  Design: 'design (B.Des)',
  Law: 'five-year law (BA LLB and similar)',
  Sciences: 'science (B.Sc, BS-MS)',
  Commerce: 'commerce and management (B.Com, BBA, IPM)',
};

/** "For engineering (B.Tech, B.E.)", with the student's own stream first when the exam serves several. */
export function whoFor(exam: string, mine?: Stream): string {
  const other = otherField(exam);
  if (openTest(exam)) return 'For any course, at colleges that take it';
  if (other) return `For ${other.toLowerCase()} courses`;
  const all = examStreams(exam);
  const list = mine && all.includes(mine) ? [mine, ...all.filter((s) => s !== mine)] : all;
  const parts = list.map((s) => COURSES[s]);
  return `For ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}`;
}

/** A College object for a college the overview names, using the app's own copy when it has one. */
function asCollege(x: OverviewCollege): College {
  return collegeById.get(x.id) ?? ({ id: x.id, name: x.name, city: x.city ?? '', state: x.state ?? '', tier: '', nirf: null, nirfBand: null, salaryLpa: null, placementPct: null, fee4yLakh: null, ownership: null, kind: '' } as College);
}

/** Up to `max` well-known colleges that take the exam: with closing ranks for it first, then best NIRF for the stream. */
export function exampleColleges(exam: string, stream: Stream, max = 4): College[] {
  const o = examOverview(exam);
  if (!o?.top?.length) return [];
  // The stream's own NIRF list before its fallbacks: AIIMS (Medical #1) before a dental college (Dental #1) for NEET.
  const key = (id: number) => {
    const r = nirfOf(id, stream);
    return r ? NIRF_ORDER[stream].indexOf(r.list) * 1000 + nirfSortKey(id, stream) : 99999;
  };
  const sorted = o.top.map((x, i) => ({ x, i }))
    .sort((a, b) => (b.x.k ? 1 : 0) - (a.x.k ? 1 : 0) || key(a.x.id) - key(b.x.id) || a.i - b.i);
  const out: College[] = [];
  const seen = new Set<string>();
  for (const { x } of sorted) {
    const c = asCollege(x);
    if (closedToViewer(c)) continue;
    const key = shortName(c).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seen.has(key)) continue; // "Miranda House" and "Miranda House (W)" are one college
    seen.add(key);
    out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

export interface ExamFacts {
  /** "1,583 colleges in the app take JEE Main" */
  colleges: string | null;
  who: string;
  /** "About 14 lakh students take it" */
  takers: string | null;
  /** How hard, from last year's closing ranks; null when the data can't say. */
  hard: string | null;
  /** Other exams the same colleges take, most shared first (only exams with a page in the app). */
  also: { exam: string; n: number }[];
}

export function examFacts(exam: string, mine?: Stream): ExamFacts {
  const o = examOverview(exam);
  const pool = examByName.get(exam)?.pool ?? null;
  const n = o?.n ?? 0;
  const colleges = n > 0 ? `${n.toLocaleString('en-IN')} ${n === 1 ? 'college' : 'colleges'} in the app ${n === 1 ? 'takes' : 'take'} ${exam}` : null;
  const takers = pool && pool > 0 ? `About ${roughCount(pool)} students take it` : null;
  let hard: string | null = null;
  const h = o?.hard;
  // A median past the number of students who take it means the two figures don't fit together: say nothing.
  if (h && h.colleges >= 5 && h.median > 0 && !(pool && h.median >= pool)) {
    const seats = h.home ? 'home-state General seats' : 'General seats';
    const base = `In ${h.year}, ${seats} at half of the ${h.colleges.toLocaleString('en-IN')} colleges with closing ranks were gone by rank ${h.median.toLocaleString('en-IN')}`;
    if (pool) {
      const pct = (h.median / pool) * 100;
      if (pct < 50) {
        const shown = pct < 1 ? Math.max(0.1, Math.round(pct * 10) / 10).toFixed(1) : String(Math.round(pct));
        hard = `${base}: that is the top ${shown}% of about ${roughCount(pool)} students.`;
      } else hard = `${base}: about ${Math.round(pct)}% of the ${roughCount(pool)} students who take it rank that high or better.`;
    } else hard = `${base}.`;
  }
  const known = new Set(data.exams.map((e) => e.name));
  const also = (o?.also ?? []).filter((a) => a.e !== exam && known.has(a.e) && a.n > 0).map((a) => ({ exam: a.e, n: a.n }));
  return { colleges, who: whoFor(exam, mine), takers, hard, also };
}

/** One short grey line for an exam tile in the onboarding picker: what it opens, from the same data. No dates.
 *  A college is named only when it is a sure example: it has closing ranks for the exam, it is the only college, or
 *  NIRF ranks it in a list that fits the stream. Otherwise the line gives the count. */
export function examTileLine(exam: string, stream: Stream): string | undefined {
  const o = examOverview(exam);
  if (!o || o.n <= 0) return undefined;
  const count = `${o.n.toLocaleString('en-IN')} ${o.n === 1 ? 'college takes' : 'colleges take'} it`;
  const first = exampleColleges(exam, stream, 1)[0];
  if (!first) return count;
  const sure = o.n === 1 || !!o.top?.find((x) => x.id === first.id)?.k || nirfOf(first.id, stream) != null;
  if (!sure) return count;
  const name = shortName(first);
  return o.n > 1 ? `${name} and ${(o.n - 1).toLocaleString('en-IN')} more` : name;
}
