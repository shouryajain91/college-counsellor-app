import { afterEach, describe, expect, it } from 'vitest';
import { aiAsk, aiReady, aiStatus, aiSignUp, AI_URL, cleanPhone, setAiFetch } from '../lib/ai';

type Call = { url: string; init?: RequestInit };
function fake(answer: (c: Call) => { status: number; body?: unknown } | Error) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const c = { url, init }; calls.push(c);
    const a = answer(c);
    if (a instanceof Error) throw a;
    return { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.body } as Response;
  }) as unknown as typeof fetch;
  setAiFetch(f);
  return calls;
}
const acct = { id: 'i', token: 't', phone: '+919876543210' };
const sent = (c: Call) => JSON.parse(String(c.init?.body));

afterEach(() => setAiFetch(null));

describe('AI answers from the college-finder server', () => {
  it('is off under tests unless a fetch is given', async () => {
    expect(await aiReady()).toBe(false);
  });
  it('asks the server whether AI chat is on, and remembers it for 5 minutes', async () => {
    const calls = fake(() => ({ status: 200, body: { ready: true } }));
    expect(await aiReady(1_000_000)).toBe(true);
    expect(await aiReady(1_000_000 + 60_000)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(AI_URL);
  });
  it('treats an unreachable server as off', async () => {
    fake(() => new Error('offline'));
    expect(await aiReady(10_000_000)).toBe(false);
    expect(await aiStatus(10_000_000)).toBe('offline');
  });
  it('cleans Indian mobile numbers', () => {
    expect(cleanPhone('98765 43210')).toBe('+919876543210');
    expect(cleanPhone('+91-98765-43210')).toBe('+919876543210');
    expect(cleanPhone('12345')).toBeNull();
  });
  it('signs up with name and mobile', async () => {
    const calls = fake(() => ({ status: 200, body: { id: 'i', token: 't' } }));
    expect(await aiSignUp('Asha', '9876543210')).toEqual(acct);
    expect(sent(calls[0])).toEqual({ action: 'register', name: 'Asha', phone: '+919876543210' });
    expect(await aiSignUp('Asha', '123')).toMatch(/10-digit/);
  });
  it('returns the answer, a limit message, a sign-up request or a failure', async () => {
    let next: { status: number; body?: unknown } = { status: 200, body: { text: 'Hi', chips: ['A', 'B'] } };
    const calls = fake(() => next);
    expect(await aiAsk(acct, 'hello', null)).toEqual({ kind: 'ok', text: 'Hi', chips: ['A', 'B'] });
    expect(sent(calls[0])).toMatchObject({ action: 'chat', id: 'i', token: 't', text: 'hello' });
    next = { status: 200, body: { limited: true, reason: 'daily', text: 'Ask me again tomorrow.' } };
    expect(await aiAsk(acct, 'x', null)).toEqual({ kind: 'limited', text: 'Ask me again tomorrow.' });
    next = { status: 401, body: { error: 'sign up again' } };
    expect(await aiAsk(acct, 'x', null)).toEqual({ kind: 'signup' });
    next = { status: 503, body: { error: 'chat unavailable' } };
    expect(await aiAsk(acct, 'x', null)).toEqual({ kind: 'fail', why: 'off' });
    next = { status: 429, body: {} };
    expect(await aiAsk(acct, 'x', null)).toEqual({ kind: 'fail', why: 'busy' });
    next = { status: 500, body: {} };
    expect(await aiAsk(acct, 'x', null)).toEqual({ kind: 'fail', why: 'error' });
  });
});
