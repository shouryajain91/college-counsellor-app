// The more personal scholarship answers (types.ts MoreAnswers). They are saved with the student's profile like the rest
// (Shourya, 28 Dec 2026: "all data that user enters for scholarship should get stored in user profile data"). Until then the app
// said they stay on the phone, so an answer given under that promise stays there until the student saves it again: `saved`
// lists the ones that may go. The AI counsellor gets none of them (forAi).
import type { MoreAnswers, Profile } from './types';

type Key = Exclude<keyof MoreAnswers, 'saved' | 'skipped'>;
/** Says nothing personal of its own, so it always goes along. */
const ALWAYS: Key[] = ['incomeExact'];

/** The profile with these answers put in and marked as given to be saved. */
export function answer(p: Profile, x: Partial<Pick<MoreAnswers, Key>>): Profile {
  return { ...p, local: { ...p.local, ...x, saved: [...new Set([...(p.local?.saved ?? []), ...(Object.keys(x) as Key[])])].sort() } };
}

/** Answers from before, that are only on this phone. */
export const phoneOnly = (p: Profile): Key[] => (['community', 'fits', 'bcList', 'sports', 'board', 'class10Pct'] as Key[]).filter((k) => p.local?.[k] != null && !p.local.saved?.includes(k));
/** The student's yes to saving those too. */
export const saveAll = (p: Profile): Profile => answer(p, Object.fromEntries(phoneOnly(p).map((k) => [k, p.local![k]])));

/** The profile as the student's account keeps it. */
export function shareable<T extends Profile | null | undefined>(p: T): T {
  if (!p || !('local' in p)) return p;
  const { local, ...rest } = p, saved = (local?.saved ?? []) as Key[];
  const out: MoreAnswers = Object.fromEntries([...ALWAYS, ...saved].filter((k) => local?.[k] != null).map((k) => [k, local![k]]));
  return (Object.keys(out).length ? { ...rest, local: { ...out, ...(saved.length ? { saved } : {}) } } : rest) as T;
}

/** The profile as the AI counsellor gets it: without them. */
export function forAi<T extends Profile | null | undefined>(p: T): T {
  if (!p || !('local' in p)) return p;
  const { local: _local, ...rest } = p;
  return rest as T;
}

/** A profile that came back from the server: its answers, and what only this phone has. */
export function withLocal(incoming: Profile, here: Profile | null | undefined): Profile {
  const { local: theirs, ...rest } = incoming, mine = here?.local;
  if (!theirs && !mine) return rest;
  const saved = [...new Set([...(theirs?.saved ?? []), ...(mine?.saved ?? [])])].sort();
  // Whether the income is the exact figure goes with the income that came, not with the one this phone had.
  const incomeExact = theirs?.incomeExact ?? (incoming.incomeInr === here?.incomeInr ? mine?.incomeExact : undefined);
  return { ...rest, local: { ...mine, ...theirs, incomeExact, ...(saved.length ? { saved } : {}) } };
}
