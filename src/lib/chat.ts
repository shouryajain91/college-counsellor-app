import { ALL_STATES, EXAM_INPUTS } from './data';
import { dateSure, fmtDate, fmtNum, todayISO } from './format';
import { examTimeline } from './notify';
import { predictAll, type Prediction } from './predict';
import { NOUN, noMatchReason, streamTop } from './pool';
import { hasNumber, nextResult } from './scores';
import { OPEN_TO_YOU, runCheck } from './check';
import { describeTier } from './scholarships';
import { examStreams, streamInfo, streamOf, withStream, type Stream } from './streams';
import type { Category, Profile } from './types';

export interface Parsed {
  exam?: string; rank?: number; percentile?: number; score?: number; category?: Category;
  homeState?: string; locationState?: string; budgetLakh?: number;
  /** Asked for the stream's headline programme (CSE, BA LLB, B.Com…), or said any course. */
  headline?: boolean;
  intent: 'recommend' | 'scholarship' | 'dates' | 'help' | 'greet' | 'exams';
  /** Said they don't know (their exams, rank or score), so don't ask for it again. */
  unsure?: boolean;
  /** Asked for more, other or next-best colleges, after the ones already shown. */
  more?: boolean;
  /** A group of colleges the student wants left out ("I may not get an NLU"). */
  exclude?: Group;
}

/** Well-known groups of colleges students name, matched on the college's name. */
export type Group = 'AIIMS' | 'NLU' | 'IIT' | 'NIT' | 'IIIT' | 'NID' | 'NIFT' | 'IIM' | 'IISER';
const GROUPS: [Group, RegExp, RegExp, string][] = [
  ['AIIMS', /\baiims\b/, /all india institute of medical sciences|^aiims\b/i, 'the AIIMS'],
  ['NLU', /\bnlus?\b|national law/, /national law|nalsar|juridical sciences|national university of (study and research in )?law|dharmashastra/i, 'the NLUs'],
  ['IIIT', /\biiits?\b/, /indian institute of information technology|\biiit/i, 'the IIITs'],
  ['IIT', /\biits?\b/, /^indian institute of technology/i, 'the IITs'],
  ['NIT', /\bnits?\b/, /^national institute of technology/i, 'the NITs'],
  ['NID', /\bnids?\b/, /national institute of design/i, 'the NIDs'],
  ['NIFT', /\bnifts?\b/, /fashion technology/i, 'the NIFTs'],
  ['IIM', /\biims?\b/, /indian institute of management/i, 'the IIMs'],
  ['IISER', /\biisers?\b/, /indian institute of science education/i, 'the IISERs'],
];
export const inGroup = (name: string, g: Group) => GROUPS.find((x) => x[0] === g)![2].test(name);
const groupLabel = (g: Group) => GROUPS.find((x) => x[0] === g)![3];
const MORE = /\b(more|next|other|others|another|else|apart from|other than|besides|beyond|except|excluding|instead|backup|back-up|alternatives?|options? (?:below|after)|lower|after (?:the )?top|second|below (?:the )?top|(?:may|might|will|won'?t|wont|can'?t|cant|could not|couldn'?t|do not|don'?t|not) (?:not )?(?:get|make|clear|crack)|no chance)\b/;

/** "Which exams should I take?", "I don't know which exams" and the like. */
const EXAM_HELP = /\b(which|what|kaun ?s[aei]|kon ?s[aei]|konsa)\b[^.?!]*\bexams?\b|\bexams?\b[^.?!]*\b(should|shall|can|to|do)\s+(i\s+)?(take|give|write|appear|choose)\b|\b(don'?t|dont|do not|not sure|no idea|unsure)\b[^.?!]*\bexams?\b|\bexams?\b[^.?!]*\b(don'?t|dont|do not) know\b/;
const UNSURE = /\b(don'?t know|dont know|do not know|not sure|no idea|unsure|idk|pata nahi|nahi pata|nahin pata)\b/;

const EXAM_ALIASES: [RegExp, string][] = [
  [/\bneet\b|\bmbbs\b|\bbds\b/, 'NEET UG'],
  [/jee\s*adv(anced)?|\badvanced\b/, 'JEE Advanced'],
  [/jee\s*main(s)?|\bmains?\b|\bjee\b/, 'JEE Main'],
  [/mht[\s-]*cet|\bmhtcet\b|\bmht\b/, 'MHT CET'],
  [/\bap\s*ea[mp]?cet\b|\bapeapcet\b/, 'AP EAPCET'],
  [/ea[mp]cet|\btseamcet\b/, 'TG EAPCET'],
  [/\bcomedk\b/, 'COMEDK'], [/\bkcet\b/, 'KCET'], [/\bbitsat\b/, 'BITSAT'], [/\bwbjee\b/, 'WBJEE'],
  [/\bkeam\b/, 'KEAM'], [/\btnea\b/, 'TNEA'], [/\bmet\b|manipal/, 'MET'], [/srm/, 'SRMJEEE'],
  [/aeee|amrita/, 'AEEE'], [/viteee|\bvit\b/, 'VITEEE'], [/gujcet|acpc/, 'GUJCET'], [/uceed/, 'UCEED'],
  [/\bnid\b/, 'NID DAT'], [/\bnift\b/, 'NIFT'], [/\bclat\b/, 'CLAT'], [/\bailet\b/, 'AILET'],
  [/iiser|\biat\b/, 'IISER IAT'], [/jipmat/, 'JIPMAT'], [/\bcuet\b|\bdu\b|delhi university/, 'CUET UG'],
];

function parseNumber(t: string): number | undefined {
  const m = t.match(/(\d+(?:[.,]\d+)*)\s*(k|lakh|lac|l)?\b/);
  if (!m) return undefined;
  let n = Number(m[1].replace(/,/g, ''));
  if (m[2] === 'k') n *= 1000;
  else if (m[2]) n *= 100000;
  return Number.isFinite(n) ? n : undefined;
}

export function parse(text: string): Parsed {
  const t = text.toLowerCase();
  const p: Parsed = { intent: 'recommend' };
  for (const [re, exam] of EXAM_ALIASES) if (re.test(t)) { p.exam = exam; break; }

  const budget = t.match(/(?:under|below|less than|within|budget(?: of)?|upto|up to)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*(lakh|lac|l)\b/);
  if (budget) p.budgetLakh = Number(budget[1]);
  const withoutBudget = budget ? t.replace(budget[0], ' ') : t;

  const pct = withoutBudget.match(/(\d{1,3}(?:\.\d+)?)\s*(?:percentile|%ile|%|pct)/);
  if (pct) p.percentile = Number(pct[1]);
  const score = withoutBudget.match(/(\d{2,3}(?:\.\d+)?)\s*(?:marks?|score|cutoff)/) ?? withoutBudget.match(/(?:score|marks?)\s*(?:of|is|:)?\s*(\d{2,3}(?:\.\d+)?)/);
  if (score) p.score = Number(score[1]);
  const rankText = withoutBudget.match(/(?:rank|air|crl)\s*(?:is|of|:|-)?\s*(\d[\d,.]*\s*(?:k|lakh|lac|l)?)/) ?? withoutBudget.match(/(\d[\d,.]*\s*(?:k|lakh|lac|l))\b/);
  if (rankText) p.rank = parseNumber(rankText[1]);
  else if (!pct && !score) {
    const bare = withoutBudget.match(/\b(\d{3,7})\b/);
    if (bare) p.rank = Number(bare[1]);
  }

  if (/\bews\b/.test(t)) p.category = 'EWS';
  else if (/\bobc\b/.test(t)) p.category = 'OBC';
  else if (/\bst\b/.test(t)) p.category = 'ST';
  else if (/\bsc\b/.test(t)) p.category = 'SC';
  else if (/\b(general|gen|open|ur)\b/.test(t)) p.category = 'OPEN';

  for (const s of ALL_STATES) {
    const name = s.toLowerCase();
    const re = new RegExp(`(from|i am in|i'm in|live in|home state(?: is)?)\\s+${name}`);
    if (re.test(t)) p.homeState = s;
    else if (t.includes(name)) p.locationState = s;
  }
  if (/\bany (branch|course)\b/.test(t)) p.headline = false;
  else if (/\bcse\b|computer|\bcs\b|software|\bai\b|\bba\s*llb\b|\bmbbs\b|\bb\.?\s?com\b|communication|\bonly\b/.test(t)) p.headline = true;

  if (UNSURE.test(t)) p.unsure = true;
  if (/scholarship|fee waiver|financial aid|free education/.test(t)) p.intent = 'scholarship';
  else if (EXAM_HELP.test(t) && !p.exam && !p.rank && !p.percentile && !p.score && !/\b(date|dates|deadline|when|result|admit card)\b/.test(t)) p.intent = 'exams';
  else if (/when|date|deadline|last date|schedule|admit card|result/.test(t) && !p.rank && !p.percentile) p.intent = 'dates';
  else if (/^(hi|hello|hey|namaste)\b/.test(t.trim()) && !p.exam) p.intent = 'greet';
  else if (/help|what can you/.test(t)) p.intent = 'help';
  if (MORE.test(t)) {
    p.more = true;
    p.exclude = GROUPS.find(([, said]) => said.test(t))?.[0];
  }
  return p;
}

export interface BotReply { text: string; colleges?: number[]; chips?: string[]; learned?: Partial<Profile> }

const help = (stream: Stream) =>
  `Tell me your exam, rank or score and category, and I will suggest colleges. For example: "${streamInfo(stream).example}". You can also ask about scholarships or exam dates.`;

/** Engineering's state exam for a home state, so the list starts with what fits the student. */
export const HOME_EXAM: Record<string, string[]> = {
  Maharashtra: ['MHT CET'], Karnataka: ['KCET', 'COMEDK'], Telangana: ['TG EAPCET'], 'Andhra Pradesh': ['AP EAPCET'], Kerala: ['KEAM'],
  'West Bengal': ['WBJEE'], 'Tamil Nadu': ['TNEA'], Gujarat: ['GUJCET'], Assam: ['Assam CEE'], Chhattisgarh: ['CG PET'],
  'Jammu and Kashmir': ['JKCET'], 'Himachal Pradesh': ['HPCET'], Tripura: ['TJEE'],
};

/** The exams worth taking in a stream, with each one's next date, for a student who doesn't know yet. */
export function examAdvice(stream: Stream, profile: Profile | null): BotReply {
  const info = streamInfo(stream);
  const noun = NOUN[stream] ?? stream.toLowerCase();
  const all = info.groups.flatMap(([, list]) => list);
  const home = stream === 'Engineering' ? HOME_EXAM[profile?.homeState ?? ''] ?? [] : [];
  const extra = stream === 'Engineering' ? ['JEE Advanced', 'BITSAT', 'VITEEE', 'MET'] : info.groups.flatMap(([, list]) => list);
  const others = [...new Set([...home, ...extra])].filter((e) => all.includes(e) && !info.main.includes(e)).slice(0, 4);
  const today = todayISO();
  const line = (e: string) => {
    const next = examTimeline(e).find((i) => i.date >= today);
    return next ? `• ${next.title}: ${fmtDate(next.date)}${next.conf !== 'exact' ? ` (${dateSure(next.conf)})` : ''}` : `• ${e}: no upcoming dates in my data yet`;
  };
  const main = info.main.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return {
    text: `That's fine, you don't need to know yet. For ${noun}, start with ${main}: ${info.main.length > 1 ? 'these are' : "it's"} the main ${info.main.length > 1 ? 'exams' : 'exam'} most colleges take.\n${info.main.map(line).join('\n')}\n\nOthers worth a look${home.length ? ', including your state exam' : ''}:\n${others.map(line).join('\n')}\n\nYou can pick your exams in your profile any time. Meanwhile, ask me for colleges and I'll show the top ones.`,
    chips: ['Suggest colleges for me', 'Upcoming deadlines', 'Open my profile'],
  };
}

/** Starter questions for the chat, in the student's stream. */
export function starters(profile: Profile | null): string[] {
  if (profile?.streamUnsure) return ['Help me pick a stream', 'Suggest colleges for me', 'Scholarships for me', 'Upcoming deadlines'];
  return ['Suggest colleges for me', 'Scholarships for me', 'Upcoming deadlines', streamInfo(streamOf(profile)).example];
}

/** State exams mostly fill home-state seats, so assume that state when the student hasn't said. */
const STATE_EXAM: Record<string, string> = {
  'MHT CET': 'Maharashtra', KCET: 'Karnataka', 'TG EAPCET': 'Telangana', KEAM: 'Kerala', WBJEE: 'West Bengal', TNEA: 'Tamil Nadu',
};

function pick(preds: Prediction[], headline: boolean): Prediction[] {
  const key = (p: Prediction) => (headline ? p.cseChance ?? 'Unlikely' : p.chance);
  const by = (c: string) => preds.filter((p) => key(p) === c);
  return [...by('Reach').slice(0, 2), ...by('Good').slice(0, 2), ...by('Safe').slice(0, 2)];
}

/**
 * The app's own answer, from last year's data on the phone.
 * `shown` is the colleges the chat already listed, so "next best" and "other than the top ones" move on to new ones.
 */
export function reply(text: string, profile: Profile | null, ctx: { shown?: number[] } = {}): BotReply {
  const p = parse(text);
  const seen = new Set(p.more ? ctx.shown ?? [] : []);
  const keep = (c: { id: number; name: string }) => !seen.has(c.id) && !(p.exclude && inGroup(c.name, p.exclude));
  // An exam from another stream switches the answer to that stream (CUET UG keeps Sciences or Commerce).
  const own = streamOf(profile);
  const stream: Stream = p.exam && !examStreams(p.exam).includes(own) ? examStreams(p.exam)[0] : own;
  const info = streamInfo(stream);
  const HELP = help(stream);
  if (p.intent === 'greet') return { text: `Hi${profile?.name ? ` ${profile.name.split(' ')[0]}` : ''}! ${HELP}`, chips: ['Suggest colleges for me', 'Scholarships for me', 'Upcoming deadlines'] };
  if (p.intent === 'help') return { text: HELP, chips: ['Suggest colleges for me', 'Scholarships for me'] };
  if (p.intent === 'exams') return examAdvice(stream, profile);

  if (p.intent === 'dates') {
    const exam = p.exam ?? info.main[0];
    const items = examTimeline(exam).filter((i) => i.date >= todayISO()).slice(0, 5);
    if (!items.length) return { text: `I don't have upcoming dates for ${exam} yet.` };
    const lines = items.map((i) => `• ${fmtDate(i.date)}: ${i.title}${i.conf !== 'exact' ? ` (${dateSure(i.conf)})` : ''}`).join('\n');
    return { text: `Next dates for ${exam}:\n${lines}`, chips: [`Alert me for ${exam}`] };
  }

  const start: Profile = profile ?? { name: '', classLevel: '12', homeState: '', category: 'OPEN', gender: 'other', scores: {}, branches: [] };
  const base: Profile = stream === own ? start : withStream(start, stream);
  if (p.intent === 'scholarship') {
    const merged = { ...base, category: p.category ?? base.category, homeState: p.homeState ?? base.homeState };
    // The scholarship check's own answer, so the chat and the Scholarships page say the same.
    const v = runCheck(merged, [], []);
    const open = v.anywhere.filter((r) => OPEN_TO_YOU.includes(r.group));
    const res = (open.length ? open : v.anywhere.filter((r) => r.group !== 'no' && r.group !== 'later')).slice(0, 5);
    if (!res.length) return { text: 'I could not match a scholarship yet. Adding your family income and Class 12 marks in your profile helps.', chips: ['Open my profile'] };
    const lines = res.map((r) => `• ${r.s.name}: ${describeTier(r.tier)} (${{ sure: 'you meet every rule', likely: 'likely', apply: 'you can apply', ask: 'needs a detail', open: 'to check', later: 'closed for this year', no: 'not for you' }[r.group]})`).join('\n');
    return { text: `${open.length ? `You can go for ${open.length} government and trust scholarships. The first few` : 'Scholarships that may fit you'}:\n${lines}`, chips: ['See all scholarships'] };
  }

  const exam = p.exam ?? (p.rank || p.percentile || p.score ? info.main[0] : undefined);
  const scores = { ...base.scores };
  if (exam && (p.rank || p.percentile || p.score)) {
    const kind = EXAM_INPUTS.find((e) => e.exam === exam)?.kind;
    const prev = scores[exam] ?? {};
    scores[exam] = {
      ...prev,
      ...(p.rank && kind === 'rank' ? { rank: p.rank } : {}),
      ...(p.percentile ? { percentile: p.percentile } : {}),
      ...(kind === 'mark' || kind === 'score' ? { score: p.score ?? p.rank } : {}),
    };
  }
  const merged: Profile = {
    ...base, scores, category: p.category ?? base.category, homeState: p.homeState ?? base.homeState,
    budgetLakh: p.budgetLakh ?? base.budgetLakh,
  };
  const assumedState = !merged.homeState && exam ? STATE_EXAM[exam] : undefined;
  if (assumedState) merged.homeState = assumedState;
  let preds = predictAll(merged);
  if (exam) {
    const routes = EXAM_INPUTS.find((e) => e.exam === exam)?.routes ?? [];
    const scoped = preds.filter((x) => routes.includes(x.route));
    if (scoped.length) preds = scoped;
  }
  const before = preds.length;
  if (p.locationState) preds = preds.filter((x) => x.college.state === p.locationState);
  if (merged.budgetLakh) preds = preds.filter((x) => x.college.fee4yLakh == null || x.college.fee4yLakh <= merged.budgetLakh!);
  const beforeMore = preds.length;
  preds = preds.filter((x) => keep(x.college));
  const headline = p.headline ?? base.branches.includes(info.headline.key);
  const chosen = pick(preds, headline);

  // The stream's best-known colleges, within the place and budget asked for when any fit.
  const top = () => {
    const all = streamTop(stream).filter(keep);
    const fit = all.filter((c) => (!p.locationState || c.state === p.locationState) && (!merged.budgetLakh || c.fee4yLakh == null || c.fee4yLakh <= merged.budgetLakh));
    return (fit.length ? fit : all).slice(0, 6).map((c) => c.id);
  };
  const noun = NOUN[stream] ?? stream.toLowerCase();
  const leaving = p.exclude ? `, leaving out ${groupLabel(p.exclude)}` : '';
  if (!Object.values(merged.scores).some(hasNumber)) {
    // No rank or score yet (often because results aren't out): show good colleges instead of asking first.
    const next = nextResult(merged);
    if (p.more || p.exclude) {
      const ids = top();
      if (!ids.length) return { text: `That's every ${noun} college in my data${leaving}. Tell me a rank, even an expected one, and I'll show which you can get into.`, chips: [info.example] };
      return {
        text: `Here are the next ${noun} colleges by NIRF rank${leaving}. Tell me a rank, even an expected one, like "${info.example}", to see which of these you can get into.`,
        colleges: ids,
        chips: ['Show more colleges', info.example],
      };
    }
    if (p.unsure) {
      return {
        text: `No problem, you don't need a rank yet. Here are the top ${noun} colleges by NIRF rank. Once you have a mock-test score or your result, tell me and I'll show where you can get in.`,
        colleges: top(),
        chips: ['Which exams should I take?', 'Show more colleges', 'Upcoming deadlines'],
      };
    }
    return {
      text: `Here are the top ${noun} colleges by NIRF rank.${next ? ` ${next.exam} results come out around ${fmtDate(next.date)}.` : ''} Tell me a rank, even an expected one, like "${info.example}", and I'll show where you can get in.`,
      colleges: top(),
      chips: [info.example, 'Upcoming deadlines', 'Scholarships for me'],
    };
  }
  if (!chosen.length && beforeMore > 0 && (p.more || p.exclude)) {
    return { text: `That's every option your score reaches in my data${leaving}. Here are other good ${noun} colleges by NIRF rank:`, colleges: top(), chips: ['Scholarships for me'] };
  }
  if (!chosen.length) {
    if (before > 0 && !preds.length && (p.locationState || merged.budgetLakh)) {
      return { text: `None of the colleges that fit your score are ${p.locationState ? `in ${p.locationState}` : ''}${p.locationState && merged.budgetLakh ? ' or ' : ''}${merged.budgetLakh ? `under ₹${merged.budgetLakh} lakh` : ''}. Here are the top ${noun} colleges there:`, colleges: top(), chips: ['Suggest colleges for me', 'Scholarships for me'] };
    }
    return { text: `${noMatchReason(merged)} Here are the top ${noun} colleges to look at meanwhile:`, colleges: top(), chips: [info.example, 'Scholarships for me'] };
  }
  const s = exam ? merged.scores[exam] : undefined;
  const what = exam && s ? `${exam} ${s.rank ? `rank ${fmtNum(s.rank)}` : s.percentile ? `${s.percentile} percentile` : `score ${s.score}`}` : 'your scores';
  const who = [merged.category !== 'OPEN' ? merged.category : 'General', merged.homeState && `from ${merged.homeState}${assumedState ? ' (assumed)' : ''}`].filter(Boolean).join(', ');
  const learned: Partial<Profile> = {};
  if (exam && (p.rank || p.percentile || p.score)) learned.scores = scores;
  if (p.category) learned.category = p.category;
  if (p.homeState) learned.homeState = p.homeState;
  if (p.budgetLakh) learned.budgetLakh = p.budgetLakh;
  if (stream !== own) { learned.stream = stream; learned.branches = []; learned.scores = scores; }
  const word = stream === 'Engineering' ? 'branch' : 'course';
  const chips = [headline ? `Any ${word}` : `Only ${info.headline.short}`, 'Scholarships for me'];
  if (Object.keys(learned).length) chips.unshift('Save these details');
  return {
    text: `With ${what} (${who}${headline ? `, ${info.headline.label}` : ''}), here are ${p.more ? 'more ' : ''}reach, good and safe options from last year's cutoffs${leaving}:`,
    colleges: chosen.map((c) => c.college.id),
    chips,
    learned,
  };
}
