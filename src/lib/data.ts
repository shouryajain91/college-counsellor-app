import raw from '../data/dataset.json';
import type { College, Cutoff, Dataset, Exam, Route } from './types';

export const data = raw as unknown as Dataset;
/** A copy of the bundled sample, kept so the app can go back to it if live data turns out bad. */
export const bundled: Dataset = { ...data };

export const collegeById = new Map<number, College>();
export const routeByName = new Map<string, Route>();
export const examByName = new Map<string, Exam>();
export const cutoffsByCollege = new Map<number, Cutoff[]>();

export const STATES: string[] = [];

/** Rebuilds the lookups after the data changes (for example when live data arrives). */
export function reindex() {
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
  STATES.splice(0, STATES.length, ...[...new Set(data.colleges.map((c) => c.state).filter(Boolean))].sort());
}
reindex();
export const ALL_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Pondicherry', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** Exams a student can enter a score for, what kind of score, and which counselling routes it feeds. */
export const EXAM_INPUTS: { exam: string; kind: 'rank' | 'percentile' | 'mark' | 'score'; hint: string; routes: string[] }[] = [
  { exam: 'JEE Main', kind: 'rank', hint: 'CRL rank (add percentile too for Maharashtra seats)', routes: ['JoSAA (NIT/IIIT/GFTI)', 'JAC Delhi', 'GGSIPU', 'UPTAC', 'MMMUT', 'JAC Chandigarh', 'Maharashtra CAP (AI, JEE Main)'] },
  { exam: 'JEE Advanced', kind: 'rank', hint: 'CRL rank', routes: ['JoSAA (IIT)'] },
  { exam: 'BITSAT', kind: 'score', hint: 'Score out of 390', routes: ['BITSAT (own test)'] },
  { exam: 'MHT CET', kind: 'percentile', hint: 'Percentile', routes: ['Maharashtra CAP'] },
  { exam: 'KCET', kind: 'rank', hint: 'Rank', routes: ['KCET (KEA)'] },
  { exam: 'COMEDK', kind: 'rank', hint: 'Rank', routes: ['COMEDK'] },
  { exam: 'TG EAPCET', kind: 'rank', hint: 'Rank', routes: ['TG EAPCET'] },
  { exam: 'KEAM', kind: 'rank', hint: 'Rank', routes: ['KEAM'] },
  { exam: 'WBJEE', kind: 'rank', hint: 'Rank', routes: ['WBJEE'] },
  { exam: 'TNEA', kind: 'mark', hint: 'Cutoff mark out of 200', routes: ['TNEA'] },
  { exam: 'UCEED', kind: 'rank', hint: 'Rank', routes: ['UCEED'] },
  { exam: 'MET', kind: 'rank', hint: 'Manipal MET rank', routes: ['MET (own test)'] },
  { exam: 'SRMJEEE', kind: 'rank', hint: 'Rank', routes: ['SRMJEEE (own test)'] },
  { exam: 'AEEE', kind: 'rank', hint: 'Amrita AEEE rank', routes: ['AEEE (own test)'] },
];
export const ROUTE_EXAM = new Map<string, string>();
for (const e of EXAM_INPUTS) for (const r of e.routes) ROUTE_EXAM.set(r, e.exam);

export const BRANCHES = ['Computer Science', 'Electronics', 'Electrical', 'Mechanical', 'Civil', 'Chemical', 'Design', 'Any'];
