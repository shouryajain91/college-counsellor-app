import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { aiAlerts, aiAlertsRead, setAiFetch, type ServerAlert } from '../lib/ai';
import { NavContext, type Nav, type Screen } from '../components/ui';
import { data } from '../lib/data';
import { accountsOf, examPath, fetchServerAlerts, harvestReminders, logReminders, markInboxRead, mergeServerAlerts, screenFor, viaTags } from '../lib/inbox';
import { screensForLink } from '../lib/applink';
import { getState, resetState, setState } from '../lib/store';
import { getUi, setUi } from '../lib/ui';
import type { InboxItem } from '../lib/types';
import { Alerts } from '../screens/Alerts';

const plain = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const acct = { id: 'a1', token: 't1', phone: '+919876543210' };
const alert = (id: number, at: string, extra: Partial<ServerAlert> = {}): ServerAlert => ({ id, at, kind: 'alert', title: `Alert ${id}`, body: 'Body', via: ['whatsapp'], read: false, ...extra });

afterEach(() => { setAiFetch(null); resetState(); setUi({ alertsTab: undefined }); });

describe('server alerts in the inbox', () => {
  test('new alerts are added once, newest first, and a read on the server marks them read here', () => {
    const ann: InboxItem = { id: 'ann-1', at: '2026-12-16T10:00:00Z', title: 'Note', body: '', from: 'admin' };
    let inbox = mergeServerAlerts([ann], [alert(5, '2026-12-17T10:00:00Z'), alert(6, '2026-12-15T10:00:00Z', { kind: 'followup', via: ['app'] })], 'a1');
    expect(inbox.map((i) => i.id)).toEqual(['srv-5', 'ann-1', 'srv-6']);
    expect(inbox[0]).toMatchObject({ from: 'alert', srv: 5, acct: 'a1', via: ['whatsapp'], read: false });
    expect(inbox[2].from).toBe('followup');
    inbox = mergeServerAlerts(inbox, [alert(5, '2026-12-17T10:00:00Z', { read: true })], 'a1');
    expect(inbox).toHaveLength(3);
    expect(inbox[0].read).toBe(true);
  });

  test('the server reply is checked: bad rows and unsafe links are dropped', async () => {
    setAiFetch((async () => ({ status: 200, json: async () => ({ items: [
      { id: 1, at: '2026-12-17T10:00:00Z', kind: 'alert', title: 'OK', body: 'x', link: 'javascript:alert(1)', app: 'exam/Q0xBVA', via: ['whatsapp', 3] },
      { id: 'x', at: '2026-12-17T10:00:00Z', title: 'bad id' },
      { id: 2, at: 'not a date', title: 'bad time' },
    ] }) })) as unknown as typeof fetch);
    const got = await aiAlerts(acct);
    expect(got).toHaveLength(1);
    expect(got![0]).toEqual({ id: 1, at: '2026-12-17T10:00:00Z', kind: 'alert', title: 'OK', body: 'x', app: 'exam/Q0xBVA', via: ['whatsapp'], read: false });
  });

  test('fetching asks for each account on the phone once and adds what is new', async () => {
    setState((x) => ({ ...x, account: acct, ai: { ...acct } }));
    expect(accountsOf(getState())).toHaveLength(1);
    const asked: string[] = [];
    const n = await fetchServerAlerts(async (a) => { asked.push(a.id); return [alert(1, '2026-12-17T10:00:00Z')]; });
    expect(asked).toEqual(['a1']);
    expect(n).toBe(1);
    expect(await fetchServerAlerts(async () => [alert(1, '2026-12-17T10:00:00Z')])).toBe(0);
  });

  test('opening the inbox marks everything read and sends the server only its own unread alerts', async () => {
    setState((x) => ({ ...x, account: acct, inbox: mergeServerAlerts([{ id: 'rem-1-2026-12-17', at: '2026-12-17T03:30:00Z', title: 'R', body: '', from: 'reminder' }], [alert(7, '2026-12-17T10:00:00Z'), alert(8, '2026-12-17T09:00:00Z', { read: true })], 'a1') }));
    const sent: number[][] = [];
    await markInboxRead(async (_a, ids) => { sent.push(ids); return true; });
    expect(sent).toEqual([[7]]);
    expect(getState().inbox.every((i) => i.read)).toBe(true);
  });

  test('marking read sends the right body to the server', async () => {
    const bodies: unknown[] = [];
    setAiFetch((async (_u: string, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return { status: 200, json: async () => ({ marked: 1 }) }; }) as unknown as typeof fetch);
    expect(await aiAlertsRead(acct, [3, 4])).toBe(true);
    expect(bodies[0]).toEqual({ action: 'alerts_read', id: 'a1', token: 't1', ids: [3, 4] });
  });
});

describe('phone reminders in the inbox', () => {
  const list = [
    { id: 11, title: 'Tomorrow: CLAT exam day', body: 'Source: consortiumofnlus.ac.in. Tap to open it.', at: new Date('2026-12-06T03:30:00Z'), url: 'https://consortiumofnlus.ac.in/', exam: 'CLAT' },
    { id: 12, title: 'Today: CLAT exam day', body: '', at: new Date('2026-12-30T03:30:00Z'), exam: 'CLAT' },
  ];
  test('a reminder moves into the inbox once its time has passed, once', () => {
    logReminders(list, new Date('2026-12-01T00:00:00Z'));
    expect(getState().inbox).toHaveLength(0);
    let s = harvestReminders(getState(), new Date('2026-12-10T00:00:00Z'));
    expect(s.inbox).toHaveLength(1);
    expect(s.inbox[0]).toMatchObject({ from: 'reminder', title: 'Tomorrow: CLAT exam day', link: 'https://consortiumofnlus.ac.in/', app: examPath('CLAT'), read: false });
    expect(s.reminderLog!.map((r) => r.id)).toEqual([12]);
    s = harvestReminders(s, new Date('2026-12-10T00:00:00Z'));
    expect(s.inbox).toHaveLength(1);
  });
  test('setting reminders again first keeps the ones that already showed', () => {
    logReminders(list, new Date('2026-12-01T00:00:00Z'));
    logReminders([list[1]], new Date('2026-12-10T00:00:00Z'));
    expect(getState().inbox.map((i) => i.title)).toEqual(['Tomorrow: CLAT exam day']);
    expect(getState().reminderLog!.map((r) => r.id)).toEqual([12]);
  });
});

describe('what an inbox message opens', () => {
  test('an exam alert opens that exam, marked as from the inbox; the exam path matches the server', () => {
    const exam = data.exams[0].name;
    // same base64url as the server's Buffer.from(name).toString('base64url')
    expect(examPath('JEE Main')).toBe('exam/SkVFIE1haW4');
    expect(screensForLink(`https://x/app/${examPath(exam)}`)!.slice(-1)[0]).toEqual({ name: 'exam', exam });
    expect(screenFor({ app: examPath(exam) })).toEqual({ name: 'exam', exam, from: 'alerts' });
    expect(screenFor({ app: 'chat' })).toEqual({ name: 'chat', from: 'alerts' });
    expect(screenFor({ app: 'alerts' })).toBeNull();
    expect(screenFor({})).toBeNull();
  });
  test('tags say where each message was sent', () => {
    expect(viaTags({ id: '1', at: '', title: '', body: '', from: 'alert', via: ['whatsapp', 'website'] })).toEqual(['WhatsApp', 'Website']);
    expect(viaTags({ id: '1', at: '', title: '', body: '', from: 'reminder', via: ['app'] })).toEqual(['Phone reminder']);
    expect(viaTags({ id: '1', at: '', title: '', body: '', from: 'admin' })).toEqual(['Counsellor']);
  });
});

describe('the Alerts screen', () => {
  const pushed: Screen[] = [];
  const nav: Nav = { push: (s) => pushed.push(s), back: () => {}, tab: () => {}, toast: () => {} };
  const render = () => plain(renderToString(createElement(NavContext.Provider, { value: nav }, createElement(Alerts))));

  test('shows each message with its time, where it went and a button for its screen', () => {
    resetState();
    const exam = data.exams[0].name;
    setState((x) => ({ ...x, inbox: mergeServerAlerts([], [alert(1, '2026-12-17T10:00:00Z', { title: `${exam} result out`, app: examPath(exam), via: ['whatsapp', 'website'] })], 'a1') }));
    const html = render();
    expect(html).toContain(`${exam} result out`);
    expect(html).toContain('WhatsApp, Website');
    expect(html).toContain(`See ${exam} in the app`);
    expect(html).toContain('New');
  });

  test('with nothing unread it opens the tab last open, so Back from a message lands on the inbox', () => {
    resetState();
    setState((x) => ({ ...x, inbox: [{ id: 'ann-1', at: '2026-12-16T10:00:00Z', title: 'Note', body: '', from: 'admin', read: true }] }));
    expect(render()).toContain('Coming up');
    setUi({ alertsTab: 'inbox' });
    expect(getUi().alertsTab).toBe('inbox');
    const html = render();
    expect(html).toContain('Note');
    expect(html).not.toContain('Coming up');
  });
});
