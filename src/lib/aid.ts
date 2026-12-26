// What a college would really cost this student once scholarships are taken off (Shourya asked for a scholarship
// predictor, 19 Dec). For one college it gathers the college's own schemes, the central schemes and the home state's
// schemes for a college in that state, checks each against the profile (lib/scholarships.ts), works out what each one
// saves over the course, and counts at most one college scheme and one government scheme toward the cost, since
// government fee schemes don't stack with each other and colleges rarely let their own awards stack.
import { checkCond, coverageAt, ctxFor, evalScholarship, fitsStream } from './scholarships';
import type { College, Profile, Scholarship, Tier } from './types';
import { data } from './data';

/** Sure: every rule is met on what the student told us. Likely: the rules we can check are met, but the scheme picks
 *  among applicants, the score is still an estimate, or the rule left is about the college. Check: a detail only the
 *  student can confirm is missing. */
export type Odds = 'Sure' | 'Likely' | 'Check';
export interface AidLine {
  s: Scholarship; tier: Tier; odds: Odds;
  /** Rupees saved over the whole course, when it can be worked out. */
  save: number | null;
  /** The saving is a ceiling: the fee we hold includes more than the part the scheme pays (or the months are a guess). */
  upTo: boolean;
  govt: boolean;
  /** The one thing that makes it Likely or Check, in words. */
  why: string | null;
  /** Counted toward the cost after scholarships. */
  counted: boolean;
}
export interface CostView {
  /** The course fee in rupees, and the years it covers. */
  fee: number | null; years: number;
  lines: AidLine[];
  /** Cost after the Sure schemes counted, and after the Likely ones too. */
  afterSure: number | null; afterLikely: number | null;
}

/** Schemes that award a fixed number of places among the students who apply, so meeting the rules is no promise. */
const PICKS_AMONG = /company\/trust|Pragati|Saksham|Swanath|Central Sector|CSSS|INSPIRE|Ishan Uday|PMSSS|Top Class|Merit-cum-Means for minority|Kalpana Chawla|Reliance|LIC|ONGC|SBI|Kotak|FFE/i;
/** Rules about the college or the admission itself, which the student can't answer but the college usually settles. */
const ABOUT_COLLEGE = new Set(['institution_type', 'year_of_study', 'campus', 'course']);

const ODDS_RANK: Record<Odds, number> = { Sure: 0, Likely: 1, Check: 2 };
const CLASS12_MARKS = new Set(['class12_pct', 'class12_board_percentile', 'class12_percentile', 'class12_pcm_pct', 'prev_exam_pct']);
const FEE_TYPES = new Set(['pct_of_fee', 'fee_becomes_inr', 'fixed_inr']);
const countable = (l: AidLine) => l.odds !== 'Check' && !l.upTo && l.save != null && l.save > 0 && FEE_TYPES.has(l.tier.type);
/** A tuition waiver the student likely gets that stays out of the figure only because the college's tuition isn't known. */
export const tuitionUnknown = (v: CostView) => v.lines.some((l) => l.odds !== 'Check' && l.upTo && FEE_TYPES.has(l.tier.type));

/** Rupees the tier saves over the course at this college, and whether that is only a ceiling. */
export function saving(t: Tier, c: College): { save: number | null; upTo: boolean } {
  const years = c.feeYears ?? 4;
  const fee = c.fee4yLakh != null ? c.fee4yLakh * 100000 : null;
  const tuitionOnly = !t.applies || t.applies.every((a) => a === 'tuition');
  const base = tuitionOnly && c.tuitionYear ? { v: c.tuitionYear * years, upTo: false } : fee != null ? { v: fee, upTo: tuitionOnly } : null;
  const v = t.value ?? 0;
  switch (t.type) {
    case 'pct_of_fee': {
      if (!base || !v) return { save: null, upTo: false };
      const share = t.period === 'first_year' ? base.v / years : base.v;
      let save = (share * v) / 100;
      if (t.cap) save = Math.min(save, t.cap * (t.period === 'first_year' ? 1 : years));
      return { save: Math.round(save), upTo: base.upTo };
    }
    case 'fee_becomes_inr':
      if (!base) return { save: null, upTo: false };
      return { save: Math.max(0, Math.round(base.v - v * years)), upTo: base.upTo };
    case 'fixed_inr':
      if (!v) return { save: null, upTo: false };
      return { save: v * (t.period === 'one_time' ? 1 : t.period === 'semester' ? years * 2 : years), upTo: false };
    case 'inr_per_month':
      return v ? { save: v * 10 * years, upTo: true } : { save: null, upTo: false };
    default:
      return { save: null, upTo: false };
  }
}

/** How sure the student can be of one tier, with the reason when it isn't Sure, said as the rest of a sentence. */
function oddsOf(s: Scholarship, t: Tier, p: Profile, c?: College): { odds: Odds; why: string | null } | null {
  let hard: string | null = null;
  let soft: string | null = null;
  const ctx = ctxFor(s, c);
  for (const cond of t.conds) {
    const r = checkCond(cond, p, ctx);
    if (r.ok === false) return null;
    if (r.ok !== null) continue;
    const [field, exam, , , text] = cond;
    if (field === 'campus' && /studied|school|group institution/i.test(text ?? '')) hard ??= r.why;
    else if (field === 'campus') soft ??= `if you study ${r.why}`;
    else if (ABOUT_COLLEGE.has(field)) soft ??= text ? `if the college counts as ${text}` : 'if the college qualifies';
    else if ((field === 'rank' || field === 'percentile') && exam) hard ??= `your ${exam} ${field}`;
    else if (field === 'admission_route') hard ??= `admission through ${text ?? 'a set route'}`;
    else hard ??= r.why;
  }
  // The rules cover only some kinds of college and don't settle this one, so the saving can't be taken as available here,
  // whatever the student's own answers.
  if (c && coverageAt(s, c) === 'ask') return { odds: 'Check', why: 'whether this college is covered' };
  if (hard) return { odds: 'Check', why: hard };
  // The AICTE tuition waiver comes only with a TFW seat taken in counselling, which the student has to apply and qualify for.
  if (/\bTFW\b/.test(s.name)) return { odds: 'Check', why: 'a TFW seat in counselling' };
  if (t.type === 'unknown') return { odds: 'Check', why: 'the amount is set by the scheme' };
  if (soft) return { odds: 'Likely', why: soft };
  const estimate = t.conds.find((c) => c[1] && (c[0] === 'rank' || c[0] === 'percentile') && p.scores[c[1]]?.status === 'upcoming');
  if (estimate) return { odds: 'Likely', why: `if your ${estimate[1]} result matches your estimate` };
  // A student still in Class 12 entered the marks they expect, so a marks rule is likely, not sure.
  if (p.classLevel === '12' && t.conds.some((c) => CLASS12_MARKS.has(c[0]))) return { odds: 'Likely', why: 'if your Class 12 result matches the marks you entered' };
  if (PICKS_AMONG.test(s.name)) return { odds: 'Likely', why: 'it picks among the students who apply' };
  return { odds: 'Sure', why: null };
}

/** The schemes that can apply at this college for this student. */
export function schemesAt(c: College, p: Profile, all: Scholarship[] = data.scholarships): Scholarship[] {
  return all.filter((s) => {
    if (s.level === 'college') return !!s.college_ids?.includes(c.id);
    if (!fitsStream(s, p)) return false;
    // A scheme whose official rules leave this college out (Delhi's scheme at IIT Delhi, an AICTE scheme at an IIT) isn't
    // shown here at all; one whose rules only name a kind of college stays, marked to check (oddsOf).
    if (coverageAt(s, c) === 'no') return false;
    // State schemes pay for students from that state: at its colleges, or elsewhere where the rules say so.
    if (s.level === 'state') return s.state === p.homeState && (c.state === s.state || !!s.cover?.outside);
    return true;
  });
}

export function costAfterAid(c: College, p: Profile, all: Scholarship[] = data.scholarships): CostView {
  const years = c.feeYears ?? 4;
  const fee = c.fee4yLakh != null ? Math.round(c.fee4yLakh * 100000) : null;
  const lines: AidLine[] = [];
  for (const s of schemesAt(c, p, all)) {
    if (evalScholarship(s, p, c).verdict === 'Not eligible') continue;
    // The student's best tier of this scheme: surest first, then the biggest saving.
    let best: AidLine | null = null;
    for (const t of s.tiers) {
      const o = oddsOf(s, t, p, c);
      if (!o) continue;
      const sv = saving(t, c);
      const line: AidLine = { s, tier: t, odds: o.odds, why: o.why, save: sv.save, upTo: sv.upTo, govt: s.level !== 'college', counted: false };
      if (!best || ODDS_RANK[line.odds] < ODDS_RANK[best.odds] || (line.odds === best.odds && (line.save ?? 0) > (best.save ?? 0))) best = line;
    }
    if (best) lines.push(best);
  }
  lines.sort((a, b) => ODDS_RANK[a.odds] - ODDS_RANK[b.odds] || (b.save ?? 0) - (a.save ?? 0));
  // Count one college scheme and one government scheme that pays fees: the surest, then the biggest. A saving that is
  // only a ceiling (a tuition waiver where we hold the total fee) or a living allowance stays out of the figure.
  for (const govt of [false, true]) {
    const pick = lines.find((l) => l.govt === govt && countable(l));
    if (pick) pick.counted = true;
  }
  const off = (odds: Odds[]) => lines.filter((l) => l.counted && odds.includes(l.odds)).reduce((n, l) => n + (l.save ?? 0), 0);
  return {
    fee, years, lines,
    afterSure: fee == null ? null : Math.max(0, fee - off(['Sure'])),
    afterLikely: fee == null ? null : Math.max(0, fee - off(['Sure', 'Likely'])),
  };
}

/** Rupees as the app says them: "₹3.2 lakh", "₹45,000". */
export function rupees(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

/** The profile question that answers each scheme rule (ids of the questions under "For scholarships"). */
export const QUESTION_FOR_FIELD: Record<string, string> = {
  income_inr: 'income', class12_pct: 'marks', class12_board_percentile: 'marks', class12_percentile: 'marks', prev_exam_pct: 'marks',
  first_graduate: 'first', govt_school: 'govt', nfsa_card: 'ration', bpl_card: 'ration', hosteller: 'hostel', defence_ward: 'defence', class12_pcm_pct: 'pcm', gender: 'gender',
};

/** The profile questions that would settle a Check line, so the app can ask for just those. */
export function missingFields(lines: AidLine[], p: Profile): Set<string> {
  const out = new Set<string>();
  for (const l of lines) if (l.odds === 'Check') for (const c of l.tier.conds) {
    const q = QUESTION_FOR_FIELD[c[0]];
    if (q && checkCond(c, p).ok === null) out.add(q);
  }
  return out;
}
