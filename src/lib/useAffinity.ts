// The student's leanings and picks for a screen, worked out again only when something they rest on changes.
import { evidenceOf, leanAsk, leaningsOf, leanSort, matcher, picksFor, ruledOut, type LeanAsk, type Leaning, type Pick } from './affinity';
import { dataVersion } from './data';
import { todayISO } from './format';
import { hasAnyScore, type Prediction } from './predict';
import { useSignals, type Signals } from './signals';
import { useStore } from './store';
import type { AppState, Profile } from './types';
import { matches } from './why';
import { worthFor } from './worth';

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
    out = { leanings, picks: withWorth(p, s, leanings, picksFor(s, leanings, all, new Set([...ruledOut(ev)].filter((k) => !p.likes?.includes(k))))), ask: leanAsk(s, sig, ev, leanings, todayISO()), matches: leanSort(all, leanings, p) };
  }
  last = { on, out };
  return out;
}
/** For a student with a score, whose matches come only from the exams they wrote: a good college or two behind an exam they
 *  haven't picked. A new student gets these in the first list (lib/starter.ts). */
function withWorth(p: Profile, s: AppState, leanings: Leaning[], picks: Pick[]): Pick[] {
  if (!hasAnyScore(p) || (p.applications ?? []).some((a) => a.status === 'joined')) return picks;
  const fit = matcher(leanings, p), skip = new Set([...picks.map((x) => x.c.id), ...s.shortlist, ...s.follows.colleges, ...(p.applications ?? []).map((a) => a.c)]);
  const extra: Pick[] = worthFor(p, skip, (c) => fit(c).score).slice(0, picks.length ? 2 : 4).map((x) => ({ c: x.c, why: x.why, needs: x.exam }));
  if (!picks.length) return extra.length >= 2 ? extra : [];
  const own = picks.filter((x) => !x.other);
  return [...own.slice(0, 5), ...extra, ...own.slice(5), ...picks.filter((x) => x.other)];
}
let lastMatches: Prediction[] = [];

export const useAffinity = (): Affinity => affinity(useStore((x) => x), useSignals());
