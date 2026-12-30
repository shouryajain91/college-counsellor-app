// What a student leans towards, and what the lists do with it (lib/affinity.ts, 30 Dec).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { evidenceOf, leanAsk, leanClusters, leaningsOf, leanSort, picksFor, ruledOut } from '../lib/affinity';
import { data } from '../lib/data';
import { readMessage } from '../lib/said';
import { getSignals, notMe, setAffinityOff, setSignals, type Signals } from '../lib/signals';
import { prefsOf, setLike } from '../lib/prefs';
import { starterFor } from '../lib/starter';
import { CollegeDetail } from '../screens/CollegeDetail';
import { ExamDetail } from '../screens/Exams';
import { freshState, getState, resetState, setState } from '../lib/store';
import { localSections } from '../lib/sync';
import type { AppState, ChatMsg, Profile } from '../lib/types';
import { matches } from '../lib/why';
import { clusters } from '../lib/clusters';
import { Colleges } from '../screens/Colleges';
import { Home } from '../screens/Home';
import { Noticed } from '../screens/Noticed';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const now = new Date(), today = now.toISOString().slice(0, 10), ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
const P: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };
const state = (x: Partial<AppState> = {}): AppState => ({ ...freshState(), profile: P, ...x });
const sig = (x: Partial<Signals> = {}): Signals => ({ v: 1, not: [], rest: {}, ...x });
const said = (text: string, via?: 'whatsapp' | 'web', at = ago(1)): ChatMsg => ({ id: text, from: 'me', text, at, ...(via ? { via } : {}) });
const work = (s: AppState, g = sig()) => {
  const all = Object.values(s.profile!.scores).some((x) => x.rank) ? matches(s.profile!) : [];
  const ev = evidenceOf(s, g, now), leanings = leaningsOf(s.profile!, ev, { not: g.not, matches: all });
  return { ev, leanings, keys: leanings.map((l) => l.key), picks: picksFor(s, leanings, all, ruledOut(ev)), all, ask: leanAsk(s, g, ev, leanings, today) };
};
const NITS = data.colleges.filter((c) => c.kind === 'NIT').map((c) => c.id);
const KARNATAKA = [2260, 902, 899];

afterEach(() => { resetState(); });

describe('reading what a student wrote', () => {
  const r = (t: string) => readMessage(t, 'Engineering');
  it('takes places, kinds and money, and leaves out where they live', () => {
    expect(r('I am from Bihar, want colleges in Karnataka').want).toEqual(['state:Karnataka']);
    expect(r('fees kam wale government colleges batao').want.sort()).toEqual(['fee:low', 'run:govt']);
    expect(r('I live in Kerala').want).toEqual([]);
    expect(r('hello')).toEqual({ want: [], not: [], colleges: [] });
  });
  it('reads a no as a no', () => {
    expect(r('Which NITs can I get? not bangalore')).toMatchObject({ want: ['kind:NIT'], not: ['state:Karnataka'] });
    expect(r("don't want Delhi, prefer Pune")).toMatchObject({ want: ['state:Maharashtra'], not: ['state:Delhi'] });
  });
  it('finds a college by its name without reading its name as a place or a kind', () => {
    const x = r('is NIT Trichy better than VIT Vellore');
    expect(x.colleges).toHaveLength(2);
    expect(x.want).toEqual([]);
  });
});

describe('leanings', () => {
  it('says nothing for a new student or after one save', () => {
    expect(work(state()).leanings).toEqual([]);
    expect(work(state({ shortlist: [NITS[0]] })).leanings).toEqual([]);
  });
  it('gives two students with the same answers different leanings', () => {
    expect(work(state({ shortlist: KARNATAKA })).keys).toEqual(['state:Karnataka']);
    const nits = work(state({ shortlist: NITS.slice(4, 8) }));
    expect(nits.keys).toEqual(['kind:NIT']); // not also government, cheap and well placed, which every NIT is
    expect(nits.leanings[0].because[0]).toMatch(/^You saved .* and 1 more$/);
  });
  it('lets old chats fade and drops what the student took off or ruled out', () => {
    const chat = (d: number) => [said('colleges in Karnataka', undefined, ago(d)), said('Bangalore colleges please', undefined, ago(d))];
    expect(work(state({ chat: chat(1) })).keys).toContain('state:Karnataka');
    expect(work(state({ chat: chat(200) })).keys).not.toContain('state:Karnataka');
    expect(work(state({ shortlist: KARNATAKA }), sig({ not: ['state:Karnataka'] })).keys).toEqual([]);
    expect(work(state({ shortlist: KARNATAKA, chat: [said('not Bangalore')] })).keys).toEqual([]);
  });
  it('counts WhatsApp and website chats only once the number is confirmed', () => {
    const chatServer = [said('government colleges with low fees', 'whatsapp'), said('less fees please', 'web')];
    expect(work(state({ chatServer, chatLinked: false })).ev).toEqual([]);
    expect(work(state({ chatServer, chatLinked: true })).keys).toContain('fee:low');
  });
});

describe('what they told us', () => {
  it('uses the budget and plans they gave, and never income, category or marks', () => {
    const x = work(state({ profile: { ...P, budgetLakh: 6, goals: ['placements'] } }));
    expect(x.keys.sort()).toEqual(['fee:low', 'jobs:high']);
    expect(x.leanings.every((l) => l.told)).toBe(true);
    for (const c of x.picks) expect(c.c.fee4yLakh).toBeLessThanOrEqual(7.5);
    expect(work(state({ profile: { ...P, category: 'SC', incomeInr: 90000, class12Pct: 95, local: { community: 'muslim', fits: ['single'] } } })).ev).toEqual([]);
  });
  it('puts every preference they added first, however many, over what it guessed', () => {
    const likes = ['state:Karnataka', 'state:Kerala', 'state:Goa', 'fee:low', 'jobs:high', 'run:govt'];
    const x = work(state({ profile: { ...P, likes }, shortlist: NITS.slice(4, 8) }), sig({ not: ['state:Goa'] }));
    expect(new Set(x.keys.slice(0, 6))).toEqual(new Set(likes));
    expect(x.keys).toContain('kind:NIT');
    expect(x.leanings.slice(0, 6).every((l) => l.liked && l.strong)).toBe(true);
  });
  it('adds and takes off a preference, and adding one undoes an earlier "not me"', () => {
    setState(() => state()); notMe('state:Kerala');
    setLike('state:Kerala', true); setLike('state:Kerala', true);
    expect(getState().profile!.likes).toEqual(['state:Kerala']);
    expect(getSignals().not).toEqual([]);
    setLike('state:Kerala', false);
    expect(getState().profile!.likes).toEqual([]);
  });
});

describe('the first list for a new student', () => {
  const up = (...e: string[]) => Object.fromEntries(e.map((x) => [x, { status: 'upcoming' as const }]));
  it('differs by state, category and exams, and gives each college its reason', () => {
    const delhi = starterFor({ ...P, gender: 'male', scores: up('JEE Main', 'BITSAT') }), odisha = starterFor({ ...P, homeState: 'Odisha', category: 'OBC' });
    expect(delhi.length).toBeGreaterThan(3);
    expect(delhi.map((x) => x.c.id)).not.toEqual(odisha.map((x) => x.c.id));
    expect(delhi[0].why).toMatch(/^Last computer science seat in \d{4}: rank [\d,]+ for Delhi students, [\d,]+ for others$/);
    expect(delhi.find((x) => x.kind === 'exam')!.why).toBe('Takes BITSAT, which you picked');
    expect(odisha[0].why).toMatch(/OBC students from Odisha/);
    expect(new Set(delhi.map((x) => x.c.id)).size).toBe(delhi.length);
  });
  it('works in every stream, and stops once there is a score', () => {
    for (const [stream, exam] of [['Medical', 'NEET UG'], ['Law', 'CLAT'], ['Commerce', 'CUET UG'], ['Design', 'UCEED'], ['Sciences', 'CUET UG']] as const) expect(starterFor({ ...P, stream, scores: up(exam) }).length, stream).toBeGreaterThan(2);
    expect(starterFor({ ...P, scores: { 'JEE Main': { status: 'taken', rank: 22000 } } })).toEqual([]);
  });
  it('leaves out colleges well over the budget and exams not taken', () => {
    for (const x of starterFor({ ...P, budgetLakh: 6 })) expect(x.c.fee4yLakh ?? 0).toBeLessThanOrEqual(7.5);
  });
});

describe('what the lists do with it', () => {
  const scored = (x: Partial<Profile> = {}): Profile => ({ ...P, homeState: 'Bihar', scores: { 'JEE Main': { status: 'taken', rank: 22000 } }, ...x });
  it('never changes a chance or leaves a college out', () => {
    const s = state({ profile: scored(), shortlist: NITS.slice(4, 8) }), { all, leanings } = work(s), sorted = leanSort(all, leanings, s.profile!);
    expect(sorted.map((m) => m.chance)).toEqual(all.map((m) => m.chance));
    expect(new Set(sorted.map((m) => m.college.id))).toEqual(new Set(all.map((m) => m.college.id)));
    expect(sorted.map((m) => m.college.id)).not.toEqual(all.map((m) => m.college.id));
  });
  it('keeps near the budget, says when a college is above it, and leaves out saved colleges and exams not taken', () => {
    const s = state({ profile: scored({ budgetLakh: 8 }), shortlist: NITS.slice(4, 8) });
    for (const x of work(s).picks) { expect(x.c.fee4yLakh).toBeLessThanOrEqual(10); if (x.c.fee4yLakh! > 8.5) expect(x.why).toMatch(/lakh above your range|worth a look/); expect(s.shortlist).not.toContain(x.c.id); }
    expect(work(state({ profile: scored({ notTaking: ['JEE Main'] }), shortlist: NITS.slice(4, 8) })).picks.filter((x) => x.c.kind === 'NIT')).toEqual([]);
  });
  it('leaves out a place the student said no to in a chat, until they ask for it again', () => {
    const s = (chat: ChatMsg[]) => work(state({ shortlist: NITS.slice(4, 8), chat })).picks.map((x) => x.c.state);
    const first = s([])[0];
    expect(s([said(`not ${first}`)])).not.toContain(first);
    expect(s([said(`not ${first}`, undefined, ago(2)), said(`colleges in ${first}`)])).toContain(first);
  });
  it('does not bring the same saves back under another name after "That\'s not me"', () => {
    expect(work(state({ shortlist: NITS.slice(4, 8) }), sig({ not: ['kind:NIT'] })).leanings).toEqual([]);
  });
  it('gives each pick its reason and ends with one from outside', () => {
    const { picks } = work(state({ shortlist: KARNATAKA }));
    expect(picks.length).toBeGreaterThan(3);
    expect(picks[0].why).toMatch(/^In Karnataka/);
    expect(picks.filter((x) => x.other)).toHaveLength(1);
    expect(picks[picks.length - 1].c.state).not.toBe('Karnataka');
  });
  it('puts the group they lean to first and keeps every other group', () => {
    const { leanings } = work(state({ shortlist: KARNATAKA })), g = leanClusters(P, leanings);
    expect(g[0].title).toBe('Top in Karnataka');
    expect(g.slice(1).map((x) => x.key)).toEqual(clusters(P).map((x) => x.key));
  });
  it('asks about an exam a saved college needs, once, and never adds it', () => {
    const s = state({ shortlist: [2260] }), { ask } = work(s);
    expect(ask).toMatchObject({ kind: 'exam', exam: 'MET' });
    expect(work(s, sig({ rest: { 'exam:MET': '2999-01-01' } })).ask).toBeNull();
    expect(work(state({ profile: { ...P, notTaking: ['MET'] }, shortlist: [2260] })).ask).toBeNull();
  });
});

describe('what is kept', () => {
  it('keeps only the student\'s own choices, clears them with the phone data, and saves preferences with the profile', () => {
    setState(() => state()); notMe('state:Kerala'); setLike('state:Goa', true);
    expect(Object.keys(getSignals()).sort()).toEqual(['not', 'rest', 'v']);
    expect(JSON.stringify(localSections())).toMatch(/state:Goa/);
    expect(JSON.stringify(localSections())).not.toMatch(/Kerala/);
    resetState();
    expect(getSignals()).toEqual({ v: 1, not: [], rest: {} });
  });
  it('writes nothing when a college, an exam or a list is only looked at', () => {
    setState(() => state());
    const was = JSON.stringify([getState(), getSignals()]);
    html(<CollegeDetail id={2269} />); html(<ExamDetail exam="VITEEE" />); html(<Colleges mode="explore" />);
    expect(JSON.stringify([getState(), getSignals()])).toBe(was);
  });
});

describe('the screens', () => {
  it('gives a new student a first list and one question, and the learned row once there is enough', () => {
    setState(() => state());
    const h = html(<Colleges mode="foryou" />);
    expect(h).toMatch(/Good places to start, Asha[\s\S]*What matters most to you\?/);
    expect(h).not.toContain('My picks for you');
    expect(html(<Home />)).toContain('Good places to start, Asha');
    setState(() => state({ shortlist: KARNATAKA }));
    expect(html(<Colleges mode="foryou" />)).toMatch(/My picks for you[\s\S]*I picked these because you seem to like Karnataka\./);
    setState(() => state({ profile: { ...P, likes: ['state:Karnataka'] } }));
    expect(html(<Colleges mode="foryou" />)).toMatch(/I picked these because you like Karnataka\./);
    expect(html(<Colleges mode="foryou" />)).not.toContain('What matters most to you?');
    setAffinityOff(true);
    expect(html(<Colleges mode="foryou" />)).not.toContain('lean-row');
  });
  it('asks on the college page and the exam page, and stops when there is nothing to add', () => {
    setState(() => state());
    const c = data.colleges.find((x) => x.id === 2269)!;
    expect(prefsOf(c, P)[0]).toBe('state:Tamil Nadu');
    expect(html(<CollegeDetail id={2269} />)).toContain('Can I recommend more colleges around this cost?');
    expect(html(<ExamDetail exam="VITEEE" />)).toContain('Should I add VITEEE to your plan?');
    expect(html(<ExamDetail exam="JEE Main" />)).not.toContain('Should I add JEE Main');
    setState(() => state({ profile: { ...P, budgetLakh: 30, likes: prefsOf(c, P), notTaking: ['VITEEE'] } }));
    expect(html(<CollegeDetail id={2269} />)).not.toContain('Can I recommend');
    expect(html(<ExamDetail exam="VITEEE" />)).not.toContain('Should I add VITEEE to your plan?');
  });
  it('shows why and what was taken off', () => {
    setState(() => state({ shortlist: KARNATAKA }));
    const h = html(<Noticed />);
    expect(h).toMatch(/You like Karnataka[\s\S]*(Still a guess|Fairly sure)/);
    expect(h).toContain('You saved');
    setSignals((s) => ({ ...s, not: ['state:Karnataka'] }));
    expect(html(<Noticed />)).toMatch(/You took off[\s\S]*Karnataka/);
  });
});
