// A scholarship's rules as "what is asked: the limit" (Shourya, 28 Dec 2026: "we should mention criteria and min or max value
// that is needed"): "Class 12 marks: at least 60%", "Family income: up to ₹8 lakh a year". Whether the student meets it is
// checkCond's work (lib/scholarships.ts); this only words the rule, the same way whether it is met, missed or not known yet.
import { stateName } from './data';
import { incomeSaid, moneyWords } from './income';
import { categoryWords, checkCond, collegeKind, isRenewal, routePlain, statesWords, type CondCtx } from './scholarships';
import type { Cond, Profile } from './types';

export interface Rule { name: string; need: string; /** The student's own figure, where the limit is a number and we have it. */ yours?: string }

const nice = (n: number) => n.toLocaleString('en-IN');
const rupees = (n: number) => (n < 1e5 ? `₹${nice(n)}` : moneyWords(n));
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** A top end that only closes a band just under the next one (74.99) reads as "below 75". */
const under = (max: number) => (max % 1 >= 0.98 ? `below ${nice(Math.ceil(max))}` : null);
/** "at least 60%", "60 to 80%", "up to 8". whole: the top of the scale, which is no limit. */
export function band(min: number | null, max: number | null, unit = '', whole = 100): string {
  const top = max != null && max < whole ? max : null, low = min != null && min > 0 ? min : null;
  // 75.01 as the low end is "above 75".
  const above = low != null && low % 1 > 0 && low % 1 <= 0.02 ? Math.floor(low) : null;
  if (low != null && top != null) return low === top ? `${nice(low)}${unit}` : under(top) ? `${above ?? nice(low)}${unit} or more, and ${under(top)}${unit}` : `${above != null ? `above ${nice(above)}` : nice(low)} to ${nice(top)}${unit}`;
  if (low != null) return above != null ? `above ${nice(above)}${unit}` : `at least ${nice(low)}${unit}`;
  if (top != null) return under(top) ? `${under(top)}${unit}` : `up to ${nice(top)}${unit}`;
  return '';
}
const rankBand = (min: number | null, max: number | null) => (max == null ? (min != null && min > 1 ? `${nice(min)} or lower down the list` : 'any rank') : min != null && min === max ? nice(max) : min != null && min > 1 ? `${nice(min)} to ${nice(max)}` : `within ${nice(max)}`);

/** What each rule is about, as a heading for its limit. */
const NAME: Record<string, string> = {
  income_inr: 'Family income', income_rule: 'Family income', income_certificate: 'Income certificate', family_assets: 'Family property', need_based: 'Family finances', fee_need: 'Fee left to pay',
  class12_pct: 'Class 12 marks', prev_exam_pct: 'Marks in your last exam', class12_pcm_pct: 'Class 12 Physics, Chemistry and Maths', class10_pct: 'Class 10 marks', marks: 'Marks', exam_marks: 'Entrance exam marks', exam_score: 'Entrance exam score',
  class11_pct: 'Class 11 marks', class12_pcb_pct: 'Class 12 Physics, Chemistry and Biology', st_rule: 'Which ST students', no_other_scholarship: 'Other scholarships', freedom_fighter_ward: 'Family',
  class12_board_percentile: 'Place in your Class 12 board', class12_percentile: 'Place in your Class 12 board', cbse_icse_gpa: 'CBSE or ICSE grade', diploma_pct: 'Diploma marks', graduation_pct: 'Degree marks', graduation_cgpa: 'Degree grade',
  class_rank_top_pct: 'Place in your class', class_rank_top_n: 'Place on the merit list', rank_order_in_college: 'Merit place at the college', merit_rank_in_dept: 'Rank in the department', rank_order_in_branch_pct: 'Rank in the branch', board_topper: 'Board topper', school_topper: 'School topper', diploma_topper: 'Diploma topper', academic_record: 'School record', portfolio_score: 'Portfolio score',
  exam_score_pct: 'Entrance exam score', exam_taken: 'Entrance exam', entrance_test: 'Entrance exam', exam_phase: 'Exam phase', rank_note: 'Entrance exam rank', mitsucet_rank: 'MITSUCET rank', ecet_rank: 'ECET rank', acpc_merit_rank: 'ACPC merit rank', exam_category: 'Seat category', entrance_and_interview: 'Test or interview', olympiad: 'Olympiad', academic_competition: 'Competition result',
  category: 'Category', caste_certificate: 'Caste certificate', ews_certificate: 'EWS certificate', community: 'Community', religion: 'Community', minority: 'Community', special_group: 'Group', diversity: 'Group',
  gender: 'Open to', transgender: 'Open to', gender_identity: 'Open to', marital: 'Marriage', age: 'Age',
  domicile_state: 'Home state', domicile_rule: 'Home state', domicile_outside_state: 'Home state', city_domicile: 'Home city', local_area: 'Place', school_district: 'School district', school_state: 'School', school: 'School', school_type: 'School', govt_school: 'School', prior_institution: 'School', board: 'School board',
  course: 'Course', course_type: 'Course', course_detail: 'Course', local_course: 'Course', branch: 'Branch', branch_rule: 'Branch', stream: 'Subjects', year_of_study: 'Year of study', gap: 'Gap after Class 12', attempt: 'Attempts', prev_attempt: 'Attempts', no_arrears: 'Attempts', attendance: 'Attendance', attendance_pct: 'Attendance',
  institution_type: 'Kind of college', college_type: 'Kind of college', campus: 'Campus', admission_route: 'How you get your seat', quota: 'How you get your seat', admission_window: 'When you join', selection: 'How they choose',
  hosteller: 'Where you stay', stay: 'Where you stay', nfsa_card: 'Ration card', bpl_card: 'Ration card', disability_pct: 'Disability', disability: 'Disability', disability_type: 'Disability', disability_card: 'Disability card',
  defence_ward: 'Defence or police family', orphan: 'Family', single_parent: 'Family', single_girl_child: 'Family', parent_loss: 'Family', parent_illness: 'Family', award_family: 'Family', family_limit: 'Children per family', children_limit: 'Children per family', first_graduate: 'First graduate',
  parent_work: "Parent's work", labour_card: "Parent's work", farmer_family: "Parent's work", employee_ward: "Parent's work", teacher_ward: "Parent's work", ksrei_ward: "Parent's work",
  sibling_enrolled: 'Relative at the college', alumni_ward: 'Relative at the college', alumni_link: 'Relative at the college', alumni: 'Earlier study there', referral: 'Referral',
  sports: 'Sports', activities: 'Awards and activities', ncc: 'NCC', other_aid: 'Other scholarships', loan: 'Loan', state_limit: 'Your state', board_terms: 'Board terms', school_recommendation: 'Letter', community_recommendation: 'Letter', cgpa_continuing: 'College results', other: 'Also',
};
/** What a bare "yes" asks for. */
const YES: Record<string, string> = {
  orphan: 'lost one or both parents', single_parent: 'raised by one parent', single_girl_child: 'the only girl child', sibling_enrolled: 'a brother or sister studying there', alumni_ward: 'a parent, brother or sister who studied there',
  teacher_ward: 'a parent who teaches or works there', employee_ward: 'a parent who works for them', ksrei_ward: 'a parent who works there', govt_school: 'studied in a government school', first_graduate: 'the first in your family to go to college',
  disability: 'a disability certificate', disability_type: 'a disability certificate', transgender: 'transgender students', gender_identity: 'transgender students', sports: 'a sports record', nfsa_card: 'an NFSA card', bpl_card: 'a BPL card', defence_ward: 'a parent in the armed forces, a central force or the police', need_based: 'judged by the scheme', income_certificate: 'needed',
};

/** Without what the heading beside it already says: "Age: age 30 or younger", "Children per family: two per family". */
export function ruleOf(cond: Cond, p: Profile, ctx?: CondCtx): Rule {
  const r = wordsOf(cond, p, ctx), low = r.name.toLowerCase();
  let need = r.need.replace(/^yes[;,] or, /i, `${YES[cond[0]] ?? 'yes'}, or, `).replace(/^yes[;,] /i, '');
  if (!['Family', 'Course', 'Olympiad', 'Sports', 'Your state'].includes(r.name) && new RegExp(`^${low.replace(/[^a-z0-9]/g, '.')}s?\\b`).test(need.toLowerCase())) need = need.slice(low.length).replace(/^s?[\s:,]+|^s$/, '');
  if (r.name === 'Children per family') need = need.replace(/ (per|in a|of a|from each) family$/, '');
  return { ...r, need: need || 'as the college asks' };
}

function wordsOf(cond: Cond, p: Profile, ctx?: CondCtx): Rule {
  const [field, exam, min, max, raw] = cond;
  const text = raw && raw.trim().toLowerCase() !== 'yes' ? raw.trim() : null;
  const name = NAME[field] ?? cap(field.replace(/_(pct|inr)$/, '').replace(/_/g, ' '));
  const own = (v: number | null | undefined, unit = '%') => (v == null ? undefined : `${nice(v)}${unit}`);
  const and = (x: string) => (x && text ? `${x} (${text})` : x || text || '');
  switch (field) {
    case 'income_inr': return { name, need: max != null ? (max % 1000 === 999 ? `below ${rupees(max + 1)} a year` : `up to ${rupees(max)} a year`) : `above ${rupees(min ?? 0)} a year`, yours: incomeSaid(p) ?? undefined };
    case 'class12_pct':
    case 'prev_exam_pct': {
      const relax = ctx?.scheme?.cover?.relax?.find((r) => r.field === field && r.category.split(',').map((x) => x.trim().toUpperCase()).includes(p.category));
      const need = and(band(relax ? relax.min : min, max, '%')) || 'as the college asks';
      return { name, need: relax ? `${need} for ${p.category} students` : need, yours: p.classLevel === '11' ? undefined : own(p.class12Pct) };
    }
    case 'class12_pcm_pct': return { name, need: and(band(min, max, '%')), yours: p.classLevel === '11' ? undefined : own(p.class12PcmPct) };
    case 'class10_pct': return { name, need: and(band(min, max, '%')), yours: own(p.local?.class10Pct ?? p.class10Pct ?? (p.classLevel === '11' ? p.class12Pct : undefined)) };
    case 'class12_board_percentile':
    case 'class12_percentile': return { name, need: min != null && min < 100 ? `in the top ${Math.round((100 - min) * 10) / 10}%` : text ?? 'a high place' };
    case 'disability_pct': return { name, need: and(band(min, max, '%')) || 'a disability certificate', yours: p.disabilityPct ? `${p.disabilityPct}% or more` : undefined };
    case 'percentile': return { name: exam ? `${exam} percentile` : 'Entrance exam percentile', need: and(band(min, max)), yours: exam ? own(p.scores[exam]?.percentile, '') : undefined };
    case 'rank': return { name: exam ? `${exam} rank` : 'Entrance exam rank', need: and(rankBand(min, max)), yours: exam ? own(p.scores[exam]?.rank, '') : undefined };
    case 'exam_score_pct':
    case 'exam_score':
    case 'exam_marks': return { name: exam ? `${exam} score` : name, need: text ?? band(min, max, field === 'exam_score_pct' ? '%' : '', field === 'exam_score_pct' ? 100 : Infinity) };
    case 'class_rank_top_pct': return { name, need: text ?? `in the top ${max}%` };
    case 'class_rank_top_n': return { name, need: text ?? (max === 1 ? 'first' : rankBand(min, max)) };
    case 'cbse_icse_gpa':
    case 'graduation_cgpa': return { name, need: text ?? band(min, max, '', 10) };
    case 'diploma_pct':
    case 'graduation_pct':
    case 'attendance_pct': return { name, need: and(band(min, max, '%')) };
    case 'age': return { name, need: text ?? band(min, max, ' years', Infinity) };
    case 'category': return { name, need: categoryWords(text ?? '') };
    case 'gender': return { name, need: text === 'female' ? 'girls' : text === 'male' ? 'boys' : `${text} students` };
    case 'domicile_state': return { name, need: statesWords(text ?? ''), yours: stateName(p.homeState) || undefined };
    case 'institution_type':
    case 'college_type': return { name, need: text ? collegeKind(text) : checkCond(cond, p, ctx).why };
    case 'admission_route': return { name, need: text ? routePlain(text) : checkCond(cond, p, ctx).why };
    case 'year_of_study': return { name, need: text ?? (min != null && max != null && min !== max ? `year ${min} to ${max}` : min === 1 || max === 1 ? 'first year' : min != null ? `from year ${min}` : checkCond(cond, p, ctx).why) };
    case 'hosteller': return { name, need: /\bday scholar|^no\b|not in (a|the) hostel/i.test(text ?? '') ? 'at home (day scholar)' : !text || /^(hostel student|stays in the college hostel)$/i.test(text) ? 'in the college hostel' : text };
    case 'cgpa_continuing': {
      const need = text ? text.replace(/^to continue:\s*/i, '') : `CGPA ${band(min, max, '', 10)}`;
      return isRenewal(cond, ctx?.tier) ? { name: 'To keep it', need } : { name, need };
    }
    default: return { name, need: text ?? YES[field] ?? checkCond(cond, p, ctx).why };
  }
}

/** Whose child a scheme is for, from the words of its rule. */
const WORK: [RegExp, string][] = [
  [/freedom fighter/i, "Freedom fighter's family"], [/construction/i, "Construction worker's child"], [/fisher|fishes/i, 'Fishing family'], [/sanitation|cleaning work|sanitary/i, "Sanitation worker's child"],
  [/beedi|\bmine\b/i, "Beedi, cine or mine worker's child"], [/driver|drives/i, "Driver's child"], [/unorgani[sz]ed/i, "Unorganised worker's child"], [/weaver|artisan/i, "Weaver or artisan's child"], [/RPF|RPSF/, "Railway police staff's child"],
  [/factory|industrial|labour welfare|shop/i, "Factory or shop worker's child"], [/motor transport/i, "Transport worker's child"], [/tractor/i, "Tractor mechanic's child"], [/CM-KISAN|farmer|farming/i, "Farmer's child"], [/disabled|disability|widowed/i, 'A parent who is disabled or widowed'],
  [/not in government/i, 'Parents not in government jobs'],
];

/** What a rule says in a few words that stand on their own ("Girls", "Income up to ₹8 lakh"), or null when it takes a sentence. */
function shortly(cond: Cond, p: Profile, ctx?: CondCtx): string | null {
  const { need } = ruleOf(cond, p, ctx), bare = need.replace(/ \((?:[^()]|\([^()]*\))*\)/g, '').trim(), few = (n: number) => (bare.length <= n && !/[;]/.test(bare) ? bare : null);
  switch (cond[0]) {
    case 'gender': return cap(bare);
    case 'category': {
      // Only part of a group: "OPEN (EBC, SEBC)" is EBC and SEBC, not everyone in General.
      const x = need.replace(/\b(\w[\w-]*) \(([^)]*)\)/g, (_, g: string, part: string) => (/^[A-Z][A-Z-]+(, [A-Z][A-Za-z-]+)*$/.test(part) ? part : /^(\d|Category)/.test(part) ? `${g} ${part}` : /^[A-Z][a-z]+$/.test(part) ? `${part} (${g})` : g)).replace(/\bOPEN\b/, 'General');
      const parts = [...new Set(x.split(', '))].join(', ');
      return parts.length <= 40 ? cap(parts) : 'Some categories only';
    }
    case 'income_inr': return `Income ${bare.replace(/ a year$/, '')}`;
    case 'income_rule': return 'Family income limit';
    case 'class12_pct': return few(34) && /\d/.test(bare) ? `${cap(bare)} in Class 12` : 'Class 12 passed';
    case 'prev_exam_pct': return few(34) && /\d/.test(bare) ? `${cap(bare)} in your last exam` : null;
    case 'class12_pcm_pct': return few(34) ? `${cap(bare)} in Physics, Chemistry and Maths` : null;
    case 'class10_pct': return few(34) ? `${cap(bare)} in Class 10` : null;
    case 'class12_board_percentile':
    case 'class12_percentile': return few(20) ? `${cap(bare)} of your Class 12 board` : null;
    case 'disability_pct':
    case 'disability':
    case 'disability_type': return cond[2] && cond[2] !== 40 ? `Disability of ${cond[2]}% or more` : 'Students with a disability';
    case 'rank':
    case 'percentile': return cond[1] ? `${cond[1]} ${cond[0]} ${bare}` : null;
    case 'domicile_state': return few(34) && !/such as/.test(bare) ? `From ${bare}` : `From ${bare.replace(/,? such as.*$/, '')}`;
    case 'course': return few(30) ? cap(bare) : 'Some courses only';
    case 'defence_ward': return 'Defence or police family';
    case 'orphan': case 'parent_loss': return 'Lost a parent';
    case 'single_girl_child': return 'Only girl child';
    case 'first_graduate': return 'First graduate in the family';
    case 'nfsa_card': case 'bpl_card': return few(24) ? cap(bare.replace(/^an? /, '')) : 'Ration card';
    case 'parent_work': case 'labour_card': case 'farmer_family': return WORK.find(([re]) => re.test(need))?.[1] ?? null;
    case 'community': case 'religion': case 'minority': return few(34) ? cap(bare) : 'Some communities only';
    case 'govt_school': return 'Government school';
    case 'sports': return 'Sports record';
    default: return null;
  }
}
/** The rules most students are ruled in or out by come first. */
const FIRST = ['gender', 'category', 'community', 'religion', 'minority', 'disability_pct', 'disability', 'disability_type', 'defence_ward', 'orphan', 'parent_loss', 'single_girl_child', 'parent_work', 'labour_card', 'farmer_family', 'domicile_state', 'income_inr', 'income_rule', 'rank', 'percentile', 'class12_pct', 'class12_pcm_pct', 'class12_board_percentile', 'class12_percentile', 'prev_exam_pct', 'class10_pct', 'course'];
/** Who a scholarship is for, one main rule to a line, and the rules those lines take in. */
export function briefLines(conds: Cond[], p: Profile, ctx?: CondCtx, most = 4): { lines: string[]; from: Cond[] } {
  const at = (c: Cond) => { const i = FIRST.indexOf(c[0]); return i < 0 ? FIRST.length : i; };
  const said = [...conds].sort((a, b) => at(a) - at(b)).map((c) => ({ c, x: shortly(c, p, ctx) }));
  const lines = [...new Set(said.map(({ x }) => x).filter((x): x is string => !!x))].filter((x, _, xs) => !(x === 'Family income limit' && xs.some((y) => /^Income /.test(y)))).slice(0, most);
  if (lines.length) return { lines, from: said.filter(({ x }) => !!x && lines.includes(x)).map(({ c }) => c) };
  const r = conds.length ? ruleOf(conds[0], p, ctx) : null;
  // A sentence stands on its own; a bare figure needs its heading.
  const one = !r ? 'No conditions listed' : r.need === 'as the college asks' ? r.name : /^(\d|above|below|at least|up to|within|in the top)/i.test(r.need) ? `${r.name}: ${r.need}` : cap(r.need);
  return { lines: [one], from: conds.slice(0, 1) };
}
/** The same in one line, for a card. */
export const briefOf = (conds: Cond[], p: Profile, ctx?: CondCtx, most = 3): string => briefLines(conds, p, ctx, most).lines.join(' · ');
