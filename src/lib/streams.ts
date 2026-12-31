// Streams: what a student wants to study broadly. The stream decides which exams, colleges,
// counselling routes and specialisations the app shows.
import { defaultStatus } from './scores';
import type { Profile } from './types';

export type Stream = 'Engineering' | 'Medical' | 'Design' | 'Law' | 'Sciences' | 'Commerce';

export interface StreamInfo {
  id: Stream;
  label: string;
  sub: string;
  /** The exams every student of this stream should take. They are always added and can't be removed. */
  main: string[];
  /** Exams shown in the profile's exam question, grouped. */
  groups: [string, string[]][];
  /** Counselling routes whose cutoffs belong to this stream. Engineering takes every route not listed elsewhere. */
  routes: string[];
  /** Specialisations, keyed as stored in profile.branches, with the heading they are grouped under in the picker. */
  specialisations: { key: string; label: string; sub?: string; group?: string }[];
  /** The programme we show its own closing for, and which specialisation key asks for it. */
  headline: { key: string; label: string; short: string };
  specWhy: string;
  /** Example line for the chat. */
  example: string;
}

export const STREAMS: StreamInfo[] = [
  {
    id: 'Engineering', label: 'Engineering', sub: 'B.Tech and B.E. through JEE and state exams',
    main: ['JEE Main'],
    groups: [
      ['National exams', ['JEE Main', 'JEE Advanced', 'BITSAT']],
      ['State exams', ['MHT CET', 'KCET', 'COMEDK', 'TG EAPCET', 'AP EAPCET', 'KEAM', 'WBJEE', 'TNEA', 'GUJCET', 'Assam CEE', 'CG PET', 'JKCET', 'HPCET', 'TJEE', 'OJEE']],
      ['University exams', ['MET', 'SRMJEEE', 'AEEE', 'VITEEE']],
      ['More university exams', ['LPU NEST', 'KIITEE', 'CUCET', 'UPESEAT', 'NMIMS-CET', 'SITEEE', 'HITSEEE', 'SAEEE', 'Karunya KEE', 'GITAM GAT', 'AMU Entrance Test', 'BVP CET', 'SUAT', 'JET', 'GLAET', 'MRNAT', 'CUEE', 'Uni-GAUGE E', 'CUSAT CAT']],
    ],
    routes: [],
    specialisations: [
      { key: 'Computer Science', label: 'Computer Science (CSE)', group: 'Computers' },
      { key: 'AI', label: 'AI and Machine Learning', group: 'Computers' },
      { key: 'Data Science', label: 'Data Science', group: 'Computers' },
      { key: 'IT', label: 'Information Technology (IT)', group: 'Computers' },
      { key: 'Cyber', label: 'Cyber Security', group: 'Computers' },
      { key: 'Electronics', label: 'Electronics and Communication (ECE)', group: 'Electronics and electrical' },
      { key: 'Electrical', label: 'Electrical (EE)', group: 'Electronics and electrical' },
      { key: 'VLSI', label: 'VLSI and chip design', group: 'Electronics and electrical' },
      { key: 'Instrumentation', label: 'Instrumentation', group: 'Electronics and electrical' },
      { key: 'Mechanical', label: 'Mechanical', group: 'Core engineering' },
      { key: 'Civil', label: 'Civil', group: 'Core engineering' },
      { key: 'Chemical', label: 'Chemical', group: 'Core engineering' },
      { key: 'Aerospace', label: 'Aerospace', group: 'Core engineering' },
      { key: 'Robotics', label: 'Robotics and Mechatronics', group: 'Core engineering' },
      { key: 'Biotech', label: 'Biotechnology and Biomedical', group: 'Life sciences and materials' },
      { key: 'Materials', label: 'Metallurgy and Materials', group: 'Life sciences and materials' },
      { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'Computer Science', label: 'Computer Science', short: 'CSE' },
    specWhy: 'Computer Science closes at much better ranks than other branches. Telling us lets us show your chances for the branch you want, not just any seat.',
    example: 'JEE Main rank 20000, OBC, CSE under 15 lakh',
  },
  {
    id: 'Medical', label: 'Medical', sub: 'MBBS and BDS through NEET UG',
    main: ['NEET UG'],
    groups: [['Main exam', ['NEET UG']]],
    routes: ['MCC (NEET UG)'],
    specialisations: [
      { key: 'MBBS', label: 'MBBS', sub: 'Doctor of medicine, 5½ years with internship' },
      { key: 'BDS', label: 'BDS', sub: 'Dentistry, 5 years with internship' },
      { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'MBBS', label: 'MBBS', short: 'MBBS' },
    specWhy: 'MBBS closes at much better ranks than BDS at the same college. Telling us lets us show your chances for the course you want.',
    example: 'NEET rank 45000, OBC, MBBS',
  },
  {
    id: 'Design', label: 'Design', sub: 'B.Des at NID, NIFT and the IITs',
    main: ['UCEED', 'NID DAT', 'NIFT'],
    groups: [
      ['Main design exams', ['UCEED', 'NID DAT', 'NIFT']],
      ['Other design exams', ['SEED', 'MITID DAT', 'NMIMS DAT', 'UID DAT', 'FDDI AIST', 'MAH B.Design CET', 'Pearl Academy Entrance Exam', 'SMEAT', 'WUDAT', 'AIEED', 'KS DAT']],
    ],
    routes: ['UCEED', 'NID DAT', 'NIFT'],
    specialisations: [
      { key: 'Communication', label: 'Communication design' }, { key: 'Product', label: 'Product or industrial design' },
      { key: 'Fashion', label: 'Fashion design' }, { key: 'Interior', label: 'Interior or space design' },
      { key: 'UX', label: 'UX and interaction design' }, { key: 'Animation', label: 'Animation, film and games' },
      { key: 'Textile', label: 'Textile and accessories' }, { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'Communication', label: 'Communication Design', short: 'Comm.' },
    specWhy: 'Each design school is strong in different areas, and some courses close at much better ranks. This lets us point you to the right ones.',
    example: 'NIFT rank 800, General, fashion design',
  },
  {
    id: 'Law', label: 'Law', sub: 'Five-year law at the National Law Universities',
    main: ['CLAT'],
    groups: [
      ['National exams', ['CLAT', 'AILET']],
      ['University and state exams', ['SLAT', 'NMIMS LAT', 'LNAT (JGLS)', 'KLEE', 'MH CET Law', 'AP LAWCET', 'TS LAWCET', 'ILSAT', 'CULET', 'SAGE SEE', 'KSLU Law Admission Test', 'CUSAT CAT', 'JMI Entrance Test', 'Lucknow University UGET']],
    ],
    routes: ['CLAT', 'AILET'],
    specialisations: [
      { key: 'BA LLB', label: 'BA LLB' }, { key: 'BBA LLB', label: 'BBA LLB' }, { key: 'BCom LLB', label: 'B.Com LLB' },
      { key: 'BSc LLB', label: 'B.Sc LLB' }, { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'BA LLB', label: 'BA LLB', short: 'BA LLB' },
    specWhy: 'Most National Law Universities admit to BA LLB, and a few also have BBA LLB seats. Telling us lets us show the right closing ranks.',
    example: 'CLAT rank 1500, OBC, from Bihar',
  },
  {
    id: 'Sciences', label: 'Sciences', sub: 'B.Sc and BS-MS at IISERs, IISc and Delhi University',
    main: ['CUET UG', 'IISER IAT'],
    groups: [
      ['Main exams', ['CUET UG', 'IISER IAT']],
      ['Institute exams', ['NEST', 'CMI Entrance', 'ISI Admission Test']],
      ['University exams', ['Lucknow University UGET', 'Patna University UG Entrance', 'JMI Entrance Test', 'CUSAT CAT']],
    ],
    routes: ['IISER IAT', 'IISc BS (IAT)', 'DU CSAS (CUET UG)'],
    specialisations: [
      { key: 'Physics', label: 'Physics', group: 'Physical sciences' }, { key: 'Chemistry', label: 'Chemistry', group: 'Physical sciences' },
      { key: 'Earth', label: 'Earth and environmental science', group: 'Physical sciences' },
      { key: 'Maths', label: 'Maths', group: 'Maths and computing' }, { key: 'Statistics', label: 'Statistics', group: 'Maths and computing' },
      { key: 'Computer Science', label: 'Computer or data science', group: 'Maths and computing' },
      { key: 'Biology', label: 'Biology and life sciences', group: 'Life sciences' }, { key: 'Biochem', label: 'Biochemistry and biotech', group: 'Life sciences' },
      { key: 'Psychology', label: 'Psychology', group: 'Life sciences' },
      { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'Computer Science', label: 'Computer Science', short: 'CS' },
    specWhy: 'Popular subjects like Computer Science and Physics close much higher than others at Delhi University. This lets us show your chances for the subject you want.',
    example: 'CUET score 180, General, Physics',
  },
  {
    id: 'Commerce', label: 'Commerce', sub: 'B.Com, BBA, Economics and IPM',
    main: ['CUET UG'],
    groups: [
      ['Main exam', ['CUET UG']],
      ['Management (IPM) exams', ['IPMAT Indore', 'IPMAT Rohtak', 'JIPMAT']],
      ['University exams', ['NPAT', 'SET', 'Christ University Entrance', 'IPU CET BBA', 'MAH BBA CET', 'BUMAT', 'IIMB DBE Test', 'IIMK BMS AT', 'UGAT', 'MAKAUT CET', 'SRMHCAT', 'Banasthali Vidyapith Aptitude Test', 'GGSIPU CET', 'Lucknow University UGET', 'Patna University UG Entrance', 'JMI Entrance Test']],
    ],
    routes: ['DU CSAS B.Com (CUET UG)', 'JIPMAT'],
    specialisations: [
      { key: 'B.Com', label: 'B.Com' }, { key: 'BBA', label: 'BBA or BMS' }, { key: 'Economics', label: 'Economics' },
      { key: 'IPM', label: 'Integrated management (IPM)' }, { key: 'Finance', label: 'Finance and accounting' },
      { key: 'Analytics', label: 'Business analytics' }, { key: 'Any', label: 'Not sure yet' },
    ],
    headline: { key: 'B.Com', label: 'B.Com (Hons)', short: 'B.Com' },
    specWhy: 'B.Com (Hons) and Economics close much higher than other courses at Delhi University. This lets us show your chances for the course you want.',
    example: 'CUET score 210, General, B.Com',
  },
];

export const STREAM_IDS = STREAMS.map((s) => s.id);
export const streamInfo = (s: Stream | undefined): StreamInfo => STREAMS.find((x) => x.id === s) ?? STREAMS[0];
/** Profiles saved before streams existed were all engineering. */
export const streamOf = (p: Profile | null | undefined): Stream => p?.stream ?? 'Engineering';

const ROUTE_STREAM = new Map<string, Stream>();
for (const s of STREAMS) for (const r of s.routes) ROUTE_STREAM.set(r, s.id);
/** Which stream a counselling route belongs to. */
export const routeStream = (route: string): Stream => ROUTE_STREAM.get(route) ?? 'Engineering';
export const routeInStream = (route: string, stream: Stream) => routeStream(route) === stream;

/** What a student may want after college, by stream. Stored in profile.goals. */
export function goalOptions(stream: Stream): { value: string; label: string; sub?: string }[] {
  const common = { value: 'unsure', label: 'Not sure yet' };
  switch (stream) {
    case 'Law': return [
      { value: 'corporate', label: 'Corporate law firm', sub: 'Recruitment at college matters most' },
      { value: 'litigation', label: 'Practise in court', sub: 'Moot courts and internships with senior lawyers' },
      { value: 'judiciary', label: 'Judge (judiciary exams)', sub: 'State judicial service exams' },
      { value: 'llm', label: 'LLM or study abroad' },
      { value: 'govt', label: 'Civil services or policy' }, common,
    ];
    case 'Medical': return [
      { value: 'pg', label: 'MD or MS after MBBS', sub: 'Through NEET PG' },
      { value: 'govt', label: 'Government doctor', sub: 'State health services, armed forces' },
      { value: 'practice', label: 'My own clinic or hospital job' },
      { value: 'abroad', label: 'Practise or study abroad', sub: 'USMLE, PLAB' },
      { value: 'research', label: 'Research' }, common,
    ];
    case 'Design': return [
      { value: 'placements', label: 'Job at a design company', sub: 'Studios, tech firms, fashion houses' },
      { value: 'business', label: 'My own studio or label' },
      { value: 'ms', label: "Master's abroad" }, common,
    ];
    case 'Sciences': return [
      { value: 'research', label: 'Research or PhD' }, { value: 'ms', label: "MS or master's abroad" },
      { value: 'placements', label: 'Job in industry', sub: 'Data, finance, tech, labs' },
      { value: 'govt', label: 'Government job or civil services' }, common,
    ];
    case 'Commerce': return [
      { value: 'placements', label: 'Good placements and a job' }, { value: 'mba', label: 'MBA later' },
      { value: 'ca', label: 'CA, CFA or CS' }, { value: 'ms', label: 'Study abroad' },
      { value: 'business', label: 'Family business or my own' }, { value: 'govt', label: 'Government job or civil services' }, common,
    ];
    default: return [
      { value: 'placements', label: 'Good placements and a job', sub: 'We put colleges with strong salaries first' },
      { value: 'mba', label: 'MBA later' }, { value: 'ms', label: 'MS or study abroad' },
      { value: 'research', label: 'Research or PhD' }, { value: 'govt', label: 'Government job or civil services' },
      { value: 'business', label: 'Start my own company' }, common,
    ];
  }
}

/** Exams outside the streams, shown on the Exams screen under Other with their own field. */
export const OTHER_EXAMS: [string, string[]][] = [
  ['Nursing', ['AIIMS B.Sc Nursing']],
  ['Architecture', ['JEE Main Paper 2', 'NATA']],
  ['Hotel management', ['NCHM JEE']],
  ['Merchant navy', ['IMU CET']],
  ['Defence', ['NDA']],
  ['International test', ['SAT']],
];
const OTHER_FIELD = new Map(OTHER_EXAMS.flatMap(([field, list]) => list.map((e) => [e, field] as const)));

/** Streams the exam list itself gives an exam that the groups above don't name (college-run tests added later). */
const LISTED_STREAMS = new Map<string, Stream[]>();
const LISTED_OTHER = new Map<string, string>();
const isStream = (x: string): x is Stream => STREAMS.some((s) => s.id === x);
const inGroups = (exam: string) => STREAMS.some((s) => s.groups.some(([, list]) => list.includes(exam))) || OTHER_FIELD.has(exam);

/** Takes each exam's streams from the exam list. A stream id files it under that stream; any other word is its Other field. */
export function setListedStreams(exams: { name: string; streams?: string[] }[]) {
  LISTED_STREAMS.clear();
  LISTED_OTHER.clear();
  for (const e of exams) {
    if (!e.streams?.length || inGroups(e.name)) continue;
    const ids = [...new Set(e.streams.filter(isStream))];
    if (ids.length) LISTED_STREAMS.set(e.name, ids);
    else LISTED_OTHER.set(e.name, e.streams[0]);
  }
}

/** The field of an exam outside the streams (Nursing for AIIMS B.Sc Nursing), or null. */
export const otherField = (exam: string): string | null => OTHER_FIELD.get(exam) ?? LISTED_OTHER.get(exam) ?? null;

/** SAT and ACT: tests for any course, so where a college takes them they are a way in for every stream. */
export const openTest = (exam: string) => otherField(exam) === 'International test';

/** A test one university runs for its own courses (CUCET, SUAT), whatever stream the groups above file it under. */
export function collegeRun(exam: string): boolean {
  const at = STREAMS.flatMap((s) => s.groups.filter(([, list]) => list.includes(exam)).map(([label]) => label));
  return !otherField(exam) && (at.length ? at.every((l) => /university exams$/i.test(l)) : LISTED_STREAMS.has(exam));
}

/** Every stream an exam belongs to (CUET UG serves both Sciences and Commerce). */
export function examStreams(exam: string): Stream[] {
  const out = STREAMS.filter((s) => s.groups.some(([, list]) => list.includes(exam))).map((s) => s.id);
  if (out.length) return out;
  return LISTED_STREAMS.get(exam) ?? ['Engineering'];
}
export const examsOf = (stream: Stream) => streamInfo(stream).groups.flatMap(([, list]) => list);

/** Whether the student asked for the stream's headline programme (e.g. Computer Science, BA LLB). */
export const wantsHeadline = (p: Profile) => p.branches.includes(streamInfo(streamOf(p)).headline.key);

/** The profile after picking a stream: main exams added, other streams' exams and specialisations removed. */
export function withStream(p: Profile, stream: Stream): Profile {
  // Re-picking the stream the student already chose leaves their exams alone, so a main exam they removed stays removed.
  if (p.stream === stream) return ensureMainExams(p);
  const keep = new Set(examsOf(stream));
  const scores = Object.fromEntries(Object.entries(p.scores).filter(([e]) => keep.has(e)));
  for (const e of streamInfo(stream).main) if (!(e in scores)) scores[e] = { status: defaultStatus(e) };
  const goals = p.goals?.filter((g) => goalOptions(stream).some((o) => o.value === g));
  return { ...p, stream, scores, branches: stream === streamOf(p) ? p.branches : [], goals };
}

/** Adds the stream's main exams when the student has none of the stream's exams yet. Students can remove them later. */
export function ensureMainExams(p: Profile): Profile {
  const info = streamInfo(streamOf(p));
  if (Object.keys(p.scores).some((e) => examsOf(streamOf(p)).includes(e))) return p;
  const missing = info.main.filter((e) => !(e in p.scores) && !(p.notTaking ?? []).includes(e));
  if (!missing.length) return p;
  const scores = { ...p.scores };
  for (const e of missing) scores[e] = { status: defaultStatus(e) };
  return { ...p, scores };
}

/** Headline programme matcher for live cutoff rows, by route. */
export function headlinePattern(route: string): RegExp | null {
  switch (route) {
    case 'MCC (NEET UG)': return /\bMBBS\b/i;
    case 'NIFT': return /communication/i;
    case 'CLAT': case 'AILET': return /(^|[^B])B\.?\s?A\.?,?\s*LL\.?\s?B/i;
    case 'IISER IAT': case 'IISc BS (IAT)': return /computer|data/i;
    case 'DU CSAS B.Com (CUET UG)': return /B\.\s?Com\.?\s*\(Hons?\.?\)/i;
    case 'UCEED': case 'NID DAT': case 'JIPMAT': return null;
    default: return /computer science/i;
  }
}
