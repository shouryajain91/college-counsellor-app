// The student's scholarships, counted the same way everywhere they are named (the end of the start, Home, stories) as on
// the Scholarships page they lead to: a college's own scheme counts only when that college is on their list or within
// reach. The rest of the colleges' own schemes are told apart, so no figure is bigger than the page behind it.
import { predictAll } from './predict';
import { COURSE_WORDS, describeTier, evalAll, myScholarships, type SchResult } from './scholarships';
import { streamOf } from './streams';
import type { AppState, Profile, Tier } from './types';

type Mine = Pick<AppState, 'shortlist'> & { follows: { colleges: number[] } };
export interface Schemes { yes: SchResult[]; maybe: SchResult[]; atColleges: number }

export function schemesFor(p: Profile, mine: Mine = { shortlist: [], follows: { colleges: [] } }): Schemes {
  const reachable = predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id);
  const list = myScholarships(p, mine, reachable);
  return {
    yes: list.filter((r) => r.verdict === 'Eligible' && r.best),
    maybe: list.filter((r) => r.verdict === 'Possibly'),
    atColleges: evalAll(p).filter((r) => r.verdict !== 'Not eligible').length - list.length,
  };
}

/** What only the student's own marks, income or admission settle. A scheme that also turns on something few students
 *  are (an orphan, a religion, a sibling at the college) stays in the list but is never the example. */
const COMMON = new Set(['income_inr', 'class12_pct', 'class12_board_percentile', 'class12_percentile', 'prev_exam_pct', 'class12_pcm_pct', 'class10_pct',
  'rank', 'percentile', 'year_of_study', 'admission_route', 'institution_type', 'need_based', 'gender', 'category', 'domicile_state', 'course']);

/** Roughly what a scheme is worth over a four-year course, only to put the bigger ones first. */
export function worth(t: Tier): number {
  const v = t.value ?? 0;
  if (t.type === 'fixed_inr') return v * (t.period === 'one_time' ? 1 : t.period === 'semester' ? 8 : t.period === 'month' ? 48 : 4);
  if (t.type === 'inr_per_month') return v * 48;
  if (t.type === 'pct_of_fee') return v * (t.period === 'first_year' ? 1000 : 4000);
  return t.type === 'fee_becomes_inr' && v === 0 ? 400_000 : 0;
}

/** The level of a scheme that is for this student's course: LIC pays ₹50,000 for medicine and ₹40,000 for engineering. */
export function tierFor(r: SchResult, p: Profile): Tier | null {
  const stream = streamOf(p);
  const open = r.tiers.filter((t) => t.verdict !== 'Not eligible').map((t) => ({ t: t.tier, said: COURSE_WORDS.filter(([, re]) => re.test(t.tier.label)).map(([x]) => x) }));
  const own = open.filter((x) => x.said.includes(stream));
  const list = own.length ? own : open.filter((x) => !x.said.length);
  return list.map((x) => x.t).sort((a, b) => worth(b) - worth(a))[0] ?? null;
}

/** Up to `n` schemes to name, the biggest first. Loans, unstated amounts, and AICTE's schemes for a course AICTE doesn't
 *  run, are left out. */
export function examples(x: Schemes, p: Profile, n = 2): { amount: string; name: string }[] {
  return [...x.yes, ...x.maybe]
    .map((r) => ({ name: r.s.name.replace(/\s*\([^)]*\)$/, ''), t: tierFor(r, p) }))
    .filter((r): r is { name: string; t: Tier } => !!r.t && worth(r.t) > 0 && r.t.conds.every((c) => COMMON.has(c[0])) && (streamOf(p) === 'Engineering' || !/AICTE/.test(r.name)))
    .sort((a, b) => worth(b.t) - worth(a.t)).slice(0, n)
    .map((r) => ({ amount: describeTier(r.t).replace(' a one-time grant', ' one time'), name: r.name }));
}
