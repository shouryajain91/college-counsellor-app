// "How to get in": every admission route a college has for the student's stream, with that route's steps, documents and
// rules (Shourya, 18 Dec: always show every exam route a college has). Read live from the read-only database function
// college_admission_routes; the steps come from each route's official notice or, where none was found, education sites.
import type { Stream } from './streams';

/** p: the courses at this college that the exam leads to (first 80), np their count, allp when it is every course. */
export interface RouteExam { e: string; db: string | null; use: string | null; p?: string[]; np?: number; allp?: boolean }
export interface RouteStep { t: string; w: string | null; at: string | null; d: string | null; fee: string | null }
export interface AdmissionRoute {
  id: string; name: string; kind: string; conf: string;
  /** The college's own admission page names this route; note is what it says. */
  own: boolean; note: string | null;
  /** The general private-university route with nothing from the college's own pages. */
  generic: boolean;
  who: string | null; covers: string | null;
  all: boolean; progs: string[]; nprogs: number;
  streams: string[] | null;
  exams: RouteExam[]; steps: RouteStep[]; docs: string[];
  elig: { class12: string | null; marks: string | null; domicile: string | null };
  tips: string[]; checked: string | null;
  src: { title: string; kind: string }[];
}

const STREAM_KEY: Record<Stream, string[]> = {
  Engineering: ['engineering', 'architecture'],
  Medical: ['medical'],
  Design: ['design'],
  Law: ['law'],
  Sciences: ['science', 'arts'],
  Commerce: ['commerce', 'arts'],
};

/** The routes for this stream, unless that leaves none (then all of them). */
export function routesFor(list: AdmissionRoute[], stream: Stream): AdmissionRoute[] {
  const keys = STREAM_KEY[stream];
  const fit = list.filter((r) => !r.streams?.length || r.streams.some((s) => keys.includes(s)));
  return fit.length ? fit : list;
}

/** The general routes for private universities and design schools describe how such places usually admit, with other
 *  universities as examples, so their dates, fees and example documents are not this college's and stay out. */
export const isGeneralRoute = (r: AdmissionRoute) => /^private-/.test(r.id);

export function stepsShown(r: AdmissionRoute): RouteStep[] {
  if (!isGeneralRoute(r)) return r.steps;
  return r.steps.map((s) => ({ t: s.t, w: null, at: null, d: null, fee: null }));
}

export function docsShown(r: AdmissionRoute): string[] {
  const named = /\b(NMIMS|Symbiosis|SET|NPAT)\b/;
  return r.docs.map((d) => (isGeneralRoute(r) ? d.replace(/\s*\([^)]*\)\s*$/, '') : d)).filter((d) => !named.test(d));
}

/** Plain-words heading for each kind of route. */
export function kindWords(r: AdmissionRoute): string {
  switch (r.kind) {
    case 'national_exam': return 'National exam';
    case 'central_counselling': return 'Central counselling';
    case 'state_counselling': return 'State counselling';
    case 'state_portal': return 'State admission portal';
    case 'university_portal': return 'University admission portal';
    case 'direct_merit': return 'Apply to the college';
    default: return r.own ? "The college's own admission" : 'Own admission';
  }
}

/** Which courses the route is for, in a few words. */
export function coursesWords(r: AdmissionRoute): string {
  if (r.all || r.nprogs === 0) return 'All its courses';
  if (r.nprogs === 1) return r.progs[0];
  return `${r.nprogs} courses`;
}

/** Exams that matter for the seat, then the ones used only for eligibility. "Class 12" alone is never an exam chip. */
export interface ExamUse { exam: string; db: string | null; use: string | null; courses: string[]; ncourses: number; allCourses: boolean }

export function routeExams(r: AdmissionRoute): ExamUse[] {
  const seen = new Set<string>();
  const out: ExamUse[] = [];
  const arch = r.progs.some((p) => /arch/i.test(p));
  for (const x of r.exams) {
    // A route's exam list covers every course it fills, so B.Arch exams stay out where the college runs no B.Arch here,
    // and an exam the route itself says is not used for these seats (Uni-GAUGE under COMEDK) stays out too.
    if (!arch && r.nprogs > 0 && /B\.?\s?Arch/i.test(`${x.e} ${x.use ?? ''}`) && !/B\.?\s?Tech|B\.E\./i.test(`${x.e} ${x.use ?? ''}`)) continue;
    if (/\bnot used in\b/i.test(x.use ?? '')) continue;
    const k = (x.db ?? x.e).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    // Data cached before courses came with each exam has no list: that exam then counts for every course.
    const known = Array.isArray(x.p);
    out.push({ exam: x.e, db: x.db, use: x.use, courses: known ? x.p! : [], ncourses: known ? (x.np ?? x.p!.length) : 0, allCourses: !known || !!x.allp || r.all });
  }
  return out;
}

/** Where the steps come from, said plainly. */
export function sourceLine(r: AdmissionRoute): string {
  const off = r.src.filter((s) => s.kind === 'official').length;
  const from = r.conf === 'official' || (off > 0 && off === r.src.length)
    ? 'official notices'
    : off > 0 ? 'official notices and education sites' : 'education sites, not an official notice';
  const when = r.checked ? `, checked ${monthWords(r.checked)}` : '';
  const year = isGeneralRoute(r) ? ". These are the usual steps for such colleges: check the dates and fees on the college's own site" : '. Dates are from the last cycle unless a year says otherwise';
  return `From ${from}${when}${year}.`;
}

function monthWords(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function parseRoutes(raw: unknown): AdmissionRoute[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is AdmissionRoute => !!r && typeof r === 'object' && typeof (r as AdmissionRoute).id === 'string' && typeof (r as AdmissionRoute).name === 'string')
    .map((r) => ({
      ...r,
      progs: Array.isArray(r.progs) ? r.progs : [],
      exams: Array.isArray(r.exams) ? r.exams.filter((x) => x && typeof x.e === 'string') : [],
      steps: Array.isArray(r.steps) ? r.steps.filter((s) => s && typeof s.t === 'string') : [],
      docs: Array.isArray(r.docs) ? r.docs.filter((d) => typeof d === 'string') : [],
      tips: Array.isArray(r.tips) ? r.tips.filter((d) => typeof d === 'string') : [],
      src: Array.isArray(r.src) ? r.src.filter((s) => s && typeof s.title === 'string') : [],
      elig: r.elig ?? { class12: null, marks: null, domicile: null },
    }));
}

/** "not stated" and "not confirmed in sources read" say nothing to a student, so those values stay out. */
export const said = (v: string | null | undefined): v is string => !!v && !/^not (stated|confirmed)|not confirmed in sources read/i.test(v.trim());

/** One way a student can get a seat here: an entrance exam, class 12 marks, or the NRI quota, with every route that
 *  uses it. Shourya, 18 Dec: eligibility first, then the exams as pills; a picked exam shows its cutoff, a timeline,
 *  then fees and the rest. */
export interface WayIn {
  key: string; label: string; db: string | null; kind: 'exam' | 'marks' | 'nri'; uses: { route: AdmissionRoute; use: string | null }[];
  /** The courses here this way leads to (Shourya, 18 Dec: exams are tied to courses, so DTU's B.Tech is not on UCEED). */
  courses: string[]; ncourses: number; allCourses: boolean;
  /** An exam that has to come first: JEE Main before JEE Advanced (only its top 2.5 lakh may sit it). */
  first?: string;
}

/** Shourya, 26 Dec 2026: at IITs JEE Main only lets a student sit JEE Advanced, so it is a step, not a second way in. */
export const STEP_ONLY = /qualifier only|only qualifying|qualifying only|just to qualify|must qualify .{0,30} to sit|not used for (ranking|allotment)/i;

const MARKS = /\b(class\s*12|12th|intermediate|2nd PUC|PUC|board|qualifying exam)\b.*\b(marks?|merit|percentage)\b|^\s*(class\s*12|intermediate|board)\b/i;

export function waysIn(routes: AdmissionRoute[]): WayIn[] {
  const byKey = new Map<string, WayIn>();
  for (const r of routes) {
    for (const x of routeExams(r)) {
      const nri = /\bNRI\b/i.test(x.exam) && !x.db;
      const marks = !x.db && !nri && MARKS.test(x.exam);
      // Class 12 marks that only set who may apply, or make up part of an exam's rank, are eligibility, not a way in;
      // so is a qualifying-only test beside the route's main exam (the Kannada test under KCET).
      if (marks && /eligib|of (the )?rank|weightage/i.test(x.use ?? '')) continue;
      if (STEP_ONLY.test(x.use ?? '') && r.exams.some((y) => y.db && y.db !== x.db)) continue;
      const kind: WayIn['kind'] = nri ? 'nri' : marks ? 'marks' : 'exam';
      const label = kind === 'nri' ? 'NRI quota' : kind === 'marks' ? 'Class 12 marks' : (x.db ?? x.exam);
      const key = kind === 'exam' ? label.toLowerCase() : kind;
      const w: WayIn = byKey.get(key) ?? { key, label, db: kind === 'exam' ? x.db : null, kind, uses: [], courses: [], ncourses: 0, allCourses: false };
      if (!w.uses.some((u) => u.route.id === r.id)) w.uses.push({ route: r, use: x.use });
      w.allCourses ||= x.allCourses;
      for (const c of x.courses) if (!w.courses.includes(c)) w.courses.push(c);
      w.ncourses = Math.max(w.ncourses, x.ncourses, w.courses.length);
      byKey.set(key, w);
    }
  }
  // JEE Advanced always comes after JEE Main, wherever it is a way in
  for (const w of byKey.values()) if (w.db === 'JEE Advanced') w.first = 'JEE Main';
  const order = { exam: 0, marks: 1, nri: 2 } as const;
  return [...byKey.values()].sort((a, b) => order[a.kind] - order[b.kind]);
}

/** Class 12 subjects and marks that hold for most routes: taken from the first route that states them (a general
 *  private-university route only when no other states them). */
export function commonElig(routes: AdmissionRoute[]): { class12: string | null; marks: string | null } {
  const ordered = [...routes.filter((r) => r.own && !isGeneralRoute(r)), ...routes.filter((r) => !r.own && !isGeneralRoute(r)), ...routes.filter(isGeneralRoute)];
  const clean = (v: string | null) => (said(v) && !/NMIMS|Symbiosis/.test(v) ? v : null);
  const class12 = ordered.map((r) => clean(r.elig.class12)).find(Boolean) ?? null;
  const marks = ordered.map((r) => clean(r.elig.marks)).find(Boolean) ?? null;
  return { class12, marks };
}

/** Every step fee on a route, for the fees part ("Counselling registration: Rs 1,200 OC/BC"). */
export function routeFees(r: AdmissionRoute): { t: string; fee: string }[] {
  return stepsShown(r).filter((s) => said(s.fee) && !/^tuition( fee)?$/i.test(s.fee!.trim())).map((s) => ({ t: s.t, fee: s.fee! }));
}

/** Steps that only repeat the exam's own dates (apply, write it, get the rank), left out of the timeline when the exam
 *  list already gives those dates; their fees still show under fees. */
export function stepsAfterExam(r: AdmissionRoute, exam: string | null): RouteStep[] {
  const steps = stepsShown(r);
  if (!exam) return steps;
  const name = exam.toLowerCase().replace(/^(tg|ap)\s+/, '');
  const examStep = /\b(apply for|register for|take the test|write (the|it|your)|get (your )?rank|rank card|hall ticket|admit card|results?)\b/i;
  return steps.filter((s) => {
    const t = s.t.toLowerCase();
    if (/counsel|choice|option|seat|college/.test(t)) return true;
    return !(examStep.test(t) || (t.includes(name) && /\b(apply|register|write|take|score)\b/.test(t)));
  });
}

/** A route's name in a sentence: the general private-university route reads as the college's own admission. */
export const routeWords = (r: AdmissionRoute) => (isGeneralRoute(r) ? "the college's own admission" : r.name);

/** Every course here that some way leads to, in the order the routes give them. */
export function coursesHere(ways: WayIn[]): string[] {
  const out: string[] = [];
  for (const w of ways) for (const c of w.courses) if (!out.includes(c)) out.push(c);
  return out;
}

/** Does this way lead to that course? */
export const leadsTo = (w: WayIn, course: string) => w.allCourses || w.courses.includes(course);

/** True when the ways here lead to different courses, so the student needs to pick a course to see its exams. */
export function coursesDiffer(ways: WayIn[]): boolean {
  const all = coursesHere(ways);
  if (all.length < 2) return false;
  return ways.some((w) => !w.allCourses && w.courses.length < all.length && w.ncourses < all.length);
}

/** The degree a course belongs to, to group the course list ("B.Tech / B.E.", "B.Des"). */
export function degreeOf(course: string): string {
  const c = course;
  if (/\bB\.?\s?Arch|Architecture/i.test(c)) return 'B.Arch';
  if (/\bB\.?\s?Plan|Planning/i.test(c)) return 'B.Plan';
  if (/MBBS/i.test(c)) return 'MBBS';
  if (/\bBDS\b|Dental/i.test(c)) return 'BDS';
  if (/L\.?\s?L\.?\s?B/i.test(c)) return 'Law';
  if (/\bB\.?\s?Pharm/i.test(c)) return 'B.Pharm';
  if (/Nursing/i.test(c)) return 'Nursing';
  if (/\bB\.?\s?Tech\b|\bB\.?\s?E\b|Engineering|Engg/i.test(c) && !/\bB\.?\s?Sc\b|\bBCA\b|\bBBA\b/i.test(c)) return 'B.Tech / B.E.';
  if (/\bB\.?\s?Des|Design/i.test(c)) return 'B.Des';
  if (/\bBBA\b|\bBMS\b|\bIPM\b|Management/i.test(c)) return 'BBA and management';
  if (/\bB\.?\s?Com\b|Commerce/i.test(c)) return 'B.Com';
  if (/\bBCA\b/i.test(c)) return 'BCA';
  if (/\bB\.?\s?Sc\b|\bBS\b|BS-MS|M\.?\s?Sc|Science/i.test(c)) return 'B.Sc and BS';
  if (/\bB\.?\s?A\b|Arts|Economics|Liberal|Humanities/i.test(c)) return 'BA';
  return 'Other courses';
}

/** The courses in their degree groups, groups in first-seen order. */
export function groupCourses(courses: string[]): { degree: string; courses: string[] }[] {
  const out: { degree: string; courses: string[] }[] = [];
  for (const c of courses) {
    const d = degreeOf(c);
    const g = out.find((x) => x.degree === d) ?? (out.push({ degree: d, courses: [] }), out[out.length - 1]);
    g.courses.push(c);
  }
  return out;
}

/** Which courses a way leads to, in a few words: "All 18 courses here", or the names with a count of the rest. */
export function leadsToWords(w: WayIn, total: number): string | null {
  if (w.allCourses || !w.ncourses) return null;
  if (total > 1 && w.ncourses >= total) return `All ${total} courses here`;
  const names = w.courses.slice(0, 3);
  const more = w.ncourses - names.length;
  return `${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}
