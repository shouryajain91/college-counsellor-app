// The scholarship check (27 Dec): every scheme sorted by what the student can do about it, one useful question at a time,
// no wrong "no", and the more personal answers never leave the phone.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { answered, costAfterAid, oddsOf } from '../lib/aid';
import { checkScheme, nextQuestions, runCheck } from '../lib/check';
import { forServer } from '../lib/ai';
import { applyDoc, localSections } from '../lib/sync';
import { bcListFits, boardFits, communityFits, familyFits, incomeFits, outsideStates, sportsFits } from '../lib/personalRules';
import { checkCond } from '../lib/scholarships';
import { freshState, getState, setState } from '../lib/store';
import { ASKS } from '../screens/scholarAsk';
import { Scholarships } from '../screens/Scholarships';
import type { College, Cond, Profile, Scholarship, Tier } from '../lib/types';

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
    expect(checkScheme(s, p)!.asks).toEqual(['incomeExact']);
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
      const done = a.options ? a.options(p)[0].put(p) : a.ticks ? a.putTicks!(p, []) : a.number!.put(p, 85);
      expect(answered(a.id, done), a.id).toBe(true);
      if (a.id !== 'incomeExact') expect(a.said(done), a.id).toBeTruthy();
    }
  });
  it('does not ask a Class 11 student for Class 12 marks', () => {
    expect(checkScheme(scheme(23, [cond('class12_pct', { min: 80 })]), student({ classLevel: '11', class12Pct: undefined }))!.asks).toEqual([]);
  });
});

describe('answers that stay on the phone', () => {
  const p = student({ local: { community: 'sikh', fits: ['orphan'], sports: 3 } });
  beforeEach(() => setState(() => ({ ...freshState(), profile: p })));
  it('are left out of what the server and the AI get', () => {
    expect(JSON.stringify(forServer(p))).not.toMatch(/sikh|orphan|local/);
    expect(JSON.stringify(localSections(getState()).profile)).not.toMatch(/sikh|orphan|local/);
  });
  it('survive a copy coming back from the server', () => {
    applyDoc({ v: 1, sections: { profile: { at: '2099-01-01T00:00:00Z', data: { ...student(), name: 'Asha R' } } } });
    expect(getState().profile!.name).toBe('Asha R');
    expect(getState().profile!.local?.community).toBe('sikh');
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
  });
});
