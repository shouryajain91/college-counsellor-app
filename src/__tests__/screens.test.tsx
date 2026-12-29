import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext, type Nav, type Screen } from '../components/ui';
import { setState } from '../lib/store';
import { Admin } from '../screens/Admin';
import { Alerts } from '../screens/Alerts';
import { Chat } from '../screens/Chat';
import { CollegeDetail } from '../screens/CollegeDetail';
import { Colleges } from '../screens/Colleges';
import { ExamDetail, Exams } from '../screens/Exams';
import { Home } from '../screens/Home';
import { Onboarding } from '../screens/Onboarding';
import { Paywall } from '../screens/Paywall';
import { Profile } from '../screens/Profile';
import { Scholarships } from '../screens/Scholarships';
import { data } from '../lib/data';
import type { ReactElement } from 'react';

const nav: Nav = { push: (_s: Screen) => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: ReactElement) =>
  renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>)
    .replace(/<!-- -->/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');

describe('every screen renders', () => {
  it('shows onboarding before a profile exists', () => {
    expect(html(<Onboarding onAdmin={() => {}} onDone={() => {}} />)).toContain('Get started');
  });

  it('renders the student screens with a profile', () => {
    setState((s) => ({
      ...s,
      profile: { name: 'Asha Rao', classLevel: '12', homeState: 'Rajasthan', category: 'OBC', gender: 'female', scores: { 'JEE Main': { rank: 20000, categoryRank: 4000 } }, branches: ['Computer Science'], incomeInr: 200000, class12Pct: 91 },
      follows: { exams: ['JEE Main'], colleges: [data.colleges[30].id] },
      chat: [{ id: '1', from: 'me', text: 'hi' }, { id: '2', from: 'bot', text: 'Hello', colleges: [data.colleges[0].id], chips: ['Scholarships for me'] }],
    }));
    const iit = data.colleges.find((c) => c.kind === 'IIT')!;
    const pages: [ReactElement, string][] = [
      [<Home />, 'Hi Asha'],
      [<Home />, 'Best fits for you'],
      [<Colleges />, 'Based on'],
      [<Colleges mode="explore" />, 'colleges'],
      [<CollegeDetail id={iit.id} />, iit.name],
      [<CollegeDetail id={iit.id} />, 'What rank do I need?'],
      [<CollegeDetail id={data.colleges.find((c) => c.kind === 'NIT')!.id} />, 'Why we say this'],
      [<Exams />, 'JEE Main'],
      [<ExamDetail exam="JEE Main" />, 'Dates'],
      [<Scholarships />, 'Anywhere'],
      [<Alerts />, 'Following'],
      [<Chat />, 'Hello'],
      [<Profile />, 'For your college matches'],
      [<Paywall reason="predictor" />, 'chances'],
      [<Admin />, 'PIN'],
    ];
    for (const [el, text] of pages) expect(html(el), text).toContain(text);
  });
});
