import { nirfOf, nirfSortKey } from './nirf';
import { feeWords, fmtYears } from './fees';
import { data } from './data';
import { CHANCE_ORDER, homeStates, predictAll, type Prediction } from './predict';
import { describeTier, evalScholarship } from './scholarships';
import { streamInfo, streamOf, wantsHeadline } from './streams';
import { listedStream, sectionFor } from './pool';
import type { Chance, College, Profile } from './types';
import { admissionGuide, minClass12, type AdmissionGuide, type GuideNumber } from './admission';
import { chanceFor, softenChance } from './predict';
import { noCutoffNote } from './estimate';
import { rankFor } from './scores';

export type Tone = 'good' | 'neutral' | 'warn';
export interface Reason { kind: 'chance' | 'branch' | 'budget' | 'home' | 'rank' | 'salary' | 'placement' | 'scholarship' | 'admission'; tone: Tone; text: string }

export const CHANCE_LABEL: Record<Chance, string> = { Safe: 'Strong chance', Good: 'Good chance', Reach: 'Stretch', Unlikely: 'Unlikely' };

const n = (x: number) => x.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const QUOTA: Record<string, string> = { A: '', H: ' for home-state seats', O: ' for other-state seats' };
/** The word for one programme at a college: branch for engineering, course for the rest. */
export const courseWord = (p: Profile | null) => (streamOf(p) === 'Engineering' ? 'branch' : 'course');

/** What each group of matches means, in one short line under its heading on the Colleges tab. */
export const CHANCE_MEANS: Record<Chance, string> = {
  Safe: "Comfortably inside last year's cutoff.",
  Good: "Just inside last year's cutoff.",
  Reach: "Just outside last year's cutoff. Possible if seats go further this year.",
  Unlikely: "Well outside last year's cutoff.",
};

/** The course a card's chance is for, so a card never leaves the student asking "which course?" (tester, 21 Dec).
 *  The chance is for a typical course at the college, unless only some course there is within reach. note gives the
 *  student's own course when its chance differs. */
export function chanceCourse(profile: Profile, pred: Prediction): { course: string; note: string | null } {
  const word = courseWord(profile);
  const most = `Most ${word === 'branch' ? 'branches' : 'courses'}`;
  if (pred.someCourse) return { course: pred.anyName ?? `Some ${word}`, note: null };
  if (pred.cseChance) {
    // The stream's main course (Computer Science, MBBS...), by its exact name when known.
    const head = pred.cseName ?? streamInfo(streamOf(profile)).headline.label;
    if (pred.cseChance === pred.chance) return { course: head, note: null };
    return { course: most, note: wantsHeadline(profile) || pred.cseName ? `${head}: ${CHANCE_LABEL[pred.cseChance].toLowerCase()}` : null };
  }
  // One course at the college: its easiest closing is its typical one.
  return { course: pred.anyName && pred.anyClosing === pred.closing ? pred.anyName : most, note: null };
}

function chanceReason(p: Pick<Prediction, 'unit' | 'mine' | 'closing' | 'chance' | 'expected' | 'quota' | 'category' | 'estimated'>, word = 'branch'): Reason {
  const your = p.expected ? 'Your expected' : 'Your';
  const seats = `${p.category !== 'OPEN' ? ` (${p.category} seats)` : ''}${QUOTA[p.quota] ?? ''}`;
  if (p.estimated) {
    // No published number here: say it is our estimate, and that the chance is shown one step lower for it.
    const what = p.unit === 'rank' ? 'rank' : p.unit === 'pct' ? 'percentile' : p.unit === 'mark' ? 'cutoff mark' : 'score';
    const inside = p.unit === 'rank' ? p.mine <= p.closing : p.mine >= p.closing;
    const est = `${p.unit === 'rank' ? 'rank ' : ''}${n(p.closing)}`;
    return {
      kind: 'chance', tone: inside ? 'neutral' : 'warn',
      text: `No closing ${what} is published here${seats}, so this is our estimate: about ${est}. ${your} ${what} ${n(p.mine)} is ${inside ? 'inside' : 'past'} it. Estimates can be well off, so the chance shown is one step lower.`,
    };
  }
  if (p.unit === 'rank') {
    const gap = Math.round(Math.abs(1 - p.mine / p.closing) * 100);
    if (p.chance === 'Safe') return { kind: 'chance', tone: 'good', text: `${your} rank ${n(p.mine)} is ${gap}% inside the rank where a typical ${word} here closed last year (${n(p.closing)}${seats}).` };
    if (p.chance === 'Good') return { kind: 'chance', tone: 'good', text: `${your} rank ${n(p.mine)} is just inside the rank where a typical ${word} here closed last year (${n(p.closing)}${seats}).` };
    if (p.chance === 'Reach') return { kind: 'chance', tone: 'neutral', text: `A typical ${word} here closed at rank ${n(p.closing)}${seats} last year, ${gap}% ahead of your ${n(p.mine)}. Seats often open up in later rounds.` };
    return { kind: 'chance', tone: 'warn', text: `A typical ${word} here closed at rank ${n(p.closing)}${seats} last year, well ahead of your ${n(p.mine)}.` };
  }
  const what = p.unit === 'pct' ? 'percentile' : p.unit === 'mark' ? 'cutoff mark' : 'score';
  const diff = p.mine - p.closing;
  if (diff >= 0) return { kind: 'chance', tone: 'good', text: `${your} ${what} ${n(p.mine)} is ${n(diff)} above where a typical ${word} here closed last year (${n(p.closing)}${seats}).` };
  return { kind: 'chance', tone: p.chance === 'Reach' ? 'neutral' : 'warn', text: `A typical ${word} here closed at ${n(p.closing)}${seats} last year, ${n(-diff)} above your ${n(p.mine)}.` };
}

/** When the typical ${word} is a stretch but some branch is within reach, say so. */
function anyBranchReason(p: Prediction, word: string): Reason | null {
  if (CHANCE_ORDER.indexOf(p.anyChance) >= CHANCE_ORDER.indexOf(p.chance)) return null;
  if (p.anyChance !== 'Safe' && p.anyChance !== 'Good') return null;
  const closed = p.unit === 'rank' ? `rank ${n(p.anyClosing)}` : n(p.anyClosing);
  const which = p.anyName ? `, ${p.anyName},` : '';
  return { kind: 'branch', tone: 'good', text: `You'd likely still get some ${word} here: the easiest one${which} closed at ${closed}.` };
}

/** Plain reasons why a college fits (or doesn't fit) this student, most important first. */
export function whyFits(profile: Profile, pred: Prediction): Reason[] {
  const c = pred.college;
  const word = courseWord(profile);
  const stream = streamOf(profile);
  const headLabel = streamInfo(stream).headline.label;
  const out: Reason[] = [chanceReason(pred, word)];
  const anyR = pred.estimated ? null : anyBranchReason(pred, word);
  if (anyR && !(wantsHeadline(profile) && pred.cseChance && (pred.cseChance === 'Safe' || pred.cseChance === 'Good'))) out.push(anyR);

  if (wantsHeadline(profile) && pred.cseClosing != null && pred.cseChance && !pred.estimated) {
    const closed = pred.unit === 'rank' ? `rank ${n(pred.cseClosing)}` : n(pred.cseClosing);
    // Name the exact course, so "Computer Science" never hides which programme the number is for.
    const head = pred.cseName ?? headLabel;
    const tone: Tone = pred.cseChance === 'Unlikely' ? 'warn' : pred.cseChance === 'Reach' ? 'neutral' : 'good';
    const text =
      pred.cseChance === 'Safe' || pred.cseChance === 'Good'
        ? `${head} is within reach too: it closed at ${closed}.`
        : pred.cseChance === 'Reach'
          ? `${head} is a stretch: it closed at ${closed}.`
          : `${head} closed at ${closed}, out of reach, so you'd likely get another ${word} here.`;
    out.push({ kind: 'branch', tone, text });
  }

  out.push(...collegeReasons(profile, c));
  return out;
}

/** What suits the student about a college apart from getting in: fees against their budget, home state, NIRF, pay,
 *  placements and a scholarship they may get. Shared by colleges with and without a cutoff. */
export function collegeReasons(profile: Profile, c: College): Reason[] {
  const stream = streamOf(profile);
  const out: Reason[] = [];
  const yrs = c.feeYears ?? (stream === 'Engineering' || stream === 'Design' ? 4 : null);
  const years = yrs ? ` for ${fmtYears(yrs)} years` : ' in all';
  if (c.fee4yLakh != null) {
    // An estimate says so, so a student never plans around it as a quoted fee.
    const about = c.feeConf === 'estimate' ? 'an estimated' : 'about';
    const amt = feeWords(c.fee4yLakh);
    if (profile.budgetLakh) {
      out.push(
        c.fee4yLakh <= profile.budgetLakh
          ? { kind: 'budget', tone: 'good', text: `Fees of ${about} ${amt}${years} fit your ₹${profile.budgetLakh} lakh budget.` }
          : { kind: 'budget', tone: 'warn', text: `Fees of ${about} ${amt} are above your ₹${profile.budgetLakh} lakh budget.` },
      );
    } else if (c.fee4yLakh <= 6) {
      out.push({ kind: 'budget', tone: 'good', text: `Low fees: ${about} ${amt}${years}.` });
    }
  }

  if (homeStates(profile).includes(c.state)) out.push({ kind: 'home', tone: 'good', text: c.state === profile.homeState ? `It's in ${c.state}, your home state.` : `It's in ${c.state}, where you count as a home-state student.` });
  const nr = nirfOf(c.id, stream);
  if (nr && !nr.otherList && nr.rank != null && nr.rank <= 100) out.push({ kind: 'rank', tone: 'good', text: `Ranked #${nr.rank} in India for ${nr.list === 'College' ? 'colleges' : nr.list.toLowerCase()} (NIRF ${nr.year}).` });
  if (c.salaryLpa != null) out.push({ kind: 'salary', tone: c.salaryLpa >= 8 ? 'good' : 'neutral', text: `Median package of ₹${n(c.salaryLpa)} lakh a year.` });
  if (c.placementPct != null && c.placementPct >= 80) out.push({ kind: 'placement', tone: 'good', text: `${n(c.placementPct)}% of students get placed.` });

  for (const s of data.scholarships.filter((x) => x.college_ids?.includes(c.id))) {
    const r = evalScholarship(s, profile);
    if (r.verdict !== 'Not eligible' && r.best) {
      out.push({ kind: 'scholarship', tone: 'good', text: `You may get the ${s.name}: ${describeTier(r.best.tier).toLowerCase()}.` });
      break;
    }
  }
  return out;
}

const strip = (t: string) => t.replace(/\s*\(.*\)$/, '').trim();

/** The student's rank in one of the college's tests set against the easiest closing rank reported for it (education
 *  sites, never a cutoff): one step lower than the same gap would give, and never Safe. */
export function roughFit(g: AdmissionGuide, p: Profile): { chance: Chance; ref: GuideNumber; rank: number; test: string } | null {
  let best: { chance: Chance; ref: GuideNumber; rank: number; test: string } | null = null;
  for (const test of new Set(g.numbers.map((x) => strip(x.test)))) {
    const rank = rankFor(test, p.scores[test]);
    if (!rank) continue;
    const refs = g.numbers.filter((x) => strip(x.test) === test && x.unit === 'rank' && /closing/i.test(x.what) && !/exempt|scholarship/i.test(x.what));
    if (!refs.length) continue;
    const ref = refs.reduce((a, b) => (b.value > a.value ? b : a));
    const chance = softenChance(chanceFor('rank', rank, ref.value), 'model');
    if (!best || CHANCE_ORDER.indexOf(chance) < CHANCE_ORDER.indexOf(best.chance)) best = { chance, ref, rank, test };
  }
  return best;
}

/** "Why it fits you" for a college that publishes no cutoff (Shourya, 19 Dec): say plainly that there is none, then
 *  what the app can still say: how it picks, the student's score against any reported closing rank, its tests and
 *  class 12 rule, and the reasons that don't depend on getting in. */
export function fitsWithoutCutoff(profile: Profile, c: College, appExams: string[]): { lead: string; reasons: Reason[] } {
  // The guide was written for the section the college is listed in, not for its others.
  const g = sectionFor(c.id, streamOf(profile)) === listedStream(c.id) ? admissionGuide(c.id) : null;
  const out: Reason[] = [];
  let lead: string;
  if (g) {
    lead = `This college publishes no cutoff, so we can't give you a chance here. ${g.how}`;
    const rough = roughFit(g, profile);
    if (rough) {
      const tone: Tone = rough.chance === 'Unlikely' ? 'warn' : rough.chance === 'Reach' ? 'neutral' : 'good';
      const said = rough.chance === 'Unlikely' ? 'looks out of reach' : rough.chance === 'Reach' ? 'makes it a stretch' : 'looks within reach';
      out.push({ kind: 'chance', tone, text: `Education sites report the easiest ${rough.test} closing rank here at about ${n(rough.ref.value)}. Your rank of ${n(rough.rank)} ${said} on that rough guide.` });
    } else if (g.guide) {
      out.push({ kind: 'chance', tone: 'neutral', text: `Rough guide, not a cutoff: ${g.guide}` });
    }
    const have = g.tests.map(strip).filter((t) => rankFor(t, profile.scores[t]) || profile.scores[t]);
    const own = g.tests.map(strip).filter((t) => !/^(JEE|CUET|SAT|Class 12|NEET|MHT|State|Olympiad)/i.test(t));
    if (have.length) out.push({ kind: 'admission', tone: 'good', text: `You've added a ${listWords(have)} score, which it uses to pick students.` });
    else if (own.length) out.push({ kind: 'admission', tone: 'neutral', text: `You'd need to take ${own[0]}, its own test${g.tests.length > 1 ? ', or one of the other ways in it accepts' : ''}.` });
    if (g.interview) out.push({ kind: 'admission', tone: 'neutral', text: 'There is an interview as well, so marks alone don\'t decide it.' });
    const min = minClass12(g);
    if (min) {
      out.push(profile.class12Pct == null
        ? { kind: 'admission', tone: 'neutral', text: `It asks for at least ${min}% in class 12.` }
        : profile.class12Pct >= min
          ? { kind: 'admission', tone: 'good', text: `Your ${n(profile.class12Pct)}% in class 12 meets its ${min}% minimum.` }
          : { kind: 'admission', tone: 'warn', text: `It asks for ${min}% in class 12, above your ${n(profile.class12Pct)}%. Check the subjects it counts.` });
    }
  } else {
    lead = noCutoffNote(c.id, appExams);
    const have = appExams.filter((e) => profile.scores[e]);
    if (have.length) out.push({ kind: 'admission', tone: 'good', text: `It admits through ${listWords(have)}, which you've added a score for.` });
  }
  out.push(...collegeReasons(profile, c));
  return { lead, reasons: out };
}

const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/** The best few reasons for a list card: the chance first, then anything that warns, then the strongest positives. */
export function topReasons(profile: Profile, pred: Prediction, max = 3): Reason[] {
  const all = whyFits(profile, pred);
  const [first, ...rest] = all;
  const order: Reason['kind'][] = ['branch', 'budget', 'scholarship', 'home', 'rank', 'salary', 'placement'];
  rest.sort((a, b) => (a.tone === 'warn' ? -1 : 0) - (b.tone === 'warn' ? -1 : 0) || order.indexOf(a.kind) - order.indexOf(b.kind));
  return [first, ...rest].slice(0, max);
}

/** How well a college suits the student apart from the chance of getting in. Higher is better. */
export function fitScore(profile: Profile, pred: Prediction): number {
  const c = pred.college;
  let s = 0;
  const rank = nirfSortKey(c.id, streamOf(profile));
  if (rank < 999) s += Math.max(0, 200 - rank) / 4;
  if (c.salaryLpa != null) s += Math.min(c.salaryLpa, 30) * 1.5;
  if (profile.budgetLakh && c.fee4yLakh != null) s += c.fee4yLakh <= profile.budgetLakh ? 15 : -25;
  if (wantsHeadline(profile) && pred.cseChance) s += pred.cseChance === 'Safe' || pred.cseChance === 'Good' ? 20 : pred.cseChance === 'Reach' ? 8 : -5;
  if (homeStates(profile).includes(c.state)) s += 5;
  // What they want after college: placements weigh salaries more; MBA, MS and research weigh the college's standing more.
  const goals = profile.goals ?? [];
  if ((goals.includes('placements') || goals.includes('corporate')) && c.salaryLpa != null) s += Math.min(c.salaryLpa, 30);
  if (goals.some((g) => g === 'mba' || g === 'ms' || g === 'research' || g === 'llm') && rank < 999) s += Math.max(0, 100 - rank) / 4;
  return s;
}

/** Colleges the student has a real chance at, best fits first within each level of chance. */
// A college whose usual branch is out of reach still matches when some course there is in reach, the same rule the
// choice-filling list uses (Shourya 15 Dec 2026); it carries that course's chance and is marked as another branch.
export function matches(profile: Profile): Prediction[] {
  return predictAll(profile)
    .map((p): Prediction | null => (p.chance !== 'Unlikely' ? p : p.anyChance !== 'Unlikely' ? { ...p, chance: p.anyChance, someCourse: true } : null))
    .filter((p): p is Prediction => p != null)
    .sort((a, b) => CHANCE_ORDER.indexOf(a.chance) - CHANCE_ORDER.indexOf(b.chance) || Number(!!a.someCourse) - Number(!!b.someCourse) || fitScore(profile, b) - fitScore(profile, a));
}
