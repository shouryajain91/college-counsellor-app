// What a college would really cost this student once scholarships are taken off (Shourya asked for a scholarship
// predictor, 19 Dec). For one college it gathers the college's own schemes, the central schemes and the home state's
// schemes for a college in that state, checks each against the profile (lib/scholarships.ts), works out what each one
// saves over the course, and counts at most one college scheme and one government scheme toward the cost, since
// government fee schemes don't stack with each other and colleges rarely let their own awards stack.
import { categoryFit, checkCond, collegeKind, coverageAt, ctxFor, evalScholarship, fitsStream, payments, routePlain, spanYears } from './scholarships';
import type { College, Cond, Profile, Scholarship, Tier } from './types';
import { data, stateName } from './data';
import { incomeFits, isBcListWord, isForceWork, isMinorityWord, usuallyMet } from './personalRules';
import { examInput, hasNumber } from './scores';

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
  /** Likely only for a seat won the usual way, so it isn't taken off the cost. */
  seat?: boolean;
}
export interface CostView {
  /** The course fee in rupees, and the years it covers. */
  fee: number | null; years: number;
  lines: AidLine[];
  /** Cost after the Sure schemes counted, and after the Likely ones too. */
  afterSure: number | null; afterLikely: number | null;
}

/** Schemes that award a fixed number of places among the students who apply, so meeting the rules is no promise. */
const PICKS_AMONG = /company\/trust|\b(Pragati|Saksham|Swanath|Central Sector(?! Interest)|CSSS|INSPIRE|Ishan Uday|PMSSS|Top Class|Merit-cum-Means for minority|Kalpana Chawla|Reliance|LIC|ONGC|SBI|Kotak|FFE)\b/i;
/** A level that says how many it goes to: "12th 80+ (5 awards)", "top 3 students", "one student per department". */
const SET_NUMBER = /(?<!at least )\b(\d[\d,]*|one|two|three|four|five|six|eight|ten) (B\.?\w+ |first-year |outstanding )?(students?|awards?|seats?|sportsperson)\b|\(next \d+\)/i;
const setNumber = (t: Tier) => SET_NUMBER.test(t.label) || t.conds.some((c) => c[0] !== 'cgpa_continuing' && SET_NUMBER.test(c[4] ?? ''));
/** Rules about the college or the admission itself, which the student can't answer but the college usually settles. */
const ABOUT_COLLEGE = new Set(['institution_type', 'college_type', 'campus']);

const ODDS_RANK: Record<Odds, number> = { Sure: 0, Likely: 1, Apply: 2, Check: 3 };
const CLASS12_MARKS = new Set(['class12_pct', 'class12_pcm_pct', 'prev_exam_pct']);
const FEE_TYPES = new Set(['pct_of_fee', 'fee_becomes_inr', 'fixed_inr']);
const firm = (l: AidLine) => l.odds === 'Sure' || l.odds === 'Likely';
/** Help meant only for hostel, mess or travel isn't part of the course fee, so it can't come off it. A stipend paid to
 *  the student (living, any) can. */
const NOT_FEE = new Set(['hostel', 'hostel_room', 'mess', 'hostel_room_and_mess', 'hostel_electricity', 'transport', 'loan_interest']);
export const paysFee = (t: Tier) => !t.applies?.length || t.applies.some((a) => !NOT_FEE.has(a));
const countable = (l: AidLine) => firm(l) && !l.seat && !l.upTo && l.save != null && l.save > 0 && FEE_TYPES.has(l.tier.type) && paysFee(l.tier);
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

/** Rules only the college or scheme can decide: who they pick, or whose family needs it most. Meeting the rest means the
 *  student can apply, never that they get it. */
const THEIR_CHOICE = new Set(['selection', 'need_based']);
/** How most students get their seat: state or central counselling, or on merit. A scheme that asks only for that is likely,
 *  said with the condition, though the saving stays out of the cost figure until the seat is known. */
const ROUTE = /merit|\bCAP\b|convener|counselling|\bKEAM\b|\bKEA\b|\bCENTAC\b|entrance exam|^not (a )?management|not (for )?a management|regular admission|recognised institution/i;
/** Seats kept for a few (a quota for government-school students, extra waiver seats), or a way in most don't take. */
const SPECIAL_ROUTE = /\d ?% quota|\d% of|\bSNQ\b|supernumerary|fisherm|\bICAR\b|fee waiver scheme|KSFECMA|KCECMA|lateral entry$|NATA|direct admission|through JEE/i;
const USUAL_ROUTE = { test: (t: string) => ROUTE.test(t) && !SPECIAL_ROUTE.test(t) };
const routeWords = (t: string) => (/^not management/i.test(t) ? 'if you join through counselling, not a management, NRI or spot-round seat'
  : /^(merit-based|admitted on merit)/i.test(t) ? 'if you get in on merit, not on a management-quota seat' : ((w) => (/^(an?|one|the) /i.test(w) ? `if you get ${w}` : `if this is how you get your seat: ${w}`))(routePlain(t)));
const lower = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

export interface OddsView {
  odds: Odds; why: string | null;
  /** The app's questions that would settle it, and the rules no answer in the app can. */
  asks: string[]; open: string[];
  /** It hangs on how the student gets the seat, or on a rule only they can confirm. */
  seat?: boolean;
}

/** How sure the student can be of one tier, with the reason when it isn't Sure, said as the rest of a sentence. */
export function oddsOf(s: Scholarship, t: Tier, p: Profile, c?: College, ask = false): OddsView | null {
  const asks: string[] = [];
  const open: string[] = [];
  let hard: string | null = null;
  let soft: string | null = null;
  let keep: string | null = null;
  let choice: string | null = null;
  let route: string | null = null;
  /** Rests on a rule only the student or the college can confirm, so its money stays out of the cost. */
  let loose = false;
  const ctx = { ...ctxFor(s, c), tier: t, ask };
  for (const cond of t.conds) {
    const r = checkCond(cond, p, ctx);
    if (r.ok === false) return null;
    if (r.keep) keep ??= r.why;
    if (r.est) soft ??= `if your ${cond[1]} ${cond[0] === 'rank' ? 'rank' : 'percentile'} is what the number you gave works out to`;
    if (r.ok !== null) continue;
    const [field, exam, , , text] = cond;
    if (THEIR_CHOICE.has(field)) { choice ??= field === 'selection' ? text ?? 'it picks among the students who apply' : 'they look at what your family can afford'; continue; }
    if (field === 'campus' && !/studied|school|group institution/i.test(text ?? '')) { soft ??= `if you study ${r.why}`; continue; }
    if ((field === 'admission_route' && USUAL_ROUTE.test(text ?? '')) || (field === 'quota' && /^not (a )?management/i.test(text ?? ''))) { route ??= routeWords(text!); continue; }
    if (field === 'after_degree') { soft ??= 'if you pass your degree, because it is paid only then'; loose = true; continue; }
    const usual = usuallyMet(field, text);
    if (usual) { soft ??= usual; if (field !== 'gap' && field !== 'age' && field !== 'children_limit') loose = true; continue; }
    if (ABOUT_COLLEGE.has(field) && field !== 'campus') { if (field === 'college_type') loose = true; soft ??= text ? `if the college counts as ${collegeKind(text)}` : 'if the college qualifies'; continue; }
    const why = field === 'campus' || field === 'year_of_study' ? r.why
      // A course the student's stream doesn't settle (B.Pharm, or only some branches) is theirs to say.
      : field === 'course' ? `whether your course is ${text ?? 'one it covers'}`
      : (field === 'rank' || field === 'percentile') && exam ? (ask && !p.scores[exam] ? `${r.why}, if you take ${exam}` : ask ? `your ${exam} ${field} (it needs ${r.why.replace(`${exam} `, '')})` : `your ${exam} ${field}`)
      : field === 'admission_route' ? r.why
      : r.why;
    hard ??= why;
    const q = questionFor(cond, p);
    // An income range that straddles the limit is answered: the student can type the amount from the rule, but isn't asked again.
    if (q && !answered(q, p)) asks.push(q); else open.push(why);
  }
  const say = (odds: Odds, why: string | null): OddsView => ({ odds, why, asks: [...new Set(asks)], open });
  // The rules cover only some kinds of college and don't settle this one, so the saving can't be taken as available here,
  // whatever the student's own answers.
  if (c && coverageAt(s, c) === 'ask') { open.push('whether this college is covered'); return say('Check', 'whether this college is covered'); }
  if (hard) return say('Check', hard);
  // The AICTE tuition waiver comes only with a TFW seat taken in counselling, which the student has to apply and qualify for.
  if (/\bTFW\b/.test(s.name)) return say('Apply', 'you ask for a TFW seat in counselling, and there are only a few in each course');
  if (choice) return say('Apply', lower(choice));
  if (PICKS_AMONG.test(s.name)) return say('Apply', 'it picks among the students who apply');
  if (setNumber(t)) return say('Apply', 'it goes to a set number of students');
  if (t.type === 'unknown') { open.push('how much it pays, which the scheme sets'); return say('Check', 'the amount is set by the scheme'); }
  if (route) return { ...say('Likely', route), seat: true };
  if (soft) return { ...say('Likely', soft), ...(loose ? { seat: true } : {}) };
  const estimate = t.conds.find((x) => x[1] && (x[0] === 'rank' || x[0] === 'percentile') && p.scores[x[1]]?.status === 'upcoming');
  if (estimate) return say('Likely', `if your ${estimate[1]} result matches your estimate`);
  // A student still in Class 12 entered the marks they expect, so a marks rule is likely, not sure.
  if (p.classLevel === '12' && t.conds.some((x) => CLASS12_MARKS.has(x[0]))) return say('Likely', 'if your Class 12 result matches the marks you entered');
  // Money past the first year hangs on college grades nobody has yet.
  if (keep && t.period !== 'first_year' && t.period !== 'one_time') return say('Likely', 'if you keep up the grades it asks for each year');
  return say('Sure', null);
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
      const line: AidLine = { s, tier: t, odds: o.odds, why: o.why, save: sv.save, upTo: sv.upTo, govt: s.level !== 'college', counted: false, ...(o.seat ? { seat: true } : {}) };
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
  income_inr: 'income', class12_pct: 'marks', prev_exam_pct: 'marks', class10_pct: 'marks10',
  first_graduate: 'first', govt_school: 'govt', nfsa_card: 'ration', bpl_card: 'ration', hosteller: 'hostel', defence_ward: 'defence', class12_pcm_pct: 'pcm', gender: 'gender',
  disability_pct: 'disability', disability: 'disability', religion: 'community', minority: 'community', sports: 'sports', board: 'board',
  orphan: 'fits', single_parent: 'fits', single_girl_child: 'fits', sibling_enrolled: 'fits', teacher_ward: 'fits', employee_ward: 'fits', ksrei_ward: 'fits', alumni_ward: 'fits',
  activities: 'fits', academic_competition: 'fits', ncc: 'fits', parent_work: 'fits', labour_card: 'fits', farmer_family: 'fits', disability_type: 'disability',
};

/** The question in the app that would settle a rule for this student, or null when they have already answered it, or when
 *  no answer of theirs could (the scheme's own choice, a certificate, the course they end up in). An income range that
 *  straddles the limit still names the income question, so the rule can open it; lists of what to ask leave it out. */
export function questionFor(cond: Cond, p: Profile): string | null {
  const [field, exam, , , text] = cond;
  if ((field === 'rank' || field === 'percentile') && exam) {
    const s = p.scores[exam];
    return s && examInput(exam) && !hasNumber(s) ? `score:${exam}` : null;
  }
  if (field === 'category' || field === 'community') {
    const ask = field === 'category' ? categoryFit(text ?? '', p.category) : text ?? '';
    if (typeof ask !== 'string') return null;
    if (ask.split(' or ').some(isMinorityWord)) return p.local?.community ? null : 'community';
    return isBcListWord(ask, p.homeState) && !p.local?.bcList ? 'bclist' : null;
  }
  if (usuallyMet(field, text)) return null;
  const q = field === 'parent_work' && isForceWork(text ?? '') ? 'defence' : QUESTION_FOR_FIELD[field];
  if (!q || answered(q, p)) return q === 'income' && incomeFits(p, cond[2], cond[3]) === null ? 'income' : null;
  // Class 12 marks aren't there yet in Class 11, where the marks question asks for Class 10.
  if (p.classLevel === '11' && (q === 'pcm' || q === 'marks')) return null;
  if (p.classLevel === '11' && q === 'marks10') return 'marks';
  return q;
}

/** Whether the student has answered a scholarship question. */
export function answered(q: string, p: Profile): boolean {
  switch (q) {
    case 'income': return p.incomeInr != null;
    case 'marks': return p.class12Pct != null;
    case 'marks10': return p.local?.class10Pct != null || p.class10Pct != null || (p.classLevel === '11' && p.class12Pct != null);
    case 'pcm': return p.class12PcmPct != null;
    case 'gender': return p.gender !== 'other';
    case 'first': return p.firstGraduate != null;
    case 'govt': return p.govtSchool != null;
    case 'ration': return p.rationCard != null;
    case 'hostel': return p.hosteller != null;
    case 'defence': return p.defenceWard != null;
    case 'disability': return p.disabilityPct != null;
    case 'community': return p.local?.community != null;
    case 'bclist': return p.local?.bcList != null;
    case 'sports': return p.local?.sports != null;
    case 'board': return p.local?.board != null;
    case 'fits': return p.local?.fits != null;
    default: return q.startsWith('score:') ? hasNumber(p.scores[q.slice(6)]) : false;
  }
}

/** The profile questions that would settle a Check line, so the app can ask for just those. */
export function missingFields(lines: AidLine[], p: Profile): Set<string> {
  const out = new Set<string>();
  for (const l of lines) if (l.odds === 'Check') for (const c of l.tier.conds) {
    if (checkCond(c, p).ok !== null) continue;
    const q = questionFor(c, p);
    if (q && !answered(q, p)) out.add(q);
  }
  return out;
}
