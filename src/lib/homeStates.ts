// A state's own counselling (UPTAC, JAC Delhi, MHT CET...) keeps most seats for students of that state. When a student
// picks one outside their home state, the app asks whether they also count as a student of that state.
import { collegeById, data, listVersion, ROUTE_EXAM } from './data';
import { homeStates } from './predict';
import type { Profile } from './types';
import { seatState } from './sections';

/** The state a route's home-state seats belong to, when they all sit in one state (JoSAA's spread over many: none). */
export function routeHomeState(route: string): string | null {
  const states = new Set<string>();
  for (const r of data.cutoffs) {
    if (r.r !== route || r.q !== 'H') continue;
    const c = collegeById.get(r.c);
    if (c) states.add(seatState(c));
    if (states.size > 1) return null;
  }
  return states.size === 1 ? [...states][0] : null;
}

// Lists ask this for every exam of every college, and working it out reads every cutoff, so each answer is kept until the data
// changes (Shourya, 2 Jan 2027: "the app is slow": it was most of the wait on Home and the map).
let kept: { v: number; rows: unknown; by: Map<string, string | null> } | null = null;
/** The state an exam's counselling belongs to, when every route it feeds is one state's. */
export function examHomeState(exam: string): string | null {
  if (!kept || kept.v !== listVersion || kept.rows !== data.cutoffs) kept = { v: listVersion, rows: data.cutoffs, by: new Map() };
  const had = kept.by.get(exam);
  if (had !== undefined) return had;
  const state = readHomeState(exam);
  kept.by.set(exam, state);
  return state;
}
function readHomeState(exam: string): string | null {
  const routes = [...ROUTE_EXAM].filter(([, e]) => e === exam).map(([r]) => r);
  if (!routes.length) return null;
  const states = routes.map(routeHomeState);
  return states.every((s) => s && s === states[0]) ? states[0] : null;
}

/** Whether to ask the student about this state: outside every state they count for, and not already said no to. */
export function shouldAskState(p: Profile, state: string | null): state is string {
  return !!state && !!p.homeState && !homeStates(p).includes(state) && !(p.notHome ?? []).includes(state);
}

/** The student's answer, as a new profile. */
export function answerState(p: Profile, state: string, yes: boolean): Profile {
  return yes
    ? { ...p, alsoHome: [...new Set([...(p.alsoHome ?? []), state])], notHome: (p.notHome ?? []).filter((s) => s !== state) }
    : { ...p, notHome: [...new Set([...(p.notHome ?? []), state])] };
}
