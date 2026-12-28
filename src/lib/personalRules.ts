// Scholarship rules about the student and their family that are written as words (community, sports level, board, family),
// read against the scholarship check's more personal answers (types.ts MoreAnswers). Each reader says true, false, or null when
// the answer is missing or the rule says more than a yes or no can settle (a medal, a certificate, a town). A "no" is only
// given when the student's own answer rules the scheme out.
import { stateName } from './data';
import type { Profile } from './types';

/** The family's yearly income as the lowest and highest it can be: an answer picked from the list is a range, so a limit
 *  that falls inside it can't be called either way. */
export function incomeRange(p: Profile): [number, number] | null {
  if (p.incomeInr == null) return null;
  if (!p.local?.incomeExact) {
    const r = ({ 100000: [0, 99999], 250000: [100000, 250000], 450000: [250001, 450000], 800000: [450001, 800000], 1500000: [800001, Infinity] } as Record<number, [number, number]>)[p.incomeInr];
    if (r) return r;
  }
  return [p.incomeInr, p.incomeInr];
}
export function incomeFits(p: Profile, min: number | null, max: number | null): boolean | null {
  const r = incomeRange(p);
  if (!r) return null;
  const lo = min ?? 0, hi = max ?? Infinity;
  if (r[1] < lo || r[0] > hi) return false;
  return r[0] >= lo && r[1] <= hi ? true : null;
}

const MINORITY: [NonNullable<NonNullable<Profile['local']>['community']>, RegExp][] = [
  ['muslim', /muslim/i], ['christian', /christian/i], ['sikh', /sikh/i], ['buddhist', /buddhist/i], ['jain', /\bjain/i], ['parsi', /parsi/i],
];
export const isMinorityWord = (t: string) => /^(religious )?minority\b/i.test(t.trim()) || MINORITY.some(([, re]) => re.test(t));
/** A rule that names a minority community. */
export function communityFits(text: string, p: Profile): boolean | null {
  const mine = p.local?.community;
  if (!mine) return null;
  const named = MINORITY.filter(([, re]) => re.test(text)).map(([k]) => k);
  if (named.length ? !named.includes(mine) : mine === 'none') return false;
  // "Sikh, with address proof of Varanasi", "Amritdhari Sikh": more than the community itself.
  return /amritdhari|address|varanasi|convert|dalit/i.test(text) ? null : true;
}

/** The parts of a state's backward-class list its schemes name, for the states where they differ. */
export const BC_LISTS: Record<string, { v: string; label: string; re: RegExp }[]> = {
  Karnataka: [
    { v: 'Category-1', label: 'Category 1', re: /category-?\s?1/i }, { v: '2A', label: '2A', re: /\b2A\b/i },
    { v: '3A', label: '3A', re: /\b3A\b/i }, { v: '3B', label: '3B', re: /\b3B\b/i },
  ],
  Maharashtra: [
    { v: 'VJNT', label: 'VJNT', re: /VJNT/i }, { v: 'Dhangar', label: 'Dhangar (NT-C)', re: /dhangar|VJNT/i },
    { v: 'SBC', label: 'SBC', re: /\bSBC\b/i }, { v: 'SEBC', label: 'SEBC', re: /\bSEBC\b/i },
  ],
};
export const isBcListWord = (t: string, state: string) => (BC_LISTS[stateName(state)] ?? []).some((x) => x.re.test(t));
export function bcListFits(text: string, p: Profile): boolean | null {
  if (!p.local?.bcList) return null;
  const mine = (BC_LISTS[stateName(p.homeState)] ?? []).find((x) => x.v === p.local!.bcList);
  return !!mine && mine.re.test(text);
}

/** The lowest level a sports rule names, so a student who played below it is ruled out. */
export function sportsLevel(text: string): number | null {
  if (/district|zonal|divisional|school event|kvs|navodaya/i.test(text)) return 1;
  if (/\bstate\b/i.test(text)) return 2;
  if (/national(?!ity)|inter-?university|sgfi|khelo|federation/i.test(text.replace(/international/gi, ''))) return 3;
  if (/international|olympi|asian games|commonwealth|world cup|india\b/i.test(text)) return 4;
  return null;
}
export function sportsFits(text: string, p: Profile): boolean | null {
  const mine = p.local?.sports;
  if (mine == null) return null;
  // "Sports or cultural" can also be met on the cultural side.
  if (/cultural|co-curricular|activities/i.test(text) && (!p.local?.fits || p.local.fits.includes('talent'))) return null;
  if (mine === 0) return false;
  const need = sportsLevel(text);
  return need != null && mine < need ? false : null; // the level fits, but medals, trials and certificates are for the college to judge
}

export function familyFits(field: 'orphan' | 'single_parent' | 'single_girl_child', text: string, p: Profile): boolean | null {
  if (field === 'single_girl_child' && p.gender === 'male') return false;
  const f = p.local?.fits;
  if (!f) return null;
  const simple = !text || text === 'yes';
  if (field === 'single_girl_child') return f.includes('onlygirl') ? (simple || !/affidavit|gap/i.test(text) ? true : null) : false;
  if (field === 'orphan') {
    if (f.includes('orphan')) return simple || /^(orphan|both parents|lost both)/i.test(text) ? true : null;
    return /single|semi/i.test(text) && f.includes('single') ? true : false;
  }
  if (!f.includes('single') && !f.includes('orphan')) return false;
  return simple || /^child of a single parent$/i.test(text) ? true : null; // "single mother", "a parent lost": which one is for the student to show
}

const STATE_WORDS: [string, RegExp][] = [
  ['Andhra Pradesh', /andhra|\bAP\b/i], ['Telangana', /telangana/i], ['Himachal Pradesh', /himachal|hpbose/i], ['Gujarat', /gujarat/i], ['Madhya Pradesh', /\bMP\b|madhya/i],
  ['Rajasthan', /rajasthan|rbse/i], ['Haryana', /haryana/i], ['Jammu and Kashmir', /jkbose|j&k/i], ['Ladakh', /ladakh/i], ['Odisha', /odisha/i], ['Tamil Nadu', /tamil nadu/i], ['Karnataka', /karnataka|\bPUC\b/i],
];
/** A rule about the Class 12 board. Only plain board names are settled; a school's town, a merit list or a grade is not. */
export function boardFits(text: string, p: Profile): boolean | null {
  const mine = p.local?.board;
  if (!mine) return null;
  if (/school (in|from)|passed from|merit list|top \d|marks|\bnot\b/i.test(text)) return null;
  const other = /other boards|another board/i.test(text);
  const cbse = /cbse/i.test(text), icse = /icse|\bISC\b|cisce/i.test(text), ib = /\bIB\b|cambridge|igcse/i.test(text);
  const states = STATE_WORDS.filter(([, re]) => re.test(text)).map(([s]) => s);
  const anyState = /state board/i.test(text) && (!states.length || /other than/i.test(text));
  if (!cbse && !icse && !ib && !states.length && !anyState) return null;
  if (mine === 'cbse') return cbse ? true : other ? null : false;
  if (mine === 'icse') return icse ? true : other ? null : false;
  if (mine === 'ib') return ib ? (/point|grade/i.test(text) ? null : true) : other ? null : false;
  const home = stateName(p.homeState);
  if (/other than/i.test(text)) return mine === 'home' ? !states.includes(home) : null;
  if (anyState) return true;
  if (states.length) return mine === 'home' ? (states.includes(home) ? true : other ? null : false) : null;
  return other ? null : false;
}

/** Rules that leave out, or are only for, students of some states: "not for students from Bihar or Jharkhand", "any state other than Telangana". */
export function outsideStates(text: string, p: Profile): boolean | null {
  const t = text.toLowerCase().replace(/puducherry/g, 'pondicherry');
  if (!/\b(not|other than|outside)\b/.test(t)) return null;
  return !t.includes(stateName(p.homeState).toLowerCase());
}

/** Things to know or do, not rules a student can fail: said beside the scheme, never a reason to hold it back. */
export const NOTE_FIELDS = new Set(['other_aid', 'admission_window', 'exam_phase', 'loan', 'board_terms', 'attendance', 'disability_card', 'caste_certificate', 'fee_need']);

/** The same for rules whose words, not their field, say they are only something to know: how long it is paid, what keeps
 *  it going, when to claim it. */
export function isNote(field: string, text: string): boolean {
  switch (field) {
    case 'branch': return /come first/i.test(text);
    case 'marks': return /every year|each year|to continue|renewal|join the next class|university exam|latest semester|last year's exam/i.test(text);
    case 'attempt': return /^paid once|^after a second|one sitting|improvement exam|not for betterment/i.test(text);
    case 'quota': return /^not for orphan/i.test(text);
    case 'community': return /^you need an? /i.test(text);
    case 'admission_route': return /^claim within/i.test(text);
    // "Class 12 passed in 2025-26" describes this year's round; the next one moves on by a year.
    case 'year_of_study': return /^not twice|^paid after/i.test(text) || (/202\d/.test(text) && /passed|first year/i.test(text));
    default: return false;
  }
}

/** Limits nearly every student leaving school is inside, said as an "if", or null when a rule isn't one of those. */
export function usuallyMet(field: string, text: string | null): string | null {
  const t = text ?? '';
  switch (field) {
    case 'gap': return `if there are ${t}`;
    case 'children_limit': return 'if your family is inside its limit on how many children claim it';
    case 'family_limit': case 'family': case 'family_assets': return `if your family is inside its limit${t ? ` (${t})` : ''}`;
    case 'age': return `if you are inside the age limit${t ? ` (${t})` : ''}`;
    case 'marital': return `if you are ${t || 'not married'}`;
    case 'year_of_study': return /no gap/i.test(t) ? 'if you join college straight after Class 12, with no gap year' : null;
    case 'attempt': case 'prev_attempt': case 'marks': case 'other': case 'branch_rule': case 'local_course': return t ? `if this is true for you: ${t}` : null;
    case 'parent_work': return /^(parents? not|no government|not an? |one of the first)/i.test(t) ? `if this is true for your family: ${t}` : null;
    case 'local_area': return /^college is/i.test(t) ? `if your ${t}` : /^studying in/i.test(t) ? `if you study${t.slice(8)}` : /^the university is/i.test(t) ? `if ${t}` : null;
    default: return null;
  }
}

/** A rule about where the student is from, settled only where it names a state (the profile holds the home state) or a
 *  place whose state is known. Never settles where someone's college or school is. */
export function areaFits(text: string, p: Profile, schemeState?: string | null): boolean | null {
  if (/^(college is|studying|the university)/i.test(text)) return null;
  const home = stateName(p.homeState);
  const m = /^(?:permanent resident of|domicile of|student of|belongs to|native of)\s+(.+?)(?:\s*\(PRTC\))?$/i.exec(text) ?? /^(.+?) domicile$/i.exec(text);
  if (m) {
    if (/^the islands$/i.test(m[1])) return schemeState ? stateName(schemeState) === home : null;
    if (/^[A-Z][A-Za-z&]*( (and )?[A-Z][A-Za-z&]*)*$/.test(m[1])) return stateName(m[1]) === home;
  }
  const named: [RegExp, string[]][] = [[/\bLudhiana\b/, ['Punjab']], [/\bMathura\b/, ['Uttar Pradesh']], [/^from any district of Rajasthan/, ['Rajasthan', 'Madhya Pradesh']]];
  const at = named.find(([re]) => re.test(text));
  return at && !at[1].includes(home) ? false : null;
}

/** State lists written out in words ("Kerala's OEC list", "Extremely Backward Class of Bihar", "a Kerala forward community"). */
export function stateListFits(text: string, p: Profile): boolean | null {
  const general = p.category === 'OPEN' || p.category === 'EWS';
  if (/forward/i.test(text)) return general;
  if (/scheduled tribe/i.test(text)) return p.category === 'ST';
  return general && /\bOEC\b|\bEBC\b|\bMBC\b|extremely backward|most backward|\bOBC list|dhangar|tea tribes/i.test(text) ? false : null;
}
/** A parent's work that the defence question covers rather than the family one. */
export const isForceWork = (t: string) => /\bRPF\b|havildar/i.test(t);

/** Rules about relatives at the college, or a parent who teaches: a plain no when the student said neither fits. */
export function relativeFits(text: string, p: Profile): boolean | null {
  const f = p.local?.fits;
  // "parent works at a Hero Group company": not something the question asks.
  if (!f || /\bLtd\b|\bgroup\b|company|organisation/i.test(text)) return null;
  const teaching = /\bteach/i.test(text);
  return f.includes(teaching ? 'teacher' : 'relative') ? null : false;
}
/** Rules about NCC, arts, science and other awards outside sport. */
export function talentFits(text: string, p: Profile): boolean | null {
  if (/brother|sister|sibling|alumn/i.test(text)) return relativeFits(text, p);
  const f = p.local?.fits;
  if (!f || /sport|athlet|within the school|good at studies|service|leadership/i.test(text)) return null;
  return f.includes('talent') ? null : false;
}

/** Rules about a parent's work: registered labourers, beedi, mine and cinema workers, sanitation workers, small farmers. */
export function workerFits(text: string, p: Profile): boolean | null {
  const f = p.local?.fits;
  if (isForceWork(text)) return p.defenceWard === false ? false : null;
  if (!f || /^(parents? )?not?\b/i.test(text)) return null;
  if (/freedom fighter/i.test(text)) return f.includes('freedom') ? null : false;
  if (!/worker|labour|farmer|sanitation|driver|drives|mechanic|weaver|artisan|fisherm|establishment|factory/i.test(text)) return null;
  return f.includes('worker') ? null : false;
}
