// What a student leans towards, and what the lists do with it (lib/affinity.ts, 30 Dec).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { evidenceOf, leanAsk, leanClusters, leaningsOf, leanSort, picksFor, ruledOut } from '../lib/affinity';
import { data } from '../lib/data';
import { noteWords, readMessage } from '../lib/said';
import { getSignals, noteOpen, noteScreen, noteSearch, noteTap, notMe, setAffinityOff, setOpensBuilt, setOpensOn, setSignals, type Signals } from '../lib/signals';
import { freshState, resetState, setState } from '../lib/store';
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
const sig = (x: Partial<Signals> = {}): Signals => ({ v: 1, not: [], rest: {}, opens: [], searches: [], taps: [], ...x });
const said = (text: string, via?: 'whatsapp' | 'web', at = ago(1)): ChatMsg => ({ id: text, from: 'me', text, at, ...(via ? { via } : {}) });
const work = (s: AppState, g = sig()) => {
  const all = Object.values(s.profile!.scores).some((x) => x.rank) ? matches(s.profile!) : [];
  const ev = evidenceOf(s, g, now), leanings = leaningsOf(s.profile!, ev, { not: g.not, matches: all });
  return { ev, leanings, keys: leanings.map((l) => l.key), picks: picksFor(s, g, leanings, all, ruledOut(ev)), all, ask: leanAsk(s, g, ev, leanings, today) };
};
const NITS = data.colleges.filter((c) => c.kind === 'NIT').map((c) => c.id);
const KARNATAKA = [2260, 902, 899];

afterEach(() => { resetState(); setOpensBuilt(false); });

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
  it('does not take opening the first cards of the home-state row for a wish to stay home', () => {
    setOpensBuilt(true);
    const first = clusters(P)[0].colleges.slice(0, 3).map((c) => c.id);
    expect(work(state(), sig({ opensOn: true, opens: first.map((c) => ({ c, at: ago(1) })) })).keys).not.toContain('state:Delhi');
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

describe('searches, taps and what they told us', () => {
  const TN = [2268, 2269, 2282];
  it('learns a place from searches alone', () => {
    const searches = [1, 2, 3].map((d) => ({ t: ['state:Maharashtra'], at: ago(d) }));
    const x = work(state(), sig({ opensOn: true, searches }));
    expect(x.keys).toEqual(['state:Maharashtra']);
    expect(x.leanings[0].because).toEqual(['You searched for Maharashtra, 3 times']);
    expect(work(state(), sig({ opensOn: false, searches })).ev).toEqual([]);
  });
  it('counts a college looked into more than one only opened', () => {
    const opens = TN.map((c) => ({ c, at: ago(1) })), taps = TN.flatMap((c) => [{ k: 'fees' as const, c, at: ago(1) }, { k: 'steps' as const, c, at: ago(1) }]);
    expect(work(state(), sig({ opensOn: true, opens })).keys).toEqual([]);
    const x = work(state(), sig({ opensOn: true, opens, taps }));
    expect(x.keys).toContain('state:Tamil Nadu');
    expect(x.leanings.find((l) => l.key === 'state:Tamil Nadu')!.because[0]).toMatch(/^You looked closely at /);
  });
  it('uses the budget and plans they gave from the start, and never income, category or marks', () => {
    const x = work(state({ profile: { ...P, budgetLakh: 6, goals: ['placements'] } }));
    expect(x.keys.sort()).toEqual(['fee:low', 'jobs:high']);
    expect(x.leanings.every((l) => l.told)).toBe(true);
    for (const c of x.picks) expect(c.c.fee4yLakh).toBeLessThanOrEqual(6);
    expect(work(state({ profile: { ...P, category: 'SC', incomeInr: 90000, class12Pct: 95, local: { community: 'muslim', fits: ['single'] } } })).ev).toEqual([]);
  });
  it('learns from filters, says so, and counts each one once a day', () => {
    const x = work(state(), sig({ opensOn: true, searches: [1, 2, 3].map((d) => ({ t: ['run:govt'], f: true as const, at: ago(d) })) }));
    expect(x.keys).toEqual(['run:govt']);
    expect(x.leanings[0].because).toEqual(['You filtered by government colleges, 3 times']);
    setOpensBuilt(true); setOpensOn(true);
    noteSearch({ t: ['run:govt'], f: true }); noteSearch({ t: ['run:govt', 'fee:low'], f: true }); noteSearch({ t: ['run:govt'] });
    expect(getSignals().searches.map((y) => [y.t, !!y.f])).toEqual([[['run:govt'], true], [['fee:low'], true], [['run:govt'], false]]);
  });
  it('asks about an exam whose page they opened on two days', () => {
    const tap = (d: number) => ({ k: 'exam:VITEEE' as const, at: ago(d) });
    expect(work(state(), sig({ opensOn: true, taps: [tap(1)] })).ask).toBeNull();
    expect(work(state(), sig({ opensOn: true, taps: [tap(1), tap(3)] })).ask).toMatchObject({ kind: 'exam', exam: 'VITEEE', colleges: [] });
    expect(work(state({ profile: { ...P, notTaking: ['VITEEE'] } }), sig({ opensOn: true, taps: [tap(1), tap(3)] })).ask).toBeNull();
  });
  it('keeps the place a search names, not its words, and not which scholarship was opened', () => {
    setOpensBuilt(true); setOpensOn(true);
    noteWords('my secret words pune', 'Engineering'); noteWords('orphan scholarship', 'Engineering');
    noteTap('scheme'); noteTap('fees', 2269); noteTap('fees', 2269);
    noteScreen({ name: 'exam', exam: 'VITEEE' }); noteScreen({ name: 'colleges', cluster: 'govt' }); noteScreen({ name: 'college', id: 2269 });
    const kept = JSON.stringify(getSignals());
    expect(kept).not.toMatch(/secret|orphan/);
    expect(getSignals().searches).toHaveLength(1);
    expect(getSignals().taps.map((t) => t.k)).toEqual(['scheme', 'fees', 'exam:VITEEE', 'group:govt']);
    expect(getSignals().opens).toHaveLength(1);
  });
  it('asks once before counting, and the app without the switch never asks', () => {
    setState(() => state());
    expect(html(<Colleges mode="foryou" />)).not.toContain('learn from you');
    setOpensBuilt(true);
    expect(html(<Colleges mode="foryou" />)).toContain('learn from you');
    setOpensOn(false);
    expect(html(<Colleges mode="foryou" />)).not.toContain('learn from you');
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
  it('keeps to the budget and leaves out saved colleges and exams not taken', () => {
    const s = state({ profile: scored({ budgetLakh: 8 }), shortlist: NITS.slice(4, 8) });
    for (const x of work(s).picks) { expect(x.c.fee4yLakh).toBeLessThanOrEqual(8); expect(s.shortlist).not.toContain(x.c.id); }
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
  it('counts opened pages and searches only when offered and turned on, once a day, and clears them when turned off', () => {
    noteOpen(1); setOpensOn(true); noteOpen(1);
    expect(getSignals().opens).toEqual([]); // the live app does not offer it
    setOpensBuilt(true);
    noteOpen(1); noteOpen(1); noteSearch({ t: ['state:Kerala'] });
    expect(getSignals().opens).toHaveLength(1);
    expect(getSignals().searches).toHaveLength(1);
    setOpensOn(false);
    expect(getSignals()).toMatchObject({ opens: [], searches: [], taps: [] });
  });
  it('sends none of it to the server and clears it with the phone data', () => {
    setOpensBuilt(true); setOpensOn(true); noteOpen(2260); notMe('state:Kerala');
    expect(JSON.stringify(localSections())).not.toMatch(/Kerala|opens/);
    resetState();
    expect(getSignals()).toEqual({ v: 1, not: [], rest: {}, opens: [], searches: [], taps: [] });
  });
});

describe('the screens', () => {
  it('leaves the page as it was for a new student, and shows the row once there is enough', () => {
    setState(() => state());
    expect(html(<Colleges mode="foryou" />)).not.toContain('lean-row');
    expect(html(<Home />)).toContain('Top engineering colleges');
    setState(() => state({ shortlist: KARNATAKA }));
    expect(html(<Colleges mode="foryou" />)).toMatch(/More you may like[\s\S]*You seem to like Karnataka\./);
    expect(html(<Home />)).toContain('More you may like');
    setAffinityOff(true);
    expect(html(<Colleges mode="foryou" />)).not.toContain('lean-row');
  });
  it('shows why, and offers to count opened pages only in a build that can', () => {
    setState(() => state({ shortlist: KARNATAKA }));
    const h = html(<Noticed />);
    expect(h).toContain('Colleges in Karnataka');
    expect(h).toContain('You saved');
    expect(h).not.toContain('search, filter, open and tap');
    setOpensBuilt(true);
    expect(html(<Noticed />)).toContain('search, filter, open and tap');
    setSignals((s) => ({ ...s, not: ['state:Karnataka'] }));
    expect(html(<Noticed />)).toMatch(/You took off[\s\S]*Karnataka/);
  });
});
