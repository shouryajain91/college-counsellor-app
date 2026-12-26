import { collegeById, cutoffsByCollege, data } from './data';
import { examsOf, routeInStream, streamOf, type Stream } from './streams';
import type { College, Cond, Profile, Scholarship, Tier } from './types';
import { FIELD_WORDS } from './schemeWords';

export type Verdict = 'Eligible' | 'Possibly' | 'Not eligible';
export interface TierResult { tier: Tier; verdict: Verdict; reasons: string[]; unknowns: string[] }
export interface SchResult { s: Scholarship; verdict: Verdict; best: TierResult | null; tiers: TierResult[] }

const FIELD_LABEL: Record<string, string> = {
  income_inr: 'family income', class12_pct: 'Class 12 marks', class12_board_percentile: 'Class 12 board percentile',
  class12_percentile: 'Class 12 percentile', prev_exam_pct: 'last exam marks', disability_pct: 'disability',
  institution_type: 'type of college', admission_route: 'how you are admitted', year_of_study: 'year of study',
  govt_school: 'government school', first_graduate: 'first graduate in family', hosteller: 'staying in hostel',
  rank_order_in_college: 'your merit position at the college', domicile_state: 'home state',
  bpl_card: 'BPL card', need_based: 'family need', sports: 'sports record', board: 'school board',
  class12_pcm_pct: 'Class 12 PCM marks', class10_pct: 'Class 10 marks', defence_ward: 'defence family',
  nfsa_card: 'NFSA ration card', income_certificate: 'income certificate', cgpa_continuing: 'grade to keep it each year',
  exam_score_pct: 'entrance exam score', admission_window: 'when you apply', activities: 'achievements', sibling_enrolled: 'sibling at the college',
  teacher_ward: 'parent on the staff', single_parent: 'single parent', single_girl_child: 'only girl child', orphan: 'lost a parent',
  exam_category: 'seat category', board_topper: 'board topper', entrance_and_interview: 'college test or interview', exam_taken: 'entrance exam',
  cbse_icse_gpa: 'CBSE or ICSE grade', alumni: 'previous degree there', quota: 'admission quota', diploma_pct: 'diploma marks',
  class_rank_top_pct: 'place in class', class_rank_top_n: 'place on the merit list', school_type: 'school you studied at', school: 'school you studied at',
  merit_rank_in_dept: 'rank in department', religion: 'religion', graduation_pct: 'degree marks', graduation_cgpa: 'degree grade',
  local_area: 'local student', city_domicile: 'city domicile certificate', no_arrears: 'no pending exams', attendance_pct: 'attendance',
  children_limit: 'children per family', age: 'age', disability: 'disability certificate', employee_ward: 'parent at the company',
  parent_loss: 'loss of an earning parent', academic_competition: 'competition result', school_topper: 'school topper',
  diploma_topper: 'diploma topper', school_recommendation: 'school letter', community_recommendation: 'community letter',
  mitsucet_rank: 'MITSUCET rank', ecet_rank: 'ECET rank', rank_note: 'entrance rank', rank_order_in_branch_pct: 'rank in branch', ksrei_ward: 'parent on the staff',
};

const inRange = (v: number, min: number | null, max: number | null) => (min == null || v >= min) && (max == null || v <= max);
const lakh = (n: number) => `${(n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`;

/** Words that name each stream's courses in a scheme's course condition. */
const COURSE_WORDS: [Stream, RegExp][] = [
  ['Engineering', /\bB\.?\s?E\b|B\.?\s?Tech|engineering/i],
  ['Medical', /MBBS|\bBDS\b|medical|medicine/i],
  ['Sciences', /\bB\.?\s?Sc\b|\bBS\b|natural and basic sciences/i],
  ['Law', /\bLL\.?\s?B\b|\blaw\b/i],
  ['Design', /\bB\.?\s?Des\b|\bdesign\b/i],
  ['Commerce', /\bB\.?\s?Com\b|\bBBA\b|commerce/i],
];

/** The college and scheme a condition is read at, so rules about the college itself (which campus) can be settled. */
export interface CondCtx { college?: College; scheme?: Scholarship }

/** Other names a place goes by, so a campus rule written as "Noida" matches a college listed in Gautam Budh Nagar. */
const PLACE_ALIAS: Record<string, string[]> = {
  'gautam budh nagar': ['noida', 'greater noida'], 'gautam buddha nagar': ['noida', 'greater noida'], noida: ['gautam budh nagar'],
  bengaluru: ['bangalore'], bangalore: ['bengaluru'], gurugram: ['gurgaon'], gurgaon: ['gurugram'], mumbai: ['bombay'],
  chennai: ['madras'], kolkata: ['calcutta'], 'navi mumbai': ['mumbai'], mohali: ['sas nagar'],
};
const norm = (x: string) => x.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** A campus rule that is just a place (Noida, "Jaipur campus"), not a named campus within a city. */
const plainPlace = (t: string) => {
  if (/,/.test(t)) return null; // "Central Campus, Bengaluru" names a campus within a city
  const w = norm(t.replace(/\bcampus(es)?\b/gi, ''));
  return w && w.split(' ').length <= 2 ? w : null;
};
function placesOf(c: College): string[] {
  const out = new Set<string>();
  for (const x of [c.city, c.name]) {
    const n = norm(x ?? '');
    if (!n) continue;
    out.add(n);
    for (const [k, v] of Object.entries(PLACE_ALIAS)) if (n.includes(k)) v.forEach((a) => out.add(a));
  }
  return [...out];
}
const atPlace = (place: string, c: College) => placesOf(c).some((x) => ` ${x} `.includes(` ${place} `));
const OTHER_CAMPUSES = /^(all )?other campus(es)?$/i;

/** Whether a campus rule fits this college: true or false when the rule is a plain place, null when it names a campus
 *  within a city (the student picks it) or the college isn't known. Rules about the student's own school say null too. */
export function campusFit(text: string, ctx: CondCtx | undefined): boolean | null {
  const c = ctx?.college;
  if (!c || /studied|school|student of|group institution/i.test(text)) return null;
  if (OTHER_CAMPUSES.test(norm(text))) {
    const named = (ctx?.scheme?.tiers ?? []).flatMap((t) => t.conds).filter((x) => x[0] === 'campus' && x[4] && !OTHER_CAMPUSES.test(norm(x[4]))).map((x) => plainPlace(x[4]!));
    if (named.some((x) => x && atPlace(x, c))) return false;
    return named.length > 0 && named.every((x) => x != null) ? true : null;
  }
  const place = plainPlace(text);
  if (!place) return null;
  return atPlace(place, c);
}

/** Checks one condition: true, false, or null when the profile can't tell. */
export function checkCond(cond: Cond, p: Profile, ctx?: CondCtx): { ok: boolean | null; why: string } {
  const [field, exam, min, max, text] = cond;
  const label = FIELD_LABEL[field] ?? field.replace(/_/g, ' ');
  switch (field) {
    case 'gender':
      return { ok: p.gender === text, why: `for ${text} students` };
    case 'category': {
      const allowed = (text ?? '').split(/[,/]/).map((x) => x.trim().toUpperCase());
      const ok = allowed.some((a) => a.startsWith(p.category));
      return { ok, why: `category ${text}` };
    }
    case 'domicile_state':
      return { ok: (text ?? '').split(',').map((x) => x.trim()).includes(p.homeState), why: `${text} domicile` };
    case 'income_inr':
      if (p.incomeInr == null) return { ok: null, why: label };
      return { ok: inRange(p.incomeInr, min, max), why: max != null ? `income up to ${lakh(max)}` : `income above ${lakh(min ?? 0)}` };
    case 'class12_pct':
    case 'class12_board_percentile':
    case 'class12_percentile':
    case 'prev_exam_pct': {
      // A scheme can ask less of some categories (Delhi's 60%, 55% for SC/ST students).
      const relax = ctx?.scheme?.cover?.relax?.find((r) => r.field === field && r.category.split(',').map((x) => x.trim().toUpperCase()).includes(p.category));
      const need = relax ? relax.min : min;
      const what = relax ? `${need}%+ in Class 12 for ${p.category} students` : `${min}%+ in Class 12`;
      // A Class 11 student's saved marks are their Class 10 marks, so a Class 12 rule can't be settled yet.
      if (p.class12Pct == null || p.classLevel === '11') return { ok: null, why: min != null ? what : label };
      return { ok: inRange(p.class12Pct, need, max), why: what };
    }
    case 'institution_type': {
      // The scheme's official college rules settle this where they name the college (Top Class at IIT Delhi).
      const fit = ctx?.scheme && ctx.college ? coverageAt(ctx.scheme, ctx.college) : null;
      if (fit === 'yes') return { ok: true, why: 'this college is covered' };
      if (fit === 'no') return { ok: false, why: 'this college is not covered' };
      return { ok: null, why: text && text !== 'yes' ? `${text} (${label})` : label };
    }
    case 'nfsa_card':
    case 'bpl_card': {
      const why = field === 'nfsa_card' ? 'an NFSA ration card' : 'a BPL card';
      const has = p.rationCard;
      if (has == null) return { ok: null, why };
      if (has === 'both' || has === (field === 'nfsa_card' ? 'nfsa' : 'bpl')) return { ok: true, why };
      // Many states issue the NFSA card in place of a BPL card, so an NFSA card holder may still count for a BPL rule.
      if (field === 'bpl_card' && has === 'nfsa') return { ok: null, why };
      return { ok: false, why };
    }
    case 'disability_pct':
      if (p.disabilityPct == null) return { ok: false, why: `disability ${min}%+` };
      return { ok: inRange(p.disabilityPct, min, max), why: `disability ${min}%+` };
    case 'rank':
    case 'percentile': {
      const s = exam ? p.scores[exam] : undefined;
      const v = field === 'rank' ? s?.rank : s?.percentile;
      const what = field === 'rank' ? `${exam} rank ${min ?? 1}-${max ?? 'any'}` : `${exam} percentile ${min}+`;
      if (v == null) return { ok: null, why: what };
      return { ok: inRange(v, min, max), why: what };
    }
    case 'hosteller':
      return p.hosteller == null ? { ok: null, why: label } : { ok: p.hosteller, why: label };
    case 'first_graduate':
      return p.firstGraduate == null ? { ok: null, why: label } : { ok: p.firstGraduate, why: label };
    case 'govt_school':
      return p.govtSchool == null ? { ok: null, why: label } : { ok: p.govtSchool, why: text ?? label };
    case 'class12_pcm_pct':
      if (p.class12PcmPct == null || p.classLevel === '11') return { ok: null, why: label };
      return { ok: inRange(p.class12PcmPct, min, max), why: `${min}%+ in Class 12 PCM` };
    case 'class10_pct': {
      const v = p.class10Pct ?? (p.classLevel === '11' ? p.class12Pct : undefined);
      if (v == null) return { ok: null, why: label };
      return { ok: inRange(v, min, max), why: `${min}%+ in Class 10` };
    }
    case 'campus': {
      const fit = campusFit(text ?? '', ctx);
      const where = text && OTHER_CAMPUSES.test(norm(text)) ? 'at its other campuses' : `at ${text ?? 'one campus'}`;
      return { ok: fit, why: /studied|school|group institution/i.test(text ?? '') ? (text ?? label).replace(/^S/, 's') : where };
    }
    case 'defence_ward': {
      // A plain "yes" (any defence or police family) settles it; a narrower rule (ward of a martyr, gallantry award) stays to check.
      const why = text && text !== 'yes' ? `for a ${text}` : 'for defence families';
      if (p.defenceWard === false) return { ok: false, why };
      if (p.defenceWard && (!text || text === 'yes' || /dependent of defence/i.test(text))) return { ok: true, why };
      return { ok: null, why };
    }
    case 'course': {
      // "BE/BTech or MBBS", "BSc… in natural and basic sciences": a course list that leaves out the student's stream rules them out.
      const said = COURSE_WORDS.filter(([, re]) => re.test(text ?? '')).map(([st]) => st);
      const why = `for ${text}`;
      if (!said.length || !p.stream) return { ok: null, why };
      return { ok: said.includes(streamOf(p)), why };
    }
    default: {
      // The rule's own words, with its plain name when the words are too short to say what it is about ("AP Board").
      if (!text || text === 'yes') return { ok: null, why: FIELD_WORDS[field] ?? label };
      return { ok: null, why: text.split(/\s+/).length < 4 ? `${text} (${label})` : text };
    }
  }
}

export function evalTier(tier: Tier, p: Profile, ctx?: CondCtx): TierResult {
  const reasons: string[] = [];
  const unknowns: string[] = [];
  let failed = false;
  for (const c of tier.conds) {
    const r = checkCond(c, p, ctx);
    if (r.ok === false) { failed = true; reasons.push(r.why); }
    else if (r.ok === null) unknowns.push(r.why);
    else reasons.push(r.why);
  }
  const verdict: Verdict = failed ? 'Not eligible' : unknowns.length || tier.type === 'unknown' ? 'Possibly' : 'Eligible';
  return { tier, verdict, reasons, unknowns };
}

/** Whether a government or trust scheme covers this college, by its official rules (lib/types Coverage):
 *  yes, no, or ask (the rules name a kind of college, and we don't know whether this one is it). Null when the data
 *  holds no coverage for the scheme, or it is a college's own scheme. */
export type CoverFit = 'yes' | 'no' | 'ask';
export function coverageAt(s: Scholarship, c: College): CoverFit | null {
  const v = s.cover;
  if (!v || s.level === 'college') return null;
  if (v.scope === 'closed') return 'no';
  if (v.no.includes(c.id)) return 'no';
  if (v.yes.includes(c.id)) return 'yes';
  // A state scheme that pays for study elsewhere: outside the state only the colleges its rules name are sure.
  if (s.level === 'state' && s.state && c.state !== s.state) {
    if (!v.outside) return 'no';
    return v.scope === 'any' ? 'yes' : v.scope === 'list' && !v.ask.includes(c.id) ? 'no' : 'ask';
  }
  if (v.scope === 'any') return 'yes';
  if (v.scope === 'list') return v.ask.includes(c.id) ? 'ask' : 'no';
  return 'ask';
}

const rankVerdict = (v: Verdict) => (v === 'Eligible' ? 0 : v === 'Possibly' ? 1 : 2);

/** Where a scheme is read: the college given, or for a college's own scheme, that college. */
export const ctxFor = (s: Scholarship, college?: College): CondCtx => ({ scheme: s, college: college ?? (s.level === 'college' && s.college_ids?.length ? collegeById.get(s.college_ids[0]) : undefined) });

export function evalScholarship(s: Scholarship, p: Profile, college?: College): SchResult {
  if (s.level === 'state' && s.state && s.state !== p.homeState) {
    const tiers = s.tiers.map((t) => ({ tier: t, verdict: 'Not eligible' as Verdict, reasons: [`only for ${s.state} students`], unknowns: [] }));
    return { s, verdict: 'Not eligible', best: tiers[0] ?? null, tiers };
  }
  const ctx = ctxFor(s, college);
  const tiers = s.tiers.map((t) => evalTier(t, p, ctx));
  const best = [...tiers].sort((a, b) => rankVerdict(a.verdict) - rankVerdict(b.verdict) || (b.tier.value ?? 0) - (a.tier.value ?? 0))[0] ?? null;
  return { s, verdict: best?.verdict ?? 'Not eligible', best, tiers };
}

/** Whether a scheme fits the student's stream: it needs no exam from another stream, and a college's own
 *  scheme is at a college that admits through this stream. */
export function fitsStream(x: Scholarship, p: Profile | null): boolean {
  // A scheme that gives no new awards (the minority merit-cum-means scheme, closed since 2022-23) isn't offered at all.
  if (x.cover?.scope === 'closed') return false;
  const stream = streamOf(p);
  const exams = examsOf(stream);
  const examOk = x.tiers.length === 0 || x.tiers.some((t) => t.conds.every((c) => !c[1] || exams.includes(c[1])));
  if (!examOk) return false;
  if (x.level !== 'college' || !x.college_ids?.length) return true;
  return x.college_ids.some((id) => (cutoffsByCollege.get(id) ?? []).some((k) => routeInStream(k.r, stream)));
}

/** Every scheme in the student's stream, best verdict first. */
export function evalAll(p: Profile): SchResult[] {
  return data.scholarships
    .filter((s) => fitsStream(s, p))
    .map((s) => evalScholarship(s, p))
    .sort((a, b) => rankVerdict(a.verdict) - rankVerdict(b.verdict) || a.s.name.localeCompare(b.s.name));
}

export function describeTier(t: Tier): string {
  const v = t.value;
  switch (t.type) {
    case 'fixed_inr': return `₹${(v ?? 0).toLocaleString('en-IN')} a ${t.period === 'one_time' ? 'one-time grant' : t.period}`;
    case 'inr_per_month': return `₹${(v ?? 0).toLocaleString('en-IN')} a month`;
    case 'pct_of_fee': return `${v}% of fees${t.period === 'first_year' ? ' (first year)' : t.period === 'semester' ? ' (each semester)' : ''}${t.cap ? `, up to ₹${t.cap.toLocaleString('en-IN')}` : ''}`;
    case 'loan_interest_pct': return v === 100 ? 'Full interest support on education loan' : `${v}% interest support on education loan`;
    case 'fee_becomes_inr': return v === 0 ? 'Fee becomes zero' : `Fee becomes ₹${v}`;
    case 'in_kind': return 'Loan guarantee support';
    default: return 'Amount set by the scheme';
  }
}

/** The schemes worth showing the student: those they qualify for or might, where a college's own scheme counts only
 *  when that college is on their list, followed, or within reach. Home's count and the Scholarships page both use this. */
export function myScholarships(p: Profile, mine: { shortlist: number[]; follows: { colleges: number[] } }, reachable: number[]): SchResult[] {
  const colleges = new Set([...mine.shortlist, ...mine.follows.colleges, ...reachable]);
  return evalAll(p).filter((r) => r.verdict !== 'Not eligible' && (r.s.level !== 'college' || (r.s.college_ids ?? []).some((id) => colleges.has(id))));
}
