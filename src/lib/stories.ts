// The "New for you" stories on the new-look Home (lib/newUx.ts): a few short facts worked out from the student's own
// profile and the app's data, each with where it comes from and one thing to do next. Nothing here is invented:
// a story shows only when the app has the data behind it.
import type { Screen } from '../components/ui';
import { collegeById, data, routeByName } from './data';
import { feeAmount, FEE_CONF_LABEL } from './fees';
import { shortName } from './names';
import { STATE_ROUTE } from './stateSeats';
import { EVENT_KIND, fmtDate, todayISO } from './format';
import { examTimeline, followedTimeline } from './notify';
import { hasAnyScore, predictAll, predictCollege, type Prediction } from './predict';
import { rankFor, rankFromPercentile } from './scores';
import { describeTier, myScholarships } from './scholarships';
import { examsOf, streamInfo, streamOf } from './streams';
import type { AppState, Cutoff, Profile } from './types';
import { CHANCE_LABEL, matches } from './why';
import { applicationsList, SENT } from './progress';

export type StoryTone = 'blue' | 'green' | 'purple' | 'red' | 'amber';
export type StoryDo =
  | { kind: 'push'; screen: Screen }
  | { kind: 'tab'; screen: Screen }
  | { kind: 'follow'; exam: string }
  | { kind: 'state'; state: string }
  | { kind: 'prep' }
  | { kind: 'tab-in-page'; tab: string };

export interface Story {
  /** Changes when the fact changes, so a new fact shows as unseen again. */
  id: string;
  /** Under the circle on Home, or on the card on a page: two or three words. */
  label: string;
  /** Inside the circle: a number or two letters. */
  mark: string;
  tone: StoryTone;
  /** Where the fact comes from, shown as a tag: Official, Listed online, Estimate, Your profile... */
  tag?: string;
  title: string;
  body?: string;
  stat?: string;
  statSub?: string;
  /** Two numbers side by side that make the point (e.g. home-state closing vs everyone else's). */
  compare?: { label: string; value: string }[];
  /** Why it matters for the student, in a line or two. */
  why?: string;
  action?: { label: string; do: StoryDo };
}

const DAY = 86_400_000;
export const daysTo = (date: string, today = todayISO()) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);

const STATE_CODE: Record<string, string> = {
  'Andhra Pradesh': 'AP', 'Arunachal Pradesh': 'AR', Assam: 'AS', Bihar: 'BR', Chhattisgarh: 'CG', Goa: 'GA', Gujarat: 'GJ', Haryana: 'HR',
  'Himachal Pradesh': 'HP', Jharkhand: 'JH', Karnataka: 'KA', Kerala: 'KL', 'Madhya Pradesh': 'MP', Maharashtra: 'MH', Manipur: 'MN',
  Meghalaya: 'ML', Mizoram: 'MZ', Nagaland: 'NL', Odisha: 'OD', Punjab: 'PB', Rajasthan: 'RJ', Sikkim: 'SK', 'Tamil Nadu': 'TN',
  Telangana: 'TG', Tripura: 'TR', 'Uttar Pradesh': 'UP', Uttarakhand: 'UK', 'West Bengal': 'WB', Delhi: 'DL', 'Jammu and Kashmir': 'JK',
  Ladakh: 'LA', Chandigarh: 'CH', Puducherry: 'PY', Pondicherry: 'PY',
};

/** Short mark for a state ("Uttar Pradesh" -> "UP"). */
export function stateMark(state: string): string {
  if (STATE_CODE[state]) return STATE_CODE[state];
  const words = state.split(/\s+/).filter((w) => /^[A-Z]/.test(w));
  return (words.length > 1 ? words.map((w) => w[0]).join('') : state.slice(0, 2)).slice(0, 3).toUpperCase();
}

/** "Delhi quota", or "UP quota" for a long state name. */
export const quotaLabel = (state: string) => `${state.length <= 9 ? state : stateMark(state)} quota`;


/** "a Delhi student", "an Uttar Pradesh student". */
export const aState = (state: string) => `${/^[AEIOU]/i.test(state) ? 'an' : 'a'} ${state}`;

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const lakh = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

/** "One more percentile point adds N strong colleges": the student's score as the lever that moves their list most. */
export function scoreLever(p: Profile): Story | null {
  const s = p.scores['JEE Main'];
  if (!s || (!s.percentile && !s.rank)) return null;
  const now = matches(p);
  const strong = now.filter((x) => x.chance === 'Safe').length;
  let better: Profile; let what: string; let detail: string;
  if (s.percentile && !s.rank) {
    const up = Math.min(99.9, Math.round((s.percentile + 1) * 10) / 10);
    if (up <= s.percentile) return null;
    better = { ...p, scores: { ...p.scores, 'JEE Main': { ...s, percentile: up } } };
    const r1 = rankFromPercentile(s.percentile); const r2 = rankFromPercentile(up);
    what = `One more percentile point in JEE Main`;
    detail = `${s.percentile} percentile is about rank ${fmt(r1)}. ${up} percentile is about rank ${fmt(r2)}, ${fmt(r1 - r2)} places higher.`;
  } else {
    const r1 = rankFor('JEE Main', s)!;
    const r2 = Math.max(1, Math.round(r1 * 0.85));
    better = { ...p, scores: { ...p.scores, 'JEE Main': { ...s, rank: r2, percentile: undefined } } };
    what = `A 15% better JEE Main rank`;
    detail = `That is rank ${fmt(r2)} in place of ${fmt(r1)}.`;
  }
  const strong2 = matches(better).filter((x) => x.chance === 'Safe').length;
  const gain = strong2 - strong;
  if (gain < 3) return null;
  return {
    id: `lever:${strong}:${strong2}`, label: `+${gain} colleges`, mark: `+${gain}`, tone: 'green', tag: "Worked out from last year's cutoffs",
    title: `${what} adds ${gain} colleges where your chances are strong.`,
    body: detail,
    compare: [{ label: 'Strong chances now', value: fmt(strong) }, { label: 'With that one step', value: fmt(strong2) }],
    why: 'A few more marks change your list more than anything else you can do before the exam.',
    action: { label: 'Practise with the Daily 10', do: { kind: 'prep' } },
  };
}

/** Rank-based rows at one college for the student's category, by quota. */
export function quotaPairs(p: Profile, inState: (c: number) => boolean): { c: number; r: string; home: Cutoff; other: Cutoff }[] {
  const by = new Map<string, Partial<Record<'H' | 'O' | 'A', Cutoff>>>();
  for (const x of data.cutoffs) {
    if (x.k !== p.category || x.e || !inState(x.c)) continue;
    if ((routeByName.get(x.r)?.unit ?? 'rank') !== 'rank') continue;
    const k = `${x.c}|${x.r}`;
    const o = by.get(k) ?? {};
    o[x.q] = x;
    by.set(k, o);
  }
  const out: { c: number; r: string; home: Cutoff; other: Cutoff }[] = [];
  for (const [k, o] of by) {
    const other = o.O ?? o.A;
    if (o.H && other && o.H.m > other.m * 1.15) out.push({ c: Number(k.split('|')[0]), r: k.split('|')[1], home: o.H, other });
  }
  return out;
}

/** "Being from your state makes X much easier": the biggest home-state gap at a college in a state that counts the
 *  student as its own (their home state, and any the home-state check added). */
export function homeEdge(p: Profile, prefer: Set<number>): Story | null {
  const states = [...new Set([p.homeState, ...(p.alsoHome ?? [])].filter(Boolean))];
  if (!states.length) return null;
  const pairs = quotaPairs(p, (c) => states.includes(collegeById.get(c)?.state ?? ''));
  if (!pairs.length) return null;
  const score = (x: (typeof pairs)[number]) => (prefer.has(x.c) ? 10 : 0) + x.home.m / x.other.m + (collegeById.get(x.c)?.nirf ? 1 : 0);
  const best = pairs.sort((a, b) => score(b) - score(a))[0];
  const c = collegeById.get(best.c)!;
  const state = c.state;
  const n = new Set(pairs.filter((x) => collegeById.get(x.c)?.state === state).map((x) => x.c)).size;
  const route = Object.entries(STATE_ROUTE).find(([, st]) => st === state)?.[0];
  return {
    id: `edge:${best.c}:${best.r}:${best.home.m}`, label: `${quotaLabel(state)} edge`, mark: stateMark(state), tone: 'blue', tag: `${best.r} cutoffs`,
    title: `Counting as ${aState(state)} student makes ${shortName(c)} far easier to get into.`,
    body: `Last year a typical branch there closed at rank ${fmt(best.home.m)} for ${state} students, but at ${fmt(best.other.m)} for everyone else.`,
    compare: [{ label: `${state} students`, value: fmt(best.home.m) }, { label: 'Everyone else', value: fmt(best.other.m) }],
    why: `${n} college${n === 1 ? '' : 's'} in ${state} ${n === 1 ? 'has' : 'have'} a gap like this.${route ? ` Register for ${route} as well as the all-India counselling, or you miss these seats.` : ' Register for that state\'s counselling too, or you miss these seats.'}`,
    action: { label: `See colleges in ${state}`, do: { kind: 'state', state } },
  };
}

/** Before the home-state check is done: the student may count for more than one state's seats. */
export function domicileNudge(p: Profile): Story | null {
  if (p.domicile) return null;
  return {
    id: 'domicile-check', label: 'Home-state check', mark: '2+', tone: 'purple', tag: "Each state's own rules",
    title: 'You may count as a home-state student in more than one state.',
    body: 'Where you passed Class 10 and 12, and where your parents hold a domicile, count differently from state to state.',
    why: 'Home-state seats close at much easier ranks. A one-minute check finds every state that counts you, and your college lists use it.',
    action: { label: 'Check my home states', do: { kind: 'push', screen: { name: 'domicile' } } },
  };
}

/** Best value among the colleges the student can get into: the median package against the total fees. */
export function bestValue(list: Prediction[]): Story | null {
  const ok = list.filter((x) => (x.chance === 'Safe' || x.chance === 'Good') && x.college.salaryLpa && x.college.fee4yLakh && x.college.feeConf !== 'estimate');
  if (ok.length < 2) return null;
  const val = (x: Prediction) => x.college.salaryLpa! / x.college.fee4yLakh!;
  const best = [...ok].sort((a, b) => val(b) - val(a))[0];
  const c = best.college;
  const months = Math.max(1, Math.round((c.fee4yLakh! / c.salaryLpa!) * 12));
  const costly = [...ok].sort((a, b) => b.college.fee4yLakh! - a.college.fee4yLakh!)[0];
  const contrast = costly.college.id !== c.id && costly.college.fee4yLakh! > c.fee4yLakh! * 1.5
    ? ` ${shortName(costly.college)} costs ${feeAmount(costly.college.fee4yLakh!)} for a ₹${lakh(costly.college.salaryLpa!)} lakh median.` : '';
  return {
    id: `value:${c.id}`, label: 'Best value', mark: '₹', tone: 'amber', tag: c.feeConf ? `Fees: ${FEE_CONF_LABEL[c.feeConf]}` : undefined,
    title: `${shortName(c)} pays back its fees fastest of the colleges you can get into.`,
    body: `${feeAmount(c.fee4yLakh!)} in total fees, and a median package of ₹${lakh(c.salaryLpa!)} lakh a year: about ${months} months of salary.${contrast}`,
    compare: [{ label: 'Total fees', value: feeAmount(c.fee4yLakh!) }, { label: 'Median package a year', value: `₹${lakh(c.salaryLpa!)}L` }],
    why: `Your chance there: ${CHANCE_LABEL[best.chance].toLowerCase()}. Packages differ by branch, so check the branch you want.`,
    action: { label: `Open ${shortName(c)}`, do: { kind: 'push', screen: { name: 'college', id: c.id } } },
  };
}

/** A highly ranked college where the student's chance is strong and that they haven't saved yet. */
export function hiddenGem(list: Prediction[], shortlist: number[]): Story | null {
  const strong = list.filter((x) => x.chance === 'Safe' && x.college.nirf && !shortlist.includes(x.college.id));
  if (!strong.length) return null;
  const g = [...strong].sort((a, b) => a.college.nirf! - b.college.nirf!)[0];
  const saved = shortlist.map((id) => collegeById.get(id)).filter((c): c is NonNullable<typeof c> => !!c && !!c.nirf);
  const worse = saved.filter((c) => c.nirf! > g.college.nirf!).sort((a, b) => b.nirf! - a.nirf!)[0];
  return {
    id: `gem:${g.college.id}`, label: 'Hidden gem', mark: `#${g.college.nirf}`, tone: 'purple', tag: 'NIRF rank and your score',
    title: `${shortName(g.college)} is ranked #${g.college.nirf} in India, and your chance there is strong.`,
    body: worse ? `That is above ${shortName(worse)} on your shortlist, ranked #${worse.nirf}.` : `It isn't on your shortlist yet.`,
    compare: g.college.salaryLpa ? [{ label: 'NIRF rank', value: `#${g.college.nirf}` }, { label: 'Median package', value: `₹${lakh(g.college.salaryLpa)}L` }] : undefined,
    why: 'Strong colleges outside the famous names often close at easier ranks, because fewer students look at them.',
    action: { label: `Open ${shortName(g.college)}`, do: { kind: 'push', screen: { name: 'college', id: g.college.id } } },
  };
}

/** "Every college you applied to is a stretch": the student's applications, checked against their chances. */
export function applicationSpread(p: Profile): Story | null {
  const sent = applicationsList(p).filter((a) => SENT.includes(a.status) && a.status !== 'rejected');
  if (sent.length < 2) return null;
  const chances = sent.map((a) => predictCollege(p, a.c)?.chance ?? null);
  const known = chances.filter((x): x is NonNullable<typeof x> => !!x);
  if (known.length < 2) return null;
  const safe = known.filter((x) => x === 'Safe').length;
  const risky = known.filter((x) => x === 'Reach' || x === 'Unlikely').length;
  if (safe > 0 || risky < 2) return null;
  return {
    id: `spread:${sent.length}:${risky}`, label: 'Your applications', mark: `${risky}/${known.length}`, tone: 'red', tag: 'Your applications and last year\'s cutoffs',
    title: `${risky} of the ${known.length} colleges you applied to are a stretch for you, and none is a strong chance.`,
    compare: [{ label: 'Stretch or unlikely', value: String(risky) }, { label: 'Strong chances', value: '0' }],
    why: 'Students who apply only to stretch colleges often end up with no seat. One or two strong-chance colleges keep you safe.',
    action: { label: 'See my strong chances', do: { kind: 'tab', screen: { name: 'colleges', mode: 'foryou' } } },
  };
}

/** A few insights for Home, each worked out for this student: the ones the data supports, strongest first. */
export function homeStories(s: AppState, prepToday: number | null, today = todayISO()): Story[] {
  const p = s.profile;
  if (!p) return [];
  const out: Story[] = [];
  const stream = streamOf(p);
  const following = s.follows.exams.length + s.follows.colleges.length > 0;
  const main = streamInfo(stream).main[0];
  const list = hasAnyScore(p) ? matches(p) : [];

  // A form closing within a week comes first: missing it closes a door.
  const dates = (following ? followedTimeline(s, today) : examTimeline(main)).filter((i) => i.date >= today);
  const closing = dates.find((i) => i.kind === 'apply_close' && daysTo(i.date, today) <= 7);
  if (closing) {
    const d = daysTo(closing.date, today);
    out.push({
      id: `close:${closing.key}:${closing.date}`, label: d <= 0 ? 'Closes today' : `${d} days left`, mark: `${Math.max(d, 0)}d`, tone: 'red',
      tag: closing.conf === 'exact' ? 'Official date' : 'Expected date',
      title: `${closing.title} ${d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}.`,
      body: `${EVENT_KIND[closing.kind] ?? 'Date'}: ${fmtDate(closing.date)}. After this, the colleges that take ${closing.exam ?? 'this exam'} are closed to you this year.`,
      action: closing.exam ? { label: `Open ${closing.exam} dates`, do: { kind: 'push', screen: { name: 'exam', exam: closing.exam } } } : undefined,
    });
  }

  const spread = applicationSpread(p);
  if (spread) out.push(spread);
  const lever = scoreLever(p);
  if (lever) out.push(lever);
  const edge = homeEdge(p, new Set([...s.shortlist, ...list.map((x) => x.college.id)]));
  if (edge) out.push(edge);
  const nudge = domicileNudge(p);
  if (nudge) out.push(nudge);
  const value = bestValue(list);
  if (value) out.push(value);
  const gem = hiddenGem(list, s.shortlist);
  if (gem) out.push(gem);

  // Money the student qualifies for, with how much.
  const reachable = list.length ? predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id) : [];
  const yes = myScholarships(p, s, reachable).filter((r) => r.verdict === 'Eligible' && r.best);
  if (yes.length && out.length < 5) {
    const top = yes[0];
    out.push({
      id: `sch:${top.s.id}:${yes.length}`, label: 'Money for you', mark: '₹', tone: 'green', tag: 'Checked against your profile',
      title: `You qualify for ${top.s.name}: ${describeTier(top.best!.tier)}.`,
      body: yes.length > 1 ? `And ${yes.length - 1} more scheme${yes.length === 2 ? '' : 's'} you qualify for.` : undefined,
      why: 'Most students never apply for schemes they qualify for. Each one has its own form and dates.',
      action: { label: 'See my scholarships', do: { kind: 'push', screen: { name: 'scholarships' } } },
    });
  }

  // Fewer exams picked than the stream offers: more ways in, only when nothing stronger is there.
  if (out.length < 3) {
    const picked = new Set(Object.keys(p.scores ?? {}));
    const known = new Set(data.exams.map((e) => e.name));
    const others = examsOf(stream).filter((e) => !picked.has(e) && known.has(e));
    if (others.length >= 2) {
      out.push({
        id: `exams:${others.length}`, label: 'More ways in', mark: `+${others.length}`, tone: 'purple',
        title: `${others.length} more ${streamInfo(stream).label.toLowerCase()} exams could open other colleges for you.`,
        body: `${others.slice(0, 3).join(', ')} and more.`,
        why: 'Each exam is a separate way in, so one bad exam day doesn\'t decide your year.',
        action: { label: 'See the exams', do: { kind: 'tab', screen: { name: 'exams' } } },
      });
    }
  }
  void prepToday;
  return out.slice(0, 5);
}
