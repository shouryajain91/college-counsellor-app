// The student's leanings and picks for a screen, worked out again only when something they rest on changes.
import { useMemo } from 'react';
import { evidenceOf, leanAsk, leaningsOf, leanSort, picksFor, type LeanAsk, type Leaning, type Pick } from './affinity';
import { dataVersion } from './data';
import { todayISO } from './format';
import { hasAnyScore, type Prediction } from './predict';
import { useSignals } from './signals';
import { useStore } from './store';
import { matches } from './why';

export interface Affinity { leanings: Leaning[]; picks: Pick[]; ask: LeanAsk | null; /** The student's matches, with leanings weighed in. */ matches: Prediction[] }

export function useAffinity(): Affinity {
  const s = useStore((x) => x), sig = useSignals(), p = s.profile, v = dataVersion;
  const all = useMemo(() => (p && hasAnyScore(p) ? matches(p) : []), [p, v]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    if (!p || sig.off) return { leanings: [], picks: [], ask: null, matches: all };
    const ev = evidenceOf(s, sig), leanings = leaningsOf(p, ev, { not: sig.not, matches: all });
    return { leanings, picks: picksFor(s, sig, leanings, all), ask: leanAsk(s, sig, ev, leanings, todayISO()), matches: leanSort(all, leanings, p) };
  }, [all, sig, p, s.shortlist, s.follows, s.compare, s.choices, s.chat, s.chatServer, s.chatLinked, s.chatClearedAt]); // eslint-disable-line react-hooks/exhaustive-deps
}
