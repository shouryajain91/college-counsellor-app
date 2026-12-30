// How hard an exam is, from five parts (30 Dec 2026): competition for seats, depth of questions, syllabus and length, speed,
// and chances a year, each 1 to 5. Competition counts most. The parts come from closing ranks, seats and published papers,
// and each carries its reason in plain words (src/data/exam-difficulty.json). The numbers only order things here: students
// see a step from Easier to Extreme and the reasons, never a score (the owner's rule, 30 Dec 2026).
// Exams whose competition could only be guessed are left out, so they simply show nothing.
import raw from '../data/exam-difficulty.json';
import type { Stream } from './streams';

/** "top": the most wanted tenth of seats. "typical": the seat in the middle. */
export type SeatView = 'top' | 'typical';
export type Band = 'Extreme' | 'Very hard' | 'Hard' | 'Moderate' | 'Easier';
export const BANDS: Band[] = ['Easier', 'Moderate', 'Hard', 'Very hard', 'Extreme'];
export interface DifficultyPart { key: 'seats' | 'questions' | 'length' | 'speed' | 'chances'; label: string; value: number; /** 1 to 4, for the steps drawn. */ step: number; word: string; why: string }
/** A course's place among the exam's own courses, hardest to get into first. */
export interface CourseDifficulty { name: string; place: 'top' | 'middle' | 'low'; mine: boolean }
export interface Difficulty {
  exam: string; stream: string; score: number; band: Band; parts: DifficultyPart[];
  /** True when a typical seat is easier than the most wanted ones, so the page offers both. */
  twoViews: boolean;
  /** 'strong': real closing ranks or published counts. 'fair': a round figure, seats alone or our own reading. */
  sure: 'strong' | 'fair';
  courses: CourseDifficulty[];
}
interface Row { s: string; v: number[]; t: number; sure: 0 | 1; why: string[]; typ?: string; courses?: [string, number, number, number][] }
const DATA = raw as unknown as { at: string; pools: Record<string, number>; cuet: [number, number][]; exams: Record<string, Row[]>; thin: Record<string, string[]> };

/** Weights add up to 5, so five parts of 5 make 25. */
export const WEIGHTS = [1.75, 1.25, 0.75, 0.75, 0.5];
/** How strong a part is, in a word. Each part has its own four, mildest first. */
const WORDS: Record<DifficultyPart['key'], string[]> = { seats: ['Light', 'Fair', 'Heavy', 'Very heavy'], questions: ['Direct', 'Some tricky', 'Tough', 'Very tough'], length: ['Short', 'Fair', 'Long', 'Very long'], speed: ['Relaxed', 'Fair', 'Quick', 'Very quick'], chances: ['Low', 'Some', 'High', 'Very high'] };
const stepOf = (v: number) => (v >= 4.5 ? 4 : v >= 3.5 ? 3 : v >= 2.5 ? 2 : 1);
const PARTS: [DifficultyPart['key'], string][] = [['seats', 'Competition for seats'], ['questions', 'Questions'], ['length', 'Preparation'], ['speed', 'Speed'], ['chances', 'Pressure of attempts']];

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
  // By how hard seats are to get, most wanted and ordinary together: near the hardest, near the easiest, or between.
  const at = (r.courses ?? []).map(([name, top, typical]) => ({ name, x: top + typical })), hi = Math.max(...at.map((c) => c.x)), lo = Math.min(...at.map((c) => c.x));
  const courses: CourseDifficulty[] = at.length < 2 || hi - lo < 0.5 ? [] : at.sort((a, b) => b.x - a.x)
    .map(({ name, x }) => ({ name, place: x === hi || (hi - x <= 0.5 && hi - lo > 1) ? 'top' : x === lo || (x - lo <= 0.5 && hi - lo > 1) ? 'low' : 'middle', mine: mine.has(name) }));
  return {
    exam, stream: r.s, score, band: bandOf(score), sure: r.sure ? 'strong' : 'fair', twoViews: r.t < r.v[0], courses,
    parts: PARTS.map(([key, label], i) => ({ key, label, value: v[i], step: stepOf(v[i]), word: WORDS[key][stepOf(v[i]) - 1], why: i === 0 && r.typ && r.typ !== r.why[0] ? `${r.why[0]} ${r.typ}` : r.why[i] })),
  };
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

// ---- one against another -------------------------------------------------------------------------------------------

/** One thing against another, in words: "BITSAT is a little easier than JEE Main", and why. */
export interface Versus { head: string; why: string }
/** What a lower or higher part means, said about the first of the two. */
const LESS: Record<DifficultyPart['key'], [string, string]> = {
  seats: ['there is less competition for its top seats', 'there is more competition for its top seats'],
  questions: ['its questions are more direct', 'its questions go deeper'],
  length: ['there is less to prepare', 'there is more to prepare'],
  speed: ['it is easier on time and marking', 'it is tighter on time and marking'],
  chances: ['less rides on a single attempt', 'more rides on a single attempt'],
};
export const andList = (x: string[]) => x.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** Up to two parts that make `a` differ from `b`, and the strongest one that pulls the other way. */
export function partReasons(a: number[], b: number[], words = LESS): { easier: string[]; harder: string[] } {
  const d = a.map((x, i) => ({ key: PARTS[i][0], w: (x - b[i]) * WEIGHTS[i] })).filter((x) => Math.abs(x.w) >= 0.25).sort((x, y) => Math.abs(y.w) - Math.abs(x.w));
  return { easier: d.filter((x) => x.w < 0).map((x) => words[x.key][0]).slice(0, 2), harder: d.filter((x) => x.w > 0).map((x) => words[x.key][1]).slice(0, 2) };
}
/** "a little easier than" and so on for a gap on the 25 scale; null when the two are about the same. */
export function gapWord(gap: number): string | null {
  const g = Math.abs(gap);
  return g < 0.7 ? null : `${g < 2.5 ? 'a little ' : g >= 5 ? 'much ' : ''}${gap < 0 ? 'easier' : 'harder'}`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Exam a against exam b in the same stream, or null when either has no good figures there. */
export function examVersus(a: string, b: string, stream?: Stream): Versus | null {
  const x = examDifficulty(a, stream), y = examDifficulty(b, stream);
  if (!x || !y || x.stream !== y.stream || a === b) return null;
  const word = gapWord(x.score - y.score);
  const r = partReasons(x.parts.map((p) => p.value), y.parts.map((p) => p.value));
  if (!word) {
    const both = r.easier.length && r.harder.length;
    return { head: `${a} is about as hard as ${b}`, why: both ? `${cap(r.easier[0])}, but ${r.harder[0]}.` : 'Seats, questions and time work out much the same.' };
  }
  const [main, but] = x.score < y.score ? [r.easier, r.harder] : [r.harder, r.easier];
  return { head: `${a} is ${word} than ${b}`, why: `${cap(andList(main))}.${but.length ? ` But ${but[0]}.` : ''}` };
}

/** The exams worth comparing with: the student's own first, then the ones the same colleges take, then the nearest on either side. */
export function compareWith(exam: string, stream: Stream | undefined, own: string[], also: string[], max = 3): string[] {
  const me = examDifficulty(exam, stream);
  if (!me) return [];
  const near = Object.entries(DATA.exams).flatMap(([name, rows]) => { const r = rows.find((x) => x.s === me.stream); return r && name !== exam ? [{ name, gap: Math.abs(total(r.v) - me.score) }] : []; }).sort((a, b) => a.gap - b.gap).map((x) => x.name);
  return [...new Set([...own, ...also, ...near])].filter((x) => x !== exam && examVersus(x, exam, stream)).slice(0, max);
}

/** The app's own answer to "How hard is it?" when the online counsellor can't be reached. */
export function difficultyReply(exam: string, stream?: Stream, own: string[] = []): string | null {
  const d = examDifficulty(exam, stream), line = difficultyLine(exam, stream);
  if (!d || !line) return null;
  const v = compareWith(exam, stream, own, [], 1).map((x) => examVersus(x, exam, stream)!)[0];
  return [line, ...d.parts.slice(0, 4).map((p) => `• ${p.label}: ${p.why}`), ...(v ? [`${v.head}. ${v.why}`] : [])].join('\n');
}

// ---- a college's place on the same steps ----------------------------------------------------------------------------

const LIMITS: [number, number][] = [[0.005, 5], [0.02, 4.5], [0.04, 4], [0.08, 3.5], [0.15, 3], [0.25, 2.5], [0.4, 2], [0.6, 1.5]];
/** Competition, 1 to 5, for a seat that closed within this share of the students who sat the exam. */
export const seatStep = (share: number) => LIMITS.find(([lim]) => share <= lim)?.[1] ?? 1;
/** The share of students a General closing stands for, or null when nobody published how many sat it. */
export function shareAt(route: string, unit: string, v: number): number | null {
  if (unit === 'pct') return v > 0 && v <= 100 ? 1 - v / 100 : null;
  if (route.startsWith('DU CSAS')) {
    const t = DATA.cuet; let [a, pa] = [0, 0];
    for (const [s, p] of t) { if (v <= s) return 1 - (pa + ((p - pa) * (v - a)) / (s - a)) / 100; [a, pa] = [s, p]; }
    return 0.002;
  }
  const pool = DATA.pools[route];
  return unit === 'rank' && pool && v > 0 && v <= pool ? v / pool : null;
}
/** The exam's parts with the competition swapped for one college's own, and what they add up to. */
export function withSeats(exam: string, stream: Stream | undefined, seats: number | null): { parts: number[]; score: number } | null {
  const d = examDifficulty(exam, stream);
  if (!d) return null;
  const parts = d.parts.map((p, i) => (i === 0 && seats != null ? seats : p.value));
  return { parts, score: total(parts) };
}
