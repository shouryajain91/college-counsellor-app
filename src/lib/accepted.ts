// Every exam a college accepts, for the "Exams that lead here" section (Shourya, 18 Dec: always show every exam route a college has).
// The cutoff lists only name the exams with published closings; a college's own admission pages often name more (Plaksha takes JEE Main, SAT or ACT).
import { examsOf, examStreams, otherField, type Stream } from './streams';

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
