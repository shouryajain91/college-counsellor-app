// The same leanings and picks outside a screen, for lib/know.ts and the counsellor's "I moved 5 colleges up".
import { getSignals } from './signals';
import { getState } from './store';
import { affinity } from './useAffinity';

export const affinityNow = () => affinity(getState(), getSignals());
