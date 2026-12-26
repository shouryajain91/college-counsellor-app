// CC v2 Home: one "Did you know?" story for each of the three products at the top of Home (lib/homePlan.ts), in the
// same order. A product with a date in the next 14 days tells that date; otherwise it tells the strongest fact the
// app has for that product. Nothing is made up: each story shows only what the data behind it says.
import { examByName } from './data';
import { dateSure, EVENT_KIND, examDateConf, fmtDate, todayISO } from './format';
import { daysBetween, PRODUCT_NAME, SOON_DAYS, URGENT_DAYS, whenWords, type HomePlan, type Moment, type Product } from './homePlan';
import { hasAnyScore, predictAll } from './predict';
import { describeTier, evalAll, myScholarships } from './scholarships';
import { applicationSpread, bestValue, domicileNudge, hiddenGem, homeEdge, scoreLever, type Story } from './stories';
import { examsOf, streamInfo, streamOf } from './streams';
import type { AppState } from './types';
import { matches } from './why';

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
/** A label that already names its own date ("city slip releasing on December 30") gets no "today" or "in 4 days". */
export const namesADate = (label: string) => /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d|\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(label);

/** A date as a story: what closes or happens, when, and why it matters. */
export function momentStory(m: Moment, product: Product, today = todayISO()): Story {
  const d = Math.max(0, daysBetween(m.date, today));
  const urgent = d <= URGENT_DAYS;
  const closes = m.kind === 'apply_close' || m.kind === 'college_apply_close' || m.kind === 'choice_close' || m.kind === 'fee_close';
  const why = closes
    ? `After this date the form is shut for this year, and so are the seats that come through it.${m.mine ? '' : ` ${m.why ?? ''}, and it isn't on your list yet.`}`
    : m.kind === 'exam' ? 'Every day of practice before the exam counts more than any day after it.'
      : m.kind === 'apply_open' ? 'Forms filled early leave time to fix mistakes before the last day.'
        : 'Knowing the date lets you plan the steps around it.';
  return {
    id: `m:${m.key}:${m.date}`, label: PRODUCT_NAME[product], mark: d === 0 ? 'Now' : `${d}d`, tone: urgent ? 'red' : 'amber',
    tag: m.tentative ? 'Expected date' : { confirmed: 'Official date', tentative: 'Tentative date', expected: 'Expected date' }[dateSure(m.conf)],
    title: namesADate(m.title) ? `${m.title}.` : `${m.title} ${whenWords(m.date, today)}.`,
    body: `${EVENT_KIND[m.kind] ?? 'Date'}: ${fmtDate(m.date)}.${m.tentative ? ' Worked out from last year, so check the college\'s own site.' : ''}`,
    why: why.trim(),
    action: m.exam ? { label: `Open ${m.exam} dates`, do: { kind: 'push', screen: { name: 'exam', exam: m.exam } } }
      : m.college ? { label: 'Open the college', do: { kind: 'push', screen: { name: 'college', id: m.college } } } : undefined,
  };
}

function prepStory(s: AppState, plan: HomePlan, prepToday: number | null, today: string): Story | null {
  const p = s.profile!;
  const lever = scoreLever(p);
  if (lever) return { ...lever, label: PRODUCT_NAME.prep };
  if (!plan.mainDay || plan.mainDay < today) return null;
  const d = daysBetween(plan.mainDay, today);
  const e = examByName.get(plan.main);
  const sure = e ? dateSure(examDateConf(e, 'exam')) : 'expected';
  return {
    id: `prep:${plan.main}:${d}`, label: PRODUCT_NAME.prep, mark: `${d}d`, tone: d <= 45 ? 'red' : 'blue', tag: { confirmed: 'Official date', tentative: 'Tentative date', expected: 'Expected date' }[sure],
    title: `${fmt(d)} days to ${plan.main}. Ten questions a day from today is ${fmt(d * 10)} questions before it.`,
    body: prepToday == null ? undefined : prepToday >= 10 ? 'You have done today\'s ten.' : prepToday ? `You have done ${prepToday} of today's ten.` : 'You haven\'t started today\'s ten yet.',
    why: 'Students who practise a little every day go into the exam having seen most question types. Others taking the same exam are practising today.',
    action: { label: 'Practise now', do: { kind: 'prep' } },
  };
}

function scholarshipStory(s: AppState): Story | null {
  const p = s.profile!;
  const list = hasAnyScore(p) ? matches(p) : [];
  const reachable = list.length ? predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id) : [];
  const yes = myScholarships(p, s, reachable).filter((r) => r.verdict === 'Eligible' && r.best);
  if (yes.length) {
    const top = yes[0];
    return {
      id: `sch:${top.s.id}:${yes.length}`, label: PRODUCT_NAME.scholarships, mark: '₹', tone: 'green', tag: 'Checked against your profile',
      title: `You qualify for ${top.s.name}: ${describeTier(top.best!.tier)}.`,
      body: yes.length > 1 ? `And ${yes.length - 1} more scheme${yes.length === 2 ? '' : 's'} you qualify for.` : undefined,
      why: 'Many students never apply for schemes they qualify for, and pay more than they need to. Each scheme has its own form and dates.',
      action: { label: 'See my scholarships', do: { kind: 'push', screen: { name: 'scholarships' } } },
    };
  }
  const maybe = evalAll(p).filter((r) => r.verdict === 'Possibly').length;
  if (!maybe) return null;
  return {
    id: `sch-maybe:${maybe}`, label: PRODUCT_NAME.scholarships, mark: `${maybe}`, tone: 'green', tag: 'Checked against your profile',
    title: `You may qualify for ${maybe} scholarships. A few answers settle it.`,
    why: 'Students who don\'t check often pay full fees for a seat that could cost much less.',
    action: { label: 'Check my scholarships', do: { kind: 'push', screen: { name: 'scholarships' } } },
  };
}

function counsellorStory(s: AppState, plan: HomePlan): Story {
  const p = s.profile!;
  const state = p.homeState;
  const ask = plan.stage === 'before'
    ? `Which exams besides ${plan.main} should I take for the colleges I want?`
    : plan.stage === 'between'
      ? `What should I do while I wait for my ${plan.main} result?`
      : `Which colleges can I get with my ${plan.main} result${state ? ` in ${state}` : ''}?`;
  return {
    id: `ask:${plan.stage}:${plan.main}`, label: PRODUCT_NAME.counsellor, mark: 'Ask', tone: 'purple', tag: 'Your counsellor, any time',
    title: `Ask the counsellor: "${ask}"`,
    body: 'It knows your exams, your scores and your shortlist, so the answer is about you.',
    why: plan.stage === 'after' ? 'Right after results, the order you fill choices in decides which seat you get.' : 'A quick question now can save a missed form or a wrong exam later.',
    action: { label: 'Ask this', do: { kind: 'push', screen: { name: 'chat', prompt: ask } } },
  };
}

function examsStory(s: AppState): Story | null {
  const p = s.profile!;
  const stream = streamOf(p);
  const picked = new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams]);
  const others = examsOf(stream).filter((e) => !picked.has(e) && examByName.has(e));
  if (others.length < 2) return null;
  return {
    id: `exams:${others.length}`, label: PRODUCT_NAME.exams, mark: `+${others.length}`, tone: 'purple',
    title: `${others.length} more ${streamInfo(stream).label.toLowerCase()} exams could open other colleges for you.`,
    body: `${others.slice(0, 3).join(', ')} and more.`,
    why: 'Each exam is a separate way in, so one bad exam day doesn\'t decide your year.',
    action: { label: 'See the exams', do: { kind: 'tab', screen: { name: 'exams' } } },
  };
}

function collegesStory(s: AppState): Story | null {
  const p = s.profile!;
  const list = hasAnyScore(p) ? matches(p) : [];
  return applicationSpread(p) ?? homeEdge(p, new Set([...s.shortlist, ...list.map((x) => x.college.id)])) ?? hiddenGem(list, s.shortlist)
    ?? bestValue(list) ?? domicileNudge(p);
}

/** The story for one product: its date if one is close, else its strongest fact. */
export function productStory(product: Product, s: AppState, plan: HomePlan, prepToday: number | null, today = todayISO()): Story | null {
  const m = plan.next[product];
  if (m && daysBetween(m.date, today) <= SOON_DAYS) return momentStory(m, product, today);
  const st = product === 'prep' ? prepStory(s, plan, prepToday, today)
    : product === 'scholarships' ? scholarshipStory(s)
      : product === 'counsellor' ? counsellorStory(s, plan)
        : product === 'exams' ? examsStory(s)
          : collegesStory(s);
  if (st) return { ...st, label: PRODUCT_NAME[product] };
  return m ? momentStory(m, product, today) : null;
}

/** One story for each of the top three products, in their order. */
export function topStories(s: AppState, plan: HomePlan, prepToday: number | null, today = todayISO()): { product: Product; story: Story }[] {
  const out: { product: Product; story: Story }[] = [];
  for (const product of plan.order.slice(0, 3)) {
    const story = productStory(product, s, plan, prepToday, today);
    if (story) out.push({ product, story });
  }
  return out;
}
