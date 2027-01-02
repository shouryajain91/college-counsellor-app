// How a college picks students when it has no published rank cutoff: its own test, an application and interview, class 12
// or JEE Main merit. Researched 15 Dec 2026 from each college's own pages and education sites (data/raw/admission-guide.json,
// with links). The numbers are a rough guide to what admitted students usually had, never a cutoff, and most come from
// education sites, so every screen says so.
import { notForThem } from './women';
import { nirfSortKey } from './nirf';
import guides from '../data/admission-guide.json';
import { collegeById, cutoffsByCollege, data } from './data';
import { chanceFor, softenChance } from './predict';
import { sectionFor } from './pool';
import { homeId, sectionPage } from './sections';
import { rankFor } from './scores';
import { streamOf } from './streams';
import type { Chance, College, Profile } from './types';

export type AdmissionMode = 'application_interview' | 'own_test' | 'merit' | 'state_counselling' | 'mixed';

export interface GuideNumber { test: string; unit: 'rank' | 'percentile' | 'score' | 'percent'; value: number; what: string; official: boolean; src: string }
export interface AdmissionGuide {
  id: number; mode: AdmissionMode; how: string; tests: string[]; interview: boolean | null; eligibility: string | null;
  guide: string | null; numbers: GuideNumber[]; confidence: 'low' | 'medium'; checked: string; src: string[];
}

/** Exams many colleges share; anything else in a college's list is its own test. */
const COMMON = /^(JEE|CUET|SAT|ACT|Class 12|NEET|MHT|GUJCET|KCET|OJEE|IPU|HSTES|CG PET|State|AMCAT|Olympiad|ACPC)/i;

const byId = new Map((guides as AdmissionGuide[]).map((g) => [g.id, g]));

export function admissionGuide(id: number): AdmissionGuide | null {
  return byId.get(sectionPage(id)) ?? null;
}

/** A few words on how it picks, for a list or a compare cell. */
export function modeShort(g: AdmissionGuide): string {
  const own = g.tests.find((t) => !COMMON.test(t));
  switch (g.mode) {
    case 'application_interview': return 'Picks by application and interview';
    case 'own_test': return own ? `Picks by its own test, ${own.replace(/\s*\(.*\)$/, '')}` : 'Picks by its own test';
    case 'merit': return 'Picks on JEE Main or class 12 marks';
    case 'state_counselling': return 'Mostly through state counselling';
    default: return g.interview ? 'Several routes, with an interview' : 'Several ways in';
  }
}

/** Where the rough guide's numbers came from, said plainly. */
export function guideSourceNote(g: AdmissionGuide): string {
  const off = g.numbers.length > 0 && g.numbers.every((n) => n.official);
  const sites = [...new Set(g.numbers.filter((n) => !n.official).map((n) => n.src))];
  const from = off ? 'the college\'s own pages' : sites.length ? `education sites (${sites.join(', ')}), not the college` : 'the college\'s own pages';
  return `A rough guide, not a cutoff: from ${from}, checked ${checkedWords(g.checked)}. This college publishes no cutoff, so treat it loosely.`;
}

function checkedWords(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

// ---- "Colleges you apply to directly", under the student's matches ------------------------------------------------


/** Deadline labels in the exam calendar that belong to a college here (the calendar names the college, not its id). */
const DEADLINE_LABEL: Record<number, string> = { 2272: 'Plaksha', 2284: 'Shiv Nadar', 2270: 'IIIT Hyderabad' };

export interface DirectCollege {
  c: College; g: AdmissionGuide;
  /** A rough chance from a reported JEE Main closing rank, never Safe; set only when the student has a JEE Main rank. */
  chance?: Chance; ref?: GuideNumber;
  /** The lowest class 12 percentage its rules name, and whether the student's own is below it. */
  minPct?: number; below?: boolean;
  deadline?: { date: string; label: string };
}

/** The first class 12 percentage the eligibility rule names: its main minimum (later ones are for reserved seats or other
 *  routes). None when the rule says there is no minimum (Plaksha's 80% is only for an offer made before results), and a
 *  figure for class 10 doesn't count. */
export function minClass12(g: AdmissionGuide): number | undefined {
  const e = g.eligibility ?? '';
  if (/no minimum/i.test(e)) return undefined;
  for (const m of e.matchAll(/(\d{2})\s*%/g)) {
    if (/class 10/i.test(e.slice(Math.max(0, m.index! - 30), m.index!))) continue;
    return Number(m[1]);
  }
  return undefined;
}

/** The student's JEE Main rank, or one worked out from their percentile, as the matches above use. */
const jeeRank = (p: Profile): number | undefined => rankFor('JEE Main', p.scores['JEE Main']);

/** A rough chance on the easiest reported JEE Main closing rank (any branch or round) (the guide's numbers), one step lower, never Safe. */
export function roughChance(g: AdmissionGuide, rank: number): { chance: Chance; ref: GuideNumber } | null {
  // Only real closing ranks: some numbers are rules (a rank that skips the college's own test, a scholarship band).
  const refs = g.numbers.filter((n) => n.unit === 'rank' && /^JEE Main/.test(n.test) && /closing/i.test(n.what) && !/exempt|scholarship/i.test(n.what));
  if (!refs.length) return null;
  const ref = refs.reduce((a, b) => (b.value > a.value ? b : a));
  return { chance: softenChance(chanceFor('rank', rank, ref.value), 'model'), ref };
}

/** Colleges in the student's stream with no cutoff that the student applies to directly, with what the app can say about each. */
export function directColleges(p: Profile, today = new Date().toISOString().slice(0, 10)): DirectCollege[] {
  const stream = streamOf(p);
  const rank = jeeRank(p);
  const out: DirectCollege[] = [];
  for (const g of guides as AdmissionGuide[]) {
    // A guide was written for one section: it is shown to that section's students only.
    const id = homeId(g.id), c = collegeById.get(id);
    if (!c || notForThem(c, p) || sectionPage(id) !== g.id || (cutoffsByCollege.get(id) ?? []).length) continue;
    // The college-finder stream list where it has one; the researched colleges with none are engineering colleges.
    if ((sectionFor(id, stream) ?? 'Engineering') !== stream) continue;
    const d: DirectCollege = { c, g };
    if (rank) { const r = roughChance(g, rank); if (r) { d.chance = r.chance; d.ref = r.ref; } }
    const min = minClass12(g);
    if (min) { d.minPct = min; if (p.class12Pct != null) d.below = p.class12Pct < min; }
    const key = DEADLINE_LABEL[g.id];
    if (key) {
      const next = data.events.filter((e) => e.kind === 'college_apply_close' && e.label.startsWith(key) && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
      if (next) d.deadline = { date: next.date, label: next.label };
    }
    out.push(d);
  }
  // Out of reach on the rough chance: left out. Below the class 12 rule: kept, but last and said plainly, since the rules
  // come partly from education sites and are often about a few subjects, not the overall mark the student entered.
  // Then a rough chance first, then pay and fame.
  const order: Chance[] = ['Safe', 'Good', 'Reach'];
  return out
    .filter((d) => d.chance !== 'Unlikely')
    .sort((a, b) => Number(!!a.below) - Number(!!b.below)
      || (a.chance ? order.indexOf(a.chance) : 9) - (b.chance ? order.indexOf(b.chance) : 9)
      || (b.c.salaryLpa ?? 0) - (a.c.salaryLpa ?? 0) || nirfSortKey(a.c.id, stream) - nirfSortKey(b.c.id, stream));
}
