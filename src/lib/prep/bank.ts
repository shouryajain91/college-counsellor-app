// Where the questions come from: packs bundled with the app (src/data/prep, made by scripts/prep-import.mjs)
// and packs loaded onto this phone from Admin > Question bank (kept in the phone's database, not in the app's state).
// A pack marked for testers shows only on phones where the admin PIN was entered.
import { getUi } from '../ui';
import { getState } from '../store';
import { defaultPicks, subjectsForExams } from './exams';
import { getPrep, setImported } from './store';
import type { Pack, PackMeta, Question } from './types';
import bundledIndex from '../../data/prep/index.json';

/** Bundled packs, read only when prep opens so they don't slow the app's start. */
const bundledFiles = import.meta.glob<Pack>('../../data/prep/packs/*.json', { import: 'default' });

export const BUNDLED: PackMeta[] = (bundledIndex as PackMeta[]).filter((p) => p && p.id);

const canSee = (p: PackMeta) => p.audience === 'everyone' || !!getUi().adminUnlocked;

/** Packs this phone may show, bundled first; a loaded pack with the same id replaces the bundled one. */
export function visiblePacks(): (PackMeta & { local: boolean })[] {
  const local = getPrep().imported;
  const ids = new Set(local.map((p) => p.id));
  return [...BUNDLED.filter((p) => !ids.has(p.id)).map((p) => ({ ...p, local: false })), ...local.map((p) => ({ ...p, local: true }))].filter(canSee);
}

export const hasPrep = () => visiblePacks().some((p) => p.count > 0);

/** The subjects a student's stream is tested on, in the order to show them. Others still show, after these. */
const STREAM_SUBJECTS: Record<string, string[]> = {
  Engineering: ['Physics', 'Chemistry', 'Mathematics'],
  Medical: ['Biology', 'Physics', 'Chemistry'],
  Sciences: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
  Design: ['Quantitative Aptitude', 'Logical Reasoning', 'English'],
  Law: ['English', 'Logical Reasoning', 'Quantitative Aptitude'],
  Commerce: ['Quantitative Aptitude', 'Logical Reasoning', 'English'],
};

/** The student's own subjects among those in the bank; all of them when none match (e.g. a pack of other subjects). */
export function subjectsFor(stream: string | undefined, available: string[]): string[] {
  const mine = (STREAM_SUBJECTS[stream ?? 'Engineering'] ?? []).filter((x) => available.includes(x));
  return mine.length ? mine : available;
}

/** The exams the student is preparing for: their own picks, or the defaults until they pick. */
export function myExams(): { exams: string[]; chosen: Record<string, string[]>; picked: boolean } {
  const p = getPrep();
  if (p.exams?.length) return { exams: p.exams, chosen: p.examSubjects ?? {}, picked: true };
  const st = getState();
  return { ...defaultPicks(st.profile, st.follows?.exams ?? []), picked: false };
}

/** Subjects for the student's exams that have questions in the bank; their stream's subjects when none do. */
export function prepSubjects(available: string[]): string[] {
  const { exams, chosen } = myExams();
  const mine = subjectsForExams(exams, chosen).filter((x) => available.includes(x));
  return mine.length ? mine : subjectsFor(getState().profile?.stream, available);
}

/** The Prep tab shows for students in class 11 and 12 once practice questions are in the app,
 *  and on phones with admin on, to try loaded questions. */
export const showPrepTab = (classLevel: string | undefined, admin = !!getUi().adminUnlocked) =>
  hasPrep() && (classLevel === '11' || classLevel === '12' || admin);

// ---- The phone's database for loaded packs (IndexedDB), with an in-memory stand-in where there is none (tests).
const DB = 'college-counsellor-prep';
const STORE = 'packs';
const memory = new Map<string, Pack>();
const hasIdb = () => typeof indexedDB !== 'undefined';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { resolve(req.result as T); d.close(); };
    tx.onerror = () => { reject(tx.error); d.close(); };
  });
}

async function readLocal(id: string): Promise<Pack | undefined> {
  if (!hasIdb()) return memory.get(id);
  return idb<Pack | undefined>('readonly', (s) => s.get(id));
}

/** Saves a pack on this phone, replacing one with the same id. */
export async function saveLocalPack(pack: Pack) {
  if (hasIdb()) await idb('readwrite', (s) => s.put(pack, pack.id));
  else memory.set(pack.id, pack);
  const { questions: _q, chapters: _c, ...meta } = pack;
  void _q; void _c;
  setImported([...getPrep().imported.filter((p) => p.id !== pack.id), meta]);
  cache = null;
}

export async function removeLocalPack(id: string) {
  if (hasIdb()) await idb('readwrite', (s) => s.delete(id));
  else memory.delete(id);
  setImported(getPrep().imported.filter((p) => p.id !== id));
  cache = null;
}

export interface Bank { questions: Question[]; byId: Map<string, Question>; chapters: Record<string, string[]>; packs: string[] }
let cache: { key: string; bank: Bank } | null = null;

/** All questions of the visible packs. A question id that appears twice keeps its first copy. */
export async function loadBank(): Promise<Bank> {
  const packs = visiblePacks();
  const key = packs.map((p) => `${p.id}@${p.made}`).join('|');
  if (cache?.key === key) return cache.bank;
  const questions: Question[] = [];
  const byId = new Map<string, Question>();
  const chapters: Record<string, string[]> = {};
  for (const meta of packs) {
    let pack: Pack | undefined;
    try {
      if (meta.local) pack = await readLocal(meta.id);
      else {
        const file = Object.entries(bundledFiles).find(([path]) => path.endsWith(`/${meta.id}.json`));
        pack = file ? await file[1]() : undefined;
      }
    } catch {
      pack = undefined;
    }
    if (!pack) continue;
    for (const q of pack.questions) {
      if (byId.has(q.id)) continue;
      byId.set(q.id, q);
      questions.push(q);
    }
    // Join each subject's chapter order across packs (class 12 first, then class 11 chapters not named there).
    for (const [s, list] of Object.entries(pack.chapters ?? {})) chapters[s] = [...(chapters[s] ?? []), ...list.filter((c) => !chapters[s]?.includes(c))];
  }
  const bank = { questions, byId, chapters, packs: packs.map((p) => p.id) };
  cache = { key, bank };
  return bank;
}

/** The questions already loaded for the visible packs, if any, so a screen can show them at once without a loading step. */
export function peekBank(): Bank | null {
  const key = visiblePacks().map((p) => `${p.id}@${p.made}`).join('|');
  return cache?.key === key ? cache.bank : null;
}

/** Forgets the loaded questions, e.g. after the admin PIN is entered or removed. */
export const clearBankCache = () => { cache = null; };
