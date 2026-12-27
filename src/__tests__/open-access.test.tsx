// Everything open to every student (27 Dec 2026), and back again with one switch on the server.
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { data } from '../lib/data';
import { toggleFollow } from '../lib/follow';
import { premiumOpen, refreshPremiumOpen, setPremiumOpen } from '../lib/openAccess';
import { canUse, consume, planStatus, type Feature } from '../lib/plan';
import { freshState, getState, resetState, setState } from '../lib/store';
import type { AppState } from '../lib/types';
import { Alerts } from '../screens/Alerts';
import { Chat } from '../screens/Chat';
import { Choices } from '../screens/Choices';
import { CollegeDetail } from '../screens/CollegeDetail';
import { Colleges } from '../screens/Colleges';
import { Compare } from '../screens/Compare';
import { Home } from '../screens/Home';
import { Onboarding } from '../screens/Onboarding';
import { Paywall } from '../screens/Paywall';
import { Profile } from '../screens/Profile';
import { Scholarships } from '../screens/Scholarships';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: ReactElement) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const DAY = 86400000;
const iit = data.colleges.find((c) => c.kind === 'IIT')!;
const base = freshState().plan;
const plans: Record<string, AppState['plan']> = {
  'trial over': { ...base, installedAt: new Date(Date.now() - 30 * DAY).toISOString(), usage: { ...base.usage, searches: 5, chats: 3 } },
  'new': base,
  'premium (test mode)': { ...base, installedAt: new Date(Date.now() - 30 * DAY).toISOString(), premiumUntil: new Date(Date.now() + 30 * DAY).toISOString(), premiumKind: 'monthly' },
};
const student = (plan: AppState['plan']) => setState(() => ({
  ...freshState(), plan,
  profile: { name: 'Asha Rao', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', stream: 'Engineering', scores: { 'JEE Main': { rank: 20000 } }, branches: ['Computer Science'], incomeInr: 200000, class12Pct: 91 },
  follows: { exams: ['JEE Main', 'BITSAT', 'COMEDK'], colleges: [] },
  compare: [iit.id, data.colleges[30].id],
}));
const ALL: Feature[] = ['search', 'chat', 'predictor', 'scholarshipPredictor', 'alerts'];
const screens = (): ReactElement[] => [<Home />, <Colleges />, <Colleges mode="foryou" />, <Colleges mode="explore" />, <CollegeDetail id={iit.id} />, <Compare />, <Choices />, <Scholarships />, <Chat />, <Alerts />, <Profile />];
/** Words that only ever sell, limit or count down. */
const SELLS = /See Premium|Unlock with Premium|Premium (shows|checks|gives|compares|is on)|Start Premium|Upgrade|Free plan|Free trial|free (searches|questions?|chats)|days? left with|₹199|₹999/i;

afterEach(() => { setPremiumOpen(true); resetState(); });

describe('while everything is open', () => {
  it('is how the app starts, before it has reached the server', () => expect(premiumOpen()).toBe(true));

  for (const [who, plan] of Object.entries(plans)) {
    it(`${who}: every feature works and no screen sells or limits anything`, () => {
      student(plan);
      expect(planStatus(getState()).tier).toBe('open');
      for (const f of ALL) expect(canUse(getState(), f), f).toBe(true);
      for (const el of screens()) expect(html(el).match(SELLS)?.[0], (el.type as { name: string }).name).toBeUndefined();
      expect(toggleFollow('exams', 'VITEEE')).toBe('on');
    });
  }

  it('counts nothing and leaves the student’s own plan alone', () => {
    student(plans['trial over']);
    const before = getState().plan;
    const after = consume(consume(getState(), 'chats'), 'searches').plan;
    expect(after).toEqual(before);
  });

  it('the Premium page has no price and nothing to buy; the start says everything is free', () => {
    student(plans['trial over']);
    const h = html(<Paywall reason="predictor" />);
    expect(h).toContain('Everything is open and free right now');
    expect(h).not.toMatch(/₹|Start Premium/);
    expect(html(<Onboarding onAdmin={() => {}} onDone={() => {}} />)).toContain('Everything is free right now.');
    expect(html(<Onboarding onAdmin={() => {}} onDone={() => {}} />)).not.toMatch(/free for 7 days/);
  });
});

describe('locking it again', () => {
  const answer = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

  it('false on the server brings the old plan back for everyone, and true opens it again', async () => {
    student(plans['trial over']);
    await refreshPremiumOpen(answer([{ value: false }]));
    expect(planStatus(getState()).tier).toBe('free');
    expect(canUse(getState(), 'predictor')).toBe(false);
    expect(html(<Colleges mode="foryou" />)).toContain('Unlock with Premium');
    expect(html(<Paywall reason="predictor" />)).toContain('Start Premium');
    student(plans['new']);
    expect(planStatus(getState()).tier).toBe('trial');
    student(plans['premium (test mode)']);
    expect(planStatus(getState()).tier).toBe('premium');
    await refreshPremiumOpen(answer([{ value: true }]));
    expect(planStatus(getState()).tier).toBe('open');
  });

  it('offline, an error, a missing row or an odd value keeps the last answer', async () => {
    for (const last of [true, false]) {
      setPremiumOpen(last);
      await refreshPremiumOpen((async () => { throw new Error('offline'); }) as unknown as typeof fetch);
      await refreshPremiumOpen(answer({ message: 'no such table' }, false));
      await refreshPremiumOpen(answer([]));
      await refreshPremiumOpen(answer([{ value: 'false' }]));
      expect(premiumOpen()).toBe(last);
    }
  });
});
