// "Tell me more" (31 Dec): what the app reads in a student's own words, what it keeps, and taking it out again.
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { detailsFor } from '../components/TellMore';
import { NavContext, type Nav } from '../components/ui';
import { evidenceOf, ruledOut } from '../lib/affinity';
import { forServer } from '../lib/ai';
import { getSignals } from '../lib/signals';
import { freshState, getState, resetState, setState } from '../lib/store';
import { clean, dropNote, keepNote, needsCare, readTold, tookWords } from '../lib/tell';
import { pushed, showsTabs, tabbed } from '../lib/trail';
import type { Profile } from '../lib/types';
import { Home } from '../screens/Home';
import { Noticed } from '../screens/Noticed';
import { Profile as MyProfile } from '../screens/Profile';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };
const put = (p: Partial<Profile> = {}) => setState(() => ({ ...freshState(), profile: { ...P, ...p } }));
const keys = (t: string, p: Partial<Profile> = {}) => readTold(t, { ...P, ...p }).map((f) => f.k);
afterEach(() => { resetState(); });

describe('reading their own words', () => {
  it('finds fees, places, plans and what they do not want', () => {
    expect(keys('Our budget is under 8 lakh and I want to study in Karnataka')).toEqual(expect.arrayContaining(['fees:8', 'like:state:Karnataka']));
    expect(keys('I want to stay in Pune. Not Bihar.')).toEqual(expect.arrayContaining(['like:state:Maharashtra', 'not:state:Bihar']));
    expect(keys('I want to stay close to home, and do an MBA later')).toEqual(expect.arrayContaining(['place:near', 'goal:mba']));
    expect(keys('fees below 8.5 lakhs')).toContain('fees:8.5');
  });
  it('takes what they enjoy as a branch to think about, not ticked for them', () => {
    const f = readTold('I love building robots and coding', P);
    expect(f.map((x) => [x.k, x.on])).toEqual(expect.arrayContaining([['branch:Robotics', false], ['branch:Computer Science', false]]));
    expect(keys('I love building robots')).toEqual(['branch:Robotics']);
    expect(keys('I love building robots', { stream: 'Law' })).toEqual([]);
  });
  it('reads the family and school for scholarships, never as a wish', () => {
    expect(keys('My father is a farmer and earns 2 lakh a year')).toEqual(expect.arrayContaining(['worker', 'income:2']));
    expect(keys('My father has a government job')).toEqual([]);
    expect(keys('I studied in a government school. I am the first in my family to go to college')).toEqual(['govt', 'first']);
    expect(keys('My mother is in the police')).toEqual(['defence']);
    expect(keys('I got 91% in class 10 and I expect 88% in class 12')).not.toContain('marks:91');
    expect(keys('I got 88% in class 12')).toEqual(['marks:88']);
  });
  it('leaves out what it knows already, and finds nothing in plain talk', () => {
    expect(keys('budget is 8 lakh', { budgetLakh: 8 })).toEqual([]);
    expect(keys('I play the guitar and sing')).toEqual([]);
    expect(keys('')).toEqual([]);
  });
});

describe('what is kept', () => {
  it('takes out long numbers, email addresses and passwords', () => {
    expect(clean('Aadhaar 1234 5678 9012, call 9000000101 or a.b@mail.com, password: abc123')).toBe('Aadhaar [removed], call [removed] or [removed], password [removed]');
    expect(clean('I got 1,20,000 rank and 88% with fees of 8 lakh')).toBe('I got 1,20,000 rank and 88% with fees of 8 lakh');
  });
  it('puts in what they ticked, and forgetting the note takes it out again', () => {
    put({ likes: ['fee:low'] });
    keepNote('Karnataka, not Bihar, budget 8 lakh, hostel', ['like:state:Karnataka', 'not:state:Bihar', 'fees:8', 'hostel']);
    let p = getState().profile!;
    expect(p).toMatchObject({ likes: ['fee:low', 'state:Karnataka'], budgetLakh: 8, hosteller: true });
    expect([...ruledOut(evidenceOf(getState(), getSignals()))]).toEqual(['state:Bihar']);
    expect(tookWords(p.notes![0], p)).toBe('Karnataka, not Bihar, fees up to ₹8 lakh and hostel');
    dropNote(p.notes![0].id); p = getState().profile!;
    expect(p.notes).toEqual([]); expect(p.likes).toEqual(['fee:low']); expect(p.budgetLakh).toBeUndefined(); expect(p.hosteller).toBeUndefined();
    expect([...ruledOut(evidenceOf(getState(), getSignals()))]).toEqual([]);
  });
  it('leaves an answer they changed since as it is', () => {
    put(); keepNote('budget 8 lakh', ['fees:8']);
    setState((x) => ({ ...x, profile: { ...x.profile!, budgetLakh: 12 } }));
    dropNote(getState().profile!.notes![0].id);
    expect(getState().profile!.budgetLakh).toBe(12);
  });
  it('goes to the online counsellor as their words alone', () => {
    put(); keepNote('I love music', ['hostel']);
    expect(forServer(getState().profile)!.notes).toEqual([{ id: expect.any(String), text: 'I love music', at: expect.any(String) }]);
  });
});

describe('words that need a person', () => {
  it('notices them, in English and Hindi', () => {
    for (const t of ['I want to die', "I don't want to live anymore", 'thinking of suicide', 'main marna chahta hoon', 'jeena nahi hai', 'मैं मरना चाहता हूँ']) expect(needsCare(t), t).toBe(true);
    for (const t of ['I am dying to get into IIT', 'I want to live in Delhi', 'The syllabus is killing my weekends', 'I am worried about fees']) expect(needsCare(t), t).toBe(false);
  });
});

describe('where it shows', () => {
  it('is offered on Home, My profile and What I know about you, as something optional', () => {
    put();
    for (const el of [<Home />, <MyProfile />, <Noticed />]) { const h = html(el); expect(h).toContain('Want to tell me more about you?'); expect(h).toContain("Only if you'd like to"); }
    keepNote('I love music', []);
    expect(html(<Noticed />)).toContain('In your own words');
    expect(html(<Noticed />)).toContain('I love music');
    expect(html(<Home />)).toContain('Anything else I should know?');
  });
  it('is a tab of its own, and a page with a Back arrow when opened from another one', () => {
    put();
    expect(html(<Noticed tab />)).toContain('Your preferences'); expect(html(<Noticed tab />)).not.toContain('aria-label="Back"');
    expect(html(<Noticed />)).toContain('What I know about you'); expect(html(<Noticed />)).toContain('aria-label="Back"');
    const st = tabbed([{ name: 'home', tab: true }], { name: 'noticed' });
    expect(showsTabs(st)).toBe(true); expect(showsTabs(pushed(st, { name: 'prep', from: 'home' }))).toBe(false);
  });
  it('lists only details they have not given', () => {
    const ids = (p: Partial<Profile>) => detailsFor({ ...P, ...p }).map((a) => a.id);
    expect(ids({})).toEqual(expect.arrayContaining(['income', 'marks', 'first', 'hostel', 'pcm']));
    expect(ids({ incomeInr: 250000, hosteller: false })).not.toEqual(expect.arrayContaining(['income']));
    expect(ids({ hosteller: false })).not.toContain('hostel');
    expect(ids({ classLevel: '11' })).not.toContain('pcm');
  });
});
