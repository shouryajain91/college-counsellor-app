// "Ask about DTU" (30 Dec 2026, Shourya: "If I click on Ask About DTU then it takes me to chat and then I type placement;
// it should give answer about placement of DTU"). The online counsellor gets the page with every question (lib/ai.ts).
// These are the app's own answers, used whenever the online counsellor can't be reached: until now they forgot the page
// and listed colleges instead. Every figure comes from what the college or exam page itself shows.
import { shortName } from './names';
import { cutoffsByCollege, data, collegeById, examByName, routeByName } from './data';
import { collegeFacts } from './info';
import { feeSourceLine, feeWords, fmtYears } from './fees';
import { dateSure, fmtDate, fmtNum, todayISO } from './format';
import { exampleColleges, examFacts } from './examInfo';
import { examsForCollege, examTimeline } from './notify';
import { predictCollege } from './predict';
import { collegeRows, mainRows } from './similar';
import { rowView } from './cutoffs';
import { parse, type BotReply } from './chat';
import { CHANCE_LABEL, fitsWithoutCutoff, whyFits } from './why';
import { examStreams, streamOf } from './streams';
import { cutsFor } from './pool';
import { difficultyReply } from './difficulty';
import type { ChatAbout } from './ai';
import type { College, Profile, Unit } from './types';

/** The name shown for what the chat is about: "DTU", "JEE Main". */
export function aboutName(a: ChatAbout): string {
  if ('exam' in a) return a.exam;
  const c = collegeById.get(a.id);
  if (c) return shortName(c);
  const s = a.name.split(',')[0].trim();
  return s.length > 40 ? `${s.slice(0, s.lastIndexOf(' ', 38) > 20 ? s.lastIndexOf(' ', 38) : 38)}…` : s;
}

export const COLLEGE_STARTERS = ['Is it a good choice for me?', 'Placements', 'What is the cutoff for me?', 'Fees and scholarships', 'How do I get in?'];
export const EXAM_STARTERS = ['Important dates', 'Which colleges take it?', 'How hard is it?'];
export const startersFor = (a: ChatAbout) => ('exam' in a ? EXAM_STARTERS : COLLEGE_STARTERS);

const has = (t: string, re: RegExp) => re.test(t);
const PLACED = /\b(placements?|placed|packages?|salar(y|ies)|lpa|jobs?|recruit\w*|compan(y|ies)|roi)\b/;
const FEES = /\b(fees?|costs?|expens\w*|tuition|kharcha|hostel|mess|afford\w*|budget)\b/;
const SCHOLAR = /\b(scholarships?|waiver|financial aid|concession)\b/;
const CUT = /\b(cut ?-?offs?|closing|ranks?|percentiles?|marks? (needed|required)|chances?|can i get)\b/;
const HOW = /\b(get in|admissions?|apply|application|how do i|how to|process|eligib\w*|exams?|entrance|counsell?ing|documents?)\b/;
const DATES = /\b(dates?|deadlines?|when|last day|schedule|registration|admit card|results?|forms?)\b/;
const GOOD = /\b(good|worth|choice|should i|better|review|about it|tell me|overview|details?|info\w*)\b/;
const HARD = /\b(hard|tough|easy|difficult\w*|competition|competitive|students?|level|pool)\b/;
const COLLEGES = /\b(which colleges|colleges|accept\w*|take it|through it)\b/;
/** Asked for other colleges, or for the student's list: not about this page any more. */
const OTHERS = /\b(suggest|recommend|other colleges?|more colleges?|similar|alternatives?|colleges for me|scholarships for me|upcoming deadlines|which exams)\b/;

const squash = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
/** Another college named in the question by its short name ("VIT Vellore fees"), so it is not about this page. */
function namesAnother(text: string, id: number): boolean {
  const t = squash(text);
  return data.colleges.some((c) => { if (c.id === id) return false; const n = squash(shortName(c)); return n.length > 5 && !/^ (arts|science|commerce|law|design|medical|college|national|institute) $/.test(n) && t.includes(n) && !squash(shortName(collegeById.get(id) ?? c)).includes(n); });
}

const UNIT: Record<Unit, string> = { rank: 'rank', pct: 'percentile', mark: 'marks', score390: 'score', score250: 'score', score400: 'score' };

/** The app's own answer about the page the chat was opened from, or null when the question isn't about it. */
export function aboutReply(text: string, a: ChatAbout, profile: Profile | null, now = todayISO()): BotReply | null {
  const t = text.toLowerCase();
  if (has(t, OTHERS)) return null;
  const said = parse(text);
  // "My rank is 12,000" is for the whole list
  if (said.rank || said.percentile || said.score) return null;
  if ('exam' in a) return said.exam && said.exam !== a.exam ? null : examReply(t, a.exam, profile, now);
  const c = collegeById.get(a.id);
  if (!c || !profile) return null;
  if (namesAnother(text, c.id)) return null;
  return collegeReply(t, c, profile, now);
}

function dateLines(exams: string[], now: string, max: number): string[] {
  return exams.flatMap((e) => examTimeline(e).filter((i) => i.date >= now)).sort((x, y) => x.date.localeCompare(y.date)).slice(0, max)
    .map((i) => `• ${fmtDate(i.date)}: ${i.title}${i.conf !== 'exact' ? ` (${dateSure(i.conf)})` : ''}`);
}

function collegeReply(t: string, c: College, p: Profile, now: string): BotReply {
  const name = shortName(c), stream = streamOf(p), facts = collegeFacts(c.id, stream);
  const exams = examsForCollege(c.id);
  const card = [c.id];
  const answer = (lines: (string | null | undefined | false)[], none: string): BotReply => {
    const l = lines.filter((x): x is string => !!x);
    return { text: l.length ? l.join('\n') : none, colleges: card };
  };
  const placed = () => [
    c.salaryLpa != null && `Placements at ${name}: the median salary is about ₹${fmtNum(c.salaryLpa)} lakh a year.`,
    c.placementPct != null && c.placementPct <= 100 && `About ${Math.round(c.placementPct)}% of the students who sat for placements got one.`,
    facts?.placements,
  ];
  const fees = () => [
    c.fee4yLakh != null && `${name} costs about ${feeWords(c.fee4yLakh)}${c.feeYears ? ` for ${fmtYears(c.feeYears)} years` : ' for the whole course'}.`,
    c.fee4yLakh != null && feeSourceLine(c),
    facts?.hostel != null && `Hostel: about ₹${fmtNum(facts.hostel)} a year.`,
    facts?.mess != null && `Mess: about ₹${fmtNum(facts.mess)} a year.`,
  ];
  const schemes = () => {
    const own = data.scholarships.filter((x) => x.college_ids?.includes(c.id));
    return own.length ? [`${name} has ${own.length} scholarship${own.length === 1 ? '' : 's'} of its own:`, ...own.slice(0, 3).map((x) => `• ${x.name}`), 'Its page shows which ones fit you.'] : [];
  };
  const pred = predictCollege(p, c.id);
  const cut = () => {
    const rows = mainRows(collegeRows(c.id, p), p.category).slice(0, 3);
    const lines = rows.map((r) => {
      const v = rowView(r), unit = UNIT[routeByName.get(r.r)?.unit ?? 'rank'], est = r.e ? 'about ' : '';
      const seats = `${r.k === 'OPEN' ? 'General' : r.k}${r.q === 'H' ? ', home state' : r.q === 'O' ? ', other state' : ''}`;
      return `• ${r.r} (${seats}): ${v.s != null && v.sn ? `${v.sn} closed at ${unit} ${est}${fmtNum(v.s)}; the easiest course${v.an ? `, ${v.an},` : ''} at ${est}${fmtNum(v.a)}` : r.e === 'model' ? `closed at ${unit} ${est}${fmtNum(r.m)}` : `the easiest course${v.an ? `, ${v.an},` : ''} closed at ${unit} ${est}${fmtNum(v.a)}`}${r.e ? ' (estimated)' : ''}`;
    });
    if (!lines.length) return [];
    return [`Last year's cutoffs at ${name}:`, ...lines, pred ? `Your chance there: ${CHANCE_LABEL[pred.chance].toLowerCase()}${pred.estimated ? ' (estimated)' : ''}.` : 'Add your score to see your chance.'];
  };
  const noCut = `${name} has no published cutoff in my data. Its Admissions tab shows how it picks students.`;
  const how = () => [
    exams.length ? `${name} admits through ${exams.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : null,
    ...dateLines(exams, now, 3), 'Its Admissions tab has the steps, documents and fees for each way in.',
  ];

  if (has(t, PLACED)) return answer(placed(), `I don't have placement figures for ${name} yet.`);
  if (has(t, FEES)) return answer([...fees(), ...(has(t, SCHOLAR) ? schemes() : [])], `I don't have the fees for ${name} yet.`);
  if (has(t, SCHOLAR)) return answer(schemes(), `I haven't found a scholarship of ${name}'s own. Government ones may still cover you there: its page shows them under Fees and scholarships.`);
  if (has(t, CUT)) { const r = answer(cut(), noCut); return pred || !cut().length ? r : { ...r, chips: ['Add my score'] }; }
  if (has(t, HOW)) return answer(how(), '');
  if (has(t, DATES)) return answer([exams.length > 0 && `Next dates for ${name}:`, ...dateLines(exams, now, 4)], `I don't have upcoming dates for ${name} yet.`);
  // "Is it a good choice for me?" and anything else: the student's chance first, then the numbers that matter
  const why = pred ? whyFits(p, pred) : [];
  const fit = !pred && !cutsFor(c.id, streamOf(p)).length ? fitsWithoutCutoff(p, c, exams) : null;
  const lead = pred ? `${name}: ${CHANCE_LABEL[pred.chance].toLowerCase()} for you${pred.estimated ? ' (estimated)' : ''}.` : fit?.lead ?? `Here is what I know about ${name}.`;
  const reasons = (pred ? why : fit?.reasons ?? []).slice(0, 4).map((r) => `• ${r.text}`);
  return answer([lead, ...(reasons.length ? reasons : [...placed().slice(0, 1), ...fees().slice(0, 1)]), !has(t, GOOD) && `Ask me about ${name}'s placements, fees, cutoffs or how to get in.`], '');
}

function examReply(t: string, exam: string, p: Profile | null, now: string): BotReply {
  const mine = streamOf(p), stream = examStreams(exam).includes(mine) ? mine : examStreams(exam)[0];
  const f = examFacts(exam, mine), dates = dateLines([exam], now, 5);
  const colleges = exampleColleges(exam, stream).filter((c) => collegeById.has(c.id)).map((c) => c.id);
  const say = (lines: (string | null | undefined | false)[], ids?: number[]): BotReply => ({ text: lines.filter(Boolean).join('\n'), ...(ids?.length ? { colleges: ids } : {}), chips: [`Alert me for ${exam}`] });
  if (has(t, DATES) || has(t, /\bapply\b|\bapplication\b/)) return say(dates.length ? [`Next dates for ${exam}:`, ...dates] : [`No upcoming ${exam} dates are out yet. Turn on its alerts and you hear when they are.`]);
  if (has(t, COLLEGES)) return say([f.colleges ? `${f.colleges}.` : `I don't have a count of the colleges that take ${exam} yet.`, colleges.length > 0 && 'Some of them:'], colleges);
  if (has(t, HARD)) return say([difficultyReply(exam, mine, Object.keys(p?.scores ?? {})) ?? f.hard ?? (f.takers ? `${f.takers}. I don't have closing ranks to say how hard it is.` : `I don't have enough data to say how hard ${exam} is.`)]);
  return say([`${exam}: ${f.who.charAt(0).toLowerCase()}${f.who.slice(1)}.`, f.colleges && `${f.colleges}.`, f.takers && `${f.takers}.`, examByName.get(exam)?.note, dates[0] && `Next: ${dates[0].slice(2)}`]);
}
