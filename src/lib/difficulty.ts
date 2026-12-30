// How hard an exam is, as one score out of 25 (Shourya's five-part ranking, 30 Dec 2026): competition for seats, depth of
// questions, syllabus and length, speed, and chances a year, each 1 to 5. Competition counts most. The parts come from
// closing ranks, seats and published papers, and each carries its reason in plain words (src/data/exam-difficulty.json).
// Exams whose competition could only be guessed are left out, so an exam without a score simply shows none.
import raw from '../data/exam-difficulty.json';
import type { Stream } from './streams';

/** "top": the most wanted tenth of seats. "typical": the seat in the middle. */
export type SeatView = 'top' | 'typical';
export type Band = 'Extreme' | 'Very hard' | 'Hard' | 'Moderate' | 'Easier';
export interface DifficultyPart { key: 'seats' | 'questions' | 'length' | 'speed' | 'chances'; label: string; value: number; why: string }
export interface CourseDifficulty { name: string; score: number; band: Band; mine: boolean }
export interface Difficulty {
  exam: string; stream: string; score: number; band: Band; parts: DifficultyPart[];
  /** True when a typical seat is easier than the most wanted ones, so the page offers both. */
  twoViews: boolean;
  /** 'strong': real closing ranks or published counts. 'fair': a round figure, seats alone or our own reading. */
  sure: 'strong' | 'fair';
  courses: CourseDifficulty[];
}
interface Row { s: string; v: number[]; t: number; sure: 0 | 1; why: string[]; typ?: string; courses?: [string, number, number, number][] }
const DATA = raw as unknown as { at: string; exams: Record<string, Row[]>; thin: Record<string, string[]> };

/** Weights add up to 5, so five parts of 5 make 25. */
export const WEIGHTS = [1.75, 1.25, 0.75, 0.75, 0.5];
const PARTS: [DifficultyPart['key'], string][] = [['seats', 'Competition for seats'], ['questions', 'Questions'], ['length', 'Syllabus and length'], ['speed', 'Speed'], ['chances', 'Pressure of attempts']];

/** The preview turns this off to show the app as it is today. */
export const difficultyShown = { on: true };

const total = (v: number[]) => Math.round(v.reduce((s, x, i) => s + x * WEIGHTS[i], 0) * 10 + 1e-6) / 10;
export const bandOf = (score: number): Band => (score >= 20 ? 'Extreme' : score >= 17 ? 'Very hard' : score >= 14 ? 'Hard' : score >= 11 ? 'Moderate' : 'Easier');

/** The app's branch names (profile.branches) and the branch groups the scores use. */
const BRANCH: Record<string, string> = {
  'Computer Science': 'Computer Science, IT and AI', AI: 'Computer Science, IT and AI', 'Data Science': 'Computer Science, IT and AI', IT: 'Computer Science, IT and AI', Cyber: 'Computer Science, IT and AI',
  Electronics: 'Electronics', VLSI: 'Electronics', Instrumentation: 'Electronics', Electrical: 'Electrical', Mechanical: 'Mechanical and Aerospace', Aerospace: 'Mechanical and Aerospace',
  Civil: 'Civil', Chemical: 'Chemical and Food', Biotech: 'Biotechnology', Materials: 'Metallurgy and Materials', MBBS: 'MBBS', BDS: 'BDS', 'BA LLB': 'BA LLB', 'BBA LLB': 'BBA LLB',
  Communication: 'B.Des (Fashion Communication)', Fashion: 'B.Des (Fashion Design)', Interior: 'B.Des (Fashion Interiors)', Textile: 'B.Des (Textile Design)',
  'B.Com': 'B.Com (Hons)', BBA: 'BMS', Economics: 'BA (Hons) Economics', Physics: 'B.Sc. (Hons.) Physics', Chemistry: 'B.Sc. (Hons.) Chemistry', Maths: 'B.Sc. (Hons.) Mathematics', Statistics: 'B.Sc. (Hons.) Statistics', Biochem: 'B.Sc. (Hons.) Bio-Chemistry', Biology: 'B.Sc. (Hons.) Zoology',
};

function rowFor(exam: string, stream?: Stream): Row | null {
  const rows = DATA.exams[exam];
  if (!rows || !difficultyShown.on) return null;
  const own = rows.find((r) => r.s === stream);
  if (own) return own;
  // The exam serves this stream too, but its seats there could only be guessed (CUET for law): say nothing.
  if (stream && exam === 'CUET UG' && DATA.thin[exam]?.includes(stream)) return null;
  return rows[0];
}

/** The exam's difficulty for a student of this stream, or null when the figures are too thin to give one. */
export function examDifficulty(exam: string, stream?: Stream, view: SeatView = 'top', branches: string[] = []): Difficulty | null {
  const r = rowFor(exam, stream);
  if (!r) return null;
  const v = view === 'typical' ? [r.t, ...r.v.slice(1)] : r.v;
  const score = total(v);
  const mine = new Set(branches.flatMap((b) => { const g = r.s === 'Sciences' && b === 'Computer Science' ? 'B.Sc. (Hons.) Computer Science' : BRANCH[b]; return g ? [g] : []; }));
  const courses = (r.courses ?? []).map(([name, top, typical]) => { const s = total([view === 'typical' ? typical : top, ...r.v.slice(1)]); return { name, score: s, band: bandOf(s), mine: mine.has(name) }; })
    .sort((a, b) => Number(b.mine) - Number(a.mine) || b.score - a.score);
  return {
    exam, stream: r.s, score, band: bandOf(score), sure: r.sure ? 'strong' : 'fair', twoViews: r.t < r.v[0], courses,
    parts: PARTS.map(([key, label], i) => ({ key, label, value: v[i], why: i === 0 && view === 'typical' && r.typ ? r.typ : r.why[i] })),
  };
}

/** The nearest exams of the same stream on either side, for "harder than X, easier than Y". */
export function neighbours(exam: string, stream?: Stream): { easier: string | null; harder: string | null } {
  const me = examDifficulty(exam, stream);
  if (!me) return { easier: null, harder: null };
  const others = Object.entries(DATA.exams).flatMap(([name, rows]) => { const r = rows.find((x) => x.s === me.stream); return r && name !== exam ? [{ name, score: total(r.v) }] : []; });
  const easier = others.filter((o) => o.score < me.score).sort((a, b) => b.score - a.score)[0]?.name ?? null;
  const harder = others.filter((o) => o.score > me.score).sort((a, b) => a.score - b.score)[0]?.name ?? null;
  return { easier, harder };
}

const WORD: Record<Band, string> = { Extreme: 'one of the hardest there are', 'Very hard': 'very hard', Hard: 'hard', Moderate: 'manageable with steady work', Easier: 'one of the easier ones' };

/** What the counsellor says about it, in a sentence or two. */
export function difficultyLine(exam: string, stream?: Stream): string | null {
  const top = examDifficulty(exam, stream);
  if (!top) return null;
  const typ = examDifficulty(exam, stream, 'typical')!;
  if (!top.twoViews) return `${exam} is ${WORD[top.band]}.`;
  const ease = typ.band === top.band ? 'An ordinary seat is a little easier to get.' : typ.band === 'Easier' ? 'An ordinary seat is much easier to get.' : `For an ordinary seat it is ${WORD[typ.band]}.`;
  return `For the most wanted colleges, ${exam} is ${WORD[top.band]}. ${ease}`;
}

/** The app's own answer to "How hard is it?" when the online counsellor can't be reached. */
export function difficultyReply(exam: string, stream?: Stream): string | null {
  const d = examDifficulty(exam, stream), line = difficultyLine(exam, stream);
  if (!d || !line) return null;
  return [`${line} I'd put it at ${d.score.toFixed(1)} out of 25.`, ...d.parts.slice(0, 4).map((p) => `• ${p.label}: ${p.why}`)].join('\n');
}
