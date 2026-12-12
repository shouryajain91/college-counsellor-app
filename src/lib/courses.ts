// Course-level cutoffs: one closing rank or score per programme (Computer Science and Engineering,
// Mechanical Engineering…) at a college, for one counselling route, category and quota.
// The counselling bodies publish names in many spellings, so this file tidies them, sorts them into
// branch groups, and picks the course a headline number is about, so the app can always say which
// exact course a cutoff belongs to.
import type { Course, Unit } from './types';
import type { Stream } from './streams';

// ---- names ------------------------------------------------------------------------------------

/** Spelling slips in the source data (words split in two, all capitals). */
const FIXES: [RegExp, string][] = [
  [/Artificia L/g, 'Artificial'], [/Artifical/g, 'Artificial'], [/D Ata/g, 'Data'], [/Interne T/g, 'Internet'],
  [/Instrumentati On/g, 'Instrumentation'], [/Telecommunic Ation/g, 'Telecommunication'], [/V Lsi/g, 'VLSI'],
  [/\bVlsi\b/g, 'VLSI'], [/\bIot\b/g, 'IoT'], [/\bIOT\b/g, 'IoT'], [/\bEngg\.?(?=\s|\)|$)/g, 'Engineering'],
  [/\s+/g, ' '],
];
const titleCase = (s: string) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|In|With|For)\b/g, (m) => m.toLowerCase()).replace(/\bVlsi\b/g, 'VLSI');

/** Codes some colleges (NSUT, IGDTUW, DTU) publish instead of names. */
const CODES: Record<string, string> = {
  CSE: 'Computer Science and Engineering', CSAI: 'Computer Science (Artificial Intelligence)', CSAM: 'Computer Science (AI and Machine Learning)',
  CSD: 'Computer Science and Design', CSDA: 'Computer Science (Data Analytics)', CSDS: 'Computer Science (Data Science)',
  'CSE(S)': 'Computer Science and Engineering (evening)', CSEcon: 'Computer Science and Economics', CSSS: 'Computer Science (Social Sciences)',
  CIOT: 'Computer Science (Internet of Things)', IT: 'Information Technology', ITNS: 'Information Technology (Network Security)',
  MAC: 'Mathematics and Computing', ECE: 'Electronics and Communication Engineering', ECAM: 'Electronics and Communication (AI and Machine Learning)',
  ELC: 'Electronics and Computer Engineering', EVDT: 'Electronics (VLSI Design and Technology)', ICE: 'Instrumentation and Control Engineering',
  EE: 'Electrical Engineering', EEE: 'Electrical and Electronics Engineering', EVE: 'Electric Vehicle Engineering',
  ME: 'Mechanical Engineering', MEEV: 'Mechanical Engineering (Electric Vehicles)', CE: 'Civil Engineering', GI: 'Geoinformatics',
  BT: 'Biotechnology',
};

const DEGREES: [RegExp, string][] = [
  [/bachelor of technology and mba|b\.?\s?tech\.? and mba/i, 'B.Tech + MBA'],
  [/bachelor of science and mba/i, 'BS + MBA'],
  [/bachelor and master of technology|b\.\s?tech\.?\s*\+\s*m\.\s?tech|integrated b\.\s?tech\.? and m\.\s?tech|integrated master of technology/i, 'B.Tech + M.Tech'],
  [/integrated master of science|integrated bachelor of science.?master of science|bachelor of science and master of science/i, 'BS + MS'],
  [/bachelor of technology|b\.\s?tech/i, 'B.Tech'],
  [/bachelor of science/i, 'BS'],
  [/bachelor of design/i, 'B.Des'],
  [/bachelor of planning/i, 'B.Plan'],
  [/bachelor of architecture/i, 'B.Arch'],
];

export interface CourseName {
  /** The course itself, tidied: "Computer Science and Engineering". */
  name: string;
  /** "B.Tech", "B.Tech + M.Tech", "BS"…, when the source says. */
  degree: string | null;
  years: number | null;
  /** "Abu Dhabi campus" when the course runs away from the main campus. */
  campus: string | null;
  /** Not the plain course: another campus, a dual degree, a partner-university programme, a language medium, an evening shift. */
  variant: boolean;
}

const cache = new Map<string, CourseName>();

export function parseCourse(raw: string): CourseName {
  const hit = cache.get(raw);
  if (hit) return hit;
  let s = raw.trim();
  for (const [re, to] of FIXES) s = s.replace(re, to);
  let degree: string | null = null;
  let years: number | null = null;
  // "(4 Years, Bachelor of Technology)" at the end.
  const tail = /\s*\((\d)\s*Years?,\s*(.+)\)\s*$/i.exec(s);
  if (tail) {
    years = Number(tail[1]);
    degree = DEGREES.find(([re]) => re.test(tail[2]))?.[1] ?? tail[2].trim();
    s = s.slice(0, tail.index).trim();
  }
  let campus: string | null = null;
  const camp = /^(.+?)\s+Campus\s*-\s*/i.exec(s);
  if (camp) { campus = `${camp[1].trim()} campus`; s = s.slice(camp[0].length).trim(); }
  const code = CODES[s.replace(/\*+$/, '')];
  if (code) s = code;
  if (s === s.toUpperCase() && /[A-Z]{5}/.test(s)) s = titleCase(s);
  // "B.Tech Computer Science & Engg", "B.E. in Mechanical Engineering", "B Tech In …"
  const pre = /^(?:b\.?\s?tech\.?|b\.?\s?e\.?)(?:\s+in)?\s+(?=[A-Za-z(])/i.exec(s);
  if (pre && !/^b\.?\s?tech\.?\s*[/(]/i.test(s)) { degree ??= /e/i.test(pre[0].replace(/tech/i, '')) && !/tech/i.test(pre[0]) ? 'B.E.' : 'B.Tech'; s = s.slice(pre[0].length).trim(); }
  s = s.replace(/\s*&\s*/g, ' and ').replace(/\s+/g, ' ').trim();
  if (!degree && /dual degree|\(DD\)|integrated|M\.?\s?Tech|MBA/i.test(raw)) degree = /MBA/i.test(raw) ? 'B.Tech + MBA' : 'B.Tech + M.Tech';
  const variant = !!campus
    || /dual degree|\(DD\)|integrated|\bM\.\s?Tech|\bMBA\b|\+|bachelor and master|master of science/i.test(raw)
    || /collaboration|twining|twinning|program with .* university/i.test(raw)
    || /tamil medium|\(hindi\)|sandwich|\(evening\)|CSE\(S\)/i.test(raw);
  const out = { name: s || raw, degree, years, campus, variant };
  cache.set(raw, out);
  return out;
}

/** "Computer Science and Engineering · B.Tech" or "Abu Dhabi campus: Computer Science and Engineering". */
export function courseLabel(raw: string, withDegree = true): string {
  const c = parseCourse(raw);
  const base = c.campus ? `${c.campus}: ${c.name}` : c.name;
  return withDegree && c.degree && c.degree !== 'B.Tech' && c.degree !== 'B.E.' ? `${base} (${c.degree})` : base;
}

// ---- branch groups ----------------------------------------------------------------------------

/** Engineering branch groups, keyed as the profile stores them, in the order the app lists them. */
export const ENGINEERING_GROUPS = ['Computer Science', 'Electronics', 'Electrical', 'Mechanical', 'Civil', 'Chemical', 'Biotech', 'Materials', 'Other'] as const;
export type EngGroup = (typeof ENGINEERING_GROUPS)[number];
export const GROUP_LABEL: Record<EngGroup, string> = {
  'Computer Science': 'Computer Science, IT, AI and Data Science', Electronics: 'Electronics, VLSI and Instrumentation',
  Electrical: 'Electrical', Mechanical: 'Mechanical, Aerospace and Production', Civil: 'Civil and Environmental',
  Chemical: 'Chemical, Food and Petroleum', Biotech: 'Biotechnology and Biomedical', Materials: 'Metallurgy, Materials and Mining', Other: 'Other branches',
};

const CS_START = /^(computer|cse\b|cs\b|information (technology|science|engineering)|it\b|artificial intelligence|ai\b|machine learning|data (science|analytics|engineering)|cyber|software|math(ematics)? (and|&) (scientific )?computing|computational (and data|mathematics)|internet of things|iot\b|intelligent systems|b\.? ?tech\.?\s*[/(]+\s*(m\.? ?tech\.?\(dd\)\s*\()?\s*(cse|it)\b|b\. tech\. \((cse|mathematics)|m\.?\s?tech .*computer)/i;
const EE_START = /^(electrical|elec\.|power engineering|energy and electrical|electric vehicle|b\. tech\. \(eee\))/i;
const EC_START = /^(electronics|ece\b|vlsi|microelectronics|instrumentation|integrated circuit|applied electronics|medical electronics|b\.? ?tech\.?\s*[/(]+\s*(m\.? ?tech\.?\(dd\)\s*\()?\s*ece|b\. tech\. \(ece\)|b\.tech\. in electronics)/i;
const ME_START = /^(mechanical|mechatronics|automobile|aero|aeronautical|production|industrial (engineering|and|management|design|internet)|manufacturing|smart manufacturing|robotics|automation|naval|ocean|mining machinery|engineering and computational mechanics|computational engineering and mechanics|design engineering|b\. tech\. \(me\)|b\.tech in mechanical|space science)/i;
const CIVIL_START = /^(civil|construction|environmental (engineering|science)|geo-?informatics|b\. tech in ce\.)/i;
const CHEM_START = /^(chemical|biochemical|petroleum|polymer|food|oil|dyestuff|surface coating|pharmaceutic|industrial chemistry|fibres|textile|printing)/i;
const BIO_START = /^(bio|life science|biological|agricultur|digital agriculture)/i;
const MAT_START = /^(metallurg|materials?\b|mineral|mining|ceramic)/i;

/** Which engineering branch group a course belongs to. */
export function engineeringGroup(raw: string): EngGroup {
  const { name } = parseCourse(raw);
  for (const s of [name, raw]) {
    if (EE_START.test(s)) return 'Electrical';
    if (EC_START.test(s)) return 'Electronics';
    if (CS_START.test(s)) return 'Computer Science';
    if (ME_START.test(s)) return 'Mechanical';
    if (CIVIL_START.test(s)) return 'Civil';
    if (MAT_START.test(s)) return 'Materials';
    if (CHEM_START.test(s)) return 'Chemical';
    if (BIO_START.test(s)) return 'Biotech';
  }
  return 'Other';
}

/** The plain flagship course of a group, which a headline number should be about when a college has it. */
const CORE: Partial<Record<EngGroup, RegExp>> = {
  'Computer Science': /^(computer science (and )?engineering|computer engineering|computer science|computer science and technology)$/i,
  Electronics: /^electronics (and )?(communication|telecommunication|tele-communication) engineering$|^electronics engineering$/i,
  Electrical: /^electrical engineering$|^electrical and electronics engineering$/i,
  Mechanical: /^mechanical engineering$|^mechanical$/i,
  Civil: /^civil engineering$|^civil$/i,
  Chemical: /^chemical engineering$|^chemical$/i,
};

// Other streams: what each specialisation key means in course names.
const STREAM_KEYS: Record<string, RegExp> = {
  Communication: /communication/i, Product: /product|industrial design/i, Fashion: /fashion|textile|accessor|knitwear|leather/i,
  Interior: /interior|space|exhibition|furniture/i, UX: /interaction|\bux\b|\bui\b|digital|new media|information design/i,
  'BA LLB': /(^|[^B])B\.?\s?A\.?,?\s*LL\.?\s?B/i, 'BBA LLB': /BBA\.?,?\s*LL\.?\s?B/i,
  Physics: /physic/i, Chemistry: /chemi/i, Maths: /math|statistic/i, Biology: /bio|life science/i, 'Computer Science': /computer|data/i,
  Animation: /animation|film|video|game/i, Textile: /textile|accessor|knitwear|leather/i,
  'BCom LLB': /B\.?\s?Com\.?,?\s*(\(?\s*Hons?\.?\)?\s*,?\s*)?LL\.?\s?B/i, 'BSc LLB': /B\.?\s?Sc\.?,?\s*(\(?\s*Hons?\.?\)?\s*,?\s*)?LL\.?\s?B/i,
  Earth: /earth|environment|geolog/i, Statistics: /statistic/i, Biochem: /biochem|biotech|microbio/i, Psychology: /psycholog/i,
  Finance: /financ|account|banking|insurance/i, Analytics: /analytic/i,
  'B.Com': /B\.?\s?Com/i, BBA: /\bBBA\b|\bBMS\b|management studies/i, Economics: /econom/i, IPM: /\bIPM\b|integrated.*management/i,
};

/** Whether a course is one of the branches a student picked (a profile specialisation key). */
/** Engineering branches picked on their own, inside a wider group: the group and how to spot the course. */
const ENG_SUB: Record<string, [EngGroup, RegExp]> = {
  AI: ['Computer Science', /artificial|machine learning|\bai\b|\bml\b|intelligent/i],
  'Data Science': ['Computer Science', /data (science|analytics|engineering)/i],
  IT: ['Computer Science', /^information (technology|science)|^it\b/i],
  Cyber: ['Computer Science', /cyber|security/i],
  VLSI: ['Electronics', /vlsi|microelectronics|chip|semiconductor|integrated circuit/i],
  Instrumentation: ['Electronics', /instrumentation/i],
  Aerospace: ['Mechanical', /aero|aviation|space/i],
  Robotics: ['Mechanical', /robot|mechatronic|automation/i],
};
/** The engineering group a profile branch key belongs to (AI belongs to Computer Science). */
export const branchGroup = (key: string): string => ENG_SUB[key]?.[0] ?? key;
export function inBranch(raw: string, stream: Stream, key: string): boolean {
  if (key === 'Any') return true;
  if (stream === 'Engineering') {
    const sub = ENG_SUB[key];
    if (sub) return sub[1].test(parseCourse(raw).name);
    return engineeringGroup(raw) === key;
  }
  return STREAM_KEYS[key]?.test(raw) ?? false;
}

// ---- picking the course a number is about -----------------------------------------------------

/** Lower is harder for ranks; for percentiles, marks and scores higher is harder. */
export const harder = (unit: Unit) => (a: Course, b: Course) => (unit === 'rank' ? a.v - b.v : b.v - a.v);

/**
 * The course a headline number for one branch should be about: the plain flagship course at the main
 * campus if there is one (IIT Delhi's Computer Science and Engineering, not its Abu Dhabi campus or its
 * dual degree), else the hardest-to-get regular course in the branch, else any course in it.
 */
export function branchHeadline(courses: Course[], unit: Unit, stream: Stream, key: string): Course | null {
  const inIt = courses.filter((c) => inBranch(c.n, stream, key));
  if (!inIt.length) return null;
  const byHard = [...inIt].sort(harder(unit));
  const regular = byHard.filter((c) => !parseCourse(c.n).variant);
  const core = stream === 'Engineering' ? CORE[key as EngGroup] : null;
  return (core && regular.find((c) => core.test(parseCourse(c.n).name))) || regular[0] || byHard[0];
}

/** The easiest course to get into (the last one to fill). */
export function easiestCourse(courses: Course[], unit: Unit): Course | null {
  if (!courses.length) return null;
  return [...courses].sort(harder(unit))[courses.length - 1];
}

/** Courses grouped by branch group (engineering) or one group (other streams), each group hardest first. */
export function groupCourses(courses: Course[], unit: Unit, stream: Stream, first: string[] = []): [string, Course[]][] {
  const groups = new Map<string, Course[]>();
  for (const c of courses) {
    const g = stream === 'Engineering' ? engineeringGroup(c.n) : 'Courses';
    groups.set(g, [...(groups.get(g) ?? []), c]);
  }
  first = [...new Set(first.map(branchGroup))];
  const order = stream === 'Engineering' ? [...first.filter((k) => groups.has(k)), ...ENGINEERING_GROUPS.filter((g) => !first.includes(g))] : ['Courses'];
  return order.filter((g) => groups.has(g)).map((g) => [g, groups.get(g)!.sort(harder(unit))]);
}
