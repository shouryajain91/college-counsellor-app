export type Category = 'OPEN' | 'OBC' | 'SC' | 'ST' | 'EWS';
export type Gender = 'male' | 'female' | 'other';
export type Unit = 'rank' | 'pct' | 'mark' | 'score390' | 'score250' | 'score400';
export type Chance = 'Safe' | 'Good' | 'Reach' | 'Unlikely';

export interface College {
  id: number; name: string; city: string; state: string; tier: string;
  nirf: number | null; nirfBand: string | null; salaryLpa: number | null; placementPct: number | null;
  fee4yLakh: number | null; ownership: string | null; kind: string;
  /** Who runs it, from the government's college list (db table college_own): C central government, G state government,
   *  S government or aided but not known which, A government-aided, P private, U private or deemed university.
   *  Missing where not known. */
  own?: Owner;
  /** An engineering college affiliated to a state university, so one the technical council (AICTE) approves. */
  tech?: true;
  /** Quality tests it meets today, one letter each, only for matching scholarships (never shown): a NAAC A or above, n any NAAC
   *  grade, b an NBA-accredited degree course, o NIRF overall list, r NIRF top 100 of a list, v any NIRF list. A letter
   *  missing means not known, not a no. */
  q?: string;
  /** How sure the fee is: the college's or counselling body's own figure, a figure listed online, or an estimate from
   *  similar colleges nearby. Missing on older data, which shows the fee as before. */
  feeConf?: FeeConf;
  /** Years the fee covers, when known. */
  feeYears?: number;
  /** Where the fee comes from, in a few words (never a link). */
  feeSrc?: string;
  /** A short note on the fee, e.g. how an estimate was made. */
  feeNote?: string;
  /** Tuition alone, in rupees a year, when the college or its fee regulator publishes it. Most fee waivers are a share of this. */
  tuitionYear?: number;
  /** The state whose students get the home-state seats, when that isn't the state the campus is in (lib/sections.ts, seatState). */
  seat?: string;
}
export type Owner = 'C' | 'G' | 'S' | 'A' | 'P' | 'U';
export type FeeConf = 'official' | 'listed' | 'estimate';
export interface Route { name: string; unit: Unit; year: number }
/** a = most lenient branch closing, m = typical (median) branch closing, s = closing for the stream's headline programme (e.g. Computer Science).
 *  an and sn name the exact courses behind a and s, when course-level data is known. */
/** y is the year of these numbers when older than the route's latest (a quota not yet published for that year). */
export interface Cutoff { c: number; r: string; k: Category; q: 'A' | 'H' | 'O'; a: number; m: number; s: number | null; an?: string | null; sn?: string | null; y?: number;
  /** Set when the app worked the row out itself because nothing was published (see lib/estimate.ts). */
  e?: 'quota' | 'model' }
/** One course's closing at one college, for one route, category and quota. n is the course name as published. */
export interface Course { c: number; r: string; k: Category; q: 'A' | 'H' | 'O'; n: string; v: number }
export interface Exam {
  name: string; apply: [string, string][]; examDate: string | null; resultDate: string | null;
  conf: string; pool: number | null; note: string;
  /** Page the dates come from, when known. */
  source?: string;
  /** Streams set for the exam in the exam list (a stream id, or an Other field such as 'Nursing'). */
  streams?: string[];
  /** Each date's own conf (exams.date_confs, 22 Dec): conf above is the weakest of them, so one estimated date used to
   *  make every date of the exam read "expected". */
  dateConfs?: { apply?: [string, string][]; exam?: string; result?: string };
}
export interface CalEvent { id: number; kind: string; date: string; conf: string; label: string; exams: string[]; source?: string }
/** [field, exam, min, max, text] */
export type Cond = [string, string | null, number | null, number | null, string | null];
/** applies: what a pct_of_fee tier is a share of (tuition, all_inclusive_academic, any...), as the scheme says. */
export interface Tier { label: string; type: string; value: number | null; period: string; cap?: number; conds: Cond[]; applies?: string[] }
export interface Scholarship {
  id: number; name: string; level: 'central' | 'state' | 'college'; state?: string; college_ids?: number[]; tiers: Tier[];
  /** The scheme's own page (the college's or the government's), when the data has one. */
  url?: string;
  /** Which colleges a government or trust scheme covers, from its official rules (scholarship_coverage). */
  cover?: Coverage;
  /** Its application rounds, one a year (scholarship_rounds): when each opens and closes, and who says so. */
  rounds?: Round[];
  howto?: HowTo;
  about?: About;
  awards?: Awards;
}
/** A scheme in short, plain lines (scholarship_about): the courses it works for, for how long it is paid, and what is good to know. */
export interface About { courses: string; years?: string; know?: string[] }
/** How many students get a scheme (scholarship_awards): new awards planned a year, how many got it in the latest year known, and the
 *  dates of the 2026-27 round that come after the last date to apply. basis news: a newspaper gives the figure, not an official page. */
export interface Awards {
  seats?: number; seatsNote?: string; got?: number; gotYear?: string; gotNote?: string; basis?: 'official' | 'news'; url?: string;
  after?: { what: string; date: string; basis: 'official' | 'news' }[];
}
/** How to apply for a scheme, step by step (scholarship_howto). byState: where the way in differs by home state, such as the
 *  fee waiver seats each state's counselling gives. official: the steps come from the scheme's own or its partner's pages. */
export interface HowTo {
  steps: string[]; docs?: string[]; fee?: string; name?: string; url?: string; tip?: string; official: boolean; checkedOn?: string;
  byState?: { state: string; name?: string; steps: string[]; url?: string; official: boolean }[];
}
/** One scheme's application round. state dated: a last date is known, past or still to come; closed: over, no day printed;
 *  open: taking forms, no last date printed; own: each student has their own limit (label says which); varies: each state
 *  sets its own. basis news: only news or listing sites give it, and sources says how many agree. Dates are YYYY-MM-DD. */
export interface Round {
  year: string; state: 'dated' | 'closed' | 'open' | 'all_year' | 'admission' | 'not_out' | 'varies' | 'own' | 'unknown';
  opens?: string; last?: string; basis?: 'official' | 'news'; sources?: number; label?: string; note?: string; checkedOn?: string;
}
/** Which colleges a government or trust scheme covers. scope any: every recognised college (in the state, for a state
 *  scheme); kind: only some kinds of college, so a college not listed is to ask; list: only the listed colleges;
 *  closed: no new awards. yes/no/ask list colleges the rules settle by name. */
export interface Coverage {
  scope: 'any' | 'kind' | 'list' | 'closed';
  who: string; notWho?: string; study?: string; apply?: string; note?: string;
  /** A state scheme that also pays for study outside the state. */
  outside?: boolean;
  yes: number[]; no: number[]; ask: number[];
  /** For scope kind: which kinds of college it covers. A college no line fits is still to ask. */
  kinds?: KindRule[];
  /** The official notice or page, and whether it is official. Takes the place of the scheme's own url. */
  url?: string; urlOfficial?: boolean; listUrl?: string;
  /** Lower marks for some categories, e.g. 55% instead of 60% for SC/ST. */
  relax?: { field: string; category: string; min: number }[];
  checkedOn?: string;
}
/** One line of a scheme's rules on kinds of college; the first line that fits a college settles it. o: owner letters (College.own),
 *  t: an AICTE-approved college, s: streams in lower case, q: meets any of these quality tests (College.q), nirf: has a NIRF rank, name: a word in the college's name.
 *  at: a state scheme's line counts in its own state unless this says outside it, or both. */
export interface KindRule { fit: 'yes' | 'no'; o?: string; t?: 1; s?: string[]; nirf?: 1; q?: string; name?: string; at?: 'out' | 'all' }
export interface Dataset {
  snapshot: string; source: string; colleges: College[]; routes: Route[]; cutoffs: Cutoff[];
  exams: Exam[]; events: CalEvent[]; scholarships: Scholarship[];
  /** Course-level cutoffs, read live for the colleges and routes the student looks at. */
  courses?: Course[];
  /** Closings of the seats kept for girls, on the routes a girl can use besides the open seats. Read only for a girl, for
   *  the "Your edge" card (lib/edge.ts): the lists and college pages still go by the seats open to all. */
  girls?: Course[];
}

/** A student's result in one exam. When status is 'upcoming' the numbers are the student's own estimate. */
export interface ExamScore { status?: 'taken' | 'upcoming'; rank?: number; categoryRank?: number; percentile?: number; score?: number;
  /** Where the student is with the exam before its result (lib/progress.ts): planning to apply, registered (form filled),
   *  or appeared (written, result awaited). Unset until they say. The result itself is status 'taken'. */
  stage?: ExamStage;
  /** The number is the middle of a broad range they picked before the result (scores.ts rangesOf), so it is only a rough guide. */
  band?: string;
  /** The day they picked it, or last said it still holds (ISO date). It is asked once more after the paper. */
  bandAt?: string;
  /** When the student last set the stage (ISO date). */
  stageAt?: string }
export type ExamStage = 'planning' | 'registered' | 'appeared';
/** Where an application to one college stands, in the student's own words (lib/progress.ts APP_STATUS). */
export type AppStatus = 'planning' | 'applied' | 'called' | 'offer' | 'waitlist' | 'rejected' | 'joined';
/** One college the student applied to (or plans to): set by the student in the app, never worked out by it. */
export interface Application {
  /** College id. */ c: number;
  /** The college's name when saved, for the counsellor chat on the server, which knows colleges by name. */ n?: string;
  status: AppStatus;
  /** The way in they applied through: an exam name, or 'own' for the college's own form or test. */
  via?: string;
  /** The course they applied for, as the college names it. */
  course?: string;
  /** The day they applied (YYYY-MM-DD), when they said. */
  appliedOn?: string;
  /** When the status last changed (ISO). */
  at: string;
}
/** Answers to the domicile checker. Each is unset until answered. A state is a name from the rules, or 'Outside India'. */
export interface DomicileAnswers {
  born?: string;
  /** Where the father and the mother were born (one or two states). */
  parentBorn?: string[];
  /** The state of each school stage: classes 1-5, 6-8, 9-10 and 11-12 (11-12 is where class 12 is or will be passed). */
  school?: { c1_5?: string; c6_8?: string; c9_10?: string; c11_12?: string };
  /** The state the family lives in now, and for how many years. */
  lives?: string;
  livesYears?: number;
  /** States whose domicile, residence or permanent resident certificate the student, or a parent, already holds ([] = none). */
  ownCert?: string[];
  parentCert?: string[];
  /** A parent's job: Government of India or central PSU, defence or CAPF, a state government (cadre: which state),
   *  or an IAS/IPS/IFoS officer (cadre: which state); posted: where they work now; hometown: a soldier's declared home state. */
  job?: { kind: 'none' | 'central' | 'defence' | 'state' | 'ais'; posted?: string; cadre?: string; hometown?: string };
  savedAt?: string;
}

export interface Profile {
  /** First name; '' when the student left it out. */
  name: string;
  /** Broad stream: Engineering, Medical, Design, Law, Sciences or Commerce. Older profiles have none and count as Engineering. */
  stream?: 'Engineering' | 'Medical' | 'Design' | 'Law' | 'Sciences' | 'Commerce';
  /** The student said "Not sure yet" to the stream question. The app then shows engineering until they pick, and the
   *  online counsellor asks which streams they're considering and what they enjoy, and suggests one. */
  streamUnsure?: boolean;
  /** 10-digit Indian mobile number, for alerts. */
  phone?: string;
  /** The student ticked the WhatsApp consent box; the time they did. Unticking clears both. */
  whatsapp?: boolean;
  whatsappAt?: string;
  /** Where the student is: class 11, class 12, or finished class 12 ('other'). Older profiles saved 'dropper', read as 'other'. */
  classLevel: '11' | '12' | 'other';
  /** The year they join college: 2027 for the 2027-28 season (lib/season). */
  joinYear?: number;
  homeState: string;
  /** Other states the student said they also count as a student of (domicile), so their home-state seats apply too. */
  alsoHome?: string[];
  /** States the student said no to, so the app doesn't ask again. */
  notHome?: string[];
  /** The student's answers to the domicile checker, which works out the states they count as a home-state student of. */
  domicile?: DomicileAnswers;
  category: Category;
  gender: Gender;
  scores: Record<string, ExamScore>;
  budgetLakh?: number;
  /** What the student wants after college (placements, MBA, MS...), from goalOptions for their stream. */
  goals?: string[];
  /** Preferences the student added themselves (lib/prefs.ts): state:Karnataka, kind:NIT, run:govt, fee:low, jobs:high. */
  likes?: string[];
  /** Scholarships kept on their list (ids), beside the colleges they shortlisted. */
  schemes?: number[];
  /** Broad answers to the counsellor's questions (lib/know.ts), newest last. */
  heard?: Heard[];
  /** What they told us in their own words, only if they wanted to, newest last. */
  notes?: Note[];
  /** The filters they picked on Explore, the latest of each kind. */
  picked?: PickedFilters;
  /** What the app understands from all of it, and how sure it is of each (0 to 1). Worked out again after every answer. */
  knows?: Knows;
  branches: string[];
  /** Colleges where only a branch the student didn't pick is within reach: keep them in lists (marked) or leave them out.
   *  Unset until the student answers the prompt. */
  otherBranches?: 'keep' | 'hide';
  incomeInr?: number;
  class12Pct?: number;
  class10Pct?: number;
  disabilityPct?: number;
  hosteller?: boolean;
  firstGraduate?: boolean;
  govtSchool?: boolean;
  /** Child or ward of a serving, retired or martyred member of the armed forces or police (scholarships only). */
  defenceWard?: boolean;
  /** Class 12 average in Physics, Chemistry and Maths, which some engineering scholarships use instead of the overall %. */
  class12PcmPct?: number;
  /** The family's ration card, for schemes that ask for a National Food Security Act (NFSA) card or a BPL card. */
  rationCard?: 'nfsa' | 'bpl' | 'both' | 'none';
  /** Colleges the student applied to or plans to, newest change first (lib/progress.ts). */
  applications?: Application[];
  /** Exams the student said they are not taking, so the app stops asking and adding them. */
  notTaking?: string[];
  /** The more personal scholarship answers (lib/private.ts says which are saved with the account). */
  local?: MoreAnswers;
}

/** budget: a broad fee range. cost: fees like this college's (x lakh) are fine, a little high or too high. over: show costlier
 *  ones too. place: how far from home. more: more colleges in the state s. school: class 11-12 school in the home state. */
/** first: which matters more to them, the branch or the college. */
export interface Heard { t: 'budget' | 'cost' | 'over' | 'place' | 'more' | 'school' | 'first' | 'worry'; a: string; x?: number; s?: string; at: string }
/** Something the student wrote about themselves under "Tell me more" (lib/tell.ts). took: what was read from it and ticked by them. */
export interface Note { id: string; text: string; at: string; took?: string[] }
export interface PickedFilters { state?: { v: string; at: string }; kind?: { v: string; at: string }; sort?: { v: string; at: string } }
export type Knows = Partial<Record<'budget' | 'place' | 'goal' | 'kind' | 'branch' | 'score', { conf: number; line: string }>> & { feesOk?: number; feesStretch?: number; scope?: 'home' | 'near' | 'any' };

/**
 * Answers to the scholarship check that are more personal than the rest (community, family), or matter to nothing but
 * scholarships. Each is unset until answered.
 */
export interface MoreAnswers {
  /** A minority community recognised by the central government, or none of them. */
  community?: 'muslim' | 'christian' | 'sikh' | 'buddhist' | 'jain' | 'parsi' | 'none';
  /** What fits the student ([] = none of these). single: one parent died, or raised by one parent; relative: a brother,
   *  sister or parent studied, studies or works at a college they want; teacher: a parent teaches at a school or college;
   *  worker: a parent is a registered labourer, factory or shop worker, driver, artisan, fisherman or small farmer, or a
   *  beedi, mine, cinema or sanitation worker; freedom: a parent or grandparent was a freedom fighter;
   *  talent: an NCC certificate, or a state or national award outside sport. */
  fits?: ('orphan' | 'single' | 'onlygirl' | 'worker' | 'teacher' | 'relative' | 'talent' | 'freedom')[];
  /** The part of a state's backward-class list the student is on, where the state's schemes differ by it. */
  bcList?: string;
  /** The highest level played in a sport: 0 none, 1 district, 2 state, 3 national, 4 international. */
  sports?: 0 | 1 | 2 | 3 | 4;
  /** The Class 12 board. home: the home state's board; state: another state's board. */
  board?: 'cbse' | 'icse' | 'home' | 'state' | 'ib';
  class10Pct?: number;
  /** profile.incomeInr is the family's own figure, not the top of a range. */
  incomeExact?: boolean;
  /** Scholarship questions the student chose not to answer. On this phone only. */
  skipped?: string[];
  /** The answers above given since they are saved with the profile. Earlier ones were promised to stay on the phone. */
  saved?: string[];
}

/**
 * One message in the Alerts inbox. from: 'admin' a counsellor announcement, 'alert' a date or news alert the server
 * sent (WhatsApp, website notification), 'followup' a better answer to a chat question, 'reminder' a phone reminder
 * this app showed, 'app' anything else the app wrote.
 */
export interface InboxItem {
  id: string; at: string; title: string; body: string; from: 'admin' | 'app' | 'alert' | 'followup' | 'reminder'; read?: boolean;
  /** https page the message linked, if any. */ link?: string;
  /** The app screen it is about, as in an app link: exam/<name>, college/<name>, chat. */ app?: string;
  /** Where it was sent: whatsapp, website, app. */ via?: string[];
  /** For a server alert: its number on the server and the account it came to, so a read can be sent back. */ srv?: number; acct?: string;
}
/** A phone reminder that was set, kept until it has shown, then moved into the inbox. */
export interface ReminderLogItem { id: number; title: string; body: string; at: string; url?: string; app?: string }
export interface PlanSettings {
  trialDays: number; freeSearchesPerDay: number; freeChatsPerDay: number; freeAlerts: number;
  priceMonthly: number; priceYearly: number;
}
export interface PlanState {
  installedAt: string; premiumUntil: string | null; premiumKind: 'monthly' | 'yearly' | null;
  usage: { date: string; searches: number; chats: number };
}
/** A screen a counsellor answer offers to open. */
export interface ChatOpen { kind: 'exam' | 'colleges' | 'scholarships'; name?: string; label: string }
export interface ChatMsg {
  id: string; from: 'me' | 'bot'; text: string; colleges?: number[]; chips?: string[];
  /** Screens the online counsellor's answer talked about, shown as buttons under it (an exam's dates, all matches, scholarships). */
  open?: ChatOpen[];
  /** Names of the colleges in `colleges`, for one whose page data hasn't loaded on the phone yet. */
  collegeNames?: Record<number, string>;
  /** What the chat was about when this was asked ("DTU"), shown over the question. */
  about?: string;
  /** Set when the answer came from the app's own data, not the online counsellor: why. */
  fallback?: 'offline' | 'off' | 'busy' | 'error' | 'limited' | 'nophone';
  /** When it was written (ISO). Messages saved before Dec 2026 have none. */
  at?: string;
  /** Where it was written when not in the app: on WhatsApp or the website. Shown with a tag and its own colour. */
  via?: 'whatsapp' | 'web';
  /** The time is a guess from the server's logs (older messages). */
  est?: boolean;
}
export interface AppState {
  profile: Profile | null;
  follows: { exams: string[]; colleges: number[]; /** Scholarship ids (from build 100; older saved copies have none). */ scholarships?: number[] };
  shortlist: number[];
  inbox: InboxItem[];
  /** Phone reminders set and not yet shown (lib/inbox.ts moves shown ones into the inbox). */
  reminderLog?: ReminderLogItem[];
  plan: PlanState;
  settings: PlanSettings;
  chat: ChatMsg[];
  /** The student's whole chat with us as the server keeps it (app, WhatsApp, website), last read; kept for offline. */
  chatServer?: ChatMsg[];
  /** Whether the server shows this number's WhatsApp and website chats: true once the number is confirmed on WhatsApp. */
  chatLinked?: boolean;
  /** Clear in the chat hides everything written before this time (ISO), WhatsApp and website messages too. */
  chatClearedAt?: string;
  /** The server can check the number on WhatsApp (it knows our WhatsApp number), so the chat offers it. */
  chatCanLink?: boolean;
  /** The student said Not now to the WhatsApp check card. */
  chatLinkHidden?: boolean;
  /** AI answers in the Counsellor chat: the account on the college-finder server, or 'skip' if the student said no for now. */
  ai?: { id: string; token: string; phone: string } | 'skip';
  /** The student's record on the college-finder server, which sends WhatsApp alerts for what they follow. */
  account?: { id: string; token: string; phone: string };
  /** What was last sent to the server (phone, WhatsApp choice, follows), so unchanged settings aren't sent again. */
  alertsSynced?: string;
  /** Progress questions on Home the student put off ("Not now"): question id -> the day it may come back (YYYY-MM-DD). */
  checksSnoozed?: Record<string, string>;
  /** Colleges picked to compare side by side, at most 3. */
  compare?: number[];
  /** The student's ordered choice-filling list for one counselling route. */
  choices?: { route: string; items: { c: number; course: string; v: number | null; chance: Chance | null; o?: 1; e?: 'quota' | 'model' }[]; at: string };
}
