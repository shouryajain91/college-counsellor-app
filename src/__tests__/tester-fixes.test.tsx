// Tester feedback, 21 Dec: dates say how sure they are, a chat opened from a college page stays on that college,
// and each onboarding question has one short line under it.
import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, WhyGet, type Nav } from '../components/ui';
import { aiAsk, setAiFetch } from '../lib/ai';
import { dateSure, sureTag } from '../lib/format';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import { Chat } from '../screens/Chat';
import { emptyProfile } from '../screens/questions';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
afterEach(() => { resetState(); setAiFetch(null); });

describe('how sure a date is', () => {
  test('exact is confirmed, tentative stays tentative, anything else is expected', () => {
    expect(dateSure('exact')).toBe('confirmed');
    expect(dateSure('tentative')).toBe('tentative');
    expect(dateSure('estimated')).toBe('expected');
    expect(dateSure(null)).toBe('expected');
    expect(sureTag('exact')).toBe('');
    expect(sureTag('tentative')).toBe(' · tentative');
    expect(sureTag('estimated')).toBe(' · expected');
  });
});

describe('a chat opened from a college page', () => {
  test('shows the college with taps to ask, and an empty box', () => {
    setState(() => ({ ...freshState(), profile: { ...withStream({ ...emptyProfile(), name: 'Asha' }, 'Engineering'), phone: '9876543210' } }));
    const html = screen(createElement(Chat, { college: { id: 2277, name: 'Thapar Institute of Engineering and Technology, Patiala' } }));
    expect(html).toContain('Asking about <b>Thapar (TIET)</b>');
    expect(html).toContain('Is it a good choice for me?');
    expect(html).toContain('What is the cutoff for me?');
    expect(html).toMatch(/<input placeholder="[^"]*" value=""/);
  });

  test('sends the college with the question, and nothing for a bad id', async () => {
    const bodies: Record<string, unknown>[] = [];
    setAiFetch(async (_u, init) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return new Response(JSON.stringify({ text: 'ok' }), { status: 200, headers: { 'content-type': 'application/json' } }); });
    const acct = { id: 'i', token: 't', phone: '9876543210' };
    await aiAsk(acct, 'cutoff?', null, { id: 2277, name: 'Thapar' });
    await aiAsk(acct, 'cutoff?', null, { id: 1.5, name: 'x' });
    await aiAsk(acct, 'cutoff?', null);
    const chats = bodies.filter((b) => b.action === 'chat');
    expect(chats[0].college).toEqual({ id: 2277, name: 'Thapar' });
    expect(chats[1].college).toBeUndefined();
    expect(chats[2].college).toBeUndefined();
  });
});

describe('the line under a question', () => {
  test('is one line of what the student gets, with the reason a tap away', () => {
    const html = screen(createElement(WhyGet, { why: 'Because.', get: 'Your counsellor uses your name.' }));
    expect(html).toContain('Your counsellor uses your name.');
    expect(html).toContain('Why we ask');
    expect(html).not.toContain('Because.');
    expect(html).not.toContain('What you get');
  });
});

describe("each exam date's own conf (exams.date_confs)", () => {
  test('reads only known words, and the timeline uses each date its own', async () => {
    const { toDateConfs } = await import('../lib/live');
    const { examDateConf } = await import('../lib/format');
    expect(toDateConfs({ apply: [['estimated', 'exact']], exam: 'exact', result: 'bogus' })).toEqual({ apply: [['estimated', 'exact']], exam: 'exact' });
    expect(toDateConfs(null)).toBeUndefined();
    const e = { conf: 'estimated', dateConfs: { apply: [['estimated', 'tentative']] as [string, string][], exam: 'exact' } };
    expect(examDateConf(e, 'exam')).toBe('exact');
    expect(examDateConf(e, 'result')).toBe('estimated');
    expect(examDateConf(e, ['close', 0])).toBe('tentative');
    expect(examDateConf({ conf: 'tentative' }, 'exam')).toBe('tentative');
  });
});
