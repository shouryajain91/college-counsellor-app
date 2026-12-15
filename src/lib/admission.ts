// How a college picks students when it has no published rank cutoff: its own test, an application and interview, class 12
// or JEE Main merit. Researched 15 Dec 2026 from each college's own pages and education sites (data/raw/admission-guide.json,
// with links). The numbers are a rough guide to what admitted students usually had, never a cutoff, and most come from
// education sites, so every screen says so.
import guides from '../data/admission-guide.json';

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
  return byId.get(id) ?? null;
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
