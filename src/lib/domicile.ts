// Who counts as a home-state student in each state and UT, per stream. Researched on 16-17 Dec 2026 from state
// admission rules and, where those could not be read, education sites (data/raw/domicile.json).
import rules from '../data/domicile.json';
import type { Profile } from './types';

export interface DomicileRule {
  term: string | null; ways: string[]; proof: string | null; trap: string | null; outsiders: string | null;
  year: number | null; conf: 'official' | 'mixed' | 'aggregator'; src: string[];
}
type StreamKey = 'medical' | 'engineering' | 'other';
const all = rules as Record<string, { summary: string; streams: Partial<Record<StreamKey, DomicileRule>> }>;

/** The app's state name for the rules file ("Puducherry" and "Pondicherry" are one UT). */
const key = (state: string) => (/^puducherry$/i.test(state) ? 'Pondicherry' : state);

/** Which set of seats the student's stream uses: medical (NEET), engineering (state CET, also older profiles), or other. */
export function streamKey(p: Pick<Profile, 'stream'>): StreamKey {
  return p.stream === 'Medical' ? 'medical' : !p.stream || p.stream === 'Engineering' ? 'engineering' : 'other';
}
export const STREAM_SEATS: Record<StreamKey, string> = { medical: 'medical', engineering: 'engineering', other: 'college' };

/** The state's rule for the student's stream, or null when none was found. Design and architecture seats use the
 *  engineering counselling in most states, so "other" falls back to engineering when the state has no separate rule. */
export function domicileRule(state: string, p: Pick<Profile, 'stream'>): { rule: DomicileRule; stream: StreamKey } | null {
  const s = all[key(state)];
  if (!s) return null;
  const want = streamKey(p);
  const order: StreamKey[] = want === 'other' ? ['other', 'engineering'] : [want];
  for (const k of order) if (s.streams[k]) return { rule: s.streams[k]!, stream: k };
  return null;
}

export const domicileStates = () => Object.keys(all);
