// Every exam a college accepts, for the "Exams that lead here" section (Shourya, 18 Dec: always show every exam route a college has).
// The cutoff lists only name the exams with published closings; a college's own admission pages often name more (Plaksha takes JEE Main, SAT or ACT).
import type { WayIn } from './howIn';
import { examsOf, examStreams, openTest, otherField, type Stream } from './streams';

/** One accepted exam from the database: e name, l in the app's exam list, n only for NRI / foreign seats,
 *  s only a step to another exam here (JEE Main at IITs, which only lets students sit JEE Advanced). */
export interface AcceptedExam { e: string; l: boolean; n: boolean; s?: boolean }

export interface ExamChips {
  /** Exams with their own page in the app: from cutoff lists plus the college's admission pages. */
  main: string[];
  /** The college's own tests, which have no exam page in the app. */
  own: string[];
  /** Exams the college takes only for NRI / foreign / international seats. */
  nri: string[];
}

/** An exam that opens this college to the student's stream. late: only for seats left after the main rounds. */
export interface NamedExam { e: string; late?: boolean }
const LATE = /special rounds|secondary channel|seats? (left|after)|vacant seats/i, NOT_ENTRY = /accepted for scholarships|not stated as admission|not tied to|step only|supernumerary|\bNRI\b|foreign|olympiad|IMOTC/i;
/** Olympiads open a door to a handful of students, so the advice doesn't send anyone after them. */
const OLYMPIAD = new Set(['INMO']);
const OTHER_COURSE = /^\W*(B\.?\s?Sc|BBA|BCA|BMS|B\.?\s?Com|B\.?\s?A\b|B\.?\s?Des|B\.?\s?Arch|B\.?\s?Plan|B\.?\s?Pharm|B\.?\s?Ed|LL|M\.|MBA|MCA|Diploma|Pharm|Other|4-year|Hotel|Fashion|ITEP)/i;
/** Does the way lead to a course of this stream? All its courses count, and the page's own stream is the student's. */
const leadsHere = (w: WayIn, stream: Stream) => {
  // An exam that belongs to another stream (NEET, a BBA test) needs the route to name this stream's degree; CUET, SAT and ACT serve any.
  const any = w.db === 'CUET UG' || openTest(w.db!) || examStreams(w.db!).includes(stream);
  if (!any) return stream === 'Engineering' && w.courses.some((c) => /B\.?\s?Tech|B\.\s?E\b/i.test(c));
  return w.allCourses || w.courses.some((c) => (stream === 'Engineering' ? /B\.?\s?Tech|B\.\s?E\b/i.test(c) || !OTHER_COURSE.test(c) : stream === 'Law' ? /LL\.?\s?B|law/i.test(c) : stream === 'Design' ? /des(ign|\b)|fashion/i.test(c) : false));
};
/** Every exam that is a way in for the student's stream, for the advice: from its accepted exams, and from its own
 *  admission routes where they name an exam of another stream for these courses (CUET for B.Tech). Shourya, 31 Dec 2026. */
export function doorExams(main: string[], ways: WayIn[], stream: Stream, nri: string[] = []): NamedExam[] {
  const out = new Map<string, NamedExam>();
  for (const e of main) if (!OLYMPIAD.has(e) && (otherField(e) ? openTest(e) : examStreams(e).includes(stream))) out.set(e, { e });
  if (stream !== 'Medical') for (const w of ways) {
    const uses = w.uses.filter((u) => !NOT_ENTRY.test(u.use ?? ''));
    if (w.kind !== 'exam' || !w.db || OLYMPIAD.has(w.db) || nri.includes(w.db) || !uses.length || (otherField(w.db) && !openTest(w.db)) || !leadsHere(w, stream)) continue;
    if (!out.has(w.db)) out.set(w.db, { e: w.db, ...(uses.every((u) => LATE.test(u.use ?? '')) ? { late: true } : {}) });
  }
  return [...out.values()];
}

const inStream = (e: string, stream: Stream) => examsOf(stream).includes(e) || examStreams(e).includes(stream) || otherField(e) != null;

/** Sort the exams for one college page. Exams outside the student's stream drop out, unless that leaves none. */
export function collegeExamChips(cutoffExams: string[], accepted: AcceptedExam[], stream: Stream): ExamChips {
  // a step-only exam (JEE Main at IITs) is no way in of its own (Shourya, 26 Dec 2026)
  const steps = new Set(accepted.filter((a) => a.s).map((a) => a.e));
  const all = [...new Set([...cutoffExams, ...accepted.filter((a) => a.l && !a.n).map((a) => a.e)])].filter((e) => !steps.has(e));
  const fit = all.filter((e) => inStream(e, stream));
  const main = fit.length ? fit : all;
  const seen = new Set(main);
  const own = [...new Set(accepted.filter((a) => !a.l && !a.n && !seen.has(a.e)).map((a) => a.e))];
  const nri = [...new Set(accepted.filter((a) => a.l && a.n && !seen.has(a.e)).map((a) => a.e))];
  return { main, own, nri };
}
