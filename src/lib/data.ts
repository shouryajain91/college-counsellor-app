import raw from '../data/dataset.json';
import collegeExams from '../data/college-exams.json';
import { estimateAll } from './estimate';
import { collegesShown, homeId, realState, recordsIn, rowsShown, schemesShown, sectionPage } from './sections';
import type { College, Course, Cutoff, Dataset, Exam, Route } from './types';

export const data = raw as unknown as Dataset;
/** A copy of the bundled sample, kept so the app can go back to it if live data turns out bad. */
export const bundled: Dataset = { ...data };

export const collegeById = new Map<number, College>();
export const routeByName = new Map<string, Route>();
export const examByName = new Map<string, Exam>();
export const cutoffsByCollege = new Map<number, Cutoff[]>();
/** Courses behind each cutoff row, keyed college|route|category|quota. */
export const coursesByRow = new Map<string, Course[]>();
export const rowKey = (x: { c: number; r: string; k: string; q: string }) => `${x.c}|${x.r}|${x.k}|${x.q}`;
/** Goes up every time the data changes, so derived values can be recomputed. */
export let dataVersion = 0;
/** The same, but not for one college's course list, which comes in each time a college page opens. For what rests on colleges,
 *  cutoffs, exams and dates alone. */
export let listVersion = 0;
/** Cutoffs the app estimated because none were published (lib/estimate.ts). */
export let estimatedRows: Cutoff[] = [];

function indexCourses(list: Course[]) {
  for (const c of list) {
    const k = rowKey(c);
    const rows = coursesByRow.get(k) ?? [];
    rows.push(c);
    coursesByRow.set(k, rows);
  }
}

/** Puts one college's course cutoffs in place of any it had (read live when its page opens). */
export function setCollegeCourses(collegeId: number, list: Course[]) {
  const routes = new Set(list.map((c) => c.r)), mine = rowsShown(list);
  data.courses = rowsShown([...recordsIn(data.courses ?? []).filter((c) => c.c !== collegeId || !routes.has(c.r)), ...list]);
  if (mine.length) for (const key of [...coursesByRow.keys()]) if (key.startsWith(`${homeId(collegeId)}|`) && routes.has(key.split('|')[1])) coursesByRow.delete(key);
  indexCourses(mine);
  dataVersion++;
}

export const STATES: string[] = [];

/** One spelling for each state: colleges come as both "Puducherry" and "Pondicherry", and the student's home state is
 *  picked from ALL_STATES below, so a mix would hide a student's own colleges. */
export function stateName(s: string): string { return /^puducherry$/i.test(s) ? 'Pondicherry' : s; }

/** Rebuilds the lookups after the data changes (for example when live data arrives). */
export function reindex() {
  // One page for a college with several sections (lib/sections.ts). The estimates are worked out from the separate records.
  const records = recordsIn(data.colleges), cuts = recordsIn(data.cutoffs);
  for (const c of records) { if (c.state) c.state = stateName(c.state); realState(c); }
  data.colleges = collegesShown(data.colleges);
  data.cutoffs = rowsShown(data.cutoffs);
  if (data.courses) data.courses = rowsShown(data.courses);
  if (data.girls) data.girls = rowsShown(data.girls);
  data.scholarships = schemesShown(data.scholarships);
  collegeById.clear();
  for (const c of data.colleges) collegeById.set(c.id, c);
  routeByName.clear();
  for (const r of data.routes) routeByName.set(r.name, r);
  examByName.clear();
  for (const e of data.exams) examByName.set(e.name, e);
  cutoffsByCollege.clear();
  for (const c of data.cutoffs) {
    const list = cutoffsByCollege.get(c.c) ?? [];
    list.push(c);
    cutoffsByCollege.set(c.c, list);
  }
  // Estimated rows go with the real ones on every screen, but never into data.cutoffs, so live data can replace the
  // real rows freely and the estimates are worked out again from whatever is current.
  estimatedRows = rowsShown(estimateAll(records, cuts, routeByName, collegeExams as Record<string, string[]>));
  for (const c of estimatedRows) {
    const list = cutoffsByCollege.get(c.c) ?? [];
    if (list.some((x) => x.r === c.r && x.k === c.k && x.q === c.q)) continue;
    list.push(c);
    cutoffsByCollege.set(c.c, list);
  }
  coursesByRow.clear();
  indexCourses(data.courses ?? []);
  dataVersion++; listVersion++;
  STATES.splice(0, STATES.length, ...[...new Set(data.colleges.map((c) => c.state).filter(Boolean))].sort());
}
reindex();

const takes = collegeExams as Record<string, string[]>;
/** The exams a college's own pages say it takes, for the student's section there. */
export const statedExams = (id: number): string[] | undefined => takes[String(sectionPage(id))];
export const ALL_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Pondicherry', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** Exams a student can enter a score for, what kind of score, and which counselling routes it feeds.
 *  Exams not listed here can still be picked, for dates and reminders, but have no cutoffs to compare with. */
export const EXAM_INPUTS: { exam: string; kind: 'rank' | 'percentile' | 'mark' | 'score'; hint: string; routes: string[]; max?: number }[] = [
  { exam: 'JEE Main', kind: 'rank', hint: 'CRL rank (add percentile too for Maharashtra seats)', routes: ['JoSAA (NIT/IIIT/GFTI)', 'JAC Delhi', 'GGSIPU', 'UPTAC', 'MMMUT', 'HBTU', 'JAC Chandigarh', 'MP DTE', 'WBJEE (JEE Main seats)', 'Maharashtra CAP (AI, JEE Main)'] },
  { exam: 'JEE Advanced', kind: 'rank', hint: 'CRL rank', routes: ['JoSAA (IIT)'] },
  { exam: 'BITSAT', kind: 'score', hint: 'Score out of 390', routes: ['BITSAT (own test)'], max: 390 },
  { exam: 'MHT CET', kind: 'percentile', hint: 'Percentile', routes: ['Maharashtra CAP'] },
  { exam: 'KCET', kind: 'rank', hint: 'Rank', routes: ['KCET (KEA)'] },
  { exam: 'COMEDK', kind: 'rank', hint: 'Rank', routes: ['COMEDK'] },
  { exam: 'TG EAPCET', kind: 'rank', hint: 'Rank', routes: ['TG EAPCET'] },
  { exam: 'AP EAPCET', kind: 'rank', hint: 'Rank', routes: ['AP EAPCET'] },
  { exam: 'KEAM', kind: 'rank', hint: 'Rank', routes: ['KEAM'] },
  { exam: 'WBJEE', kind: 'rank', hint: 'Rank', routes: ['WBJEE'] },
  { exam: 'TNEA', kind: 'mark', hint: 'Cutoff mark out of 200', routes: ['TNEA'] },
  { exam: 'GUJCET', kind: 'rank', hint: 'ACPC merit rank', routes: ['Gujarat ACPC'] },
  { exam: 'MET', kind: 'rank', hint: 'Manipal MET rank', routes: ['MET (own test)'] },
  { exam: 'SRMJEEE', kind: 'rank', hint: 'Rank', routes: ['SRMJEEE (own test)'] },
  { exam: 'AEEE', kind: 'rank', hint: 'Amrita AEEE rank', routes: ['AEEE (own test)'] },
  { exam: 'VITEEE', kind: 'rank', hint: 'Rank', routes: ['VITEEE (own test)'] },
  { exam: 'NEET UG', kind: 'rank', hint: 'All-India rank (AIR)', routes: ['MCC (NEET UG)'] },
  { exam: 'UCEED', kind: 'rank', hint: 'Rank', routes: ['UCEED'] },
  { exam: 'NID DAT', kind: 'rank', hint: 'Rank', routes: ['NID DAT'] },
  { exam: 'NIFT', kind: 'rank', hint: 'Rank', routes: ['NIFT'] },
  { exam: 'CLAT', kind: 'rank', hint: 'All-India rank', routes: ['CLAT'] },
  { exam: 'AILET', kind: 'rank', hint: 'Rank', routes: ['AILET'] },
  { exam: 'IISER IAT', kind: 'rank', hint: 'Rank', routes: ['IISER IAT', 'IISc BS (IAT)'] },
  { exam: 'CUET UG', kind: 'score', hint: 'Delhi University merit score out of 250', routes: ['DU CSAS (CUET UG)', 'DU CSAS B.Com (CUET UG)'], max: 250 },
  { exam: 'JIPMAT', kind: 'score', hint: 'Score out of 400', routes: ['JIPMAT'], max: 400 },
];
export const ROUTE_EXAM = new Map<string, string>();
for (const e of EXAM_INPUTS) for (const r of e.routes) ROUTE_EXAM.set(r, e.exam);

