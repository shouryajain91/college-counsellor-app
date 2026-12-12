import { afterEach, describe, expect, test } from 'vitest';
import { aiAskLive, cleanPartial, setAiFetch } from '../lib/ai';

const acct = { id: 'i', token: 't', phone: '+919876543210' };
const ndjson = (lines: object[], cut = false) => {
  const enc = new TextEncoder();
  const text = lines.map((l) => JSON.stringify(l)).join('\n') + (cut ? '' : '\n');
  // split into odd-sized pieces, as a network would
  const parts: Uint8Array[] = []; for (let i = 0; i < text.length; i += 7) parts.push(enc.encode(text.slice(i, i + 7)));
  return { status: 200, headers: new Headers({ 'content-type': 'application/x-ndjson; charset=utf-8' }),
    body: new ReadableStream({ start(c) { for (const p of parts) c.enqueue(p); c.close(); } }) } as unknown as Response;
};
afterEach(() => setAiFetch(null));

describe('the online counsellor writes its answer live', () => {
  test('shows the words as they come, then the final text and buttons', async () => {
    let sent: Record<string, unknown> = {};
    setAiFetch((async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return ndjson([
      { d: 'Let me check.', r: 0 }, { d: 'DTU is a **good** ', r: 1 }, { d: 'fit.\nBUTT', r: 1 }, { d: 'ONS: Fees | Cutoffs', r: 1 },
      { done: true, text: 'DTU is a good fit.', chips: ['Fees', 'Cutoffs'] },
    ]); }) as unknown as typeof fetch);
    const seen: string[] = [];
    const a = await aiAskLive(acct, 'Is DTU good?', null, (t) => seen.push(t));
    expect(sent.stream).toBe(true);
    expect(a).toEqual({ kind: 'ok', text: 'DTU is a good fit.', chips: ['Fees', 'Cutoffs'] });
    expect(seen[0]).toBe('Let me check.');
    expect(seen).toContain('DTU is a good ');
    expect(seen.some((t) => /BUTTONS|\*/.test(t))).toBe(false);
    expect(seen[seen.length - 1]).toBe('DTU is a good fit.');
  });

  test('limits and refusals still come back as plain answers', async () => {
    setAiFetch((async () => ({ status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ limited: true, text: 'Used up' }) })) as unknown as typeof fetch);
    expect(await aiAskLive(acct, 'hi', null, () => {})).toEqual({ kind: 'limited', text: 'Used up' });
    setAiFetch((async () => ({ status: 401, headers: new Headers(), json: async () => ({}) })) as unknown as typeof fetch);
    expect(await aiAskLive(acct, 'hi', null, () => {})).toEqual({ kind: 'signup' });
  });

  test('a server error during the answer says so instead of asking twice', async () => {
    let calls = 0;
    setAiFetch((async () => { calls++; return ndjson([{ error: 'chat unavailable' }]); }) as unknown as typeof fetch);
    expect(await aiAskLive(acct, 'hi', null, () => {})).toEqual({ kind: 'fail', why: 'error' });
    expect(calls).toBe(1);
  });

  test('cut off after some words: the answer is reported as not finished', async () => {
    setAiFetch((async () => ndjson([{ d: 'Half an ans', r: 0 }], true)) as unknown as typeof fetch);
    expect(await aiAskLive(acct, 'hi', null, () => {})).toEqual({ kind: 'fail', why: 'error' });
  });

  test('when the live request can\'t reach the server, it asks the usual way', async () => {
    let calls = 0;
    setAiFetch((async (_u: string, init: RequestInit) => {
      calls++;
      if (JSON.parse(String(init.body)).stream) throw new Error('blocked');
      return { status: 200, json: async () => ({ text: 'Plain answer', chips: [] }) };
    }) as unknown as typeof fetch);
    expect(await aiAskLive(acct, 'hi', null, () => {})).toEqual({ kind: 'ok', text: 'Plain answer', chips: [] });
    expect(calls).toBe(2);
  });

  test('partial text hides the buttons line and stars', () => {
    expect(cleanPartial('Top pick: **IIT Delhi**\nBUTTONS: A | B')).toBe('Top pick: IIT Delhi');
    expect(cleanPartial('Top **IIT')).toBe('Top IIT');
  });
});
