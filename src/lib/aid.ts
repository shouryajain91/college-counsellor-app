// What a college would really cost this student once scholarships are taken off (Shourya asked for a scholarship
// predictor, 19 Dec). For one college it gathers the college's own schemes, the central schemes and the home state's
// schemes for a college in that state, checks each against the profile (lib/scholarships.ts), works out what each one
// saves over the course, and counts at most one college scheme and one government scheme toward the cost, since
// government fee schemes don't stack with each other and colleges rarely let their own awards stack.
import { checkCond, coverageAt, ctxFor, evalScholarship, fitsStream, payments, spanYears } from './scholarships';
import type { College, Profile, Scholarship, Tier } from './types';
import { data, stateName } from './data';

/** Sure: every rule is met on what the student told us. Likely: the rules we can check are met, but the score is still an
 *  estimate, a grade has to be kept up each year, or the rule left is about the college. Apply: the rules are met, but the
 *  scheme gives a set number of awards among everyone who applies, so it never lowers the cost. Check: a detail only the
 *  student can confirm is missing. */
export type Odds = 'Sure' | 'Likely' | 'Apply' | 'Check';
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
  /** Counted only with the sure ones: a bigger likely one takes its place in the lower figure. */
  replaced?: boolean;
}
export interface CostView {
  /** The course fee in rupees, and the years it covers. */
  fee: number | null; years: number;
  lines: AidLine[];
  /** Cost after the Sure schemes counted, and after the Likely ones too. */
  afterSure: number | null; afterLikely: number | null;
}

/** Schemes that award a fixed number of places among the students who apply, so meeting the rules is no promise. */
const PICKS_AMONG = /company\/trust|\b(Pragati|Saksham|Swanath|Central Sector|CSSS|INSPIRE|Ishan Uday|PMSSS|Top Class|Merit-cum-Means for minority|Kalpana Chawla|Reliance|LIC|ONGC|SBI|Kotak|FFE)\b/i;
/** A level that says how many it goes to: "12th 80+ (5 awards)", "top 3 students", "one student per department". */
const SET_NUMBER = /(?<!at least )\b(\d[\d,]*|one|two|three|four|five|six|eight|ten) (B\.?\w+ |first-year |outstanding )?(students?|awards?|seats?|sportsperson)\b|\(next \d+\)/i;
const setNumber = (t: Tier) => SET_NUMBER.test(t.label) || t.conds.some((c) => c[0] !== 'cgpa_continuing' && SET_NUMBER.test(c[4] ?? ''));
/** Rules about the college or the admission itself, which the student can't answer but the college usually settles. */
const ABOUT_COLLEGE = new Set(['institution_type', 'campus']);

const ODDS_RANK: Record<Odds, number> = { Sure: 0, Likely: 1, Apply: 2, Check: 3 };
const CLASS12_MARKS = new Set(['class12_pct', 'class12_pcm_pct', 'prev_exam_pct']);
const FEE_TYPES = new Set(['pct_of_fee', 'fee_becomes_inr', 'fixed_inr']);
const firm = (l: AidLine) => l.odds === 'Sure' || l.odds === 'Likely';
/** Help meant only for hostel, mess or travel isn't part of the course fee, so it can't come off it. A stipend paid to
 *  the student (living, any) can. */
const NOT_FEE = new Set(['hostel', 'hostel_room', 'mess', 'hostel_room_and_mess', 'hostel_electricity', 'transport', 'loan_interest']);
export const paysFee = (t: Tier) => !t.applies?.length || t.applies.some((a) => !NOT_FEE.has(a));
const countable = (l: AidLine) => firm(l) && !l.upTo && l.save != null && l.save > 0 && FEE_TYPES.has(l.tier.type) && paysFee(l.tier);
/** A tuition waiver the student likely gets that stays out of the figure only because the college's tuition isn't known. */
export const tuitionUnknown = (v: CostView) => v.lines.some((l) => firm(l) && l.upTo && FEE_TYPES.has(l.tier.type));

/** Rupees the tier saves over the course at this college, and whether that is only a ceiling. */
export function saving(t: Tier, c: College): { save: number | null; upTo: boolean } {
  const years = c.feeYears ?? 4;
  const fee = c.fee4yLakh != null ? c.fee4yLakh * 100000 : null;
  const tuitionOnly = !t.applies || t.applies.every((a) => a === 'tuition');
  const base = tuitionOnly && c.tuitionYear ? { v: c.tuitionYear * years, upTo: false } : fee != null ? { v: fee, upTo: tuitionOnly } : null;
  const v = t.value ?? 0;
  const span = spanYears(t.period, years);
  switch (t.type) {
    case 'pct_of_fee': {
      // A share of hostel or mess charges can't be worked out from the course fee.
      if (!base || !v || !paysFee(t)) return { save: null, upTo: false };
      let save = ((base.v * span) / years) * (v / 100);
      if (t.cap) save = Math.min(save, t.cap * Math.max(1, span));
      return { save: Math.round(save), upTo: base.upTo };
    }
    case 'fee_becomes_inr':
      if (!base) return { save: null, upTo: false };
      return { save: Math.max(0, Math.round((base.v * span) / years - v * payments(t.period, years))), upTo: base.upTo };
    case 'fixed_inr':
      return v ? { save: Math.round(v * payments(t.period, years)), upTo: false } : { save: null, upTo: false };
    case 'inr_per_month':
      return v ? { save: Math.round(v * 10 * span), upTo: true } : { save: null, upTo: false };
    default:
      return { save: null, upTo: false };
  }
}

/** How sure the student can be of one tier, with the reason when it isn't Sure, said as the rest of a sentence. */
function oddsOf(s: Scholarship, t: Tier, p: Profile, c?: College): { odds: Odds; why: string | null } | null {
  let hard: string | null = null;
  let soft: string | null = null;
  let keep: string | null = null;
  const ctx = { ...ctxFor(s, c), tier: t };
  for (const cond of t.conds) {
    const r = checkCond(cond, p, ctx);
    if (r.ok === false) return null;
    if (r.keep) keep ??= r.why;
    if (r.ok !== null) continue;
    const [field, exam, , , text] = cond;
    if (field === 'campus' && /studied|school|group institution/i.test(text ?? '')) hard ??= r.why;
    else if (field === 'campus') soft ??= `if you study ${r.why}`;
    else if (field === 'year_of_study') hard ??= r.why;
    // A course the student's stream doesn't settle (B.Pharm, or only some branches) is theirs to say.
    else if (field === 'course') hard ??= `whether your course is ${text ?? 'one it covers'}`;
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
  if (PICKS_AMONG.test(s.name)) return { odds: 'Apply', why: 'it picks among the students who apply' };
  if (setNumber(t)) return { odds: 'Apply', why: 'it goes to a set number of students' };
  if (soft) return { odds: 'Likely', why: soft };
  const estimate = t.conds.find((c) => c[1] && (c[0] === 'rank' || c[0] === 'percentile') && p.scores[c[1]]?.status === 'upcoming');
  if (estimate) return { odds: 'Likely', why: `if your ${estimate[1]} result matches your estimate` };
  // A student still in Class 12 entered the marks they expect, so a marks rule is likely, not sure.
  if (p.classLevel === '12' && t.conds.some((c) => CLASS12_MARKS.has(c[0]))) return { odds: 'Likely', why: 'if your Class 12 result matches the marks you entered' };
  // Money past the first year hangs on college grades nobody has yet.
  if (keep && t.period !== 'first_year' && t.period !== 'one_time') return { odds: 'Likely', why: 'if you keep up the grades it asks for each year' };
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
    if (s.level === 'state') return stateName(s.state ?? '') === stateName(p.homeState) && (stateName(c.state) === stateName(s.state ?? '') || !!s.cover?.outside);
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
  // Count one college scheme and one government scheme that pays fees: the biggest sure one, or a likely one in its place
  // when that saves more. A saving that is only a ceiling (a tuition waiver where we hold the total fee), a living
  // allowance, or an award picked among applicants stays out of the figure.
  for (const govt of [false, true]) {
    const mine = lines.filter((l) => l.govt === govt && countable(l));
    const sure = mine.find((l) => l.odds === 'Sure');
    const likely = mine.find((l) => l.odds === 'Likely');
    if (sure) sure.counted = true;
    if (likely && (likely.save ?? 0) > (sure?.save ?? 0)) { likely.counted = true; if (sure) sure.replaced = true; }
  }
  const off = (use: (l: AidLine) => boolean) => lines.filter((l) => l.counted && use(l)).reduce((n, l) => n + (l.save ?? 0), 0);
  return {
    fee, years, lines,
    afterSure: fee == null ? null : Math.max(0, fee - off((l) => l.odds === 'Sure')),
    afterLikely: fee == null ? null : Math.max(0, fee - off((l) => !l.replaced)),
  };
}

/** Rupees as the app says them: "₹3.2 lakh", "₹45,000". */
export function rupees(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

/** The profile question that answers each scheme rule (ids of the questions under "For scholarships"). */
export const QUESTION_FOR_FIELD: Record<string, string> = {
  income_inr: 'income', class12_pct: 'marks', prev_exam_pct: 'marks',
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
