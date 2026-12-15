// Which exam a question is like in difficulty: boards, JEE Main, NEET, JEE Advanced, CUET, or CLAT and IPMAT.
// A question can name its level (the `level` field from the content team); otherwise it comes from its difficulty,
// subject and type. These are estimates until a teacher checks each question.
import type { Question } from './types';

export const LEVELS = ['Boards', 'CUET', 'JEE Main and NEET', 'JEE Main', 'NEET', 'CLAT and IPMAT', 'JEE Advanced'] as const;
export type Level = (typeof LEVELS)[number];

const APTITUDE = new Set(['English', 'Logical Reasoning', 'Quantitative Aptitude']);

export function levelOf(q: Pick<Question, 'subject' | 'type'> & { difficulty?: Question['difficulty']; level?: string }): Level {
  if (q.level && (LEVELS as readonly string[]).includes(q.level)) return q.level as Level;
  const d = q.difficulty ?? 'medium';
  if (APTITUDE.has(q.subject)) return d === 'easy' ? 'CUET' : 'CLAT and IPMAT';
  if (q.type === 'written' || d === 'easy') return 'Boards';
  if (q.subject === 'Biology') return 'NEET';
  if (d === 'hard') return 'JEE Advanced';
  return q.subject === 'Mathematics' ? 'JEE Main' : 'JEE Main and NEET';
}

/** "boards level", "JEE Main level". */
export const levelName = (l: Level) => (l === 'Boards' ? 'boards level' : `${l} level`);

/** How many questions sit at each level, most first. */
export function levelMix(qs: Parameters<typeof levelOf>[0][]): { level: Level; n: number }[] {
  const n = new Map<Level, number>();
  for (const q of qs) { const l = levelOf(q); n.set(l, (n.get(l) ?? 0) + 1); }
  return [...n].map(([level, c]) => ({ level, n: c })).sort((a, b) => b.n - a.n || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

/** "Like JEE Main: 6 of 10 questions are at that level." or "All at boards level." */
export function levelSummary(qs: Parameters<typeof levelOf>[0][]): string {
  const mix = levelMix(qs);
  if (!mix.length) return '';
  const total = qs.length;
  if (mix.length === 1) return `All ${total === 1 ? '' : `${total} `}at ${levelName(mix[0].level)}.`.replace('All at', 'At');
  const [top, ...rest] = mix;
  const others = rest.map((m) => `${m.n} at ${levelName(m.level)}`);
  const tail = others.length === 1 ? others[0] : `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}`;
  return `Mostly ${levelName(top.level)}: ${top.n} of ${total}. The rest: ${tail}.`;
}

/** Share of a subject's questions at each level, as "60% boards, 32% JEE Main, 8% JEE Advanced". */
export function levelShares(qs: Parameters<typeof levelOf>[0][]): string {
  const total = qs.length;
  if (!total) return '';
  return levelMix(qs).map((m) => `${Math.round((m.n / total) * 100)}% ${m.level === 'Boards' ? 'boards' : m.level}`).join(', ');
}

/** "Boards level", "JEE Main level", for a badge. */
export const levelBadge = (l: Level) => (l === 'Boards' ? 'Boards level' : `${l} level`);

/** Right answers at each level in a finished set, hardest level last. */
export function levelScores(results: { q: Parameters<typeof levelOf>[0]; score: number }[]): { level: Level; right: number; total: number }[] {
  const m = new Map<Level, { right: number; total: number }>();
  for (const r of results) {
    const l = levelOf(r.q);
    const x = m.get(l) ?? { right: 0, total: 0 };
    x.total += 1; x.right += r.score;
    m.set(l, x);
  }
  return [...m].map(([level, x]) => ({ level, right: Math.round(x.right * 10) / 10, total: x.total })).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}
