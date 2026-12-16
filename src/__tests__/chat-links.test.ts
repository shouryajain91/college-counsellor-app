import { afterEach, describe, expect, test } from 'vitest';
import { aiAskLive, okAnswer, setAiFetch } from '../lib/ai';

const acct = { id: 'i', token: 't', phone: '+919876543210' };
afterEach(() => setAiFetch(null));

describe('the counsellor answer offers the screens it talked about', () => {
  test('keeps college ids and known screens, drops anything malformed', () => {
    const a = okAnswer({
      text: 'NID Ahmedabad takes NID DAT.', chips: ['Fees'],
      colleges: [{ id: 412, name: 'National Institute of Design Ahmedabad' }, { id: 'x', name: 'Bad' }, null],
      open: [{ kind: 'exam', name: 'NID DAT', label: 'NID DAT dates and alerts' }, { kind: 'settings', label: 'Nope' }, { kind: 'colleges' }],
    });
    expect(a).toEqual({
      kind: 'ok', text: 'NID Ahmedabad takes NID DAT.', chips: ['Fees'],
      colleges: [{ id: 412, name: 'National Institute of Design Ahmedabad' }],
      open: [{ kind: 'exam', name: 'NID DAT', label: 'NID DAT dates and alerts' }],
    });
  });

  test('an answer without them stays as before', () => {
    expect(okAnswer({ text: 'Hi', chips: [] })).toEqual({ kind: 'ok', text: 'Hi', chips: [] });
  });

  test('the live answer carries them too', async () => {
    const line = JSON.stringify({ done: true, text: 'Here are your top 3.', chips: [], colleges: [{ id: 7, name: 'Delhi Technological University' }], open: [{ kind: 'colleges', label: 'See all my matches' }] }) + '\n';
    setAiFetch((async () => ({ status: 200, headers: new Headers({ 'content-type': 'application/x-ndjson' }),
      body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(line)); c.close(); } }) })) as unknown as typeof fetch);
    const a = await aiAskLive(acct, 'colleges for me', null, () => {});
    expect(a).toEqual({ kind: 'ok', text: 'Here are your top 3.', chips: [], colleges: [{ id: 7, name: 'Delhi Technological University' }], open: [{ kind: 'colleges', label: 'See all my matches' }] });
  });
});
