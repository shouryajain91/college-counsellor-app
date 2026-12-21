// CC v2 Home (Shourya's sketches, 21 Dec): Home leads with the products that matter most to this student right now.
// The stage of their main exam (JEE Main, NEET, CLAT...) sets the base order:
//   before exam day: Prep, Scholarships, Counsellor, then Exams, Colleges (Class 11 always stays here)
//   exam day until the result: Exams, Colleges, Counsellor, then Scholarships, Prep
//   after the result: Counsellor, Scholarships, Colleges, then Exams, Prep
// Then every date that matters to the student can move a product up: a date in the next 14 days puts its product
// first (soonest first), so "BITSAT applications close in 6 days" puts Exams ahead of JEE Main prep. Dates count for
// exams and colleges the student has not added yet too, when they fit the student (an exam their matching or saved
// colleges take, or their stream's main exam), and each such date carries an Add button (and a way to hide it).
import { applyDate } from './cycleDates';
import { collegeById, examByName } from './data';
import { todayISO } from './format';
import type { ApplyWindow } from './live';
import { shortName } from './names';
import { examsForCollege, examTimeline } from './notify';
import { pastForm, stageOf } from './progress';
import { hasAnyScore } from './predict';
import { examsOf, examStreams, otherField, streamInfo, streamOf, type Stream } from './streams';
import type { AppState, Profile } from './types';
import { matches } from './why';

export type Product = 'prep' | 'scholarships' | 'counsellor' | 'exams' | 'colleges';
export type Stage = 'before' | 'between' | 'after';

export const PRODUCT_NAME: Record<Product, string> = {
  prep: 'Preparation', scholarships: 'Scholarships', counsellor: 'AI counsellor', exams: 'Exams', colleges: 'Colleges',
};

export const BASE_ORDER: Record<Stage, Product[]> = {
  before: ['prep', 'scholarships', 'counsellor', 'exams', 'colleges'],
  between: ['exams', 'colleges', 'counsellor', 'scholarships', 'prep'],
  after: ['counsellor', 'scholarships', 'colleges', 'exams', 'prep'],
};

export const STAGE_WORDS: Record<Stage, string> = { before: 'Before the exam', between: 'Waiting for the result', after: 'After the result' };

/** A date that can move a product up the page. */
export interface Moment {
  key: string;
  date: string;
  title: string;
  kind: string;
  product: Product;
  conf: string;
  exam?: string;
  college?: number;
  /** On the student's own list: an exam they follow, or a college they saved. */
  mine: boolean;
  /** Why it is here when it is not on their list ("HBTU and 3 more of your colleges take it"). */
  why?: string;
  /** Last cycle's date moved to this one: this cycle's date is not out yet. */
  tentative?: boolean;
  source?: string;
}

export interface HomePlan {
  stage: Stage;
  main: string;
  mainDay: string | null;
  /** Products, most important first. */
  order: Product[];
  /** The nearest date for each product, if it has one in the next 60 days. */
  next: Partial<Record<Product, Moment>>;
  /** Every upcoming date in the next 60 days, soonest first. */
  moments: Moment[];
}

/** Days within which a date moves its product to the top, and within which it is marked urgent. */
export const SOON_DAYS = 14;
export const URGENT_DAYS = 3;
const HORIZON_DAYS = 60;

const DAY = 86_400_000;
export const daysBetween = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const inStream = (e: string, stream: Stream) => examsOf(stream).includes(e) || examStreams(e).includes(stream) || otherField(e) != null;

/** The student's main exam: the first of their stream's main exams they picked, else the stream's first. */
export function mainExam(p: Profile): string {
  const mains = streamInfo(streamOf(p)).main;
  const picked = Object.keys(p.scores ?? {});
  return mains.find((m) => picked.includes(m)) ?? mains[0];
}

export function stageFor(p: Profile, today = todayISO()): { stage: Stage; main: string; mainDay: string | null } {
  const main = mainExam(p);
  const e = examByName.get(main);
  const mainDay = e?.examDate ?? null;
  if (p.classLevel === '11') return { stage: 'before', main, mainDay };
  const st = stageOf(p.scores?.[main]);
  if (st === 'result' || (e?.resultDate && today >= e.resultDate)) return { stage: 'after', main, mainDay };
  if (st === 'appeared' || (mainDay && today >= mainDay)) return { stage: 'between', main, mainDay };
  return { stage: 'before', main, mainDay };
}

/** Which product a dated step belongs to. */
function productOf(kind: string, exam: string | undefined, main: string): Product {
  if (kind === 'exam') return exam === main ? 'prep' : 'exams';
  if (kind === 'result' || kind === 'answer_key') return exam === main ? 'counsellor' : 'exams';
  if (['counselling_open', 'choice_close', 'allotment', 'fee_close', 'college_apply_close', 'college_exam', 'college_result'].includes(kind)) return 'colleges';
  return 'exams';
}

export interface PlanInput {
  /** Application windows read for colleges (lib/live.ts loadApplyWindows), by college id. */
  windows?: Map<number, ApplyWindow[]>;
  /** Suggestions the student hid: 'exam:BITSAT', 'college:510'. */
  hidden?: string[];
}

/** Colleges whose dates matter: saved ones first, then the best matches not saved yet. */
export function collegesToWatch(s: AppState, max = 6): { id: number; mine: boolean }[] {
  const p = s.profile;
  const saved = s.shortlist.map((id) => ({ id, mine: true }));
  const good = p && hasAnyScore(p) ? matches(p).filter((m) => m.chance === 'Safe' || m.chance === 'Good').map((m) => m.college.id) : [];
  const more = good.filter((id) => !s.shortlist.includes(id)).slice(0, Math.max(0, max - saved.length)).map((id) => ({ id, mine: false }));
  return [...saved, ...more];
}

/** Exams that fit the student but they have not added: their stream's main exams and the exams their colleges take. */
export function examsToSuggest(s: AppState): { exam: string; why: string }[] {
  const p = s.profile;
  if (!p) return [];
  const stream = streamOf(p);
  const mine = new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams]);
  const takers = new Map<string, string[]>();
  for (const { id } of collegesToWatch(s, 12)) {
    const c = collegeById.get(id);
    if (!c) continue;
    for (const e of examsForCollege(id)) {
      if (mine.has(e) || !inStream(e, stream) || !examByName.has(e)) continue;
      takers.set(e, [...(takers.get(e) ?? []), shortName(c)]);
    }
  }
  const out = [...takers.entries()].sort((a, b) => b[1].length - a[1].length).map(([exam, cs]) => ({
    exam, why: cs.length === 1 ? `${cs[0]} takes it` : `${cs[0]} and ${cs.length - 1} more of your colleges take it`,
  }));
  for (const m of streamInfo(stream).main) {
    if (!mine.has(m) && examByName.has(m) && !takers.has(m)) out.push({ exam: m, why: `A main ${streamInfo(stream).label.toLowerCase()} exam` });
  }
  return out;
}

export function homePlan(s: AppState, input: PlanInput = {}, today = todayISO()): HomePlan {
  const p = s.profile!;
  const { stage, main, mainDay } = stageFor(p, today);
  const hidden = new Set(input.hidden ?? []);
  const until = iso(new Date(Date.parse(today) + HORIZON_DAYS * DAY));
  const seen = new Map<string, Moment>();
  const add = (m: Moment) => { if (m.date >= today && m.date <= until && !seen.has(m.key)) seen.set(m.key, m); };

  // Exams on the student's list: the ones they follow or picked.
  const followed = new Set(s.follows.exams);
  const picked = Object.keys(p.scores ?? {});
  const ownExams = [...new Set([...s.follows.exams, ...picked, main])];
  for (const exam of ownExams) {
    const formDone = pastForm(p.scores?.[exam]);
    for (const it of examTimeline(exam)) {
      if ((it.kind === 'apply_open' || it.kind === 'apply_close') && formDone) continue;
      add({ key: it.key, date: it.date, title: it.title, kind: it.kind, product: productOf(it.kind, exam, main), conf: it.conf, exam, mine: followed.has(exam), source: it.source,
        why: followed.has(exam) ? undefined : picked.includes(exam) ? 'You picked this exam' : 'Your main exam' });
    }
  }
  // Exams that fit but are not on the list: only their form and exam dates.
  for (const { exam, why } of examsToSuggest(s)) {
    if (hidden.has(`exam:${exam}`)) continue;
    for (const it of examTimeline(exam)) {
      if (!['apply_open', 'apply_close', 'exam'].includes(it.kind)) continue;
      add({ key: it.key, date: it.date, title: it.title, kind: it.kind, product: 'exams', conf: it.conf, exam, mine: false, why, source: it.source });
    }
  }
  // Colleges' own application windows, for saved colleges and the best matches.
  const now = new Date(`${today}T12:00:00`);
  for (const { id, mine } of collegesToWatch(s)) {
    if (!mine && hidden.has(`college:${id}`)) continue;
    const c = collegeById.get(id);
    if (!c) continue;
    for (const w of input.windows?.get(id) ?? []) {
      const d = applyDate(w.from, w.to, w.cycle, now);
      if (!d || d.status === 'past') continue;
      const close = iso(d.end);
      add({
        key: `c${id}:${w.round ?? ''}:${close}`, date: close, title: `${shortName(c)} applications close${w.round ? ` (${w.round})` : ''}`,
        kind: 'college_apply_close', product: 'colleges', conf: d.tentative ? 'estimated' : w.conf, college: id, mine, tentative: d.tentative,
        why: mine ? undefined : 'A strong or good match for you',
      });
    }
  }

  const moments = [...seen.values()].sort((a, b) => a.date.localeCompare(b.date) || Number(b.mine) - Number(a.mine));
  const next: Partial<Record<Product, Moment>> = {};
  for (const m of moments) if (!next[m.product]) next[m.product] = m;

  const base = BASE_ORDER[stage];
  const soon = base.filter((x) => next[x] && daysBetween(next[x]!.date, today) <= SOON_DAYS)
    .sort((a, b) => next[a]!.date.localeCompare(next[b]!.date) || base.indexOf(a) - base.indexOf(b));
  const order = [...soon, ...base.filter((x) => !soon.includes(x))];
  return { stage, main, mainDay, order, next, moments };
}

/** "today", "tomorrow", "in 6 days". */
export function whenWords(date: string, today = todayISO()): string {
  const d = daysBetween(date, today);
  return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
}
