import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { aiHistory, aiLink, setAiFetch } from '../lib/ai';
import { dayLine, fromServer, mergeChat } from '../lib/chatHistory';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import { Chat } from '../screens/Chat';
import { emptyProfile } from '../screens/questions';
import type { ChatMsg } from '../lib/types';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const acct = { id: 'i', token: 't', phone: '9876543210' };
const base = () => ({ ...freshState(), profile: { ...withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Bihar' }, 'Law'), phone: '9876543210' }, account: acct });

afterEach(() => { resetState(); setAiFetch(null); });

const server = fromServer([
  { role: 'user', text: 'hi from whatsapp', via: 'whatsapp', at: '2026-12-10T05:00:00Z' },
  { role: 'assistant', text: 'Hello on WhatsApp', via: 'whatsapp', at: '2026-12-10T05:00:05Z' },
  { role: 'user', text: 'law colleges?', via: 'app', at: '2026-12-11T05:00:00Z' },
  { role: 'assistant', text: 'Here are some', via: 'app', at: '2026-12-11T05:00:04Z' },
  { role: 'user', text: 'fees on website', via: 'web', at: '2026-12-12T05:00:00Z' },
  { role: 'assistant', text: 'Fees are…', via: 'web', at: '2026-12-12T05:00:03Z', est: true },
  { role: 'bogus', text: 'x', via: 'app', at: 'z' },
]);

describe('one chat history: app, WhatsApp and website in order', () => {
  test('server messages are checked and tagged', () => {
    expect(server).toHaveLength(6);
    expect(server.map((m) => m.via ?? 'app')).toEqual(['whatsapp', 'whatsapp', 'app', 'app', 'web', 'web']);
    expect(server[5].est).toBe(true);
  });

  test('phone copies of app messages are not shown twice and keep their cards', () => {
    const phone: ChatMsg[] = [{ id: 'p1', from: 'me', text: 'law colleges?' }, { id: 'p2', from: 'bot', text: 'Here are some', colleges: [1] }];
    const out = mergeChat(phone, server);
    expect(out.map((m) => m.text)).toEqual(['hi from whatsapp', 'Hello on WhatsApp', 'law colleges?', 'Here are some', 'fees on website', 'Fees are…']);
    expect(out[3].colleges).toEqual([1]);
    expect(out[3].id).toBe('p2');
  });

  test('new phone messages with a time sort in; untimed ones after the last known', () => {
    const phone: ChatMsg[] = [{ id: 'n', from: 'me', text: 'newest', at: '2026-12-13T05:00:00Z' }, { id: 'u', from: 'bot', text: 'reply' }];
    const out = mergeChat(phone, server);
    expect(out.slice(-2).map((m) => m.id)).toEqual(['n', 'u']);
  });

  test('Clear hides everything before it, WhatsApp too', () => {
    const out = mergeChat([], server, '2026-12-11T12:00:00Z');
    expect(out.map((m) => m.text)).toEqual(['fees on website', 'Fees are…']);
  });

  test('day lines', () => {
    const now = new Date('2026-12-18T10:00:00Z');
    expect(dayLine('2026-12-18T05:00:00Z', undefined, now)).toBe('Today');
    expect(dayLine('2026-12-17T05:00:00Z', undefined, now)).toBe('Yesterday');
    expect(dayLine('2026-12-17T06:00:00Z', '2026-12-17T05:00:00Z', now)).toBeNull();
    expect(dayLine('2026-12-10T05:00:00Z', undefined, now)).toMatch(/10 Dec/);
  });
});

describe('chat screen', () => {
  test('WhatsApp and website messages carry a tag and their own colour', () => {
    setState(() => ({ ...base(), chatServer: server, chatLinked: true }));
    const html = screen(createElement(Chat, {}));
    expect(html).toContain('bubble me via-whatsapp');
    expect(html).toContain('bubble bot via-web');
    expect(html).toContain('>WhatsApp · ');
    expect(html).toContain('>Website · ');
    // the estimated time shows no clock time
    expect(html).toMatch(/via-tag web">Website<\/span><span class="pre">Fees are…/);
    expect(html.indexOf('hi from whatsapp')).toBeLessThan(html.indexOf('fees on website'));
  });

  test('the WhatsApp check is offered, with the reason, only when the server can do it', () => {
    setState(() => ({ ...base(), chatLinked: false, chatCanLink: true }));
    let html = screen(createElement(Chat, {}));
    expect(html).toContain('To keep your chats private, we first check this number is yours');
    expect(html).toContain('Open WhatsApp');
    setState(() => ({ ...base(), chatLinked: false, chatCanLink: false }));
    html = screen(createElement(Chat, {}));
    expect(html).not.toContain('chat-link');
    setState(() => ({ ...base(), chatLinked: false, chatCanLink: true, chatLinkHidden: true }));
    expect(screen(createElement(Chat, {}))).not.toContain('chat-link');
  });
});

describe('server calls', () => {
  const reply = (body: unknown, status = 200) => setAiFetch(async () => new Response(JSON.stringify(body), { status }));
  test('history', async () => {
    reply({ messages: [], linked: true, canLink: false });
    expect(await aiHistory(acct)).toEqual({ messages: [], linked: true, canLink: false });
    reply({ error: 'x' }, 503);
    expect(await aiHistory(acct)).toBeNull();
  });
  test('link only with a real code and number', async () => {
    reply({ code: 'ABC234', text: 'LINK ABC234', number: '919876543210' });
    expect(await aiLink(acct)).toEqual({ text: 'LINK ABC234', number: '919876543210' });
    reply({ code: 'ABC234', text: 'LINK ABC234', number: null });
    expect(await aiLink(acct)).toBeNull();
    reply({ text: 'send money to x', number: '919876543210' });
    expect(await aiLink(acct)).toBeNull();
  });
});
