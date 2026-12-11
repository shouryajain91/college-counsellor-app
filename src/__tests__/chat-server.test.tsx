import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { aiRegister, FALLBACK_TEXT, setAiFetch } from '../lib/ai';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import { Chat } from '../screens/Chat';
import { emptyProfile } from '../screens/questions';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const profile = (phone?: string) => ({ ...withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Bihar' }, 'Law'), phone });

afterEach(() => { resetState(); setAiFetch(null); });

describe('chat says when answers are not from the online counsellor', () => {
  test('no number: a pinned note asks for one', () => {
    setState(() => ({ ...freshState(), profile: profile() }));
    const html = screen(createElement(Chat, {}));
    expect(html).toContain('chat-fallback');
    expect(html).toContain(FALLBACK_TEXT.nophone);
    expect(html).toContain('Add number');
    expect(html).toContain("Simple answers from the app's own data");
  });

  test('a number and a server answer: no note, same counsellor as WhatsApp', () => {
    setState(() => ({ ...freshState(), profile: profile('9876543210'), account: { id: 'i', token: 't', phone: '9876543210' },
      chat: [{ id: '1', from: 'me', text: 'hi' }, { id: '2', from: 'bot', text: 'Hello Asha' }] }));
    const html = screen(createElement(Chat, {}));
    expect(html).not.toContain('chat-fallback');
    expect(html).toContain('Same counsellor as WhatsApp and the website');
  });

  test('an answer from the app\'s own data says why, pinned and under the answer', () => {
    setState(() => ({ ...freshState(), profile: profile('9876543210'), account: { id: 'i', token: 't', phone: '9876543210' },
      chat: [{ id: '1', from: 'me', text: 'hi' }, { id: '2', from: 'bot', text: 'Top law colleges', fallback: 'error' }] }));
    const html = screen(createElement(Chat, {}));
    expect(html).toContain(FALLBACK_TEXT.error);
    expect(html).toContain("From the app's own data. The online counsellor didn't answer just now.");
  });

  test('signing up reports why it could not', async () => {
    expect(await aiRegister('Asha', '')).toBe('nophone');
    setAiFetch((async () => { throw new Error('down'); }) as unknown as typeof fetch);
    expect(await aiRegister('Asha', '9876543210')).toBe('offline');
    setAiFetch((async () => ({ ok: false, status: 503, json: async () => ({}) })) as unknown as typeof fetch);
    expect(await aiRegister('Asha', '9876543210')).toBe('off');
    setAiFetch((async () => ({ ok: true, status: 200, json: async () => ({ id: 'i', token: 't' }) })) as unknown as typeof fetch);
    expect(await aiRegister('Asha', '9876543210')).toEqual({ id: 'i', token: 't', phone: '+919876543210' });
  });
});
