// Shourya, 30 Dec 2026: Back goes to the last screen, the "Ask about" chat stays on its college or exam, and WhatsApp
// chats join the app's chat with no code. The scrolling itself is walked in a browser (scripts/nav-walk).
import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { aboutName, aboutReply } from '../lib/aboutChat';
import { aiAsk, aiLink, LINK_WORDS, setAiFetch } from '../lib/ai';
import { collegeById, data } from '../lib/data';
import { shortName } from '../lib/names';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import { linked, MAX_TRAIL, numbered, pushed, showsTabs, tabbed, type Entry } from '../lib/trail';
import { resetUi, savedStack, setUi } from '../lib/ui';
import { Chat } from '../screens/Chat';
import { ExamDetail } from '../screens/Exams';
import { emptyProfile } from '../screens/questions';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const names = (st: Entry[]) => st.map((e) => e.name);
afterEach(() => { resetState(); resetUi(); setAiFetch(null); });

describe('the trail Back walks', () => {
  test('a link to a tab keeps the screen it was tapped on', () => {
    let st = numbered([{ name: 'exams' }]);
    st = pushed(st, { name: 'exam', exam: 'JEE Main' });
    st = tabbed(st, { name: 'colleges', mode: 'foryou', exam: 'JEE Main' }, true);
    expect(names(st)).toEqual(['exams', 'exam', 'colleges']);
    expect(showsTabs(st)).toBe(true);
    expect(st[2].link).toBe(true);
    expect(names(st.slice(0, -1)).pop()).toBe('exam');
  });
  test('switching tabs is remembered; tapping the open tab again adds nothing', () => {
    let st = numbered([{ name: 'home' }]);
    st = tabbed(st, { name: 'colleges' });
    st = tabbed(st, { name: 'exams' });
    expect(names(st)).toEqual(['home', 'colleges', 'exams']);
    const again = tabbed(st, { name: 'exams' });
    expect(names(again)).toEqual(['home', 'colleges', 'exams']);
    expect(again[2].visit).not.toBe(st[2].visit); // opened afresh
  });
  test('every opening is a visit of its own', () => {
    let st = numbered([{ name: 'home' }]);
    st = pushed(st, { name: 'college', id: 3 });
    st = pushed(st, { name: 'exam', exam: 'JEE Main' });
    st = pushed(st, { name: 'college', id: 3 });
    expect(new Set(st.map((e) => e.visit)).size).toBe(4);
  });
  test('it has an end, and always starts on a tab', () => {
    let st = numbered([{ name: 'home' }]);
    for (let i = 0; i < 60; i++) st = pushed(st, { name: 'college', id: i });
    expect(st.length).toBe(MAX_TRAIL);
    expect(st[0].name).toBe('home');
    expect(numbered([{ name: 'alerts' }]).map((e) => e.name)).toEqual(['home', 'alerts']);
  });
  test('a WhatsApp link opens on top of where the student was; a cold start keeps its own tab', () => {
    const st = pushed(numbered([{ name: 'home' }]), { name: 'college', id: 3 });
    const link = [{ name: 'exams' as const }, { name: 'exam' as const, exam: 'JEE Main' }];
    expect(names(linked(st, link))).toEqual(['home', 'college', 'exam']);
    expect(names(linked(null, link))).toEqual(['exams', 'exam']);
    const on = pushed(st, link[1]);
    expect(linked(on, link)).toBe(on); // already there
    expect(names(linked(st, [{ name: 'scholarships' }]))).toEqual(['home', 'college', 'scholarships']);
  });
  test('a saved trail comes back with every screen that can be reopened', () => {
    setUi({ stack: [{ name: 'home' }, { name: 'compare' }, { name: 'prepMock' }, { name: 'college', id: 3 }] });
    expect(savedStack()?.map((e) => e.name)).toEqual(['home', 'compare', 'college']);
  });
});

const asha = () => ({ ...withStream({ ...emptyProfile(), name: 'Asha' }, 'Engineering'), homeState: 'Delhi', category: 'OPEN' as const, scores: { 'JEE Main': { rank: 30000 } } });
const dtu = data.colleges.find((c) => c.id === 138) ?? data.colleges.find((c) => c.salaryLpa != null && c.fee4yLakh != null)!;
const about = { id: dtu.id, name: dtu.name };

describe('the app\'s own answers in an "Ask about" chat', () => {
  test('a one-word question is about that college', () => {
    const p = asha(), name = shortName(dtu);
    expect(aboutReply('placement', about, p)?.text).toContain(`Placements at ${name}`);
    expect(aboutReply('fees', about, p)?.text).toContain(name);
    expect(aboutReply('cutoff', about, p)?.text).toContain(name);
    expect(aboutReply('how do i get in', about, p)?.text).toContain(name);
    expect(aboutReply('hmm', about, p)?.text).toContain(name);
    expect(aboutReply('placement', about, p)?.colleges).toEqual([dtu.id]);
  });
  test('a question about something else is not', () => {
    const p = asha();
    expect(aboutReply('Suggest colleges for me', about, p)).toBeNull();
    expect(aboutReply('my rank is 12000', about, p)).toBeNull();
    const other = data.colleges.find((c) => c.id !== dtu.id && /^NIT W|^IIT D|^BITS/.test(shortName(c)));
    if (other) expect(aboutReply(`${shortName(other)} placement`, about, p)).toBeNull();
  });
  test('an exam page answers for its exam', () => {
    const p = asha();
    expect(aboutReply('dates', { exam: 'JEE Main' }, p)?.text).toContain('JEE Main');
    expect(aboutReply('which colleges take it', { exam: 'JEE Main' }, p)?.text).toMatch(/colleges in the app take JEE Main/);
    expect(aboutReply('BITSAT dates', { exam: 'JEE Main' }, p)).toBeNull();
    expect(aboutName({ exam: 'JEE Main' })).toBe('JEE Main');
  });
});

describe('what goes to the online counsellor', () => {
  test('the exam goes with the question, like a college does', async () => {
    const bodies: Record<string, unknown>[] = [];
    setAiFetch(async (_u, init) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return new Response(JSON.stringify({ text: 'ok' }), { status: 200 }); });
    const acct = { id: 'i', token: 't', phone: '9876543210' };
    await aiAsk(acct, 'when', null, { exam: 'JEE Main' });
    expect(bodies[bodies.length - 1]?.exam).toEqual({ name: 'JEE Main' });
    expect(bodies[bodies.length - 1]?.college).toBeUndefined();
    setAiFetch(async (_u, init) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return new Response(JSON.stringify({ text: LINK_WORDS, number: '919876543210' }), { status: 200 }); });
    expect(await aiLink(acct)).toEqual({ text: LINK_WORDS, number: '919876543210' });
    expect(bodies[bodies.length - 1]?.plain).toBe(true);
    expect(LINK_WORDS).not.toMatch(/\d|LINK/);
    expect(LINK_WORDS).toMatch(/verify that this is my number, so I can see all my chats/);
  });
});

describe('the screens', () => {
  test('the exam page offers the chat about it, and the chat says so', () => {
    setState(() => ({ ...freshState(), profile: { ...asha(), phone: '9876543210' } }));
    expect(screen(createElement(ExamDetail, { exam: 'JEE Main' }))).toContain('Ask about JEE Main');
    const html = screen(createElement(Chat, { exam: 'JEE Main' }));
    expect(html).toContain('Asking about <b>JEE Main</b>');
    expect(html).toContain('Important dates');
    expect(screen(createElement(Chat, {}))).not.toContain('Asking about');
  });
  test('a tab opened by a link has a Back arrow', () => {
    setState(() => ({ ...freshState(), profile: asha() }));
    const chat = (n: Nav) => renderToString(createElement(NavContext.Provider, { value: n }, createElement(Chat, {})));
    expect(chat(nav)).not.toContain('aria-label="Back"');
    expect(chat({ ...nav, linked: true })).toContain('aria-label="Back"');
  });
  test('the college in the bundled data is the one asked about', () => { expect(collegeById.get(dtu.id)).toBe(dtu); });
});
