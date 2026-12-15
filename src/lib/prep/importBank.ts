// Reads a question bank file (CSV from a spreadsheet, or JSON) into questions, with a list of problems per row.
// Used by Admin > Question bank on the phone and by scripts/prep-import.mjs, so it has no imports that run code:
// Node runs this file directly (type stripping), and only type imports are allowed here.
import { LEVELS } from './level.ts'; // .ts so scripts/prep-import.mjs can load it under plain Node
import type { Audience, Difficulty, Pack, QType, Question } from './types';

export interface RowProblem { row: number; id?: string; message: string }
export interface ImportResult { questions: Question[]; problems: RowProblem[]; rows: number }

/** Parses CSV text: commas, double-quoted fields with "" for a quote, line breaks inside quotes, a leading BOM. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const norm = (h: string) => h.trim().toLowerCase().replace(/[\s-]+/g, '_');
const ALIASES: Record<string, string> = {
  question_id: 'id', q_id: 'id', source_exam: 'exam', question_no: 'qno', q_no: 'qno', number: 'qno', question_number: 'qno',
  class_level: 'class', grade: 'class', question_text: 'question', text: 'question', correct: 'answer', correct_answer: 'answer', key: 'answer',
  explanation: 'solution', answer_solution: 'solution', negative_marks: 'negative', minus: 'negative',
  question_image: 'image', image_url: 'image', solution_image_url: 'solution_image', source: 'source_url', link: 'source_url', checked: 'reviewed',
  shift: 'paper', set: 'paper', like_exam: 'exam_level', difficulty_level: 'exam_level',
};
const key = (h: string) => { const k = norm(h); return ALIASES[k] ?? k; };

const TYPE_WORDS: Record<string, QType> = {
  single: 'single', mcq: 'single', scq: 'single', single_correct: 'single', objective: 'single',
  multi: 'multi', multiple: 'multi', mcq_multi: 'multi', multiple_correct: 'multi', msq: 'multi',
  numeric: 'numeric', numerical: 'numeric', integer: 'numeric', nat: 'numeric', number: 'numeric',
  written: 'written', subjective: 'written', short: 'written', long: 'written', short_answer: 'written', long_answer: 'written', case: 'written', case_based: 'written', descriptive: 'written',
};

const letter = (i: number) => String.fromCharCode(65 + i);
const slug = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (v: unknown): number | null => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const n = Number(String(v).trim().replace(/^[+-]$/, ''));
  return Number.isFinite(n) ? n : null;
};
const yes = (v: unknown) => /^(y|yes|true|1|reviewed|checked)$/i.test(String(v ?? '').trim());

/** One row of the bank as field name -> value; options may come as option_a.. columns or an options list. */
type Raw = Record<string, unknown>;

/** Turns option letters or numbers like "b", "(B)", "2", "A, C", "AC" into letters, given how many options there are. */
export function letters(answer: unknown, optionCount: number): string[] | null {
  const parts = Array.isArray(answer) ? answer.map(String) : String(answer ?? '').split(/[,;/&\s]+|\band\b/i);
  const out: string[] = [];
  for (let p of parts) {
    p = p.trim().replace(/^[([{]|[)\]}.]$/g, '').trim();
    if (!p) continue;
    if (/^[A-Za-z]+$/.test(p) && p.length > 1 && p.length <= optionCount && !/^(and|or)$/i.test(p)) {
      for (const c of p.toUpperCase()) out.push(c);
    } else if (/^[A-Za-z]$/.test(p)) out.push(p.toUpperCase());
    else if (/^\d+$/.test(p) && +p >= 1 && +p <= optionCount) out.push(letter(+p - 1));
    else return null;
  }
  const uniq = [...new Set(out)].sort();
  return uniq.length && uniq.every((c) => c.charCodeAt(0) - 65 < optionCount) ? uniq : null;
}

/** A numeric answer: "2.5", "2.4-2.6", "2.4 to 2.6", "-3". Returns [value] or [low, high]. */
export function numericAnswer(answer: unknown): string[] | null {
  const s = (Array.isArray(answer) ? answer.join(' to ') : String(answer ?? '')).trim();
  const one = num(s);
  if (one !== null) return [String(one)];
  const m = s.match(/^(-?\d*\.?\d+)\s*(?:to|-|–|—|\.\.)\s*(-?\d*\.?\d+)$/i);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    return [String(Math.min(a, b)), String(Math.max(a, b))];
  }
  return null;
}

function rowToQuestion(r: Raw, row: number, problems: RowProblem[]): Question | null {
  const get = (k: string) => { const v = r[k]; return v === undefined || v === null ? '' : String(v).trim(); };
  const bad = (message: string) => { problems.push({ row, id: get('id') || undefined, message }); return null; };

  let options: string[] = [];
  if (Array.isArray(r.options)) options = r.options.map((o) => String(o ?? '').trim());
  else {
    const optKeys = Object.keys(r).filter((k) => /^option_?[a-z]$/.test(k)).sort((a, b) => a.slice(-1).localeCompare(b.slice(-1)));
    options = optKeys.map((k) => get(k));
  }
  while (options.length && !options[options.length - 1]) options.pop();
  if (options.some((o) => !o)) return bad('An option in the middle is empty. Fill options A, B, C, D in order.');

  const text = get('question');
  const subject = get('subject');
  const chapter = get('chapter');
  const solution = get('solution');
  if (!text) return bad('The question text is empty.');
  if (!subject) return bad('Subject is empty.');
  if (!chapter) return bad('Chapter is empty.');

  const typeWord = norm(get('type'));
  let type: QType | undefined = typeWord ? TYPE_WORDS[typeWord] : undefined;
  if (typeWord && !type) return bad(`Type "${get('type')}" is not one of single, multi, numeric, written.`);
  if (!type) {
    if (options.length >= 2) type = (letters(r.answer, options.length)?.length ?? 1) > 1 ? 'multi' : 'single';
    else if (numericAnswer(r.answer)) type = 'numeric';
    else type = 'written';
  }

  let answer: string[] = [];
  if (type === 'single' || type === 'multi') {
    if (options.length < 2) return bad(`A ${type} question needs at least two options.`);
    const a = letters(r.answer, options.length);
    if (!a) return bad(`Answer "${get('answer')}" isn't an option letter (A to ${letter(options.length - 1)}).`);
    if (type === 'single' && a.length !== 1) return bad(`A single-answer question has ${a.length} answers (${a.join(', ')}). Use type multi if more than one is right.`);
    answer = a;
  } else if (type === 'numeric') {
    const a = numericAnswer(r.answer);
    if (!a) return bad(`Answer "${get('answer')}" isn't a number or a range like 2.4-2.6.`);
    answer = a;
  } else if (!solution) return bad('A written question needs a solution or model answer.');
  if (!solution) return bad('The solution is empty.');

  const marks = num(r.marks);
  const negative = num(r.negative);
  const year = num(r.year);
  if (r.marks !== undefined && get('marks') && marks === null) return bad(`Marks "${get('marks')}" isn't a number.`);
  if (r.year !== undefined && get('year') && (year === null || year < 1980 || year > 2100)) return bad(`Year "${get('year')}" doesn't look like a year.`);
  const diff = get('difficulty').toLowerCase();
  const difficulty: Difficulty | undefined = diff === 'easy' || diff === 'medium' || diff === 'hard' ? diff : diff === 'moderate' ? 'medium' : diff === 'difficult' || diff === 'tough' ? 'hard' : undefined;
  if (diff && !difficulty) return bad(`Difficulty "${get('difficulty')}" should be easy, medium or hard.`);
  const lvl = get('exam_level');
  const level = LEVELS.find((l) => l.toLowerCase() === lvl.toLowerCase());
  if (lvl && !level) return bad(`Exam level "${lvl}" should be one of: ${LEVELS.join(', ')}.`);
  const cls = get('class').replace(/\D/g, '');
  const pic = (v: string) => (v && !/^(https:\/\/|data:image\/)/i.test(v) ? undefined : v || undefined);
  if (get('image') && !pic(get('image'))) return bad('The question image must be a web address starting with https:// or a data:image.');
  if (get('solution_image') && !pic(get('solution_image'))) return bad('The solution image must be a web address starting with https:// or a data:image.');
  const source = get('source_url');
  if (source && !/^https?:\/\//i.test(source)) return bad('The source link must start with http:// or https://.');

  const exam = get('exam') || 'Original';
  const q: Question = {
    id: get('id'),
    exam,
    year: year ?? undefined,
    paper: get('paper') || undefined,
    qno: get('qno') || undefined,
    classLevel: cls === '11' || cls === '12' ? cls : undefined,
    subject,
    chapter,
    topic: get('topic') || undefined,
    type,
    marks: marks ?? 1,
    negative: Math.abs(negative ?? 0),
    text,
    options: type === 'single' || type === 'multi' ? options : undefined,
    answer,
    solution,
    difficulty,
    level,
    image: pic(get('image')),
    solutionImage: pic(get('solution_image')),
    source: source || undefined,
    reviewed: yes(r.reviewed) || undefined,
  };
  return q;
}

/** Gives every question an id, making one from exam, year, paper, subject and number when missing; reports repeats. */
function assignIds(items: { q: Question; row: number }[], problems: RowProblem[]): Question[] {
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const { q, row } of items) {
    let id = q.id;
    if (!id) {
      const base = slug([q.exam, q.year, q.paper, q.subject, q.qno ?? `r${row}`].filter((x) => x !== undefined && x !== '').join('-'));
      id = base;
      for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
    } else if (seen.has(id)) {
      problems.push({ row, id, message: `Id "${id}" is used twice. Each question needs its own id.` });
      continue;
    }
    seen.add(id);
    out.push({ ...q, id });
  }
  return out;
}

/** Reads rows given as objects (from JSON, or CSV with a header row). Row numbers count the header as row 1, like a spreadsheet. */
export function importRows(rows: Raw[], firstRow = 2): ImportResult {
  const problems: RowProblem[] = [];
  const items: { q: Question; row: number }[] = [];
  rows.forEach((raw, i) => {
    const r: Raw = {};
    for (const [k, v] of Object.entries(raw ?? {})) {
      let kk = key(k);
      // A "level" column is an exam level when it names one (JEE Main, NEET...), otherwise a difficulty (easy, medium, hard).
      if (kk === 'level') kk = LEVELS.some((l) => l.toLowerCase() === String(v ?? '').trim().toLowerCase()) ? 'exam_level' : 'difficulty';
      // A column given by another name never overwrites one given by its own name.
      if (kk !== norm(k) && r[kk] !== undefined && r[kk] !== null && String(r[kk]).trim() !== '') continue;
      r[kk] = v;
    }
    const q = rowToQuestion(r, firstRow + i, problems);
    if (q) items.push({ q, row: firstRow + i });
  });
  return { questions: assignIds(items, problems), problems, rows: rows.length };
}

export function importCsv(text: string): ImportResult {
  const table = parseCsv(text);
  if (!table.length) return { questions: [], problems: [{ row: 1, message: 'The file is empty.' }], rows: 0 };
  const head = table[0].map((h) => key(h));
  const missing = ['subject', 'chapter', 'question', 'solution'].filter((k) => !head.includes(k));
  if (missing.length) return { questions: [], problems: [{ row: 1, message: `The header row has no ${missing.join(', ')} column.` }], rows: table.length - 1 };
  const rows = table.slice(1).map((cells) => Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ''])));
  return importRows(rows);
}

/** JSON: a list of questions, or { title?, chapters?, questions: [...] }. */
export function importJson(text: string): ImportResult & { title?: string; chapters?: Record<string, string[]> } {
  let parsed: unknown;
  try { parsed = JSON.parse(text.replace(/^﻿/, '')); } catch (e) {
    return { questions: [], problems: [{ row: 0, message: `The file isn't valid JSON: ${(e as Error).message}` }], rows: 0 };
  }
  const obj = parsed as { title?: unknown; chapters?: unknown; questions?: unknown };
  const list = Array.isArray(parsed) ? parsed : Array.isArray(obj?.questions) ? obj.questions : null;
  if (!list) return { questions: [], problems: [{ row: 0, message: 'The JSON needs a list of questions, or an object with a "questions" list.' }], rows: 0 };
  const res = importRows(list as Raw[], 1);
  const chapters = obj && !Array.isArray(parsed) && obj.chapters && typeof obj.chapters === 'object' ? (obj.chapters as Record<string, string[]>) : undefined;
  return { ...res, title: typeof obj?.title === 'string' ? obj.title : undefined, chapters };
}

/** Reads a bank file by its name: .json as JSON, anything else as CSV. */
export function importFile(name: string, text: string) {
  return /\.json$/i.test(name) || /^\s*[[{]/.test(text) ? importJson(text) : importCsv(text);
}

/** Builds a pack from imported questions. */
export function makePack(questions: Question[], opts: { id: string; title: string; audience: Audience; chapters?: Record<string, string[]>; made?: string }): Pack {
  const subjects = [...new Set(questions.map((q) => q.subject))];
  return { id: slug(opts.id) || 'pack', title: opts.title, audience: opts.audience, count: questions.length, made: opts.made ?? new Date().toISOString(), subjects, chapters: opts.chapters, questions };
}

/** Columns of the CSV template, in order. */
export const TEMPLATE_COLUMNS = [
  'id', 'exam', 'year', 'paper', 'qno', 'class', 'subject', 'chapter', 'topic', 'type', 'marks', 'negative',
  'question', 'option_a', 'option_b', 'option_c', 'option_d', 'answer', 'solution', 'difficulty', 'exam_level', 'image', 'solution_image', 'source_url', 'reviewed',
];
