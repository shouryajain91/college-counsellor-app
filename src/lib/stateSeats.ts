// Whether a college keeps seats for students of its own state, and through which counselling. Read from the
// cutoffs the app has: a Home State quota (NITs, some state colleges), or a state's own counselling whose seats
// go mainly to that state's students.
import { coursesByRow, cutoffsByCollege, collegeById } from './data';
import { seatState } from './sections';

/** State counselling routes in the cutoff data, and the state whose students they are mainly for. */
export const STATE_ROUTE: Record<string, string> = {
  'JAC Delhi': 'Delhi', GGSIPU: 'Delhi', UPTAC: 'Uttar Pradesh', MMMUT: 'Uttar Pradesh', HBTU: 'Uttar Pradesh',
  'JAC Chandigarh': 'Chandigarh', 'MP DTE': 'Madhya Pradesh', WBJEE: 'West Bengal', 'WBJEE (JEE Main seats)': 'West Bengal',
  'Maharashtra CAP': 'Maharashtra', 'KCET (KEA)': 'Karnataka', 'TG EAPCET': 'Telangana', 'AP EAPCET': 'Andhra Pradesh',
  KEAM: 'Kerala', TNEA: 'Tamil Nadu', 'Gujarat ACPC': 'Gujarat',
};

export interface StateSeats { state: string; routes: string[] }

/** The college's own state seats, or null when the app knows of none. withCourses also reads every course loaded
 *  for the college (its page), not only the cutoffs for the student's own exams (lists). */
export function stateSeatsOf(collegeId: number, withCourses = false): StateSeats | null {
  const c = collegeById.get(collegeId);
  if (!c?.state) return null;
  const rows: { r: string; q: string }[] = [...(cutoffsByCollege.get(collegeId) ?? [])];
  if (withCourses) for (const [k, list] of coursesByRow) if (k.startsWith(`${collegeId}|`) && list[0]) rows.push(list[0]);
  const routes = new Set<string>();
  for (const x of rows) if (x.q === 'H' || STATE_ROUTE[x.r] === seatState(c)) routes.add(x.r);
  return routes.size ? { state: seatState(c), routes: [...routes].sort() } : null;
}
