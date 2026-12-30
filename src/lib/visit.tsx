// One "visit" is one screen in the student's trail (Shourya, 30 Dec 2026: "Any time user goes back, he should be taken
// to last screen he was on", "Any interlinking when clicked by user should show user starting of page").
// Opening a screen starts a new visit, so it opens fresh: first tab, top of the page. Going back returns to an older
// visit, which still has what was open there: the tab, the search words, an opened list. App.tsx numbers the visits and
// forgets one once the student has gone back past it. Kept in memory only.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface Visit { id: number; /** The student came back to this screen, rather than opened it. */ back: boolean }
/** id 0: a screen drawn outside the app's trail (tests, previews). It keeps nothing. */
export const VisitContext = createContext<Visit>({ id: 0, back: false });
export const useVisit = () => useContext(VisitContext);

const store = new Map<number, Map<string, unknown>>();
export const forgetVisit = (id: number) => { store.delete(id); };
export const forgetAllVisits = () => { store.clear(); };

/** useState that is still there when the student comes back to this screen. key names it within the screen. */
export function useKept<T>(key: string, initial: T | (() => T)): [T, (v: T | ((old: T) => T)) => void] {
  const { id } = useVisit();
  const [value, setValue] = useState<T>(() => {
    const kept = id ? store.get(id) : undefined;
    if (kept?.has(key)) return kept.get(key) as T;
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  const now = useRef(value);
  now.current = value;
  const set = useCallback((v: T | ((old: T) => T)) => {
    const next = typeof v === 'function' ? (v as (old: T) => T)(now.current) : v;
    now.current = next;
    if (id) { if (!store.has(id)) store.set(id, new Map()); store.get(id)!.set(key, next); }
    setValue(next);
  }, [id, key]);
  return [value, set];
}

// ---- What Back does before it leaves the screen ------------------------------------------------------------
// An open sheet closes first; then a jump within a page is undone (a college page's "See the cutoffs" opens another
// tab, and Back returns to the tab and spot it was tapped on).
interface Step { run: () => void; level: number }
const steps: Step[] = [];
/** Runs the newest step Back should undo. false when there is none, so Back leaves the screen. */
export function undoStep(): boolean {
  const top = steps.reduce<Step | null>((best, s) => (!best || s.level >= best.level ? s : best), null);
  if (!top) return false;
  top.run();
  return true;
}
/** While active, Back runs fn instead of leaving the screen. Sheets (level 1) go before jumps within the page (0). */
export function useBackStep(active: boolean, fn: () => void, level: 0 | 1 = 0) {
  const run = useRef(fn);
  run.current = fn;
  useEffect(() => {
    if (!active) return;
    const step: Step = { run: () => run.current(), level };
    steps.push(step);
    return () => { const i = steps.indexOf(step); if (i >= 0) steps.splice(i, 1); };
  }, [active, level]);
}

/** Jumps between the tabs of one page. jump(tab) opens a tab from a link in the page, at its start, and Back returns to
 *  the tab and spot it was tapped on. pick(tab) is a tap on the tab itself, which starts over. */
export function useTabJumps<T extends string>(tab: T, open: (t: T) => void, toStart: () => void): { jump: (t: T, then?: () => void) => void; pick: (t: T) => void } {
  const [trail, setTrail] = useKept<{ tab: T; y: number }[]>('tab-trail', []);
  useBackStep(trail.length > 0, () => {
    const last = trail[trail.length - 1];
    setTrail(trail.slice(0, -1));
    open(last.tab);
    afterDraw(() => window.scrollTo(0, last.y));
  });
  return {
    jump: (t, then) => { setTrail([...trail, { tab, y: window.scrollY }].slice(-10)); open(t); afterDraw(then ?? toStart); },
    pick: (t) => { setTrail([]); open(t); },
  };
}
/** After React has drawn the change and the browser has laid it out. */
const afterDraw = (fn: () => void) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(fn)); else fn(); };
