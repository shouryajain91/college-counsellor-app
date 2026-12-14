import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavContext, type Nav } from '../components/ui';
import { getPrep, setPrep } from '../lib/prep/store';
import type { Attempt } from '../lib/prep/types';
import { setReviewPost, setAdminPassword, sendAnnouncement } from '../lib/review';
import { freshState, getState, setState } from '../lib/store';
import {
  fetchAnnouncements, getSyncMeta, localDoc, mergeAttempts, mergeDocs, resetSyncMeta, restoreAccount, setSyncPost, syncNow, SYNC_ATTEMPTS, type Doc,
} from '../lib/sync';
import type { Profile } from '../lib/types';
import { setUi } from '../lib/ui';
import { Admin } from '../screens/Admin';
import { Onboarding } from '../screens/Onboarding';
import { MovePhone, Restore } from '../screens/Restore';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');
const student = (over: Partial<Profile> = {}): Profile => ({ name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [], stream: 'Engineering', phone: '9876543210', ...over });
const att = (q: string, at: string): Attempt => ({ q, at, score: 1, given: ['A'], secs: 30 } as Attempt);
const ACCT = { id: '00000000-0000-4000-8000-000000000001', token: '00000000-0000-4000-8000-000000000101', phone: '9876543210' };

let mem: Map<string, string>;
beforeEach(() => {
  mem = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  setState(() => freshState());
  setPrep(() => ({ attempts: [], imported: [], reports: [] }));
  resetSyncMeta();
});
afterEach(() => { vi.unstubAllGlobals(); setSyncPost(null); setReviewPost(null); });

/** A pretend server holding one saved copy, with the same conflict rule as college-finder lib/app-sync.mjs. */
function fakeServer(start: { state: Doc | null; updated_at: string | null } = { state: null, updated_at: null }) {
  const srv = { ...start, saves: 0, calls: [] as Record<string, unknown>[], n: 0 };
  setSyncPost(async (_path, body) => {
    const b = body as Record<string, unknown>; srv.calls.push(b);
    if (b.token !== ACCT.token) return { status: 401, json: { error: 'unknown account' } };
    if (b.action === 'app_sync_load') return { status: 200, json: { state: srv.state, updated_at: srv.updated_at } };
    if (b.action === 'app_sync_save') {
      if (srv.state && srv.updated_at !== b.base) return { status: 409, json: { conflict: true, state: srv.state, updated_at: srv.updated_at } };
      srv.state = b.state as Doc; srv.updated_at = `2026-12-14T10:00:0${++srv.n}Z`; srv.saves++;
      return { status: 200, json: { ok: true, updated_at: srv.updated_at } };
    }
    return { status: 400, json: null };
  });
  return srv;
}

describe('joining two phones\' saved data', () => {
  it('keeps the newer section and both phones\' answers', () => {
    const a: Doc = { v: 1, sections: { shortlist: { at: '2026-12-01', data: [1] }, profile: { at: '2026-12-05', data: student({ name: 'A' }) }, attempts: { at: '2026-12-01', data: [att('q1', '2026-12-01T01:00Z'), att('q2', '2026-12-01T02:00Z')] } } };
    const b: Doc = { v: 1, sections: { shortlist: { at: '2026-12-03', data: [2, 3] }, profile: { at: '2026-12-02', data: student({ name: 'B' }) }, attempts: { at: '2026-12-02', data: [att('q2', '2026-12-01T02:00Z'), att('q3', '2026-12-02T01:00Z')] } } };
    const m = mergeDocs(a, b);
    expect(m.sections.shortlist!.data).toEqual([2, 3]);
    expect((m.sections.profile!.data as Profile).name).toBe('A');
    expect((m.sections.attempts!.data as Attempt[]).map((x) => x.q)).toEqual(['q1', 'q2', 'q3']);
  });
  it('trims answers to the newest ones', () => {
    const many = Array.from({ length: SYNC_ATTEMPTS + 50 }, (_, i) => att(`q${i}`, new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString()));
    const out = mergeAttempts(many.slice(0, 1000), many.slice(1000), SYNC_ATTEMPTS);
    expect(out).toHaveLength(SYNC_ATTEMPTS);
    expect(out[0].q).toBe('q50');
  });
  it('lets a saved copy win over an empty new phone', () => {
    const empty = localDoc();
    expect(empty.sections.shortlist!.at).toBe('');
    const m = mergeDocs(empty, { v: 1, sections: { shortlist: { at: '2026-01-01', data: [9] } } });
    expect(m.sections.shortlist!.data).toEqual([9]);
  });
});

describe('saving to the account', () => {
  it('does nothing without an account', async () => {
    fakeServer();
    setState((s) => ({ ...s, profile: student() }));
    expect(await syncNow()).toBe('noaccount');
  });

  it('saves, skips an unchanged copy, and joins what another phone saved', async () => {
    const srv = fakeServer();
    setState((s) => ({ ...s, profile: student(), account: ACCT, shortlist: [11] }));
    setPrep((p) => ({ ...p, attempts: [att('q1', '2026-12-10T01:00:00Z')] }));
    expect(await syncNow()).toBe('saved');
    expect(srv.saves).toBe(1);
    expect(await syncNow()).toBe('unchanged');

    // another phone saves a newer shortlist and one more answer
    const other: Doc = JSON.parse(JSON.stringify(srv.state));
    other.sections.shortlist = { at: '2099-01-01T00:00:00Z', data: [11, 22] };
    other.sections.attempts = { at: '2099-01-01T00:00:00Z', data: [att('q9', '2026-12-11T01:00:00Z')] };
    srv.state = other; srv.updated_at = '2026-12-14T11:00:00Z';

    // this phone changes something else, saves, gets a conflict, joins both and saves again
    setState((s) => ({ ...s, compare: [5] }));
    expect(await syncNow()).toBe('saved');
    expect(getState().shortlist).toEqual([11, 22]);
    expect(getState().compare).toEqual([5]);
    expect(getPrep().attempts.map((a) => a.q)).toEqual(['q1', 'q9']);
    expect(srv.state!.sections.compare!.data).toEqual([5]);
    expect((srv.state!.sections.attempts!.data as Attempt[]).map((a) => a.q)).toEqual(['q1', 'q9']);
  });
});

describe('getting the account back on a new phone', () => {
  it('needs the code, not only the number', async () => {
    const calls: Record<string, unknown>[] = [];
    const saved: Doc = { v: 1, sections: { profile: { at: '2026-12-01', data: student() }, shortlist: { at: '2026-12-01', data: [7, 8] }, attempts: { at: '2026-12-01', data: [att('q1', '2026-12-01T00:00:00Z')] } } };
    setSyncPost(async (_p, body) => {
      const b = body as Record<string, string>; calls.push(b);
      if (b.action !== 'app_restore') return { status: 400, json: null };
      return b.code === 'ABCD2345' ? { status: 200, json: { id: ACCT.id, token: ACCT.token, state: saved, updated_at: '2026-12-01T00:00:00Z' } } : { status: 403, json: { error: 'no' } };
    });
    expect(await restoreAccount('9876543210', '')).toBe('nocode');
    expect(await restoreAccount('12345', 'ABCD2345')).toBe('badphone');
    expect(calls).toHaveLength(0);
    expect(await restoreAccount('98765 43210', 'WXYZ2345')).toBe('wrong');
    expect(getState().account).toBeUndefined();
    expect(await restoreAccount('+91 98765 43210', 'abcd 2345')).toBe('ok');
    expect(calls[calls.length - 1]).toMatchObject({ action: 'app_restore', phone: '9876543210', code: 'ABCD2345' });
    expect(getState().account).toEqual(ACCT);
    expect(getState().profile?.name).toBe('Asha');
    expect(getState().shortlist).toEqual([7, 8]);
    expect(getPrep().attempts).toHaveLength(1);
    expect(getSyncMeta().code).toBe('ABCD2345');
  });

  it('shows the way back on the first screen, the restore screen and the code in My profile', () => {
    expect(html(<Onboarding onAdmin={() => {}} onDone={() => {}} />)).toContain("I&#x27;ve used this app before");
    const r = html(<Restore onBack={() => {}} onDone={() => {}} />);
    expect(r).toContain('Get your saved data back');
    expect(r).toContain('Restore code (8 letters and numbers)');
    expect(html(<MovePhone />)).toContain('Add your mobile number above');
    setState((s) => ({ ...s, profile: student(), account: ACCT }));
    expect(html(<MovePhone />)).toContain('Show my restore code');
    mem.set('college-counsellor:sync:v1', JSON.stringify({ account: ACCT.id, code: 'ABCD2345' }));
    const p = html(<MovePhone />);
    expect(p).toContain('ABCD 2345');
    expect(p).toContain('Save this code to move to a new phone');
  });
});

describe('announcements', () => {
  it('puts new ones in the inbox once, and notifies only after the first fetch', async () => {
    setState((s) => ({ ...s, profile: student({ stream: 'Medical', classLevel: '11' }) }));
    const sent: Record<string, unknown>[] = [];
    let items = [{ id: 4, at: '2026-12-14T09:00:00Z', title: 'NEET forms', body: 'Forms open', link: 'https://neet.nta.nic.in' }];
    setSyncPost(async (_p, body) => { sent.push(body as Record<string, unknown>); return { status: 200, json: { items, last: 4 } }; });
    const notify = vi.fn();
    expect(await fetchAnnouncements(notify)).toHaveLength(1);
    expect(sent[0]).toMatchObject({ action: 'announcements', since: 0, stream: 'Medical', class_level: '11' });
    expect(getState().inbox[0]).toMatchObject({ id: 'ann-4', title: 'NEET forms', from: 'admin', link: 'https://neet.nta.nic.in' });
    expect(notify).not.toHaveBeenCalled();

    items = [{ id: 5, at: '2026-12-14T10:00:00Z', title: 'JoSAA round 2', body: 'Results out', link: 'javascript:alert(1)' }];
    await fetchAnnouncements(notify);
    expect(sent[1]).toMatchObject({ since: 4 });
    expect(notify).toHaveBeenCalledWith('JoSAA round 2', 'Results out');
    expect(getState().inbox[0]).toMatchObject({ id: 'ann-5' });
    expect(getState().inbox[0].link).toBeUndefined();
    await fetchAnnouncements(notify);
    expect(getState().inbox.filter((i) => i.id === 'ann-5')).toHaveLength(1);
  });

  it('admin sends to every student with the server password, else to this phone only', async () => {
    setUi({ adminUnlocked: true });
    expect(html(<Admin />)).toContain('this reaches only this phone');
    setAdminPassword('pw');
    const a = html(<Admin />);
    expect(a).toContain('Send to students');
    expect(a).toContain('All streams');
    const calls: [unknown, string][] = [];
    setReviewPost(async (body, pw) => { calls.push([body, pw]); return { status: 200, json: { ok: true, id: 9 } }; });
    expect(await sendAnnouncement({ title: 'Hi', body: 'There', audience: { streams: ['Medical'], classes: [] } })).toEqual({ ok: true, id: 9 });
    expect(calls[0][1]).toBe('pw');
    expect(calls[0][0]).toMatchObject({ action: 'announce_send', title: 'Hi', audience: { streams: ['Medical'] } });
    setAdminPassword('');
  });
});
