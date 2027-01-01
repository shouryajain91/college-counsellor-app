import { collegeById, cutoffsByCollege, data, stateName } from './data';
import { listedStream } from './pool';
import { sectionsOf } from './sections';
import { examsOf, routeInStream, streamOf, type Stream } from './streams';
import { seasonFor, seasonWords } from './season';
import type { College, Cond, KindRule, Profile, Round, Scholarship, Tier } from './types';
import { FIELD_WORDS } from './schemeWords';
import { incomeSaid } from './income';
import { bcListFits, boardFits, communityFits, familyFits, incomeFits, isBcListWord, isMinorityWord, areaFits, isNote, NOTE_FIELDS, outsideStates, relativeFits, sportsFits, stateListFits, talentFits, workerFits } from './personalRules';
import { jeeMainPercentile, rankFor } from './scores';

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
  ['Sciences', /\bB\.?\s?Sc\b|\bBS\b|natural and basic sciences|science programmes/i],
  ['Law', /\bLL\.?\s?B\b|\blaw\b/i],
  ['Design', /\bB\.?\s?Des\b|\bdesign\b/i],
  ['Commerce', /\bB\.?\s?Com\b|\bBBA\b|commerce/i],
];

/** The college and scheme a condition is read at, so rules about the college itself (which campus) can be settled. */
export interface CondCtx { /** The scholarship check (lib/check.ts): a rule nobody has asked the student about stays open instead of being taken as a no. */ ask?: boolean; college?: College; scheme?: Scholarship; /** The level the condition belongs to. */ tier?: Tier }

/** Rules the student meets (or not) before joining. A level that has one of these is decided at admission, so a grade
 *  rule beside it is only what keeps the award going. */
const ENTRY_RULES = new Set(['rank', 'percentile', 'exam_score_pct', 'class12_pct', 'class12_pcm_pct', 'class12_board_percentile', 'class12_percentile',
  'class10_pct', 'cbse_icse_gpa', 'diploma_pct', 'board', 'board_topper', 'class_rank_top_n', 'class_rank_top_pct', 'entrance_and_interview', 'sports',
  'activities', 'defence_ward', 'disability_pct', 'disability', 'orphan', 'single_parent', 'single_girl_child', 'sibling_enrolled', 'teacher_ward',
  'govt_school', 'domicile_state', 'mitsucet_rank', 'ecet_rank']);
/** Whether a college-grade rule only keeps an award the student already has ("CGPA 7.5 each year"), rather than being
 *  how the award is won ("first in the programme", "top 5% by CGPA"), which nobody can meet before joining. */
export function isRenewal(cond: Cond, tier: Tier | undefined): boolean {
  if (cond[0] !== 'cgpa_continuing' || !tier) return false;
  if (tier.conds.some((c) => c[0] === 'year_of_study' && laterYear(c))) return false;
  if (tier.conds.some((c) => ENTRY_RULES.has(c[0]))) return true;
  return /\b(to continue|continues|keeps?|renew|each year|every year|each semester|every semester|later (years|instalments))\b/i.test(cond[4] ?? '');
}
/** A rule that starts the award after the first year ("Second year onwards", "semesters 3 and 4"). */
function laterYear(c: Cond): boolean {
  if (c[2] != null) return c[2] > 1;
  return /^(from (the )?)?(second|third|2nd|3rd) year|^semesters? [2-9]|after first year|first-year exam/i.test(c[4] ?? '');
}

/** How a scheme's category words read for this student: true, false, or, when a word names a group the profile
 *  doesn't ask about (minority, Jain, SBC, EBC, a part of the OBC list), those words. */
export function categoryFit(text: string, mine: Profile['category']): boolean | string {
  const not = /^not\s+(.+)$/i.exec(text.trim());
  if (not) return !not[1].split(/[,/]|\bor\b/i).some((x) => x.trim().toUpperCase().startsWith(mine));
  const ask: string[] = [];
  // Commas inside brackets explain the word before them, so they don't start a new one.
  for (const raw of text.replace(/\(([^)]*)\)/g, (_, x: string) => `(${x.replace(/[,/]/g, ' ')})`).split(/[,/;]|\bor\b/i)) {
    const w = raw.trim().toUpperCase();
    if (!w) continue;
    const base = w.replace(/\(.*$/, '').trim();
    const is = /^OC$|^OPEN\b|^GENERAL\b/.test(base) ? 'OPEN' : /^BC\b|^OBC\b/.test(base) ? 'OBC' : /^SCA?\b/.test(base) ? 'SC' : /^STS?\b/.test(base) ? 'ST' : /^EWS\b/.test(base) ? 'EWS' : null;
    if (is) {
      if (is !== mine) continue;
      // One part of the OBC list (Karnataka's Category-1, Dhangar): an OBC student has to say which part is theirs.
      if (is === 'OBC' && /CATEGORY|2A|DHANGAR/.test(w)) { ask.push(raw.trim()); continue; }
      return true;
    }
    // State lists of backward communities sit outside SC and ST; minority and religion can go with any category.
    if (/^(EBC|DNT|SBC|VJNT|SEBC|CATEGORY)\b/.test(base)) { if (mine !== 'SC' && mine !== 'ST') ask.push(raw.trim()); } else ask.push(raw.trim());
  }
  return ask.length ? ask.join(' or ') : false;
}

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

/** "SC,ST" as "SC or ST", and the first two of a long list of states with how many more there are. */
const orList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
export const categoryWords = (t: string) => (/[(]/.test(t) ? t : orList(t.split(/[,/]/).map((x) => x.trim()).filter(Boolean).map((x) => (/^(open|oc|general)$/i.test(x) ? 'General' : x))));
export const statesWords = (t: string) => { const xs = [...new Set(t.split(',').map((x) => stateName(x.trim())).filter(Boolean))]; return xs.length > 4 ? `${xs.length} states, such as ${xs.slice(0, 2).join(' and ')}` : orList(xs); };

/** How a student gets the seat, and the kind of college a scheme pays at, without the counselling bodies' own short forms. */
export function routePlain(t: string): string {
  if (/^CAP seat/.test(t)) return `a seat through CAP, Maharashtra's own admission rounds, not a management one${/deemed/.test(t) ? ' or one at a deemed or private university' : ''}`;
  if (/^seat won on merit/i.test(t)) return 'a merit seat, not a management-quota one';
  if (/^convener seat/i.test(t)) return 'a convener seat, not a management or spot-round one';
  if (/^government-quota seat given by KEA/i.test(t)) return "a government-quota seat through KEA, Karnataka's counselling";
  if (/^not management|not for a management-quota seat$/i.test(t)) return 'a counselling seat, not a management, NRI or spot-round one';
  if (/^(merit-based|admitted on merit)/i.test(t)) return 'a merit seat, not a management-quota one';
  if (/^MH CAP\b/.test(t)) return `a seat through CAP, Maharashtra's own admission rounds${/deemed/.test(t) ? ', and not at a deemed or private university' : ''}`;
  if (/^KEA govt/i.test(t)) return "a government-quota seat through KEA, Karnataka's counselling";
  if (/^TNEA 7\.5/i.test(t)) return "a seat in the 7.5% quota of TNEA, Tamil Nadu's counselling";
  if (/^TNEA/i.test(t)) return "a seat through TNEA, Tamil Nadu's counselling";
  if (/^SNQ/i.test(t)) return 'an SNQ seat, one of the few extra fee-waiver seats in each course';
  if (/^KSFECMA/i.test(t)) return 'one of the government or low-income seats at a private engineering college';
  if (/^KCECMA/i.test(t)) return 'one of the government seats at a private engineering college';
  return t;
}
export function collegeKind(t: string): string {
  if (/^Quality HEI/i.test(t)) return "one on the government's yearly quality list";
  if (/^on the /i.test(t)) return `one ${t}`;
  if (/^a college on the government's yearly list/i.test(t)) return "one on the government's yearly quality list";
  if (/^govt, aided, unaided/i.test(t)) return 'a government, aided or private college, not a deemed or private university';
  return t;
}

/** Checks one condition: true, false, or null when the profile can't tell. */
export function checkCond(cond: Cond, p: Profile, ctx?: CondCtx): { ok: boolean | null; why: string; /** Met on entry, and has to be kept up each year. */ keep?: boolean;
  /** Worked out from another number the student gave (a rank from a percentile), so near rather than certain. */ est?: boolean;
  /** Something to know, not a rule the student can fail. */ note?: boolean } {
  const [field, exam, min, max, text] = cond;
  const label = FIELD_LABEL[field] ?? field.replace(/_/g, ' ');
  if (text && isNote(field, text)) return { ok: true, note: true, why: field === 'year_of_study' && /202\d/.test(text) ? `this year's round is for: ${text}` : text };
  switch (field) {
    case 'gender':
      // 'other' is what a profile holds until the student answers, and what "Prefer not to say" saves: neither is a no.
      return { ok: p.gender === 'other' ? null : p.gender === text, why: text === 'female' ? 'for girls' : text === 'male' ? 'for boys' : `for ${text} students` };
    case 'category': {
      let ok = categoryFit(text ?? '', p.category);
      if (typeof ok === 'string') {
        // Each group the category answer doesn't settle, read against the community and state-list answers.
        const fits = ok.split(' or ').map((w) => (isMinorityWord(w) ? communityFits(w, p) : isBcListWord(w, p.homeState) ? bcListFits(w, p) : null));
        if (fits.includes(true)) ok = true;
        else if (fits.every((f) => f === false)) ok = false;
      }
      return typeof ok === 'string' ? { ok: null, why: `whether you count as ${ok}` } : { ok, why: `for ${categoryWords(text ?? '')} students` };
    }
    case 'domicile_state':
      return { ok: (text ?? '').split(',').map((x) => stateName(x.trim())).includes(stateName(p.homeState)), why: `for students from ${statesWords(text ?? '')}` };
    case 'income_inr': {
      if (p.incomeInr == null) return { ok: null, why: label };
      const ok = incomeFits(p, min, max);
      if (ok === null) return { ok, why: `the income limit ${max != null ? 'is' : 'starts at'} ₹${lakh(max ?? min ?? 0)} a year, and your answer is ${incomeSaid(p)!.replace(/^[AU]/, (x) => x.toLowerCase())}` };
      return { ok, why: max != null ? `income up to ${lakh(max)}` : `income above ${lakh(min ?? 0)}` };
    }
    case 'class12_board_percentile':
    case 'class12_percentile':
      // A percentile is the student's place among everyone in the board, which marks don't tell: 82% can sit outside the top 20%.
      return { ok: null, why: min != null && min < 100 ? `whether you are in the top ${Math.round((100 - min) * 10) / 10}% of your Class 12 board` : label };
    case 'class12_pct':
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
      return { ok: null, why: text && text !== 'yes' ? `the kind of college (${collegeKind(text)})` : label };
    }
    case 'admission_route':
      // Every student here is headed for a first course after school.
      if (/^first (course|degree)\b/i.test(text ?? '')) return { ok: true, why: text! };
      return { ok: null, why: text ? routePlain(text) : label };
    case 'children_limit':
      return { ok: null, why: text ?? FIELD_WORDS[field] };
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
    case 'disability_pct': {
      const why = min != null ? `disability ${min}%+` : text ?? 'a disability certificate';
      if (p.disabilityPct == null) return { ok: ctx?.ask ? null : false, why };
      if (p.disabilityPct === 0) return { ok: false, why };
      if (min == null && max == null) return { ok: null, why };
      return { ok: inRange(p.disabilityPct, min, max), why };
    }
    case 'rank':
    case 'percentile': {
      const s = exam ? p.scores[exam] : undefined;
      const own = field === 'rank' ? s?.rank : s?.percentile;
      // JEE Main students give a percentile or a rank; the other is worked out from it.
      const v = own ?? (exam && s ? (field === 'rank' ? rankFor(exam, s) : exam === 'JEE Main' && s.rank ? jeeMainPercentile(s.rank) : undefined) : undefined);
      const nice = (n: number) => n.toLocaleString('en-IN');
      const what = !exam ? text ?? label : field === 'rank' ? `${exam} rank ${min != null && min > 1 ? `${nice(min)} to ` : 'up to '}${max != null ? nice(max) : 'any'}` : `${exam} percentile ${min}+`;
      if (v == null) return { ok: null, why: what };
      return { ok: inRange(v, min, max), why: what, ...(own == null ? { est: true } : {}) };
    }
    case 'hosteller': {
      const day = /\bday scholar|^no\b|not in (a|the) hostel/i.test(text ?? '');
      return p.hosteller == null ? { ok: null, why: label } : { ok: day ? !p.hosteller : p.hosteller, why: day ? 'for day scholars' : label };
    }
    case 'first_graduate':
      return p.firstGraduate == null ? { ok: null, why: label } : { ok: p.firstGraduate, why: label };
    case 'govt_school':
      return p.govtSchool == null ? { ok: null, why: label } : { ok: p.govtSchool, why: text ?? label };
    case 'class12_pcm_pct':
      if (p.class12PcmPct == null || p.classLevel === '11') return { ok: null, why: label };
      return { ok: inRange(p.class12PcmPct, min, max), why: `${min}%+ in Class 12 PCM` };
    case 'class10_pct': {
      const v = p.local?.class10Pct ?? p.class10Pct ?? (p.classLevel === '11' ? p.class12Pct : undefined);
      if (v == null) return { ok: null, why: label };
      return { ok: inRange(v, min, max), why: `${min}%+ in Class 10` };
    }
    case 'year_of_study': {
      // The app is for students about to join, so a first-year rule is met and a later-year one can't be yet.
      if (laterYear(cond)) return { ok: null, why: `it starts after first year${text ? ` (${text.charAt(0).toLowerCase()}${text.slice(1)})` : ''}` };
      if (min != null ? min <= 1 : /^(first year|1st (year|to))/i.test(text ?? '') && !/gap|passed in/i.test(text!)) return { ok: true, why: 'for students starting first year' };
      if (/first (or|and) second|any year|regular|just passed|(passed|after) Class 12|Class 12 passed|newly admitted|new applicants|in the first year|first year of/i.test(text ?? '') && !/no gap|results/i.test(text!)) return { ok: true, why: text! };
      return { ok: null, why: text ?? label };
    }
    case 'cgpa_continuing':
      if (isRenewal(cond, ctx?.tier)) return { ok: true, why: text ?? `CGPA ${min} or more`, keep: true };
      return { ok: null, why: text ? `your college results (${text.charAt(0).toLowerCase() + text.slice(1)})` : 'your college results' };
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
      // Every student here is headed for a first degree: a rule for any of those is met, one for a later degree or a diploma isn't.
      if (/^(any |all )?(undergraduate (programmes?|courses?|degrees?)|first degree)\b/i.test(text ?? '')) return { ok: true, why };
      if (/^an? (full-time )?(recognised )?course (of|with)|^an? full-time (recognised )?course/i.test(text ?? '')) return { ok: true, why };
      if (/technical|professional/i.test(text ?? '') && !said.length && ['Engineering', 'Medical', 'Law', 'Design'].includes(streamOf(p)) && !/not count|other degrees/i.test(text!)) return { ok: true, why };
      if (/^(M\.?\s?Tech|MBA|MCA|M\.?\s?Sc|diploma)$/i.test((text ?? '').trim())) return { ok: false, why };
      if (!said.length || !p.stream) return { ok: null, why };
      return { ok: said.includes(streamOf(p)), why };
    }
    case 'religion':
    case 'minority':
      return { ok: communityFits(text ?? 'minority', p), why: `for ${text ?? 'minority'} students`.replace(/students students$/, 'students') };
    case 'community':
      return { ok: isBcListWord(text ?? '', p.homeState) ? bcListFits(text!, p) : stateListFits(text ?? '', p), why: text ?? label };
    case 'local_area':
      return { ok: areaFits(text ?? '', p, ctx?.scheme?.state), why: text ?? label };
    case 'school':
      return { ok: /^a college or university recognised/i.test(text ?? '') ? true : null, why: text ?? label };
    case 'school_state':
      return { ok: /government school/i.test(text ?? '') && p.govtSchool === false ? false : null, why: text ?? label };
    case 'sports':
      return { ok: sportsFits(text ?? '', p), why: text && text !== 'yes' ? `sports: ${text}` : 'a sports record' };
    case 'activities':
    case 'academic_competition':
    case 'ncc':
      return { ok: talentFits(text ?? '', p), why: text ?? label };
    case 'orphan':
    case 'single_parent':
    case 'single_girl_child':
      return { ok: familyFits(field, text ?? '', p), why: text && text !== 'yes' ? text.charAt(0).toLowerCase() + text.slice(1) : FIELD_WORDS[field] ?? label };
    case 'sibling_enrolled':
    case 'teacher_ward':
    case 'employee_ward':
    case 'ksrei_ward':
    case 'alumni_ward':
      return { ok: relativeFits(text ?? '', p), why: text && text !== 'yes' ? text : FIELD_WORDS[field] ?? label };
    case 'parent_work':
    case 'labour_card':
    case 'farmer_family':
      return { ok: workerFits(text ?? '', p), why: text ?? label };
    case 'transgender':
    case 'gender_identity':
      return { ok: p.gender === 'other' ? null : false, why: 'for transgender students' };
    case 'disability':
    case 'disability_type':
      return { ok: p.disabilityPct === 0 ? false : null, why: text && text !== 'yes' ? text : 'a disability certificate' };
    case 'board':
      return { ok: boardFits(text ?? '', p), why: `${text ?? label}${(text ?? '').split(/\s+/).length >= 4 || /cbse|icse/i.test(text ?? '') ? '' : ' (school board)'}` };
    case 'domicile_rule':
    case 'domicile_outside_state':
      return { ok: outsideStates(text ?? '', p), why: text ?? label };
    case 'exam_taken': {
      const named = Object.keys(p.scores).filter((e) => (text ?? '').startsWith(e) || (e === 'CUET UG' && /^CUET\b/.test(text ?? '')));
      return { ok: named.length && !/chosen|amount|preference/i.test(text ?? '') ? true : null, why: text ?? label };
    }
    default: {
      if (NOTE_FIELDS.has(field)) return { ok: true, note: true, why: text ?? label };
      // The rule's own words, with its plain name when the words are too short to say what it is about ("AP Board").
      if (!text || text === 'yes') return { ok: null, why: FIELD_WORDS[field] ?? label };
      return { ok: null, why: text.split(/\s+/).length < 4 ? `${text} (${label})` : text };
    }
  }
}

/** A level whose twin has the same rules plus "stays in the hostel" is the day scholars' one. */
export function dayScholarLevel(t: Tier, s: Scholarship | undefined): boolean {
  if (!s || t.conds.some((c) => c[0] === 'hosteller')) return false;
  const mine = JSON.stringify(t.conds);
  return s.tiers.some((x) => x !== t && x.type === t.type && x.conds.some((c) => c[0] === 'hosteller' && !/day/i.test(c[4] ?? '')) && JSON.stringify(x.conds.filter((c) => c[0] !== 'hosteller')) === mine);
}

export function evalTier(tier: Tier, p: Profile, ctx?: CondCtx): TierResult {
  const reasons: string[] = [];
  const unknowns: string[] = [];
  let failed = false;
  if (dayScholarLevel(tier, ctx?.scheme) && p.hosteller) { failed = true; reasons.push('for day scholars'); }
  for (const c of tier.conds) {
    const r = checkCond(c, p, { ...ctx, tier });
    if (r.note) { reasons.push(`good to know: ${r.why}`); continue; }
    if (r.keep) { reasons.push(`to keep it: ${r.why}`); continue; }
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
/** What the scheme's rules on kinds of college say of this one: the first line that fits it. Null when none does, or when
 *  the line needs something we don't know of the college. */
function kindFit(rules: KindRule[] | undefined, c: College, away: boolean): 'yes' | 'no' | null {
  // One page for several sections: a scheme for any of them covers the college. The scheme's own courses decide the rest.
  const streams = (sectionsOf(c.id).length ? sectionsOf(c.id) : [listedStream(c.id)]).flatMap((s) => (s ? [s.toLowerCase()] : []));
  for (const r of rules ?? []) {
    if (r.at !== 'all' && away !== (r.at === 'out')) continue;
    if (r.o && !(c.own && r.o.includes(c.own))) continue;
    if (r.t && !c.tech) continue;
    if (r.q && ![...r.q].some((x) => c.q?.includes(x))) continue;
    if (r.s && !streams.some((s) => r.s!.includes(s))) continue;
    if (r.nirf && c.nirf == null) continue;
    if (r.name && !c.name.toLowerCase().includes(r.name)) continue;
    return r.fit;
  }
  return null;
}
export type CoverFit = 'yes' | 'no' | 'ask';
export function coverageAt(s: Scholarship, c: College): CoverFit | null {
  const v = s.cover;
  if (!v || s.level === 'college') return null;
  if (v.scope === 'closed') return 'no';
  if (v.no.includes(c.id)) return 'no';
  if (v.yes.includes(c.id)) return 'yes';
  const away = s.level === 'state' && !!s.state && stateName(c.state) !== stateName(s.state);
  if (away && !v.outside) return 'no';
  const kind = v.scope === 'kind' && !v.ask.includes(c.id) ? kindFit(v.kinds, c, away) : null;
  if (kind) return kind;
  // A state scheme that pays for study elsewhere: outside the state only the colleges its rules name are sure.
  if (away) return v.scope === 'any' ? 'yes' : v.scope === 'list' && !v.ask.includes(c.id) ? 'no' : 'ask';
  if (v.scope === 'any') return 'yes';
  if (v.scope === 'list') return v.ask.includes(c.id) ? 'ask' : 'no';
  return 'ask';
}

/** Roughly what a level is worth over the course, in rupees, so levels of different kinds can be put in order (all of the
 *  fee beats a Rs 45,000 grant). Uses the college's fee, or a middling Rs 1.5 lakh a year where it isn't known. */
export function worth(t: Tier, c?: College): number {
  const years = c?.feeYears ?? 4;
  const yearly = c?.tuitionYear ?? (c?.fee4yLakh != null ? (c.fee4yLakh * 100000) / years : 150000);
  const v = t.value ?? 0;
  const span = spanYears(t.period, years);
  switch (t.type) {
    case 'pct_of_fee': { const x = (yearly * span * v) / 100; return t.cap ? Math.min(x, t.cap * Math.max(1, span)) : x; }
    case 'fee_becomes_inr': return Math.max(0, yearly * span - v * payments(t.period, years));
    case 'fixed_inr': return v * payments(t.period, years);
    case 'inr_per_month': return v * 10 * span;
    case 'loan_interest_pct': return v * 100;
    default: return 0;
  }
}
/** The years of the course a period pays for. A one-time share of fees is the first semester's in every scheme we hold. */
export const spanYears = (period: string, years: number) => (period === 'first_year' ? Math.min(1, years) : period === 'one_time' ? 0.5 : years);
/** How many times a rupee amount is paid over the course. */
export const payments = (period: string, years: number) => (period === 'one_time' || period === 'course' || period === 'first_year' ? 1 : period === 'semester' ? years * 2 : years);

const rankVerdict = (v: Verdict) => (v === 'Eligible' ? 0 : v === 'Possibly' ? 1 : 2);

/** Where a scheme is read: the college given, or for a college's own scheme, that college. */
export const ctxFor = (s: Scholarship, college?: College): CondCtx => ({ scheme: s, college: college ?? (s.level === 'college' && s.college_ids?.length ? collegeById.get(s.college_ids[0]) : undefined) });

export function evalScholarship(s: Scholarship, p: Profile, college?: College): SchResult {
  if (s.level === 'state' && s.state && stateName(s.state) !== stateName(p.homeState)) {
    const tiers = s.tiers.map((t) => ({ tier: t, verdict: 'Not eligible' as Verdict, reasons: [`only for ${s.state} students`], unknowns: [] }));
    return { s, verdict: 'Not eligible', best: tiers[0] ?? null, tiers };
  }
  const ctx = ctxFor(s, college);
  const tiers = s.tiers.map((t) => evalTier(t, p, ctx));
  const best = [...tiers].sort((a, b) => rankVerdict(a.verdict) - rankVerdict(b.verdict) || worth(b.tier, ctx.college) - worth(a.tier, ctx.college))[0] ?? null;
  return { s, verdict: best?.verdict ?? 'Not eligible', best, tiers };
}

/** Whether a scheme fits the student's stream: it needs no exam from another stream, and a college's own
 *  scheme is at a college that admits through this stream. */
export function fitsStream(x: Scholarship, p: Profile | null): boolean {
  // A scheme that gives no new awards (the minority merit-cum-means scheme, closed since 2022-23) isn't offered at all.
  if (x.cover?.scope === 'closed') return false;
  const stream = streamOf(p);
  // AICTE approves technical and management courses, so its schemes never reach an MBBS or law student.
  if (x.level !== 'college' && /^AICTE\b/.test(x.name) && (stream === 'Medical' || stream === 'Law')) return false;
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

const PER: Record<string, string> = { year: ' a year', semester: ' a semester', first_year: ' in first year', one_time: ' once', course: ' for the whole course', month: ' a month' };

export function describeTier(t: Tier): string {
  const v = t.value;
  switch (t.type) {
    case 'fixed_inr': return `₹${(v ?? 0).toLocaleString('en-IN')}${PER[t.period] ?? ' a year'}`;
    case 'inr_per_month': return `₹${(v ?? 0).toLocaleString('en-IN')} a month`;
    case 'pct_of_fee': return `${v}% of fees${t.period === 'first_year' ? ' (first year)' : t.period === 'one_time' ? ' (one time)' : t.period === 'semester' ? ' (each semester)' : ''}${t.cap ? `, up to ₹${t.cap.toLocaleString('en-IN')}${t.period === 'year' ? ' a year' : ''}` : ''}`;
    case 'loan_interest_pct': return v === 100 ? 'Full interest support on education loan' : `${v}% interest support on education loan`;
    case 'fee_becomes_inr': return v === 0 ? 'Fee becomes zero' : `Fee becomes ₹${(v ?? 0).toLocaleString('en-IN')}${t.period === 'semester' ? ' a semester' : t.period === 'first_year' ? ' in first year' : ' a year'}`;
    case 'in_kind': return /credit guarantee|loan/i.test(t.label) ? 'Loan guarantee support' : 'Given as help, not money';
    default: return 'Amount set by the scheme';
  }
}

/** A level's name as a student would read it: the data also names levels in short forms ("female", "income <= 4.5 lakh"). */
export function levelName(t: Tier): string {
  const w = t.label.trim();
  if (/^(male|boys)$/i.test(w)) return 'Boys';
  if (/^(female|girls)$/i.test(w)) return 'Girls';
  const x = w.replace(/<=\s*([\d.]+)\s*L(akh)?\b/gi, 'up to ₹$1 lakh').replace(/<=\s*/g, 'up to ').replace(/>=\s*/g, 'from ').replace(/<\s*/g, 'below ')
    .replace(/^any income: 75% credit guarantee up to 7\.5 lakh$/i, 'Any income: the government stands guarantee for 75% of a loan up to ₹7.5 lakh');
  return x.charAt(0).toUpperCase() + x.slice(1);
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** The round a scheme's own words tell of: closed for 2026-27, or its last date. Read only where no round is kept for it. A
 *  date only a news report or a listing site gives is said in the scheme's own text, never acted on. */
function textRound(s: Scholarship): Round | null {
  const t = `${s.cover?.apply ?? ''}. ${s.cover?.note ?? ''}`.split(/(?<=[.;])\s+/).filter((x) => !/listing site|news report/i.test(x)).join(' ');
  const c = /\bclosed for (20\d\d)(-\d\d)?/i.exec(t) ?? /\b(20\d\d)(-\d\d) (?:round|applications) closed on/i.exec(t);
  if (c) return { year: seasonWords(+c[1]), state: 'closed' };
  const d = /\b(?:last date|closes on|open until|open up to|by) (?:is )?(\d{1,2}) ([A-Z][a-z]+) (20\d\d)/i.exec(t) ?? /(\d{1,2}) ([A-Z][a-z]+) (20\d\d) as (?:the|its) last date/.exec(t);
  const m = d ? MONTHS.indexOf(d[2].toLowerCase()) : -1;
  if (!d || m < 0) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return { year: seasonWords(m >= 5 ? +d[3] : +d[3] - 1), state: 'dated', basis: 'official', last: `${d[3]}-${p(m + 1)}-${p(+d[1])}` };
}
const startOf = (r: Round) => Number(r.year.slice(0, 4));
/** The round that speaks for a season: its own, or the newest one before it to go by. Without a season, the newest one. */
export function roundFor(s: Scholarship, season?: number): { r: Round; ahead: number } | null {
  const all = s.rounds?.length ? s.rounds : [textRound(s)].filter((x): x is Round => !!x);
  const r = all.filter((x) => season == null || startOf(x) <= season).sort((a, b) => startOf(b) - startOf(a))[0];
  return r ? { r, ahead: season == null ? 0 : season - startOf(r) } : null;
}
/** Whether a season's round has closed ("2027-28"), or its last date. Never from an earlier year's dates. */
export function roundOf(s: Scholarship, now: Date = new Date(), season?: number): { closed?: string; last?: Date } {
  const x = roundFor(s, season);
  if (!x || x.ahead) return {};
  const t = roundTag(s, now, season);
  return t.kind === 'closed' ? { closed: x.r.year } : t.last && (t.kind === 'soon' || t.kind === 'far' || t.kind === 'opens') ? { last: t.last } : {};
}

/** What a scheme's tag says about the applications of the student's own season (Shourya, 28 Dec: "application for the
 *  scholarship for that year is open or not.. if open then if it closes soon or date is still 30 days away", and "the dates
 *  should be contextual to student").
 *  soon: open, under 30 days left; far: open, 30 days or more; open: open, no last date printed; closed: over, by the scheme's
 *  own notice or two news sites; maybe: only one site says it is over, or it may have opened already; opens: a date it opens on
 *  is out; later: not open yet; admission: no form of its own; ask: a college's own award with no date published; unknown: no
 *  date found. Where the season's dates aren't out, the last round's are moved on and marked likely. */
export type RoundKind = 'soon' | 'far' | 'open' | 'closed' | 'maybe' | 'opens' | 'later' | 'admission' | 'own' | 'ask' | 'unknown';
export interface RoundTag { kind: RoundKind; text: string; /** The date beside the tag. */ day?: string; last?: Date; days?: number; /** What the tag itself doesn't say, for the scheme's own sheet. */ says: string; news: boolean; /** By an earlier year's dates. */ likely?: boolean }
export const CLOSING_SOON_DAYS = 30;
const monthName = (d: Date, n?: number) => { const m = MONTHS[d.getMonth()]; return m.charAt(0).toUpperCase() + m.slice(1, n); };
const longDay = (d: Date) => `${d.getDate()} ${monthName(d)} ${d.getFullYear()}`;
const shortDay = (d: Date) => `${d.getDate()} ${monthName(d, 3)} ${d.getFullYear()}`;
const dayOf = (x: string, end = false) => { const [y, m, d] = x.split('-').map(Number); return end ? new Date(y, m - 1, d, 23, 59) : new Date(y, m - 1, d); };
/** Whole calendar days from one day to another: 0 on the day itself. */
const daysTo = (d: Date, now: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
const noDates = (s: Scholarship): RoundTag => (s.level === 'college'
  ? { kind: 'ask', text: 'Ask the college for dates', says: "The college doesn't publish a last date for this one that we could find. Ask its admission office before you count on it.", news: false }
  : { kind: 'unknown', text: 'Dates not known yet', says: "We couldn't find the dates. Check the official page, or ask your college's scholarship office.", news: false });

/** A season whose dates aren't out: the last round's, moved on by whole years, to the month. */
function likelyTag(s: Scholarship, r: Round, ahead: number, now: Date): RoundTag {
  const season = seasonWords(startOf(r) + ahead), news = r.basis === 'news';
  const was = { opens: r.opens ? dayOf(r.opens) : undefined, last: r.last ? dayOf(r.last, true) : undefined };
  const on = (d?: Date) => d && new Date(d.getFullYear() + ahead, d.getMonth(), Math.min(d.getDate(), 28), d.getHours(), d.getMinutes());
  const opens = on(was.opens), last = on(was.last);
  const none: RoundTag = s.level === 'college' ? noDates(s) : { kind: 'unknown', text: 'Dates not out yet', says: `We couldn't find dates for ${r.year} to go by either, so check the official page.`, news: false };
  if (!opens && !last && r.state !== 'unknown' && s.level !== 'college') {
    const seen = r.checkedOn ? `${monthName(dayOf(r.checkedOn))} ${r.checkedOn.slice(0, 4)}` : r.year;
    const says = `The dates for ${season} aren't out yet. The ${r.year} round ${r.state === 'open' ? `was open in ${seen}, with no last date given` : r.state === 'not_out' ? `hadn't opened by ${seen}` : `had closed by ${seen}`}.`;
    return { kind: 'later', text: 'Not open yet', says, news: false, likely: r.state === 'open', ...(r.state === 'open' && r.checkedOn ? { day: `Last round was open in ${monthName(dayOf(r.checkedOn), 3)}` } : {}) };
  }
  if ((!opens && !last) || (last && last < now)) return none;
  const my = (d: Date) => `${monthName(d, 3)} ${d.getFullYear()}`;
  const day = opens && last ? `Likely ${opens.getFullYear() === last.getFullYear() ? (opens.getMonth() === last.getMonth() ? '' : `${monthName(opens, 3)} to `) : `${my(opens)} to `}${my(last)}` : last ? `Likely closes ${my(last)}` : `Likely opens ${my(opens!)}`;
  const ran = was.opens && was.last ? `ran from ${longDay(was.opens)} to ${longDay(was.last)}` : was.last ? `${was.last < now ? 'closed' : 'closes'} on ${longDay(was.last)}` : `opened on ${longDay(was.opens!)}`;
  const says = `The dates for ${season} aren't out yet. The ${r.year} round ${ran}${news ? ', by news reports' : ''}, so expect about the same time.`;
  // It may have opened already: by its own date a year on, or because its last date is only months away.
  if (opens ? opens <= now : daysTo(last!, now) < 150) return { kind: 'maybe', text: opens ? 'May be open already' : 'Dates not out yet', day, says, news: false, likely: true };
  return { kind: 'later', text: 'Not open yet', day, says, news: false, likely: true };
}

export function roundTag(s: Scholarship, now: Date = new Date(), season?: number): RoundTag {
  const none = noDates(s), x = roundFor(s, season);
  if (!x) return season != null && s.level !== 'college' && season > seasonFor('12', now) - 1 ? { ...none, text: 'Dates not out yet' } : none;
  const { r, ahead } = x;
  if (ahead > 0 && !['all_year', 'admission', 'varies', 'own'].includes(r.state)) return likelyTag(s, r, ahead, now);
  // A round's year runs to the end of May: after that its dates say nothing about the one a student would apply in.
  if (!ahead && now >= new Date(startOf(r) + 1, 5, 1)) return { ...none, ...(s.level === 'college' ? {} : { text: 'New dates not out yet', says: `The dates we have are for ${r.year}, which is over. Check the official page for the new ones.` }) };
  const news = r.basis === 'news', opens = r.opens && !ahead ? dayOf(r.opens) : undefined;
  if (opens && daysTo(opens, now) > 0) {
    const last = r.last ? dayOf(r.last, true) : undefined;
    return { kind: 'opens', text: `Opens ${shortDay(opens)}`, last, day: last ? `Till ${shortDay(last)}` : undefined, news, says: '' };
  }
  switch (r.state) {
    case 'dated': {
      const last = dayOf(r.last!, true), days = daysTo(last, now);
      if (days < 0) return news && (r.sources ?? 0) < 2
        ? { kind: 'maybe', text: 'Likely closed', day: shortDay(last), last, days, news, says: "Only one site gives this date and we couldn't confirm it, so check the official page." }
        : { kind: 'closed', text: `Closed for ${r.year}`, day: shortDay(last), last, days, news, says: 'Look again when the next round opens.' };
      const left = days === 0 ? 'closes today' : days === 1 ? 'closes tomorrow' : days < CLOSING_SOON_DAYS ? `closes in ${days} days` : `${days} days left`;
      return { kind: days < CLOSING_SOON_DAYS ? 'soon' : 'far', text: `Open, ${left}`, day: shortDay(last), last, days, news, says: '' };
    }
    case 'closed': return { kind: 'closed', text: `Closed for ${r.year}`, news, says: 'Look again when the next round opens.' };
    case 'open': return { kind: 'open', text: 'Open now', day: 'No last date given', news, says: 'No last date is printed, so apply soon.' };
    case 'all_year': return { kind: 'open', text: 'Open all year', news, says: '' };
    case 'admission': return { kind: 'admission', text: 'Given at admission', news, says: 'There is no separate date to apply by. You get it through counselling or when you join the college.' };
    case 'not_out': return { kind: 'later', text: 'Not open yet', news, says: '' };
    case 'varies': return { kind: 'own', text: 'Dates set by your state', news, says: '' };
    case 'own': return { kind: 'own', text: r.label ?? 'You have your own last date', news, says: r.note ? '' : 'Your last date depends on when you join, so ask your college early.' };
    default: return none;
  }
}
/** A note about one year's dates, next to a tag that already gives them ("Closed for this year", "check the 2026-27 notice"). */
const DATED_NOTE = /\bclosed for (this|the) year|this year's round|round (is|was|isn't|is not) (closed|confirmed)|20\d\d-\d\d (dates |round )?(isn't|is not|are not|aren't) confirmed|check (that it is open|that forms are open|the 20\d\d-\d\d notice|this year's)|window ran|dates (are|were) not (confirmed|found)|look out for it/i;
export function lastingNote(note?: string): string {
  const parts = (note ?? '').split(/(?<=[.;])\s+/).filter((x) => x && !DATED_NOTE.test(x)).map((x) => x.replace(/;$/, '.'));
  return parts.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
}
/** The sentences of a text that say something the lines around it don't: one whose words are nearly all there already goes. */
export function unsaid(text: string, around: string[], most = 0.8): string {
  const words = (x: string) => (x.toLowerCase().match(/[a-z]{3,}|\d[\d,.]*/g) ?? []).filter((w) => !/^(the|and|for|from|with|are|you|your|this|that|its|not|can|has|have|who|will|per|rs)$/.test(w)).map((w) => w.replace(/s$/, ''));
  const have = new Set(around.flatMap(words));
  return text.split(/(?<=[.;])\s+/).filter((x) => { const w = words(x); return w.length && w.filter((y) => have.has(y)).length / w.length < most; }).join(' ');
}

/** Given by a company or a trust, not a government. */
export const isTrust = (s: Scholarship) => /\(company\/trust\)$/.test(s.name);
/** A scheme's name as it is shown, without the note on who gives it. */
export const schemeName = (s: Pick<Scholarship, 'name'>) => s.name.replace(/ \(company\/trust\)$/, '');
