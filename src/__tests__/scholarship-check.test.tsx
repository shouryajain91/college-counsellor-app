// The scholarship check (27 Dec): every scheme sorted by what the student can do about it, one useful question at a time,
// no wrong "no", and the more personal answers never leave the phone.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { answered, costAfterAid, oddsOf, questionFor } from '../lib/aid';
import { checkScheme, nextQuestions, runCheck } from '../lib/check';
import { forServer } from '../lib/ai';
import { applyDoc, localSections } from '../lib/sync';
import { bcListFits, boardFits, communityFits, familyFits, incomeFits, outsideStates, sportsFits } from '../lib/personalRules';
import { toHowTo, toRound } from '../lib/live';
import { HowToApply } from '../components/HowToApply';
import { joinYear, seasonChoices, seasonFor, seasonWords, withClass } from '../lib/season';
import { checkCond, lastingNote, roundOf, roundTag, unsaid } from '../lib/scholarships';
import { freshState, getState, setState } from '../lib/store';
import { phoneOnly, saveAll, shareable } from '../lib/private';
import { band, briefOf, ruleOf } from '../lib/ruleWords';
import { GIVER_WORD, giverOf } from '../components/GiverMark';
import { IncomeInput } from '../components/IncomeInput';
import { incomeBand, incomeDigits, incomeSaid, moneyWords, pickIncome, typeIncome, withCommas } from '../lib/income';
import { EXTRA_QUESTIONS } from '../screens/Profile';
import { askById, AskInput, ASKS, QuickSet, usual } from '../screens/scholarAsk';
import { Scholarships } from '../screens/Scholarships';
import type { College, Cond, Profile, Round, Scholarship, Tier } from '../lib/types';

const student = (over: Partial<Profile> = {}): Profile => ({
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Maharashtra', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', percentile: 95 } }, branches: [], incomeInr: 250000, class12Pct: 88, ...over,
});
const tier = (over: Partial<Tier>): Tier => ({ label: '', type: 'fixed_inr', value: 50000, period: 'year', conds: [], ...over });
const cond = (field: string, over: Partial<{ exam: string; min: number; max: number; text: string }> = {}): Cond => [field, over.exam ?? null, over.min ?? null, over.max ?? null, over.text ?? null];
const scheme = (id: number, conds: Cond[], over: Partial<Scholarship> = {}): Scholarship => ({ id, name: `Scheme ${id}`, level: 'central', tiers: [tier({ conds })], ...over });

describe('sorting', () => {
  const group = (s: Scholarship, p = student()) => checkScheme(s, p)!.group;
  it('separates what the student gets, can apply for, must answer, and cannot get', () => {
    expect(group(scheme(1, [cond('income_inr', { max: 800000 })]))).toBe('sure');
    expect(group(scheme(2, [cond('class12_pct', { min: 80 })]))).toBe('likely');
    expect(group(scheme(3, [cond('selection', { text: '500 girls are picked across India' })]))).toBe('apply');
    expect(group(scheme(4, [cond('defence_ward', { text: 'yes' })]))).toBe('ask');
    expect(group(scheme(5, [cond('class12_board_percentile', { min: 80 })]))).toBe('open');
    expect(group(scheme(6, [cond('category', { text: 'SC,ST' })]))).toBe('no');
    expect(checkScheme(scheme(6, [cond('category', { text: 'SC,ST' })]), student())!.no).toEqual(['for SC or ST students']);
  });
  it('calls a limited award "can apply" at a college too, and never takes it off the cost', () => {
    const c = { id: 7, name: 'Test College', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null, salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', feeYears: 4 } as College;
    const v = costAfterAid(c, student(), [scheme(8, [cond('selection', { text: 'limited seats, given first come, first served' })], { level: 'college', college_ids: [7] })]);
    expect(v.lines[0].odds).toBe('Apply');
    expect(v.afterLikely).toBe(800000);
  });
  it('treats the usual way in as likely, without counting it', () => {
    const c = { id: 7, name: 'Test College', city: 'Pune', state: 'Maharashtra', tier: '', nirf: null, nirfBand: null, salaryLpa: null, placementPct: null, fee4yLakh: 8, ownership: null, kind: 'Other', feeYears: 4 } as College;
    const s = scheme(9, [cond('admission_route', { text: 'MH CAP' })], { level: 'state', state: 'Maharashtra' });
    expect(checkScheme(s, student())!.why).toBe("if you get a seat through CAP, Maharashtra's own admission rounds");
    const v = costAfterAid(c, student(), [s]);
    expect(v.lines[0].odds).toBe('Likely');
    expect(v.lines[0].counted).toBe(false);
  });
  it('keeps a bigger award in view when an answer could unlock it', () => {
    const s: Scholarship = { id: 10, name: 'Two levels', level: 'central', tiers: [tier({ value: 10000 }), tier({ value: 90000, conds: [cond('defence_ward', { text: 'yes' })] })] };
    const r = checkScheme(s, student())!;
    expect(r.group).toBe('sure');
    expect(r.asks).toEqual(['defence']);
    expect(checkScheme(s, student({ defenceWard: false }))!.asks).toEqual([]);
  });
});

describe('no wrong "no"', () => {
  it('reads an income range as a range', () => {
    const p = student({ incomeInr: 250000 }); // "₹1 to 2.5 lakh"
    expect(incomeFits(p, null, 800000)).toBe(true);
    expect(incomeFits(p, null, 200000)).toBeNull();
    expect(incomeFits(p, null, 99999)).toBe(false);
    expect(incomeFits(student({ incomeInr: 1500000 }), null, 1000000)).toBeNull(); // "Above ₹8 lakh" can be 9 lakh
    expect(incomeFits(student({ incomeInr: 1500000 }), null, 800000)).toBe(false);
    expect(incomeFits(student({ incomeInr: 180000, local: { incomeExact: true } }), null, 200000)).toBe(true);
    const s = scheme(11, [cond('income_inr', { max: 200000 })]);
    // The range is an answer: what it can't settle is said, never asked a second time.
    const r = checkScheme(s, p)!;
    expect(r.group).toBe('open');
    expect(r.asks).toEqual([]);
    expect(r.why).toBe('the income limit is ₹2 lakh a year, and your answer is ₹1 to 2.5 lakh');
    expect(runCheck(p, [], [], [s]).next).toEqual([]);
    expect(questionFor(cond('income_inr', { max: 200000 }), p)).toBe('income'); // the rule itself can still open the question
    expect(checkScheme(s, typeIncome(p, 180000))!.group).toBe('sure');
  });
  it('does not rule a student out over something nobody asked', () => {
    const p = student({ gender: 'other' });
    expect(checkCond(cond('gender', { text: 'female' }), p).ok).toBeNull();
    expect(checkScheme(scheme(12, [cond('disability_pct', { min: 40 })]), p)!.group).toBe('ask');
    expect(checkScheme(scheme(12, [cond('disability_pct', { min: 40 })]), student({ disabilityPct: 0 }))!.group).toBe('no');
    expect(checkScheme(scheme(13, [cond('religion', { text: 'Jain' })]), p)!.asks).toEqual(['community']);
  });
  it('reads community, lists, sports, board and family answers', () => {
    const at = (local: Profile['local'], over: Partial<Profile> = {}) => student({ ...over, local });
    expect(communityFits('Muslim, Christian, Sikh, Buddhist, Jain or Parsi', at({ community: 'jain' }))).toBe(true);
    expect(communityFits('Sikh, with address and ID proof of Varanasi, Uttar Pradesh', at({ community: 'sikh' }))).toBeNull();
    expect(communityFits('religious minority', at({ community: 'none' }))).toBe(false);
    expect(checkCond(cond('category', { text: 'SC, ST, minority' }), at({ community: 'none' })).ok).toBe(false);
    expect(checkCond(cond('category', { text: 'SBC, VJNT (non-creamy)' }), at({ bcList: 'VJNT' }, { category: 'OBC' })).ok).toBe(true);
    expect(bcListFits('OBC (Category-1)', at({ bcList: '2A' }, { homeState: 'Karnataka', category: 'OBC' }))).toBe(false);
    expect(sportsFits('gold medal at national level', at({ sports: 2 }))).toBe(false);
    expect(sportsFits('gold medal at national level', at({ sports: 3 }))).toBeNull(); // the medal is for the college to see
    expect(sportsFits('played at district, state or national level', at({ sports: 0, fits: [] }))).toBe(false);
    expect(boardFits('CBSE or ISC only', at({ board: 'home' }))).toBe(false);
    expect(boardFits('state board', at({ board: 'home' }))).toBe(true);
    expect(boardFits('CBSE, school in Rajasthan', at({ board: 'cbse' }))).toBeNull();
    expect(boardFits('state boards other than AP, Telangana', at({ board: 'home' }))).toBe(true);
    expect(familyFits('orphan', 'yes', at({ fits: ['single'] }))).toBe(false);
    expect(familyFits('single_girl_child', 'yes', at({ fits: ['onlygirl'] }))).toBe(true);
    expect(outsideStates('not for students from Bihar or Jharkhand', at({}, { homeState: 'Bihar' }))).toBe(false);
    expect(outsideStates('any state other than Telangana', at({}))).toBe(true);
  });
  it('works a rank out from a JEE Main percentile, and says it is not certain', () => {
    const s = scheme(14, [cond('rank', { exam: 'JEE Main', max: 100000 })]);
    const o = oddsOf(s, s.tiers[0], student({ classLevel: 'other' }))!;
    expect(o.odds).toBe('Likely');
    expect(o.why).toMatch(/JEE Main rank/);
  });
});

describe('rules in the scheme\'s own words (more scholarships, 27 Dec)', () => {
  const of = (c: Cond[], over: Partial<Scholarship> = {}, p = student()) => checkScheme(scheme(40, c, over), p)!;
  it('reads a merit or counselling seat as likely, and a small quota as something to check', () => {
    expect(of([cond('admission_route', { text: 'seat won on merit, not management or a similar quota' })]).group).toBe('likely');
    expect(of([cond('admission_route', { text: "CAP seat (Maharashtra's centralised admission rounds); not management or institute-level seats" })]).group).toBe('likely');
    expect(of([cond('admission_route', { text: 'ask the college what share of its fee the state pays; not for a management-quota seat' })]).group).toBe('likely');
    expect(of([cond('admission_route', { text: 'TNEA 7.5% quota' })]).group).toBe('open');
    expect(of([cond('admission_route', { text: 'SNQ seat given by KEA through KCET' })]).group).toBe('open');
  });
  it('does not hold a scheme back over what most students meet, or what is only good to know', () => {
    for (const c of [cond('attendance', { text: '75% attendance' }), cond('year_of_study', { text: 'first or second year' }), cond('year_of_study', { text: 'first year, Class 12 passed in 2025-26' }), cond('marks', { text: '75% marks every year to continue' })]) expect(of([c]).group, c[4]!).toBe('sure');
    for (const c of [cond('family_limit', { text: 'at most two children per family' }), cond('marital', { text: 'not married' }), cond('local_area', { text: 'college is in Pune district' }), cond('year_of_study', { text: 'first year, with no gap after Class 12' })]) expect(of([c]).group, c[4]!).toBe('likely');
    expect(of([cond('year_of_study', { text: 'Second year onwards' })]).group).toBe('open');
    expect(of([cond('after_degree', { text: 'paid only after you pass your degree' })]).seat).toBe(true);
  });
  it('settles where the student is from only when the rule names a state', () => {
    expect(of([cond('local_area', { text: 'Permanent resident of Assam' })], {}, student({ homeState: 'Assam' })).group).toBe('sure');
    expect(of([cond('local_area', { text: 'belongs to Punjab' })]).group).toBe('no');
    expect(of([cond('local_area', { text: 'lives in Ludhiana district' })]).group).toBe('no');
    expect(of([cond('local_area', { text: 'lives in Ludhiana district' })], {}, student({ homeState: 'Punjab' })).group).toBe('open');
    expect(of([cond('local_area', { text: 'Class 12 passed in Jamshedpur or Pune' })]).group).toBe('open');
  });
  it("reads a parent's work against the right question", () => {
    const driver = cond('parent_work', { text: 'daughter or ward of a truck driver with a commercial licence' });
    expect(of([driver]).asks).toEqual(['fits']);
    expect(of([driver], {}, student({ local: { fits: [] } })).group).toBe('no');
    expect(of([cond('parent_work', { text: 'child of an RPF or RPSF member below gazetted rank' })]).asks).toEqual(['defence']);
    expect(of([cond('parent_work', { text: 'parents not in government jobs (Grade IV allowed)' })], {}, student({ local: { fits: [] } })).group).toBe('likely');
    expect(of([cond('parent_work', { text: 'grandchild of a freedom fighter' })], {}, student({ local: { fits: ['freedom'] } })).group).toBe('open');
    expect(of([cond('disability_type', { text: 'only for blind students' })], {}, student({ disabilityPct: 0 })).group).toBe('no');
  });
  const cover = (apply: string): Partial<Scholarship> => ({ cover: { scope: 'any' as const, who: '', yes: [], no: [], ask: [], apply } });
  const now = new Date(2026, 11, 27);
  it('knows a round that has closed from one still open', () => {
    const at = (t: string, d = now) => roundOf(scheme(41, [], cover(t)), d);
    expect(at('On the portal. Closed for 2026-27 on 15 December 2026.').closed).toBe('2026-27');
    expect(at('On the portal. Closed for 2026-27 on 15 December 2026.', new Date(2027, 6, 1)).closed).toBeUndefined();
    expect(at('On the portal. Last date 31 December 2026.').last?.getDate()).toBe(31);
    expect(at('On the portal. Last date 31 December 2026.', new Date(2027, 0, 2)).closed).toBe('2026-27');
    expect(at('Portal. A news report gave 21 October 2026 as the last date.')).toEqual({});
    expect(at('Portal. The 2025-26 round closed on 28 November 2025; 2026-27 dates were not found.')).toEqual({});
  });
  describe("the tag for this year's applications", () => {
    const round = (r: Partial<Round>): Scholarship => scheme(43, [], { rounds: [{ year: '2026-27', state: 'dated', basis: 'official', ...r }] });
    const at = (r: Partial<Round>, d = new Date(2026, 11, 28, 20, 0)) => roundTag(round(r), d);
    it('says how close the last date is, and splits at 30 days', () => {
      expect(at({ last: '2026-12-28' })).toMatchObject({ kind: 'soon', text: 'Open, closes today', days: 0 });
      expect(at({ last: '2026-12-29' }).text).toBe('Open, closes tomorrow');
      expect(at({ last: '2026-12-31' })).toMatchObject({ text: 'Open, closes in 3 days', day: '31 Dec 2026' });
      expect(at({ last: '2027-01-26' })).toMatchObject({ kind: 'soon', days: 29 });
      expect(at({ last: '2027-01-27' })).toMatchObject({ kind: 'far', text: 'Open, 30 days left' });
      expect(at({ last: '2026-12-27' })).toMatchObject({ kind: 'closed', text: 'Closed for 2026-27' });
    });
    it('calls one closed only on the official word or two sites', () => {
      const old = { last: '2026-12-15', basis: 'news' as const };
      expect(at({ ...old, sources: 1 }).kind).toBe('maybe');
      expect(roundOf(round({ ...old, sources: 1 }), now)).toEqual({});
      expect(at({ ...old, sources: 2 }).kind).toBe('closed');
      expect(roundOf(round({ ...old, sources: 2 }), now)).toEqual({ closed: '2026-27' });
    });
    it('never says open without a source for it', () => {
      expect(at({ state: 'unknown', basis: undefined }).kind).toBe('unknown');
      expect(roundTag(scheme(44, []), now).text).toBe('Dates not known yet');
      expect(roundTag(scheme(44, [], { level: 'college', college_ids: [1] }), now).text).toBe('Ask the college for dates');
      expect(at({ state: 'not_out' }).text).toBe('Not open yet');
      expect(at({ opens: '2027-01-10', last: '2027-01-31' })).toMatchObject({ kind: 'opens', text: 'Opens 10 Jan 2027', day: 'Till 31 Jan 2027' });
      expect(at({ opens: '2027-01-10', last: '2027-01-31' }, new Date(2027, 0, 10)).text).toBe('Open, closes in 21 days');
    });
    it('lets go of a round once its year is over', () => {
      expect(at({ last: '2026-12-15' }, new Date(2027, 5, 2)).text).toBe('New dates not out yet');
      expect(at({ last: '2026-12-15' }, new Date(2027, 4, 30)).kind).toBe('closed');
    });
    it('goes by the round before the text, and by the text where there is no round', () => {
      const s = scheme(45, [], { ...cover('Closed for 2026-27 on 20 September 2026.') });
      expect(roundTag(s, now).kind).toBe('closed');
      expect(roundTag({ ...s, rounds: [{ year: '2026-27', state: 'dated', basis: 'official', last: '2026-12-31' }] }, now)).toMatchObject({ kind: 'soon', days: 4 });
      expect(roundTag({ ...s, rounds: [{ year: '2026-27', state: 'unknown' }] }, now).kind).toBe('unknown');
      expect(roundTag(scheme(46, [], cover('On the portal. Last date 31 December 2026.')), now)).toMatchObject({ kind: 'soon', day: '31 Dec 2026' });
    });
    it("talks of the student's own admission year, and moves the last round's dates on", () => {
      const s = round({ opens: '2026-07-01', last: '2026-12-31' }), dec = new Date(2026, 11, 28);
      expect(roundTag(s, dec, 2026)).toMatchObject({ kind: 'soon', days: 3 });
      expect(roundTag(s, dec, 2027)).toMatchObject({ kind: 'later', text: 'Not open yet', day: 'Likely Jul to Dec 2027', likely: true });
      expect(roundTag(s, dec, 2027).says).toContain('The 2026-27 round ran from 1 July 2026 to 31 December 2026');
      expect(roundTag(s, dec, 2028).day).toBe('Likely Jul to Dec 2028');
      expect(roundOf(s, dec, 2027)).toEqual({});
      expect(roundTag(round({ last: '2026-09-30' }), dec, 2027)).toMatchObject({ kind: 'later', day: 'Likely closes Sep 2027' });
      expect(roundTag(round({ last: '2026-04-20' }), dec, 2027)).toMatchObject({ kind: 'maybe', text: 'Dates not out yet', day: 'Likely closes Apr 2027' });
      expect(roundTag(round({ state: 'unknown' }), dec, 2027)).toMatchObject({ kind: 'unknown', text: 'Dates not out yet' });
      expect(roundTag(round({ state: 'admission' }), dec, 2028).kind).toBe('admission');
      // Its own round, once it is out, is what counts.
      const both = scheme(43, [], { rounds: [...s.rounds!, { year: '2027-28', state: 'dated', basis: 'official', last: '2027-02-07' }] });
      expect(roundTag(both, dec, 2027)).toMatchObject({ kind: 'far', day: '7 Feb 2027' });
      expect(roundTag(both, dec, 2026).kind).toBe('soon');
    });
    it('knows the season from the class', () => {
      const dec = new Date(2026, 11, 28);
      expect(seasonFor('12', dec)).toBe(2027);
      expect(seasonFor('other', dec)).toBe(2027);
      expect(seasonFor('11', dec)).toBe(2028);
      expect(seasonFor('11', new Date(2027, 1, 1))).toBe(2028);
      expect(seasonFor('12', new Date(2027, 5, 1))).toBe(2027);
      expect(seasonWords(2027)).toBe('2027-28');
      const p = withClass(student(), '11', dec);
      expect(joinYear(p, new Date(2027, 8, 1))).toBe(2028);
      expect(seasonChoices(dec).map((x) => x.label)).toEqual(['2027-28', '2028-29', '2026-27']);
    });
    it("keeps this year's dates out of a scheme's note", () => {
      expect(lastingNote('5,000 awards a year; the 2026-27 round isn\'t confirmed.')).toBe('5,000 awards a year.');
      expect(lastingNote('Closed for this year; girls only.')).toBe('Girls only.');
      expect(lastingNote('The page is undated: check that it is open for 2026-27.')).toBe('');
    });
    it('leaves out what the rules already say', () => {
      expect(unsaid('At most two children per family. Paid through the Shahu scheme.', ['at most two children per family'])).toBe('Paid through the Shahu scheme.');
      expect(roundTag(round({ state: 'open', checkedOn: '2026-12-28' }), now, 2027)).toMatchObject({ kind: 'later', text: 'Not open yet', day: 'Last round was open in Dec' });
    });
    it('reads a row from the server, and leaves out one it cannot use', () => {
      const row = { scheme_id: 1, year: '2026-27', state: 'dated', opens_on: null, last_on: '2026-12-31', basis: 'news', sources: 2, label: null, note: null, checked_on: '2026-12-28' };
      expect(toRound(row)).toEqual({ year: '2026-27', state: 'dated', last: '2026-12-31', basis: 'news', sources: 2, checkedOn: '2026-12-28' });
      expect(toRound({ ...row, last_on: null })).toBeNull();
      expect(toRound({ ...row, state: 'maybe' })).toBeNull();
    });
  });
  describe('how to apply', () => {
    const row = { scheme_id: 1, steps: ['Register on the portal.', 'Upload your papers.'], docs: ['Income certificate'], fee: 'Free', apply_name: 'State portal', apply_url: 'https://example.org/apply', tip: null, official: true, checked_on: '2026-12-28',
      by_state: [{ state: 'Maharashtra', name: 'CAP', steps: ['Tick TFWS in the CAP form.'], url: 'https://example.org/cap' }, { state: 'Gujarat', steps: [] }] };
    it('reads a row, and leaves out one with no steps', () => {
      expect(toHowTo(row)).toMatchObject({ steps: row.steps, docs: row.docs, fee: 'Free', byState: [{ state: 'Maharashtra', name: 'CAP' }] });
      expect(toHowTo({ ...row, steps: [] })).toBeNull();
      expect(toHowTo({ ...row, apply_url: 'javascript:alert(1)' })!.url).toBeUndefined();
    });
    it("shows the student's own state, and something to do at any college", () => {
      const s = scheme(47, [], { howto: toHowTo(row)! });
      const words = (p: Profile) => renderToString(<HowToApply s={s} p={p} />).replace(/<[^>]+>/g, ''); // short forms are buttons
      expect(words(student())).toContain('Tick TFWS in the CAP form.');
      expect(words(student({ homeState: 'Kerala' }))).not.toContain('Tick TFWS');
      expect(renderToString(<HowToApply s={scheme(48, [], { level: 'college', college_ids: [1] })} p={student()} />)).toContain('Tell the admission office');
      expect(renderToString(<HowToApply s={scheme(49, [], cover('Through your college.'))} p={student()} />)).toContain('Through your college.');
    });
  });
  it('sets a closed one apart, and does not count it', () => {
    const y = new Date().getMonth() >= 5 ? new Date().getFullYear() : new Date().getFullYear() - 1;
    const s = scheme(42, [], cover(`On the portal. Closed for ${y}-${String(y + 1).slice(2)} on 1 June ${y}.`));
    const joined = student({ joinYear: y });
    expect(checkScheme(s, joined)!.group).toBe('later');
    expect(runCheck(joined, [], [], [s]).openCount).toBe(0);
    // For someone joining the year after, last year's closed round says nothing.
    expect(checkScheme(s, student({ joinYear: y + 1 }))!.group).not.toBe('later');
  });
});

describe('questions', () => {
  const schemes = [scheme(20, [cond('income_inr', { max: 800000 })]), scheme(21, [cond('income_inr', { max: 800000 }), cond('gender', { text: 'female' })]), scheme(22, [cond('religion', { text: 'Jain' })])];
  const blank = student({ gender: 'other', incomeInr: undefined });
  it('asks what settles the most first, and stops when nothing changes', () => {
    const next = runCheck(blank, [], [], schemes).next;
    expect(next.map((x) => x.id)).toEqual(['income', 'gender', 'community']);
    expect(next[0].n).toBe(2);
    expect(runCheck(student({ local: { community: 'none' } }), [], [], schemes).next).toEqual([]);
  });
  it('drops a question once a rule it feeds is out', () => {
    expect(runCheck(student({ gender: 'male', incomeInr: undefined, local: { community: 'none' } }), [], [], [schemes[1]]).next).toEqual([]);
  });
  it('never comes back to one the student skipped or answered', () => {
    const rows = runCheck(blank, [], [], schemes).anywhere;
    expect(nextQuestions(rows, { ...blank, local: { skipped: ['income'] } }).map((x) => x.id)).toEqual(['gender', 'community']);
    for (const a of ASKS) {
      const p = student({ gender: 'other', incomeInr: undefined, class12Pct: undefined, category: 'OBC' });
      const done = a.id === 'income' ? pickIncome(p, 250000) : a.options ? a.options(p)[0].put(p) : a.ticks ? a.putTicks!(p, []) : a.number!.put(p, 85);
      expect(answered(a.id, done), a.id).toBe(true);
      expect(a.said(done), a.id).toBeTruthy();
    }
  });
  it('puts the ones that are mostly no on one card, already at No', () => {
    const list = [scheme(24, [cond('defence_ward', { text: 'yes' })]), scheme(25, [cond('bpl_card', { text: 'yes' })]), scheme(26, [cond('religion', { text: 'Jain' })])];
    const p = student({ local: { sports: 2 } });
    const next = runCheck(p, [], [], list).next;
    expect(next).toEqual([{ id: 'quick', ids: ['ration', 'fits', 'defence', 'disability', 'community'], n: 3 }]);
    const html = renderToString(<QuickSet ids={next[0].ids!} p={p} onDone={() => {}} />);
    expect(html.match(/<em>No</g)).toHaveLength(4);
    expect(html.match(/<em>No card</g)).toHaveLength(1);
    const done = next[0].ids!.reduce((x, id) => usual(askById.get(id)!, x), p);
    expect(done).toMatchObject({ rationCard: 'none', defenceWard: false, disabilityPct: 0, local: { sports: 2, fits: [], community: 'none' } });
    expect(runCheck(done, [], [], list).next).toEqual([]);
    expect(runCheck(done, [], [], list).anywhere.map((r) => r.group)).toEqual(['no', 'no', 'no']);
  });
  it('shows the usual answer picked, and the saved one when it is opened again', () => {
    const on = (html: string) => [...html.matchAll(/aria-pressed="true"[^>]*><strong>([^<]*)/g)].map((m) => m[1]);
    const ask = (id: string, p = student()) => renderToString(<AskInput a={askById.get(id)!} p={p} onDone={() => {}} />);
    expect(on(ask('ration'))).toEqual(['No card']);
    expect(on(ask('ration', student({ rationCard: 'bpl' })))).toEqual(['BPL card']);
    expect(on(ask('disability', student({ disabilityPct: 60 })))).toEqual(['60 to 79%']);
    expect(on(ask('govt'))).toEqual([]);
    expect(EXTRA_QUESTIONS.find((q) => q.id === 'defence')!.start!(student()).defenceWard).toBe(false);
  });
});

describe('family income', () => {
  it('reads a typed amount in commas and in words', () => {
    expect(withCommas(incomeDigits('0180000'))).toBe('1,80,000');
    expect(withCommas(incomeDigits('₹ 12,34,5678'))).toBe('1,23,45,678');
    expect(moneyWords(180000)).toBe('₹1.8 lakh');
    expect(moneyWords(90000)).toBe('₹90 thousand');
    expect(moneyWords(12500000)).toBe('₹1.25 crore');
    expect(moneyWords(182345)).toBe('about ₹1.82 lakh');
  });
  it('keeps the range and the typed amount in step', () => {
    const typed = typeIncome(student(), 390000);
    expect(incomeSaid(typed)).toBe('₹3.9 lakh a year');
    expect(incomeBand(typed)![1]).toBe('₹2.5 to 4.5 lakh');
    expect(incomeBand(typeIncome(student(), 100000))![1]).toBe('₹1 to 2.5 lakh');
    expect(incomeBand(typeIncome(student(), 5000000))![1]).toBe('Above ₹8 lakh');
    const picked = pickIncome(typed, 450000);
    expect(incomeSaid(picked)).toBe('₹2.5 to 4.5 lakh');
    expect(picked.local?.incomeExact).toBeUndefined();
  });
  it('is one card with ranges, an amount to type and what it is used for', () => {
    for (const html of [renderToString(<AskInput a={askById.get('income')!} p={student({ incomeInr: undefined })} onDone={() => {}} />), renderToString(<>{EXTRA_QUESTIONS.find((q) => q.id === 'income')!.render(typeIncome(student(), 180000), () => {})}</>)]) {
      expect(html).toContain('Under ₹1 lakh');
      expect(html).toContain('type the exact amount');
      expect(html).toContain('Not shared with colleges or advertisers');
    }
    expect(renderToString(<IncomeInput p={typeIncome(student(), 180000)} />)).toContain('value="1,80,000"');
  });
});

describe('the order of the list', () => {
  it('goes by chance, then by amount, with an unknown amount last', () => {
    const at = (id: number, value: number | null, conds: Cond[]): Scholarship => ({ id, name: `Scheme ${id}`, level: 'central', tiers: [tier({ value, ...(value == null ? { type: 'in_kind' as const } : {}), conds })] });
    const pick = [cond('selection', { text: '500 students are picked' })], ask = [cond('defence_ward', { text: 'yes' })];
    const rows = runCheck(student(), [], [], [at(1, 900000, ask), at(2, null, []), at(3, 5000, []), at(4, 70000, []), at(5, 200000, pick), at(6, 300000, pick)]).anywhere;
    expect(rows.map((r) => r.s.id)).toEqual([4, 3, 2, 6, 5, 1]);
  });
  it('marks who gives each one', () => {
    expect(giverOf(scheme(1, []))).toBe('govt');
    expect(giverOf(scheme(1, [], { name: 'Kotak Kanya (company/trust)' }))).toBe('company');
    expect(giverOf(scheme(1857, [], { name: 'Sitaram Jindal Foundation Scholarship (company/trust)' }))).toBe('trust');
    expect(giverOf(scheme(5000, [], { name: 'New Charitable Trust Award (company/trust)' }))).toBe('trust');
    expect(giverOf(scheme(1, [], { level: 'college' }))).toBe('college');
  });
  it('does not ask a Class 11 student for Class 12 marks', () => {
    expect(checkScheme(scheme(23, [cond('class12_pct', { min: 80 })]), student({ classLevel: '11', class12Pct: undefined }))!.asks).toEqual([]);
  });
});

describe('where the more personal answers go', () => {
  const p = student({ local: { community: 'sikh', fits: ['orphan'], sports: 3, saved: ['sports'] } });
  beforeEach(() => setState(() => ({ ...freshState(), profile: p })));
  it('are saved with the profile once given, and never reach the AI', () => {
    const given = askById.get('community')!.options!(p)[0].put(p);
    expect(given.local!.saved).toEqual(['community', 'sports']);
    expect(shareable(given).local).toEqual({ community: 'muslim', sports: 3, saved: ['community', 'sports'] });
    expect(JSON.stringify(forServer(given))).not.toMatch(/muslim|orphan|local/);
  });
  it('from before stay on the phone until the student saves them', () => {
    expect(JSON.stringify(localSections(getState()).profile)).not.toMatch(/sikh|orphan/);
    expect(phoneOnly(p)).toEqual(['community', 'fits']);
    expect(shareable(saveAll(p)).local).toMatchObject({ community: 'sikh', fits: ['orphan'], sports: 3 });
    expect(phoneOnly(saveAll(p))).toEqual([]);
  });
  it('come back from the server, beside what only this phone has', () => {
    applyDoc({ v: 1, sections: { profile: { at: '2099-01-01T00:00:00Z', data: { ...student(), name: 'Asha R', local: { board: 'cbse', saved: ['board'] } } } } });
    expect(getState().profile!.name).toBe('Asha R');
    expect(getState().profile!.local).toMatchObject({ community: 'sikh', board: 'cbse', saved: ['board', 'sports'] });
  });
});

describe('a rule in words', () => {
  const say = (c: Cond, p = student()) => { const r = ruleOf(c, p); return `${r.name}: ${r.need}`; };
  it('names what is asked and the limit', () => {
    expect(say(cond('income_inr', { max: 800000 }))).toBe('Family income: up to ₹8 lakh a year');
    expect(say(cond('class12_pct', { min: 60, max: 100 }))).toBe('Class 12 marks: at least 60%');
    expect(say(cond('class12_pct', { min: 80, max: 89.99 }))).toBe('Class 12 marks: 80% or more, and below 90%');
    expect(say(cond('class12_board_percentile', { min: 80, max: 100 }))).toBe('Place in your Class 12 board: in the top 20%');
    expect(say(cond('disability_pct', { min: 40 }))).toBe('Disability: at least 40%');
    expect(say(cond('institution_type', { text: 'AICTE-approved' }))).toBe('Kind of college: AICTE-approved');
    expect(say(cond('orphan', { text: 'yes' }))).toBe('Family: lost one or both parents');
    expect(say(['rank', 'JEE Main', 1, 50000, null])).toBe('JEE Main rank: within 50,000');
    expect(say(['percentile', 'JEE Main', 98, 100, null])).toBe('JEE Main percentile: at least 98');
    expect(say(cond('income_inr', { max: 72000 }))).toBe('Family income: up to ₹72,000 a year');
    expect(say(cond('age', { text: 'age 30 or younger' }))).toBe('Age: 30 or younger');
    expect(say(cond('family_limit', { text: 'at most two children per family' }))).toBe('Children per family: at most two children');
    expect(say(cond('hosteller', { text: 'yes, in a hostel attached to the college' }))).toBe('Where you stay: in a hostel attached to the college');
    expect(band(51, 200, '', Infinity)).toBe('51 to 200');
  });
});

describe('who can get it, in one line', () => {
  it('puts the main rules first and stays short', () => {
    expect(briefOf([cond('course', { text: 'BE/BTech, engineering' }), cond('income_inr', { max: 800000 }), cond('gender', { text: 'female' }), cond('admission_route', { text: 'merit seat' })], student())).toBe('Girls · Income up to ₹8 lakh · BE/BTech, engineering');
    expect(briefOf([cond('parent_work', { text: 'a parent is a registered construction worker' }), cond('class12_pct', { min: 60 })], student())).toBe("Construction worker's child · At least 60% in Class 12");
    expect(briefOf([cond('local_area', { text: 'Permanent resident of Assam' })], student())).toBe('Permanent resident of Assam');
    expect(briefOf([cond('category', { text: 'EWS, OBC, OPEN (EBC, SEBC)' })], student())).toBe('EWS, OBC, EBC, SEBC');
    expect(briefOf([], student())).toBe('No conditions listed');
  });
});

describe('the screen', () => {
  it('leads with a number, one question and the groups', () => {
    setState(() => ({ ...freshState(), profile: student({ incomeInr: undefined }) }));
    const html = renderToString(<Scholarships />);
    expect(html).toContain('you can go for');
    expect(html).toContain('What is your family');
    expect(html).toContain('Anywhere');
    expect(html).not.toContain('Shourya');
    if (/class="sc-card /.test(html)) expect(Object.values(GIVER_WORD).some((w) => html.includes(`aria-label="${w}"`))).toBe(true);
  });
});
