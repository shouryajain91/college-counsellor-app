// Prep tied to exams: the student picks the exams they're preparing for, and each exam brings its subjects.
// Boards and CUET UG also let the student pick their own subjects. The Daily 10 and the subject list follow the picks.
import type { Profile } from '../types';

type Stream = NonNullable<Profile['stream']>;

export interface PrepExam {
  /** Same name as the exam in the app's data, so a followed exam is picked by default. */
  id: string;
  /** Shown to the student when it differs from id. */
  label?: string;
  /** Subjects every student taking it is tested on. */
  subjects: string[];
  /** Subjects the student chooses for this exam (boards, CUET domain subjects). */
  choose?: string[];
  /** Streams it's listed first for. */
  streams: Stream[];
}

const PCM = ['Physics', 'Chemistry', 'Mathematics'];
const PCB = ['Physics', 'Chemistry', 'Biology'];
const PCMB = ['Physics', 'Chemistry', 'Mathematics', 'Biology'];
const LAW = ['English', 'Logical Reasoning', 'Quantitative Aptitude'];
const APT = ['Quantitative Aptitude', 'Logical Reasoning', 'English'];
const ALL: Stream[] = ['Engineering', 'Medical', 'Sciences', 'Design', 'Law', 'Commerce'];

export const BOARDS = 'CBSE Class 12';

export const PREP_EXAMS: PrepExam[] = [
  { id: BOARDS, label: 'Class 12 boards', subjects: [], choose: PCMB, streams: ALL },
  { id: 'JEE Main', subjects: PCM, streams: ['Engineering', 'Sciences'] },
  { id: 'JEE Advanced', subjects: PCM, streams: ['Engineering', 'Sciences'] },
  { id: 'BITSAT', subjects: [...PCM, 'English', 'Logical Reasoning'], streams: ['Engineering'] },
  { id: 'MHT CET', subjects: PCM, streams: ['Engineering'] },
  { id: 'WBJEE', subjects: PCM, streams: ['Engineering'] },
  { id: 'KCET', subjects: PCM, streams: ['Engineering'] },
  { id: 'COMEDK', subjects: PCM, streams: ['Engineering'] },
  { id: 'VITEEE', subjects: [...PCM, 'English'], streams: ['Engineering'] },
  { id: 'NEET UG', subjects: PCB, streams: ['Medical'] },
  { id: 'IISER IAT', subjects: PCMB, streams: ['Sciences'] },
  { id: 'NEST', subjects: PCMB, streams: ['Sciences'] },
  { id: 'CUET UG', subjects: ['English', 'Quantitative Aptitude', 'Logical Reasoning'], choose: PCMB, streams: ALL },
  { id: 'CLAT', subjects: LAW, streams: ['Law'] },
  { id: 'AILET', subjects: LAW, streams: ['Law'] },
  { id: 'IPMAT Indore', subjects: APT, streams: ['Commerce'] },
  { id: 'NPAT', subjects: APT, streams: ['Commerce'] },
  { id: 'UCEED', subjects: APT, streams: ['Design'] },
  { id: 'NID DAT', subjects: APT, streams: ['Design'] },
  { id: 'NIFT', subjects: APT, streams: ['Design'] },
];

const byId = new Map(PREP_EXAMS.map((e) => [e.id, e]));
export const prepExam = (id: string) => byId.get(id);
export const examLabel = (id: string) => byId.get(id)?.label ?? id;

/** Exams for a stream: its own first, then the rest. */
export function examsForStream(stream: Stream | undefined): PrepExam[] {
  const s = stream ?? 'Engineering';
  return [...PREP_EXAMS.filter((e) => e.streams.includes(s) && e.streams.length < ALL.length), ...PREP_EXAMS.filter((e) => e.streams.length === ALL.length), ...PREP_EXAMS.filter((e) => !e.streams.includes(s))];
}

const STREAM_DEFAULT: Record<Stream, string> = {
  Engineering: 'JEE Main', Medical: 'NEET UG', Sciences: 'IISER IAT', Law: 'CLAT', Design: 'UCEED', Commerce: 'CUET UG',
};
const BOARD_DEFAULT: Record<Stream, string[]> = {
  Engineering: PCM, Medical: PCB, Sciences: PCMB, Law: [], Design: [], Commerce: ['Mathematics'],
};

/** What to start with before the student picks: the exams they follow that have prep, else their stream's main exam,
 *  plus boards for class 11 and 12. */
export function defaultPicks(profile: Pick<Profile, 'stream' | 'classLevel'> | null | undefined, followed: string[] = []): { exams: string[]; chosen: Record<string, string[]> } {
  const stream = profile?.stream ?? 'Engineering';
  const fromFollows = followed.filter((x) => byId.has(x) && x !== BOARDS);
  const exams = fromFollows.length ? fromFollows : [STREAM_DEFAULT[stream]];
  const school = profile?.classLevel === '11' || profile?.classLevel === '12';
  const boardSubjects = BOARD_DEFAULT[stream];
  if (school && boardSubjects.length) exams.unshift(BOARDS);
  const chosen: Record<string, string[]> = {};
  if (exams.includes(BOARDS)) chosen[BOARDS] = boardSubjects;
  if (exams.includes('CUET UG')) chosen['CUET UG'] = boardSubjects.length ? boardSubjects : [];
  return { exams, chosen };
}

/** Subjects for the picked exams, in the order they first come up. */
export function subjectsForExams(exams: string[], chosen: Record<string, string[]> = {}): string[] {
  const out: string[] = [];
  for (const id of exams) {
    const e = byId.get(id);
    if (!e) continue;
    for (const s of [...(chosen[id] ?? []).filter((x) => e.choose?.includes(x)), ...e.subjects]) if (!out.includes(s)) out.push(s);
  }
  return out;
}

/** "JEE Main and boards", "JEE Main, NEET UG and boards". */
export function examsLine(exams: string[]): string {
  const names = exams.map((x) => (x === BOARDS ? 'boards' : examLabel(x)));
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const SHORT: Record<string, string> = { Mathematics: 'Maths', 'Quantitative Aptitude': 'Aptitude', 'Logical Reasoning': 'Reasoning' };

/** "4 Physics, 3 Chemistry, 3 Maths" for a set of questions. */
export function subjectMix(subjects: string[]): string {
  const n = new Map<string, number>();
  for (const s of subjects) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([s, c]) => `${c} ${SHORT[s] ?? s}`).join(', ');
}
