// Test prep (Dec 2026): practice from a question bank with solutions, for students in class 11 and 12.
// The bank comes from the content team as a spreadsheet (CSV) or JSON file. scripts/prep-import.mjs turns it into a
// pack bundled with the app (src/data/prep), and Admin > Question bank loads a file onto one phone for testing.
// The format is described in docs/prep-question-bank.md.

/** single: one correct option. multi: one or more correct options, all needed. numeric: a number typed in.
 *  written: a board-style answer written on paper; the student marks it against the solution. */
export type QType = 'single' | 'multi' | 'numeric' | 'written';
export type Difficulty = 'easy' | 'medium' | 'hard';
/** Who may see a pack: 'testers' only on phones where the admin PIN was entered, 'everyone' for all students. */
export type Audience = 'testers' | 'everyone';

export interface Question {
  /** Unique within the bank, e.g. JEE-Main-2024-27Jan-S1-PHY-12. Made from exam, year, paper, subject and number when left out. */
  id: string;
  /** Where the question comes from: 'CBSE Class 12', 'JEE Main', 'NEET UG', 'CUET UG', or 'Original' for new questions. */
  exam: string;
  year?: number;
  /** Paper, shift or set, e.g. '55/1/1' or '27 Jan Shift 1'. */
  paper?: string;
  /** Question number in that paper. */
  qno?: string;
  classLevel?: '11' | '12';
  subject: string;
  chapter: string;
  topic?: string;
  type: QType;
  marks: number;
  /** Marks taken off for a wrong answer (positive number, e.g. 1 for JEE Main's -1). */
  negative: number;
  /** Question text. Line breaks are kept. */
  text: string;
  /** Option texts in order: A, B, C, D (and more if needed). Only for single and multi. */
  options?: string[];
  /** single/multi: option letters ['B'] or ['A','C']. numeric: [value] or [low, high] for an accepted range. written: []. */
  answer: string[];
  solution: string;
  difficulty?: Difficulty;
  /** Which exam it is like in difficulty, if the content team set it: 'Boards', 'JEE Main', 'NEET', 'JEE Advanced', 'CUET'... Worked out from difficulty when left out. */
  level?: string;
  /** Picture for the question or the solution: a web address (https) or a data: URI. */
  image?: string;
  solutionImage?: string;
  /** Page of the official paper the question comes from. */
  source?: string;
  /** Set when a teacher has checked the solution. */
  reviewed?: boolean;
}

export interface PackMeta {
  id: string;
  title: string;
  audience: Audience;
  count: number;
  /** When the pack was made (ISO time). */
  made: string;
  subjects: string[];
}
export interface Pack extends PackMeta {
  /** Chapter order per subject, as in the syllabus. Chapters missing here come after, in the order first seen. */
  chapters?: Record<string, string[]>;
  questions: Question[];
}

export type PrepMode = 'daily' | 'chapter' | 'mistakes' | 'mock';

export interface Attempt {
  /** Question id. */
  q: string;
  /** When it was answered (ISO time). */
  at: string;
  /** Right or wrong; for written answers, the student's own mark as a share of full marks (0, 0.5 or 1). */
  score: number;
  /** What the student gave: option letters, the number typed, or empty for written answers. */
  given: string[];
  /** Seconds spent on the question. */
  secs: number;
  mode: PrepMode;
}

export interface PrepState {
  attempts: Attempt[];
  /** Today's Daily 10: the date it was picked for and the question ids. */
  daily?: { date: string; ids: string[] };
  /** Exams the student is preparing for (ids from PREP_EXAMS). Not set until they pick; defaults are used till then. */
  exams?: string[];
  /** Subjects the student chose for exams that let them choose (boards, CUET UG). */
  examSubjects?: Record<string, string[]>;
  /** Daily practice reminder on the phone. */
  reminder?: { on: boolean; hour: number; minute: number };
  /** Packs loaded onto this phone from Admin > Question bank (the questions themselves are kept separately). */
  imported: PackMeta[];
  /** Questions the student flagged with "Report a problem", with what they said. */
  /** Problems the student reported on a question; sent marks the ones the server has. */
  reports: Report[];
  /** Finished timed mock tests, newest last. */
  mocks?: import('./mock').MockRecord[];
  /** Board, coaching and the chapters the student says they have or haven't studied (coverage.ts). */
  pacing?: import('./coverage').Pacing;
}

/** A student's "Report a problem" on one question, kept on the phone until the server has it. */
export interface Report { q: string; at: string; note: string; subject?: string; chapter?: string; sent?: boolean }
