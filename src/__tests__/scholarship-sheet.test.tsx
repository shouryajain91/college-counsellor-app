// The scholarship's own sheet and its alerts (Shourya, 28 Dec): clear dates for the student's year, how many get it, the
// colleges it covers, and following it.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { SchemeAwards, countInRules } from '../components/SchemeAwards';
import { SchemeDates } from '../components/SchemeDates';
import { SchemeSheet } from '../components/SchemeSheet';
import { checkScheme } from '../lib/check';
import { plainCourses } from '../lib/courseWords';
import { alongWith, giveDetail, giveShort, giveSub, giveWords, leftToPay } from '../lib/giveWords';
import { followPayload } from '../lib/alerts';
import { screensForLink } from '../lib/applink';
import { coverSummary } from '../lib/covers';
import { data } from '../lib/data';
import { toggleFollow } from '../lib/follow';
import { logReminders, screenFor } from '../lib/inbox';
import { toAwards } from '../lib/live';
import { followedTimeline, plannedReminders, schemeTimeline } from '../lib/notify';
import { planStatus } from '../lib/plan';
import { canFollow, schemeDates, yearsOn } from '../lib/schemeDates';
import { freshState, getState, setState } from '../lib/store';
import { localSections } from '../lib/sync';
import { Alerts } from '../screens/Alerts';
import type { College, Coverage, Profile, Scholarship, Tier } from '../lib/types';

const NOW = new Date(2026, 11, 28, 12);
const p: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', joinYear: 2027, homeState: 'Maharashtra', category: 'OPEN', gender: 'female', scores: {}, branches: [] };
const cover = (over: Partial<Coverage> = {}): Coverage => ({ scope: 'any', who: 'Recognised colleges anywhere in India', yes: [], no: [], ask: [], ...over });
const scheme = (over: Partial<Scholarship> = {}): Scholarship => ({
  id: 900001, name: 'Test Grant (company/trust)', level: 'central', tiers: [{ label: '', type: 'fixed_inr', value: 10000, period: 'year', conds: [] }], cover: cover(),
  rounds: [{ year: '2026-27', state: 'dated', opens: '2026-10-01', last: '2026-12-31', basis: 'official' }],
  awards: { seats: 82000, seatsNote: 'half for girls', got: 76214, gotYear: '2024-25', basis: 'official', url: 'https://example.gov.in/x', after: [{ what: 'College checks your form by', date: '2027-01-15', basis: 'official' }] }, ...over,
});
const text = (h: string) => h.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

const tierOf = (label: string, course: string): Tier => ({ label, type: 'fixed_inr', value: 10000, period: 'year', conds: [['course', null, null, null, course]] });

describe('the sheet', () => {
  it('is five short tiles, each with its details closed until a tap', () => {
    const s = scheme({ tiers: [{ label: '', type: 'fixed_inr', value: 10000, period: 'year', conds: [['gender', null, null, null, 'female'], ['income_inr', null, null, 800000, null]] }] });
    const h = renderToString(<SchemeSheet l={checkScheme(s, p)!} p={p} onClose={() => {}} onAnswer={() => {}} />);
    expect(h.match(/class="sk sk-/g)).toHaveLength(5);
    expect(h.match(/class="sk-body"[^>]*hidden/g)).toHaveLength(4);
    const heads = [...h.matchAll(/<button type="button" class="sk-head".*?<\/button>/g)].map((m) => text(m[0]));
    expect(heads[0]).toContain('What you get|₹10,000 every year');
    // One criterion to a line.
    expect(heads[1]).toContain('Who can get it|Girls|Income up to ₹8 lakh|');
    expect(heads[1]).toContain('1 criterion - data not available');
    expect([...h.matchAll(/class="sk-top">.*?<small>(.*?)<\/small>/g)].map((m) => m[1])).toEqual(['What you get', 'Who can get it', 'Courses', 'Colleges', 'Application process']);
    expect(heads.join(' ')).not.toContain('Dates|');
  });
  it('gives the courses a line of their own, apart from the amount and the other rules', () => {
    const eng = tierOf('BTech, MBBS, law, design (Group 1)', 'BE/BTech, engineering; MBBS, BDS; LLB, law; BDes'), arts = tierOf('BA, BSc, BCom', 'BA, BSc, BCom');
    const s = scheme({ tiers: [eng, arts], about: { courses: 'Any course after Class 10 or 12', years: 'Paid every year of the course', know: ['Bring your own form', 'It comes late'] } });
    const h = text(renderToString(<SchemeSheet l={checkScheme(s, p)!} p={p} onClose={() => {}} onAnswer={() => {}} />));
    expect(h).toContain('Courses|Any course after Class 10 or 12|');
    expect(h).toContain('For how long|Paid every year of the course|Good to know|Bring your own form|It comes late');
    // The whole course rule opens under its own tile, never under who can get it.
    expect(h.split('|Courses|')[0]).not.toContain('Course:');
    expect(h.split('|Courses|')[1].split('|Colleges|')[0]).toContain('Course:');
    expect(giveSub(eng)).toBe('');
    expect(giveSub(tierOf('PCM 85% or more: CSE, AI&DS', 'CSE (all kinds) or AI&DS branches only'))).toBe('For: PCM 85% or more');
    expect(plainCourses('BE/BTech, engineering; MBBS, BDS; LLB, law')).toBe('Engineering, MBBS, BDS, law');
  });
});

describe('what the student gets, in plain words', () => {
  const tier = (x: Partial<Tier>): Tier => ({ label: '', type: 'fixed_inr', value: null, period: 'year', conds: [], ...x });
  it('says how much, for what and how often', () => {
    expect(giveWords(tier({ type: 'pct_of_fee', value: 100, applies: ['tuition'] }))).toBe('Your full tuition fee is paid, every year');
    expect(giveWords(tier({ type: 'pct_of_fee', value: 50, applies: ['tuition', 'exam'], cap: 20000 }))).toBe('Half of your tuition and exam fees is paid, up to ₹20,000 a year');
    expect(giveWords(tier({ type: 'pct_of_fee', value: 25, period: 'first_year', applies: ['tuition'] }), { level: 'college' })).toBe('A quarter off your tuition fee, for the first year');
    expect(giveWords(tier({ type: 'fee_becomes_inr', value: 22910, applies: ['all_inclusive_academic'] }))).toBe('You pay only ₹22,910 as college fee, every year');
    expect(giveWords(tier({ value: 50000, period: 'one_time' }))).toBe('₹50,000, paid once');
    expect(giveWords(tier({ value: 40000, label: "Finance degrees: from Rs 40,000 up to Rs 5.5 lakh a year, by the college's fee" }))).toBe('₹40,000 to ₹5.5 lakh every year');
    expect(giveShort(tier({ type: 'pct_of_fee', value: 100, applies: ['tuition'] }))).toBe('Full tuition fee');
  });
  it('reads a figure that only the name gives, never the income limit', () => {
    const named = (label: string, x: Partial<Tier> = {}) => giveWords(tier({ type: 'unknown', applies: ['any'], label, ...x }));
    expect(named('Engineering in Wardha: up to Rs 45,000 a year')).toBe('Up to ₹45,000 every year');
    expect(named('District headquarters: Rs 1,250 a month')).toBe('₹1,250 every month');
    expect(named("Chhattisgarh student: the state's own rate, family income up to Rs 1 lakh")).toBe('Money for your studies');
    expect(named('Loan up to Rs 20 lakh at 1% interest; it has to be paid back', { period: 'one_time' })).toBe('A loan up to ₹20 lakh at 1% interest');
  });
  it('says a loan is to be paid back, and that an amount is not known', () => {
    expect(giveSub(tier({ type: 'loan_interest_pct', value: 100, applies: ['loan_interest'], label: 'full interest paid' }))).toBe('You have to pay the loan back');
    expect(giveSub(tier({ type: 'unknown', applies: ['tuition'], label: 'Minority student: tuition fee help at the state rate' }))).toBe("We don't have the exact amount");
    expect(giveDetail(tier({ type: 'unknown', applies: ['tuition'], label: 'Minority student: tuition fee help at the state rate' }))).toBe('Minority student: tuition fee help at the state rate');
  });
  it('names whom it is for only where that says something new', () => {
    const t = tier({ value: 50000, applies: ['any'], label: 'Pragati' });
    expect(giveSub(t, { level: 'central', name: 'AICTE Pragati Scholarship' })).toBe('');
    expect(giveSub(tier({ value: 2250, applies: ['any'], label: 'Girls, degree: Rs 2,250 a year' }))).toBe('For: Girls, degree');
    expect(giveSub(tier({ type: 'pct_of_fee', value: 100, applies: ['tuition'], label: 'Full tuition fee for a first degree, with housing, book, laptop and travel help' }))).toBe('With housing, book, laptop and travel help');
  });
  it('lists what comes along under the same rules, and what is not paid', () => {
    const fee = tier({ type: 'pct_of_fee', value: 100, applies: ['tuition'], label: 'Full tuition' }), books = tier({ value: 5000, applies: ['any'], label: 'Books' });
    expect(alongWith(fee, scheme({ tiers: [fee, books] }))).toEqual([books]);
    expect(leftToPay(scheme({ tiers: [fee, books] }), fee)).toBeNull();
    expect(leftToPay(scheme({ tiers: [fee] }), fee)).toBe('Other college fees, hostel and food');
  });
});

describe('dates for the student\'s own year', () => {
  it('are the round\'s own for this year, and moved on and tentative for the next', () => {
    expect(schemeDates(scheme(), 2026, NOW)).toMatchObject({ opens: { date: '2026-10-01', tentative: false }, last: { date: '2026-12-31', tentative: false }, after: [{ date: '2027-01-15', tentative: false }] });
    const next = schemeDates(scheme(), 2027, NOW);
    expect(next).toMatchObject({ from: '2026-27', opens: { date: '2027-10-01', tentative: true }, last: { date: '2027-12-31', tentative: true }, after: [{ date: '2028-01-15', tentative: true }] });
    expect(yearsOn('2028-02-29', 1)).toBe('2029-02-28');
  });
  it('calls a date only the news gives tentative', () => {
    expect(schemeDates(scheme({ rounds: [{ year: '2026-27', state: 'dated', last: '2027-01-10', basis: 'news' }] }), 2026, NOW).last).toEqual({ date: '2027-01-10', tentative: true });
  });
  it('shows each date once, in full, with what comes after', () => {
    const now = text(renderToString(<SchemeDates s={scheme()} season={2026} now={NOW} />));
    for (const x of ['Forms open|', '1 October 2026', 'Last date to apply', '31 December 2026', 'College checks your form by', '15 January 2027', 'joining college in 2026-27', 'Get date alerts']) expect(now).toContain(x);
    expect(now).not.toContain('Tentative');
    expect(now.split('December 2026').length).toBe(2);
    const next = text(renderToString(<SchemeDates s={scheme()} season={2027} now={NOW} />));
    expect(next.split('Tentative').length).toBe(4);
    expect(next).toContain('31 December 2027');
    expect(next).toContain('go by the 2026-27 round');
  });
  it('has no steps where there are no dates, and no alerts for what comes with the seat', () => {
    const s = scheme({ rounds: [{ year: '2026-27', state: 'admission', basis: 'official' }] });
    expect(schemeDates(s, 2026, NOW)).toEqual({ after: [], news: false });
    expect(canFollow(s, 2026)).toBe(false);
    expect(text(renderToString(<SchemeDates s={s} season={2026} now={NOW} />))).not.toContain('Get date alerts');
  });
});

describe('how many students get it', () => {
  it('gives the figures the Indian way with their year, or says there is none', () => {
    const t = text(renderToString(<SchemeAwards s={scheme()} />));
    for (const x of ['82,000', '76,214', 'in 2024-25', 'Half for girls', 'Official figure']) expect(t).toContain(x);
    expect(renderToString(<SchemeAwards s={scheme({ awards: undefined })} />)).toBe('');
    expect(renderToString(<SchemeAwards s={scheme({ level: 'college', awards: undefined })} />)).toBe('');
    // the scheme's own rule may say it, and then nothing claims that no count was found
    const tier = (text: string): Tier => ({ label: '', type: 'fixed_inr', value: 1000, period: 'year', cap: null, applies: [], conds: [['selection', null, null, null, text]] } as unknown as Tier);
    const none = scheme({ awards: undefined });
    expect(countInRules(none, tier('aptitude test, then interview; 520 students were planned for 2025-26'))).toContain('520 students');
    expect(countInRules(none, tier('by merit, number not published'))).toBeNull();
    expect(countInRules(scheme(), tier('about 60 students a year'))).toBeNull();
    expect(text(renderToString(<SchemeAwards s={none} said="about 60 students a year" />))).toContain('About 60 students a year.');
  });
  it('never shows an empty dates box', () => {
    const s = scheme({ rounds: [{ year: '2026-27', state: 'all_year', basis: 'official' }] });
    expect(text(renderToString(<SchemeDates s={s} season={2027} now={NOW} />))).toContain('There is no last date');
    expect(canFollow(scheme({ rounds: [{ year: '2026-27', state: 'varies', basis: 'official' }] }), 2027)).toBe(false);
  });
  it('reads a row, and drops a count with no year', () => {
    const row = { scheme_id: 1, seats: null, seats_note: null, got: 500, got_year: null, got_note: null, basis: 'official', url: null, after: [{ what: 'Result', date: 'soon', basis: 'official' }] };
    expect(toAwards(row)).toBeNull();
    expect(toAwards({ ...row, got_year: '2024-25', after: [{ what: 'Result', date: '2027-02-01', basis: 'news' }] })).toEqual({ got: 500, gotYear: '2024-25', basis: 'official', after: [{ what: 'Result', date: '2027-02-01', basis: 'news' }] });
  });
});

describe('the colleges it covers', () => {
  const c = (id: number, state: string, ownership: string | null = null): College => ({ id, name: `College ${id}`, city: 'X', state, tier: '', nirf: null, nirfBand: null, salaryLpa: null, placementPct: null, fee4yLakh: null, ownership, kind: 'Other' });
  const pool = [c(1, 'Maharashtra', 'Private'), c(2, 'Maharashtra', 'Public/Government'), c(3, 'Maharashtra'), c(4, 'Goa')];
  it('counts them for the student\'s state and stream', () => {
    const v = coverSummary(scheme(), p, [], [], pool)!;
    expect(v.head).toBe('Works at all 3 engineering colleges we list in Maharashtra');
    expect(v.total).toBe('Total we list: 4 engineering colleges across India');
    expect(v.short).toBe('All 3 colleges in Maharashtra');
    expect(v.more).toEqual(['It works in every other state too.']);
    expect(v.all.map((x) => x.c.id).slice(0, 3).sort()).toEqual([1, 2, 3]);
  });
  it('says up to where the rules go by the kind of college, and gives no count for a government-only scheme', () => {
    const v = coverSummary(scheme({ cover: cover({ scope: 'kind', who: 'Government colleges in Maharashtra.' }) }), p, [], [], pool)!;
    expect(v.head).toBe('Government engineering colleges in Maharashtra');
    expect(v.total).toBe('Total we list: up to 3 engineering colleges across India');
    expect(coverSummary(scheme({ cover: cover({ scope: 'list', who: 'Listed colleges only', yes: [1, 2] }) }), p, [], [], pool)!.total).toBe('Total we list: 2, all in Maharashtra');
    expect(coverSummary(scheme({ cover: cover({ scope: 'kind', who: 'Colleges approved by AICTE', yes: [1], no: [4] }) }), p, [], [], pool)!.total).toBe('Total we list: 1, all in Maharashtra. 2 more not confirmed');
    expect(v.examples.map((x) => [x.c.id, x.fit])).toEqual([[2, 'ask']]);
    expect(v.more.join(' ')).toContain('not all of them are run by the government');
    expect(coverSummary(scheme({ cover: cover({ scope: 'kind', who: 'Colleges approved by AICTE', no: [1] }) }), p, [], [], pool)!.head).toBe('Up to 2 engineering colleges in Maharashtra');
  });
  it('keeps to the list, puts the student\'s own first, and says when it is only for some courses', () => {
    const v = coverSummary(scheme({ cover: cover({ scope: 'list', who: 'Listed colleges only', yes: [2, 4] }) }), p, [pool[0]], [2], pool)!;
    expect(v.head).toBe('Works at 1 engineering college in Maharashtra');
    expect(v.examples.map((x) => [x.c.id, x.fit, x.tag])).toEqual([[1, 'no', 'list'], [2, 'yes', 'reach'], [4, 'yes', undefined]]);
    expect(coverSummary(scheme({ cover: cover({ notWho: 'Professional courses such as engineering and medical.' }) }), p, [], [], pool)!.head).toMatch(/^Up to/);
    expect(coverSummary(scheme({ cover: cover({ scope: 'list', yes: [4] }) }), p, [], [], pool)!.head).toBe('Works at 1 engineering college across India');
  });
});

describe('following one', () => {
  const s = scheme();
  beforeEach(() => {
    if (!data.scholarships.some((x) => x.id === s.id)) data.scholarships.push(s);
    setState(() => ({ ...freshState(), profile: { ...p, joinYear: 2026 }, follows: { exams: [], colleges: [] } }));
  });
  it('works on a saved copy from before, counts like the others, and is only saved once there is one', () => {
    expect(localSections().follows).toEqual({ exams: [], colleges: [] });
    const left = planStatus(getState()).alertsLeft;
    expect(toggleFollow('scholarships', s.id)).toBe('on');
    expect(getState().follows.scholarships).toEqual([s.id]);
    if (Number.isFinite(left)) expect(planStatus(getState()).alertsLeft).toBe(left - 1);
    expect(localSections().follows).toEqual({ exams: [], colleges: [], scholarships: [s.id] });
    expect(toggleFollow('scholarships', s.id)).toBe('off');
    expect(localSections().follows).toEqual({ exams: [], colleges: [] });
  });
  it('tells the server its id, name and the year', () => {
    toggleFollow('scholarships', s.id);
    expect(followPayload(getState())).toEqual([{ type: 'scholarship', key: String(s.id), meta: { name: 'Test Grant', season: 2026 } }]);
  });
  it('is on the Alerts screen and among the coming dates', () => {
    toggleFollow('scholarships', s.id);
    expect(followedTimeline(getState(), '2026-12-28').map((x) => [x.date, x.title, x.conf])).toEqual([['2026-12-31', 'Last date to apply: Test Grant', 'exact']]);
    expect(text(renderToString(<Alerts />))).toContain('Test Grant');
  });
  it('reminds on official dates, says Tentative on others, and never calls a form open on a guess', () => {
    const sure = plannedReminders(schemeTimeline(s.id, { classLevel: '12', joinYear: 2026 }, NOW), NOW);
    expect(sure.map((r) => r.title)).toEqual(['Tomorrow: Last date to apply: Test Grant', 'Today: Last date to apply: Test Grant']);
    const loose = plannedReminders(schemeTimeline(s.id, { classLevel: '12', joinYear: 2027 }, NOW), NOW);
    expect(loose.map((r) => r.title)).toEqual(['Tomorrow (Tentative): Last date to apply: Test Grant', 'Today (Tentative): Last date to apply: Test Grant']);
    expect(loose[0].body).toContain("isn't confirmed");
    logReminders(sure, NOW);
    expect(screenFor({ app: getState().reminderLog![0].app })).toEqual({ name: 'scholarships', scheme: s.id, from: 'alerts' });
  });
  it('opens from a link by its id, or the list when it is unknown', () => {
    const link = (x: string) => `https://college-finder-eosin.vercel.app/app/scholarship/${Buffer.from(x).toString('base64url')}`;
    expect(screensForLink(link(String(s.id)))).toEqual([{ name: 'scholarships', scheme: s.id }]);
    expect(screensForLink(link('123456789'))).toEqual([{ name: 'scholarships' }]);
    expect(screensForLink(link('x'))).toEqual([{ name: 'scholarships' }]);
  });
});
