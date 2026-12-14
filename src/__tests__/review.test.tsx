import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { APPROVE_URL, decide, decideAlert, getAdminPassword, listAlerts, listPending, setAdminPassword, setReviewPost, showValue, whatChanges, type Proposal } from '../lib/review';
import { Review } from '../screens/Review';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); setReviewPost(null); });

const prop: Proposal = { id: 35, created_at: '2026-12-12T17:03:12Z', origin: 'sweep', exam: 'HITSEEE', target_table: 'calendar_events', target_key: null,
  field: 'date', before_value: null, new_value: '2027-05-12', event: { label: 'HITSEEE counselling starts' }, quote: 'Counselling May 12', source_url: 'https://example.org/x', official: false, status: 'pending' };

describe('updates to review in the app admin', () => {
  test('asks for the server password first', () => {
    const html = renderToString(createElement(NavContext.Provider, { value: nav }, createElement(Review)));
    expect(html).toContain('Server admin password');
  });
  test('lists pending updates through the data route with the password', async () => {
    setAdminPassword('secret');
    const calls: [unknown, string][] = [];
    setReviewPost(async (body, pw) => { calls.push([body, pw]); return { status: 200, json: { proposals: [prop] } }; });
    const list = await listPending();
    expect(list).toHaveLength(1);
    expect(calls[0]).toEqual([{ by: 'admin (app)', action: 'proposals_list', status: 'pending' }, 'secret']);
    expect(whatChanges(prop)).toBe('HITSEEE counselling starts');
    expect(showValue(null)).toBe('–');
    expect(showValue([['2027-02-01', '2027-03-01']])).toBe('2027-02-01 → 2027-03-01');
  });
  test('approve and skip send the decision, and a wrong password says so', async () => {
    setAdminPassword('secret');
    const bodies: unknown[] = [];
    setReviewPost(async (body) => { bodies.push(body); return { status: 200, json: { ok: true, status: (body as { approve: boolean }).approve ? 'applied' : 'rejected', alerted: { students: 3 } } }; });
    expect(await decide(35, true)).toEqual({ ok: true, applied: true, alerted: 3 });
    expect(await decide(36, false)).toEqual({ ok: true, applied: false, alerted: 3 });
    expect(bodies[1]).toEqual({ by: 'admin (app)', action: 'proposal_decide', id: 36, approve: false });
    setReviewPost(async () => ({ status: 401, json: { error: 'wrong password' } }));
    await expect(listPending()).rejects.toThrow('Wrong server admin password');
    expect(await decide(35, true)).toEqual({ ok: false, error: 'Wrong server admin password' });
  });
  test('lists exam alerts from the approve route and sends or skips them', async () => {
    setAdminPassword('secret');
    const calls: [unknown, string, string | undefined, string | undefined][] = [];
    setReviewPost(async (body, pw, url, method) => {
      calls.push([body, pw, url, method]);
      if (method === 'GET') return { status: 200, json: { pending: [{ id: 20, title: 'JEE Main shift timings out', kind: 'schedule', exams: ['JEE Main'], colleges: [], url: null, created_at: '2026-12-12T18:00:00Z', source: 'news', outlet: 'Careers360' }] } };
      return { status: 200, json: { ok: true, sent_to: 4 } };
    });
    const a = await listAlerts();
    expect(a[0].title).toBe('JEE Main shift timings out');
    expect(calls[0].slice(1)).toEqual(['secret', APPROVE_URL, 'GET']);
    expect(await decideAlert(20, true)).toEqual({ ok: true, sentTo: 4 });
    expect(calls[1]).toEqual([{ action: 'send', id: 20 }, 'secret', APPROVE_URL, 'POST']);
    await decideAlert(20, false);
    expect(calls[2][0]).toEqual({ action: 'skip', id: 20 });
    setReviewPost(async () => ({ status: 409, json: { error: 'already decided' } }));
    expect(await decideAlert(20, true)).toEqual({ ok: false, error: 'Already sent or skipped' });
  });
  test('keeps the password only until it is forgotten', () => {
    setAdminPassword('secret'); expect(getAdminPassword()).toBe('secret');
    setAdminPassword(''); expect(getAdminPassword()).toBe('');
  });
});
