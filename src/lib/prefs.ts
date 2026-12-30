// Preferences the student adds themselves (profile.likes): a state, a kind of college, government or private, lower fees or
// strong placements. Asked for where it makes sense, on a college, a filter or an exam (components/Prefs.tsx), and saved
// with the profile. Nothing is saved until they tap one.
import { affinityTraits, kindName } from './affinity';
import { placementsMatter } from './clusters';
import { data } from './data';
import { streamPool } from './pool';
import { meAfterAll } from './signals';
import { setState } from './store';
import { streamOf } from './streams';
import type { College, Profile } from './types';

export function setLike(k: string, on: boolean) {
  setState((x) => {
    if (!x.profile) return x;
    const likes = (x.profile.likes ?? []).filter((y) => y !== k);
    return { ...x, profile: { ...x.profile, likes: on ? [...likes, k] : likes } };
  });
  if (on) meAfterAll(k);
}

/** What a student can pick as a preference before they have looked at anything, the most useful first. */
export function prefChoices(p: Profile): { k: string; label: string }[] {
  const stream = streamOf(p), n = new Map<string, number>();
  for (const c of streamPool(stream)) { const k = kindName(c.kind); if (k) n.set(c.kind, (n.get(c.kind) ?? 0) + 1); }
  const kinds = [...n].filter(([, x]) => x >= 5).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => ({ k: `kind:${k}`, label: kindName(k)! }));
  return [...(p.homeState ? [{ k: `state:${p.homeState}`, label: `Stay in ${p.homeState}` }] : []), { k: 'fee:low', label: 'Lower fees' },
    ...(placementsMatter(stream) ? [{ k: 'jobs:high', label: 'Strong placements' }] : []), { k: 'run:govt', label: 'Government colleges' }, ...kinds];
}
export const prefStates = (p: Profile) => [...new Set(streamPool(streamOf(p)).map((c) => c.state).filter(Boolean))].filter((s) => s !== p.homeState && data.colleges.length > 0).sort();

/** What there is to like about one college, as preference keys: its state, its kind or who runs it, fees and placements. */
export function prefsOf(c: College, p: Profile): string[] {
  const t = affinityTraits(c, p);
  return [t.state, t.kind ?? t.run, t.fee, t.jobs].filter((k): k is string => !!k);
}
