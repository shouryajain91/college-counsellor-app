// The "New for you" stories on the new-look Home (lib/newUx.ts): a few short facts worked out from the student's own
// profile and the app's data, each with where it comes from and one thing to do next. Nothing here is invented:
// a story shows only when the app has the data behind it.
import type { Screen } from '../components/ui';
import { data } from './data';
import { domicileRule } from './domicile';
import { EVENT_KIND, fmtDate, todayISO } from './format';
import { examTimeline, followedTimeline } from './notify';
import { hasAnyScore, predictAll } from './predict';
import { anyExpected } from './scores';
import { myScholarships } from './scholarships';
import { stateSeatsOf } from './stateSeats';
import { examsOf, streamInfo, streamOf } from './streams';
import type { AppState } from './types';
import { matches } from './why';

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
  action?: { label: string; do: StoryDo };
}

const DAY = 86_400_000;
export const daysTo = (date: string, today = todayISO()) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);

const CONF_TAG: Record<string, string> = { official: 'Official rule', mixed: 'Official and other sites', aggregator: 'Listed online' };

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

/** The first sentence of a longer text, so a story stays short. */
function firstSentence(t: string, max = 200): string {
  const m = t.match(/^.*?[.!?](\s|$)/);
  const s = (m ? m[0] : t).trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Stories for Home, most pressing first. prepToday: Daily 10 questions done today, or null when Prep isn't there. */
export function homeStories(s: AppState, prepToday: number | null, today = todayISO()): Story[] {
  const p = s.profile;
  if (!p) return [];
  const out: Story[] = [];
  const stream = streamOf(p);
  const following = s.follows.exams.length + s.follows.colleges.length > 0;
  const main = streamInfo(stream).main[0];

  // 1. The next date within six weeks for what the student follows (or their stream's main exam).
  const dates = (following ? followedTimeline(s, today) : examTimeline(main)).filter((i) => i.date >= today);
  const soon = dates.find((i) => daysTo(i.date, today) <= 45);
  if (soon) {
    const d = daysTo(soon.date, today);
    const when = d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
    const followed = !!soon.exam && s.follows.exams.includes(soon.exam);
    out.push({
      id: `date:${soon.key}:${soon.date}`, label: d <= 0 ? 'Today' : `${d} days left`, mark: d <= 0 ? '!' : `${d}d`, tone: d <= 14 ? 'red' : 'amber',
      tag: soon.conf === 'exact' ? 'Official date' : 'Expected date',
      title: `${soon.title} ${when}`,
      body: `${EVENT_KIND[soon.kind] ?? 'Date'}: ${fmtDate(soon.date)}.${soon.conf === 'exact' ? '' : ' This date is worked out from last year, so it may move.'}`,
      action: soon.exam
        ? followed ? { label: `Open ${soon.exam} dates`, do: { kind: 'push', screen: { name: 'exam', exam: soon.exam } } }
          : { label: `Remind me about ${soon.exam}`, do: { kind: 'follow', exam: soon.exam } }
        : undefined,
    });
  }

  // 2. Home-state seats: the state's rule, and how many of its colleges keep seats for its students.
  const rule = p.homeState ? domicileRule(p.homeState, p) : null;
  if (rule) {
    const n = data.colleges.filter((c) => c.state === p.homeState && stateSeatsOf(c.id)).length;
    if (n > 0) {
      const way = rule.rule.ways[0];
      out.push({
        id: `quota:${p.homeState}:${n}`, label: quotaLabel(p.homeState), mark: stateMark(p.homeState), tone: 'blue',
        tag: CONF_TAG[rule.rule.conf] ?? 'Listed online',
        title: `You may count as a ${p.homeState} student for its home-state seats.`,
        body: way ? firstSentence(way) : undefined,
        stat: String(n), statSub: `colleges in ${p.homeState} keep seats for its students`,
        action: { label: `See colleges in ${p.homeState}`, do: { kind: 'state', state: p.homeState } },
      });
    }
  }

  // 3. Where the student's score (or expected score) gets them in.
  if (hasAnyScore(p)) {
    const top = matches(p);
    const safe = top.filter((x) => x.chance === 'Safe').length;
    const good = top.filter((x) => x.chance === 'Good').length;
    const reach = top.filter((x) => x.chance === 'Reach').length;
    if (top.length) {
      out.push({
        id: `match:${safe}:${good}:${reach}`, label: `${top.length} matches`, mark: String(top.length), tone: 'green',
        tag: anyExpected(p) ? 'From your expected score' : 'From your score',
        title: safe ? `${safe} college${safe === 1 ? '' : 's'} where your chances are strong.` : `${top.length} colleges are within reach.`,
        body: `${good} more look good and ${reach} are a stretch, going by last year's closing ranks.`,
        stat: String(top.length), statSub: 'colleges that match you',
        action: { label: 'See my matches', do: { kind: 'tab', screen: { name: 'colleges', mode: 'foryou' } } },
      });
    }
  }

  // 4. Scholarships the student qualifies for, or might once income and marks are added.
  const reachable = hasAnyScore(p) ? predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id) : [];
  const sch = myScholarships(p, s, reachable);
  const yes = sch.filter((r) => r.verdict === 'Eligible');
  const maybe = sch.filter((r) => r.verdict === 'Possibly');
  if (yes.length) {
    out.push({
      id: `sch:${yes.length}`, label: `${yes.length} scholarship${yes.length === 1 ? '' : 's'}`, mark: '₹', tone: 'green', tag: 'Checked against your profile',
      title: `You qualify for ${yes.length} scholarship${yes.length === 1 ? '' : 's'}.`,
      body: `${yes.slice(0, 2).map((r) => r.s.name).join(' and ')}${yes.length > 2 ? `, and ${yes.length - 2} more` : ''}.`,
      action: { label: 'See my scholarships', do: { kind: 'push', screen: { name: 'scholarships' } } },
    });
  } else if (maybe.length) {
    out.push({
      id: `sch-maybe:${maybe.length}`, label: 'Scholarships', mark: '₹', tone: 'green', tag: 'Possibly',
      title: `${maybe.length} scholarship${maybe.length === 1 ? '' : 's'} might fit you.`,
      body: 'Add your family income and Class 12 marks and the app checks each one for you.',
      action: { label: 'See the scholarships', do: { kind: 'push', screen: { name: 'scholarships' } } },
    });
  }

  // 5. Other exams in the stream the student hasn't picked: more ways in.
  const picked = new Set(Object.keys(p.scores ?? {}));
  const known = new Set(data.exams.map((e) => e.name));
  const others = examsOf(stream).filter((e) => !picked.has(e) && known.has(e));
  if (others.length >= 2) {
    out.push({
      id: `exams:${others.length}`, label: 'More exams', mark: `+${others.length}`, tone: 'purple',
      title: `${others.length} more ${streamInfo(stream).label.toLowerCase()} exams could open other colleges for you.`,
      body: `${others.slice(0, 3).join(', ')} and more. Taking more than one exam gives you more than one way in.`,
      action: { label: 'See the exams', do: { kind: 'tab', screen: { name: 'exams' } } },
    });
  }

  // 6. Today's practice.
  if (prepToday != null) {
    const done = prepToday >= 10;
    out.push({
      id: `prep:${today}:${Math.min(prepToday, 10)}`, label: 'Daily 10', mark: done ? '10' : `${prepToday}/10`, tone: 'amber', tag: 'Your progress',
      title: done ? 'Daily 10 done today. Nice work!' : prepToday ? `${prepToday} of today's 10 questions done.` : "Today's 10 practice questions are ready.",
      body: 'Ten questions a day, each with a full solution, keeps your exam practice steady.',
      action: done ? undefined : { label: prepToday ? 'Finish the Daily 10' : 'Start the Daily 10', do: { kind: 'prep' } },
    });
  }
  return out;
}
