// The student's leanings and picks for a screen, worked out again only when something they rest on changes.
import { evidenceOf, leanAsk, leaningsOf, leanSort, picksFor, ruledOut, type LeanAsk, type Leaning, type Pick } from './affinity';
import { dataVersion } from './data';
import { todayISO } from './format';
import { hasAnyScore, type Prediction } from './predict';
import { useSignals, type Signals } from './signals';
import { useStore } from './store';
import type { AppState } from './types';
import { matches } from './why';

export interface Affinity { leanings: Leaning[]; picks: Pick[]; ask: LeanAsk | null; /** The student's matches, with leanings weighed in. */ matches: Prediction[] }

// Several parts of one screen ask for this, so the last answer is shared between them.
let last: { on: unknown[]; out: Affinity } | null = null;
export function affinity(s: AppState, sig: Signals): Affinity {
  const p = s.profile, on = [p, sig, dataVersion, todayISO(), s.shortlist, s.follows, s.compare, s.choices, s.chat, s.chatServer, s.chatLinked, s.chatClearedAt];
  if (last && on.every((x, i) => x === last!.on[i])) return last.out;
  // The matches themselves are the slow part and rest only on the profile and the data.
  const all = last && last.on[0] === p && last.on[2] === dataVersion ? lastMatches : (lastMatches = p && hasAnyScore(p) ? matches(p) : []);
  let out: Affinity = { leanings: [], picks: [], ask: null, matches: all };
  if (p && !sig.off) {
    const ev = evidenceOf(s, sig), leanings = leaningsOf(p, ev, { not: sig.not, matches: all });
    out = { leanings, picks: picksFor(s, leanings, all, new Set([...ruledOut(ev)].filter((k) => !p.likes?.includes(k)))), ask: leanAsk(s, sig, ev, leanings, todayISO()), matches: leanSort(all, leanings, p) };
  }
  last = { on, out };
  return out;
}
let lastMatches: Prediction[] = [];

export const useAffinity = (): Affinity => affinity(useStore((x) => x), useSignals());
