// Where the student was in the app, kept on the phone so that reopening the app (after Android closed it in the
// background, or after an update switched in) carries on from the same screen, onboarding step and college filters.
import type { Screen } from '../components/ui';
import type { Profile } from './types';

const KEY = 'college-counsellor:ui:v1';

export interface ExploreFilters { q: string; kind: string; state: string; sort?: string; withinBudget?: boolean; exam: string; near?: boolean }
export interface UiState {
  stack?: Screen[];
  collegesTab?: 'foryou' | 'explore';
  explore?: ExploreFilters;
  onboarding?: { step: number; draft: Profile };
  /** The bottom-tab guide shown after onboarding: the step reached, or 'done'. */
  tour?: number | 'done';
  /** Set once the admin PIN was entered on this phone; only then does Profile show the Admin panel row. */
  adminUnlocked?: boolean;
}

const SCREENS = new Set(['home', 'colleges', 'college', 'exams', 'exam', 'scholarships', 'alerts', 'chat', 'profile', 'paywall', 'admin', 'serverAdmin', 'review', 'shortlist', 'prep', 'prepSubject', 'prepProgress']);

function load(): UiState {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return s ? (JSON.parse(s) as UiState) : {};
  } catch {
    return {};
  }
}

let ui: UiState = load();

export const getUi = () => ui;

export function setUi(patch: Partial<UiState>) {
  ui = { ...ui, ...patch };
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(ui));
  } catch {
    /* storage unavailable: keep in memory */
  }
}

export function resetUi() {
  ui = {};
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** A saved screen stack, if it still makes sense; one-off flags like "fresh" are dropped. */
export function savedStack(): Screen[] | null {
  const st = ui.stack;
  if (!Array.isArray(st) || !st.length || st.length > 12) return null;
  if (!st.every((x) => x && typeof x === 'object' && SCREENS.has((x as Screen).name))) return null;
  return st.map((x) => (x.name === 'colleges' ? { ...x, fresh: undefined } : x));
}
