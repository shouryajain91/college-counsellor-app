// Colleges and exams that make sense for a student even though they never picked the exam (Shourya, 30 Dec 2026: "show
// Anna university to Tamil nadu student even if he/she has not selected" its counselling, BITS to an engineering student
// without BITSAT). Their own state's exams come first, then exams open to all of India that lead to a well ranked college.
// Left out: exams they said they are not taking, another state's own exam, and forms that have closed for this year.
import { overBy, tooDear, tooFar } from './affinity';
import { collegeById, data, dataVersion, listVersion } from './data';
import { examOverview } from './examInfo';
import { todayISO } from './format';
import { examHomeState } from './homeStates';
import { nirfOf, nirfSortKey } from './nirf';
import { examsForCollege, examTimeline } from './notify';
import { runByGovt } from './owner';
import { streamPool } from './pool';
import { homeStates } from './predict';
import { examInput } from './scores';
import { examsOf, streamOf } from './streams';
import { notForThem } from './women';
import type { College, Profile } from './types';

/** State exams whose cutoffs in our data don't say so themselves. */
const STATE_OF: Record<string, string> = {
  'AP EAPCET': 'Andhra Pradesh', GUJCET: 'Gujarat', 'Assam CEE': 'Assam', 'CG PET': 'Chhattisgarh', JKCET: 'Jammu and Kashmir', HPCET: 'Himachal Pradesh', TJEE: 'Tripura', OJEE: 'Odisha',
  'MH CET Law': 'Maharashtra', 'AP LAWCET': 'Andhra Pradesh', 'TS LAWCET': 'Telangana', KLEE: 'Kerala', 'KSLU Law Admission Test': 'Karnataka', 'MAH B.Design CET': 'Maharashtra', 'MAH BBA CET': 'Maharashtra',
  'IPU CET BBA': 'Delhi', 'GGSIPU CET': 'Delhi', 'MAKAUT CET': 'West Bengal', 'Lucknow University UGET': 'Uttar Pradesh', 'Patna University UG Entrance': 'Bihar',
};
export const stateOfExam = (exam: string): string | null => STATE_OF[exam] ?? examHomeState(exam);
/** Whether a form can still be filled for the year this student joins. No dates yet counts as open. */
let closes: { v: number; exams: unknown; events: unknown; by: Map<string, string[]> } | null = null;
/** An exam's last dates to apply, read once until the data changes: every college on a list asks for them. */
function closing(exam: string): string[] {
  if (!closes || closes.v !== listVersion || closes.exams !== data.exams || closes.events !== data.events) closes = { v: listVersion, exams: data.exams, events: data.events, by: new Map() };
  const had = closes.by.get(exam) ?? examTimeline(exam).filter((i) => i.kind === 'apply_close').map((i) => i.date);
  closes.by.set(exam, had);
  return had;
}
export function formOpen(exam: string, p: Pick<Profile, 'classLevel'>, today = todayISO()): boolean {
  if (p.classLevel === '11') return true;
  const close = closing(exam);
  return !close.length || close.some((d) => d >= today);
}
/** Goes by class 12 marks, with no test to write (TNEA). */
export const byMarks = (exam: string) => examInput(exam)?.kind === 'mark';

/** Every exam that opens a college: the ones with cutoffs, and the ones whose list of well known colleges names it. */
export function examsOpening(id: number, among: string[]): string[] {
  const known = examsForCollege(id);
  return [...new Set([...known, ...among.filter((e) => examOverview(e)?.top?.some((x) => x.id === id))])];
}

/** Exams of their stream that are open to them and still open for forms, but neither picked nor turned down. */
function notPicked(p: Profile): string[] {
  const homes = homeStates(p), no = new Set(p.notTaking ?? []);
  return examsOf(streamOf(p)).filter((e) => !(e in p.scores) && !no.has(e) && e !== 'JEE Advanced' && (!stateOfExam(e) || homes.includes(stateOfExam(e)!)) && formOpen(e, p));
}
/** For the Exams tab: the same exams, and their state's own main exam even when we can't name a ranked college behind it. */
export function examIdeas(p: Profile): { exam: string; c?: College; n: number }[] {
  const w = worthFor(p), n = (e: string) => examOverview(e)?.n ?? 0;
  const own = notPicked(p).filter((e) => stateOfExam(e) && n(e) >= 20 && !w.some((x) => x.exam === e));
  return [...own.map((exam) => ({ exam, n: n(exam) })), ...w.map((x) => ({ exam: x.exam, c: x.c, n: n(x.exam) }))].slice(0, 3);
}

/** Within what they told us, going by a fee we know. An estimate isn't enough to send them after a new exam, except at a government college. */
const feesFit = (c: College, p: Profile) => {
  const known = c.fee4yLakh != null && c.feeConf !== 'estimate', limit = p.knows?.feesOk ?? p.budgetLakh;
  return !limit || (known ? !tooDear(c, p) : c.kind !== 'Private' && runByGovt(c));
};

export interface Worth { c: College; exam: string; why: string }
let last: { on: unknown[]; out: Worth[] } | null = null;
/** The best college behind each such exam, the most sensible exam first. fit: how well a college matches what they like, 0 to 1. */
export function worthFor(p: Profile, skip = new Set<number>(), fit?: (c: College) => number): Worth[] {
  const on = [p, dataVersion, todayISO(), [...skip].join(), !!fit];
  if (last && on.every((x, i) => x === last!.on[i])) return last.out;
  const stream = streamOf(p), mine = Object.keys(p.scores);
  const exams = notPicked(p);
  const reach = new Set<number>(), by = new Map<string, College[]>(), pool = new Set(streamPool(stream).map((c) => c.id));
  for (const e of mine) examOverview(e)?.top?.forEach((x) => reach.add(x.id));
  for (const id of pool) {
    const ex = examsForCollege(id);
    if (ex.some((e) => mine.includes(e))) reach.add(id);
    for (const e of ex) if (exams.includes(e)) by.set(e, [...(by.get(e) ?? []), collegeById.get(id)!]);
  }
  for (const e of exams) for (const x of examOverview(e)?.top ?? []) if (pool.has(x.id) && !by.get(e)?.some((c) => c.id === x.id)) by.set(e, [...(by.get(e) ?? []), collegeById.get(x.id)!]);
  const out: (Worth & { v: number })[] = [], used = new Set<number>();
  for (const e of exams) {
    const own = !!stateOfExam(e), rank = (c: College) => nirfSortKey(c.id, stream);
    const value = (c: College) => (rank(c) < 999 ? Math.max(0, 120 - rank(c)) : 0) + (own ? 200 : 0) + 50 * (fit?.(c) ?? 0) - (overBy(c, p) ? 25 : 0);
    const good = (by.get(e) ?? []).filter((c) => c && !skip.has(c.id) && !notForThem(c, p) && !tooFar(c, p) && feesFit(c, p) && rank(c) <= (own ? 300 : 100)).sort((a, b) => value(b) - value(a));
    // One they can't reach yet. Their own state's exam still counts when all its good colleges also take an exam they picked.
    const best = good.find((c) => !reach.has(c.id)) ?? (own ? good[0] : undefined);
    if (!best) continue;
    const badge = nirfOf(best.id, stream)?.badge, lead = badge ? `${badge}${own ? `, in ${best.state}` : ''}` : `In ${best.state}`;
    out.push({ c: best, exam: e, v: value(best), why: byMarks(e) ? `${lead}. Goes by class 12 marks through ${e}` : `${lead}. Takes ${e}, worth adding` });
  }
  const res = out.sort((a, b) => b.v - a.v).filter((x) => !used.has(x.c.id) && used.add(x.c.id)).map(({ v: _, ...x }) => x);
  last = { on, out: res };
  return res;
}
