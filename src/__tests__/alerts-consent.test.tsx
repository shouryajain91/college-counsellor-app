import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { alertsKey, followPayload, setAlertsPost, syncAlerts, tenDigits } from '../lib/alerts';
import { NavContext, type Nav } from '../components/ui';
import { data } from '../lib/data';
import { freshState, getState, resetState, setState } from '../lib/store';
import { ensureMainExams, withStream } from '../lib/streams';
import type { AppState, Profile } from '../lib/types';
import { Alerts } from '../screens/Alerts';
import { Profile as ProfileScreen } from '../screens/Profile';
import { ALERTS_QUESTION, CORE_QUESTIONS, emptyProfile, questionsFor, validPhone } from '../screens/questions';

const plain = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const base = (): Profile => ({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' });
const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => plain(renderToString(createElement(NavContext.Provider, { value: nav }, el)));

describe('onboarding asks for a mobile number and WhatsApp consent', () => {
  test('the alerts step is last in onboarding only, and needs a valid number', () => {
    const p = withStream(base(), 'Engineering');
    const ids = questionsFor(p, { onboarding: true }).map((q) => q.id);
    expect(ids[ids.length - 1]).toBe('alerts');
    expect(questionsFor(p).map((q) => q.id)).not.toContain('alerts');
    expect(ALERTS_QUESTION.valid(p)).toBe(false);
    expect(ALERTS_QUESTION.valid({ ...p, phone: '98765 43210' })).toBe(true);
    expect(ALERTS_QUESTION.valid({ ...p, phone: '+91 98765 43210' })).toBe(true);
    expect(validPhone('12345 67890')).toBe(false);
    expect(validPhone('98765')).toBe(false);
  });

  test('picked exams are on for alerts and WhatsApp consent starts unticked', () => {
    const p = withStream(base(), 'Design');
    const html = plain(renderToString(createElement(() => ALERTS_QUESTION.render(p, () => {}))));
    for (const e of Object.keys(p.scores)) expect(html).toContain(e);
    expect(html).toContain('send me exam and college alerts on WhatsApp');
    expect(html).not.toMatch(/type="checkbox"[^>]*checked/);
  });

  test('unticking an exam in the alerts step keeps it picked but not followed', () => {
    let p = withStream(base(), 'Engineering');
    p = { ...p, scores: { ...p.scores, BITSAT: { status: 'upcoming' } }, phone: '9876543210' };
    const set = (np: Profile) => { p = np; };
    // Untick JEE Main the way the chip does.
    set({ ...p, alertsOff: ['JEE Main'] });
    const follows = Object.keys(p.scores).filter((e) => !(p.alertsOff ?? []).includes(e));
    expect(follows).toEqual(['BITSAT']);
    expect(Object.keys(p.scores)).toContain('JEE Main');
  });
});

describe('default exams can be removed', () => {
  test('the main exam can be unpicked and is not added back on load', () => {
    const p = withStream(base(), 'Engineering');
    const exams = CORE_QUESTIONS.find((q) => q.id === 'exams')!;
    expect(exams.why(p)).toMatch(/Tap to remove any you're not taking/);
    const without = { ...p, scores: { KCET: { status: 'upcoming' as const } } };
    expect(Object.keys(ensureMainExams(without).scores)).toEqual(['KCET']);
    // A student with no exams for their stream still gets the main one.
    expect(Object.keys(ensureMainExams({ ...p, scores: {} }).scores)).toEqual(['JEE Main']);
  });
});

describe('alerts reach the server', () => {
  afterEach(() => setAlertsPost(null));
  const state = (patch: Partial<AppState> = {}, prof: Partial<Profile> = {}): AppState => {
    const college = data.colleges[0];
    return { ...freshState(), profile: { ...withStream(base(), 'Engineering'), phone: '98765 43210', whatsapp: true, ...prof }, follows: { exams: ['JEE Main'], colleges: [college.id] }, ...patch };
  };

  test('follows go as exam names and college names with their exams', () => {
    const s = state();
    const f = followPayload(s);
    expect(f[0]).toEqual({ type: 'exam', key: 'JEE Main' });
    expect(f[1]).toMatchObject({ type: 'college', key: data.colleges[0].name });
    expect(Array.isArray((f[1] as unknown as { meta: { exams: string[] } }).meta.exams)).toBe(true);
    expect(tenDigits('+91 98765 43210')).toBe('9876543210');
  });

  test('a new student is registered, then follows and WhatsApp choice are sent', async () => {
    const calls: [string, any][] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    setAlertsPost(async (path, body) => {
      calls.push([path, body]);
      return path === '/api/student' ? { status: 200, json: { id: 'abc', token: 'tok' } } : { status: 200, json: { ok: true } };
    });
    const r = await syncAlerts(state());
    expect(r).toEqual({ ok: true, account: { id: 'abc', token: 'tok', phone: '9876543210' } });
    expect(calls.map((c) => c[0])).toEqual(['/api/student', '/api/follow', '/api/follow']);
    expect(calls[0][1]).toEqual({ action: 'register', name: 'Asha', phone: '9876543210' });
    expect(calls[1][1].action).toBe('set');
    expect(calls[2][1]).toEqual({ action: 'whatsapp', id: 'abc', token: 'tok', on: true });
  });

  test('a known record is reused, and registered again if the server has forgotten it', async () => {
    const calls: string[] = [];
    let first = true;
    setAlertsPost(async (path, body) => {
      calls.push(`${path}:${(body as { action: string }).action}`);
      if (path === '/api/student') return { status: 200, json: { id: 'new', token: 't2' } };
      if (first) { first = false; return { status: 403, json: null }; }
      return { status: 200, json: {} };
    });
    const r = await syncAlerts(state({ account: { id: 'old', token: 't1', phone: '9876543210' } }));
    expect(calls).toEqual(['/api/follow:set', '/api/student:register', '/api/follow:set', '/api/follow:whatsapp']);
    expect(r.ok && r.account.id).toBe('new');
  });

  test('nothing is sent without a number, or when offline', async () => {
    let n = 0;
    setAlertsPost(async () => { n++; return { status: 0, json: null }; });
    expect(await syncAlerts(state({}, { phone: '' }))).toEqual({ ok: false, why: 'nophone' });
    expect(n).toBe(0);
    expect(await syncAlerts(state())).toEqual({ ok: false, why: 'offline' });
  });

  test('the key changes when the number, the WhatsApp choice or follows change', () => {
    const a = alertsKey(state());
    expect(alertsKey(state({}, { whatsapp: false }))).not.toBe(a);
    expect(alertsKey(state({}, { phone: '9123456789' }))).not.toBe(a);
    expect(alertsKey({ ...state(), follows: { exams: [], colleges: [] } })).not.toBe(a);
  });
});

describe('screens', () => {
  afterEach(() => resetState());
  test('Alerts lists each follow with Stop alerts, and a WhatsApp switch', () => {
    setState(() => ({ ...freshState(), profile: { ...withStream(base(), 'Engineering'), phone: '9876543210' }, follows: { exams: ['JEE Main'], colleges: [] } }));
    const html = screen(createElement(Alerts));
    expect(html).toContain('Stop alerts');
    expect(html).toContain('WhatsApp alerts to +91 9876543210');
    expect(getState().follows.exams).toEqual(['JEE Main']);
  });

  test('Profile shows the mobile number and WhatsApp alerts', () => {
    setState(() => ({ ...freshState(), profile: { ...withStream(base(), 'Engineering'), phone: '9876543210', whatsapp: true } }));
    const html = screen(createElement(ProfileScreen));
    expect(html).toContain('For alerts');
    expect(html).toContain('+91 9876543210');
    expect(html).toMatch(/WhatsApp alerts.*On/s);
  });
});
