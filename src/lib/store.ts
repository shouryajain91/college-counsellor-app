import { setViewer } from './women';
import { joinYear } from './season';
import { useSyncExternalStore } from 'react';
import { todayISO } from './format';
import { onCurrentPages } from './joined';
import { ensureMainExams, streamOf } from './streams';
import type { AppState, PlanSettings } from './types';
import { resetSignals } from './signals';
import { resetUi } from './ui';
import { reindex } from './data';
import { setSection } from './sections';

const KEY = 'college-counsellor:v1';

export const DEFAULT_SETTINGS: PlanSettings = {
  trialDays: 7, freeSearchesPerDay: 5, freeChatsPerDay: 3, freeAlerts: 3, priceMonthly: 199, priceYearly: 999,
};

export function freshState(now = new Date()): AppState {
  return {
    profile: null,
    follows: { exams: [], colleges: [] },
    shortlist: [],
    inbox: [],
    plan: { installedAt: now.toISOString(), premiumUntil: null, premiumKind: null, usage: { date: todayISO(now), searches: 0, chats: 0 } },
    settings: { ...DEFAULT_SETTINGS },
    chat: [],
  };
}

function load(): AppState {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (s) {
      const parsed = JSON.parse(s) as AppState;
      // Profiles saved before streams existed were engineering ones; give them a stream and its main exam.
      const profile = parsed.profile ? ensureMainExams({ ...parsed.profile, stream: streamOf(parsed.profile), classLevel: classLevelOf(parsed.profile.classLevel), joinYear: joinYear(parsed.profile) }) : null;
      return onCurrentPages({ ...freshState(), ...parsed, profile, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } });
    }
  } catch {
    /* start fresh if storage is unreadable */
  }
  return freshState();
}

/** The drop-year choice was removed (Dec 2026): a profile saved with it reads as finished class 12. */
export function classLevelOf(v: string | undefined): '11' | '12' | 'other' {
  return v === '11' || v === '12' ? v : 'other';
}

let state: AppState = load();
/** A college with several sections shows the student's own section's figures, and a boy sees no women's colleges, so both are settled before anything redraws. */
const onSection = () => { const section = setSection(state.profile ? streamOf(state.profile) : null), viewer = setViewer(state.profile?.gender); if (section || viewer) reindex(); };
onSection();
const listeners = new Set<() => void>();

export function getState() {
  return state;
}
export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  onSection();
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}
export function resetState() {
  resetUi();
  resetSignals();
  setState(() => freshState());
}
export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => sel(state),
    () => sel(state),
  );
}
