// A question is answered where it is asked (Shourya, 1 Jan 2027: "we should open the form/input screen there only when user
// clicks rather than taking user to profile page where user has to search where should he enter"). Any card calls askHere with
// the questions it needs; components/AskHere.tsx, once in the app, shows them one at a time over the same page.
import type { Profile } from './types';

export interface AskHereRequest {
  /** Ids from screens/scholarAsk.tsx or screens/questions.tsx, or "score:<exam>", in the order to ask. */ ids: string[];
  /** What their answers came to, said before the sheet closes. */ result?: (p: Profile) => string;
  /** What comes next on the page, once every question has had its turn and one was answered. */ then?: () => void;
}
let now: AskHereRequest | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
export const askHere = (r: AskHereRequest) => { if (r.ids.length) { now = r; tell(); } };
export const askDone = () => { now = null; tell(); };
export const askNow = () => now;
export const onAsk = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
