// Where the student was in the app, kept on the phone so that reopening the app (after Android closed it in the
// background, or after an update switched in) carries on from the same screen, onboarding step and college filters.
import type { Entry } from './trail';
import { MAX_TRAIL } from './trail';
import type { StartState } from './start';

const KEY = 'college-counsellor:ui:v1';

export interface ExploreFilters { q: string; kind: string; state: string; sort?: string; withinBudget?: boolean; exam: string; near?: boolean }
export interface UiState {
  stack?: Entry[];
  collegesTab?: 'map' | 'foryou' | 'explore';
  explore?: ExploreFilters;
  onboarding?: StartState;
  /** Bottom tabs that still have their one-line tip to show, each on the first visit to that tab. Set when onboarding
   *  ends, so students from older builds (which had a five-step guide instead) see none. */
  tips?: string[];
  /** Set once the admin PIN was entered on this phone; only then does Profile show the Admin panel row. */
  adminUnlocked?: boolean;
  /** Wrong admin PIN tries in a row, and until when the PIN screen is locked after too many. */
  adminFails?: { n: number; until?: number };
  /** The Alerts tab last open, so coming back from a screen an inbox message opened lands on the inbox again. */
  alertsTab?: 'dates' | 'inbox';
  /** Documents the student ticked as ready on a college page's Admissions tab, by college id. */
  docsReady?: Record<string, string[]>;
}

// Staff screens are restored only in a staff copy of the app (see lib/staff.ts).
declare const __STAFF__: boolean;
const STAFF_SCREENS = typeof __STAFF__ !== 'undefined' && __STAFF__ ? ['admin', 'serverAdmin', 'review'] : [];
const SCREENS = new Set(['home', 'colleges', 'college', 'exams', 'exam', 'scholarships', 'alerts', 'chat', 'profile', 'paywall', ...STAFF_SCREENS, 'shortlist', 'prep', 'prepSubject', 'prepProgress', 'similar', 'compare', 'choices', 'about', 'privacy', 'domicile', 'prepExams', 'prepPapers', 'prepChapters', 'noticed']);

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

/** Where each sideways row of college cards was scrolled to, and how far a "See all" list was opened, while the app is
 *  open: coming back from a college page finds the row and the list where the student left them. Kept in memory only,
 *  since a fresh start opens every row at its first card. */
const rows = new Map<string, number>();
export const getRowScroll = (key: string) => rows.get(`x:${key}`) ?? 0;
export const setRowScroll = (key: string, x: number) => { rows.set(`x:${key}`, x); };
export const getListShown = (key: string, initial: number) => rows.get(`n:${key}`) ?? initial;
export const setListShown = (key: string, n: number) => { rows.set(`n:${key}`, n); };

export function resetUi() {
  ui = {};
  rows.clear();
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** A saved screen stack, if it still makes sense; one-off flags like "fresh" are dropped. */
export function savedStack(): Entry[] | null {
  if (!Array.isArray(ui.stack)) return null;
  // A screen that can't be picked up again (a practice set in the middle, say) is left out; the rest of the trail stays.
  const st = ui.stack.filter((x) => x && typeof x === 'object' && SCREENS.has(x.name)).slice(-MAX_TRAIL);
  if (!st.length) return null;
  return st.map((x) => (x.name === 'colleges' ? { ...x, fresh: undefined } : x));
}

/** Wrong PIN tries allowed before the admin PIN screen locks, and for how long. */
export const PIN_TRIES = 5;
export const PIN_LOCK_MS = 15 * 60 * 1000;

/** Checks an admin PIN with a lockout: 'ok', 'wrong' (tries left), or 'locked' (minutes left). */
export function tryAdminPin(pin: string, expected: string, now = Date.now()): { result: 'ok' } | { result: 'wrong'; left: number } | { result: 'locked'; minutes: number } {
  const f = ui.adminFails ?? { n: 0 };
  if (f.until && f.until > now) return { result: 'locked', minutes: Math.ceil((f.until - now) / 60000) };
  if (pin === expected) { setUi({ adminUnlocked: true, adminFails: undefined }); return { result: 'ok' }; }
  const n = (f.until ? 0 : f.n) + 1;
  if (n >= PIN_TRIES) { setUi({ adminFails: { n: 0, until: now + PIN_LOCK_MS } }); return { result: 'locked', minutes: PIN_LOCK_MS / 60000 }; }
  setUi({ adminFails: { n } });
  return { result: 'wrong', left: PIN_TRIES - n };
}
