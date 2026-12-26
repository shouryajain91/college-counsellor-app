// The short start (26 Dec 2026): three screens of taps and the mobile number, with the rest asked later in place.
import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { SharpenCard } from '../components/SharpenCard';
import { examTimeline } from '../lib/notify';
import { firstExams, hello, nextDate, laterAsk, missing, restAsk, resumeStart, scoresDue, startSteps, stateExams } from '../lib/start';
import { getState, resetState, setState } from '../lib/store';
import { examsOf, STREAMS, withStream } from '../lib/streams';
import { getUi, resetUi, setUi } from '../lib/ui';
import type { Profile } from '../lib/types';
import { Home } from '../screens/Home';
import { Onboarding } from '../screens/Onboarding';
import { StartFinish } from '../screens/StartFinish';
import { ExamsStep, PlaceStep, YouStep } from '../screens/StartSteps';
import { ALERTS_QUESTION, emptyProfile, PHONE_QUESTION, questionsFor, validPhone, waOptIn } from '../screens/questions';
import { phoneDigits, phoneNeed, typePhone } from '../lib/phone';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const step = (p: Profile, asked = {}) => ({ p, set: () => {}, asked, tap: () => {} });
const upcoming = (p: Profile): Profile => ({ ...p, scores: Object.fromEntries(Object.keys(p.scores).map((e) => [e, { status: 'upcoming' as const }])) });
afterEach(() => { resetState(); resetUi(); });

describe('three screens before the first list', () => {
  test('a class 11 student gets you, place, exams and the finish, and is never asked for a result', () => {
    const p = withStream({ ...emptyProfile(), classLevel: '11' }, 'Engineering');
    expect(startSteps(p)).toEqual(['you', 'place', 'exams', 'finish']);
    expect(scoresDue({ ...p, scores: { 'JEE Main': { status: 'taken' } } })).toEqual([]);
  });

  test('a result that is out adds one screen for all scores, however many exams', () => {
    const p: Profile = { ...withStream({ ...emptyProfile(), classLevel: 'other' }, 'Design'), scores: { UCEED: { status: 'taken' }, NIFT: { status: 'taken' } } };
    expect(startSteps(p)).toEqual(['you', 'place', 'exams', 'scores', 'finish']);
    expect(scoresDue(p)).toEqual(['UCEED', 'NIFT']);
  });

  test('class and category need a tap; the name never blocks', () => {
    const p = emptyProfile();
    expect(missing('you', p, {})).toBe('Pick your class');
    expect(missing('you', p, { class: true })).toBe('Pick what you want to study');
    expect(missing('you', withStream(p, 'Law'), { class: true })).toBeNull();
    expect(missing('place', { ...p, homeState: 'Delhi' }, {})).toBe('Pick your category');
    expect(missing('place', { ...p, homeState: 'Delhi' }, { category: true })).toBeNull();
    expect(missing('exams', p, {})).toBe('Pick at least one exam');
  });

  test('nothing looks picked until the student taps it', () => {
    expect(html(<YouStep {...step(emptyProfile())} />)).not.toContain('aria-pressed="true"');
    const place = html(<PlaceStep {...step({ ...emptyProfile(), homeState: 'Bihar' })} />);
    expect(place).toContain('Bihar');
    expect(place).not.toContain('aria-pressed="true"');
    expect(html(<PlaceStep {...step(emptyProfile())} />)).toContain('Search your state');
  });

  test('the privacy wording for the name is kept', () => {
    const name = questionsFor(emptyProfile()).find((q) => q.id === 'name')!;
    expect(name.why(emptyProfile())).toContain('It stays on this phone until you add your mobile number');
  });
});

describe('exams start short, with the state exam in view', () => {
  test('every stream offers its main exams first and hides nothing for good', () => {
    for (const s of STREAMS) {
      const p = withStream({ ...emptyProfile(), homeState: 'Maharashtra' }, s.id);
      const f = firstExams(p);
      for (const m of s.main) expect(f).toContain(m);
      for (const e of f) expect(examsOf(s.id)).toContain(e);
      const out = html(<ExamsStep {...step(p)} />);
      const total = new Set(examsOf(s.id)).size;
      if (total > f.length) expect(out).toContain(`Show all ${total} ${s.id.toLowerCase()} exams`);
      else expect(out).not.toContain('Show all');
    }
  });

  test('the home state decides which state exam is up front', () => {
    expect(stateExams({ homeState: 'Karnataka', stream: 'Engineering' })).toEqual(['KCET', 'COMEDK']);
    expect(stateExams({ homeState: 'Kerala', stream: 'Law' })).toEqual(['KLEE']);
    expect(stateExams({ homeState: 'Bihar', stream: 'Engineering' })).toEqual([]);
    expect(html(<ExamsStep {...step(withStream({ ...emptyProfile(), homeState: 'Karnataka' }, 'Engineering'))} />)).toContain('like KCET for Karnataka');
  });
});

describe('the first screen', () => {
  test('class 12 and finished class 12 are one choice, and an older answer still shows', () => {
    const out = html(<YouStep {...step(emptyProfile())} />);
    expect(out).toContain('Class 12 or finished');
    expect(out).not.toContain('Finished 12');
    expect(html(<YouStep {...step({ ...emptyProfile(), classLevel: 'other' }, { class: true })} />)).toMatch(/aria-pressed="true"[^>]*><strong>Class 12 or finished/);
    expect(questionsFor(emptyProfile()).find((q) => q.id === 'class')!.summary({ ...emptyProfile(), classLevel: 'other' })).toBe('Class 12 or finished');
  });

  test('the name comes first, then class and subject', () => {
    const out = html(<YouStep {...step(emptyProfile())} />);
    expect(out.indexOf('First name')).toBeGreaterThan(0);
    expect(out.indexOf('First name')).toBeLessThan(out.indexOf('What class are you in?'));
  });
});

describe('the finish', () => {
  const finish = (p: Profile) => html(<StartFinish p={p} set={() => {}} head={null} onFinish={() => {}} />);
  const p = withStream({ ...emptyProfile(), homeState: 'Delhi' }, 'Engineering');

  test('the number is needed to go on, and the button says what is missing', () => {
    expect(finish(p)).toContain('Your mobile number');
    expect(finish(p)).not.toContain('optional');
    expect(finish(p)).not.toContain('>Skip<');
    expect(finish(p)).toMatch(/es-need[^>]*>Enter your number/);
    expect(finish({ ...p, phone: '98765' })).toMatch(/es-need[^>]*>5 more digits/);
    expect(finish({ ...p, phone: '9876543210' })).not.toContain('es-need');
    expect(finish({ ...p, phone: '9876543210' })).toContain('Explore the app');
  });

  test('the next date is a form, admit card, exam or result, never a notice', () => {
    const d = nextDate(p, '2026-12-26');
    if (d) { expect(['apply_open', 'apply_close', 'admit_card', 'exam', 'result']).toContain(d.kind); expect(d.date >= '2026-12-26').toBe(true); }
    expect(examTimeline('JEE Main').length).toBeGreaterThan(0);
  });

  test('one WhatsApp choice that says what comes, off until the student turns it on, with no second consent', () => {
    for (const x of [p, { ...p, phone: '9876543210' }]) {
      const out = finish(x);
      expect(out.match(/role="switch"/g)).toHaveLength(1);
      expect(out).toContain('aria-checked="false"');
      expect(out).toContain('Reply STOP any time');
      expect(out).not.toContain('type="checkbox"');
    }
    expect(finish({ ...p, whatsapp: true })).toContain('aria-checked="true"');
  });

  test('asked later, saving the number is the opt-in, with its time; nothing is recorded without a full number', () => {
    const yes = waOptIn({ ...p, phone: '+91 98765 43210' });
    expect(yes).toMatchObject({ phone: '9876543210', whatsapp: true });
    expect(Date.parse(yes.whatsappAt!)).toBeGreaterThan(0);
    expect(waOptIn({ ...yes, whatsappAt: '2026-12-01T00:00:00.000Z' }).whatsappAt).toBe('2026-12-01T00:00:00.000Z');
    expect(waOptIn({ ...p, phone: '98765' }).whatsapp).toBeUndefined();
    expect(ALERTS_QUESTION.onSave).toBe(waOptIn);
    expect(PHONE_QUESTION.onSave).toBeUndefined();
    expect(html(<>{ALERTS_QUESTION.render({ ...p, phone: '9876543210' }, () => {})}</>)).not.toContain('type="checkbox"');
  });

  test('the number question used later needs a valid number', () => {
    expect(ALERTS_QUESTION.valid(p)).toBe(false);
    expect(ALERTS_QUESTION.valid({ ...p, phone: '+91 98765 43210' })).toBe(true);
    expect(validPhone('12345 67890')).toBe(false);
  });
});

describe('a mobile number is ten digits', () => {
  test('a country code or a 0 in front is dropped, and nothing past ten digits is kept', () => {
    for (const x of ['9876543210', '+91 98765 43210', '+91-98765-43210', '919876543210', '0091 9876543210', '09876543210', '+91 09876543210', '98765432109']) expect(phoneDigits(x), x).toBe('9876543210');
    expect(phoneDigits('9198765432')).toBe('9198765432');
    expect(phoneDigits('+91 9198765432')).toBe('9198765432');
    expect(phoneDigits('+91 98765')).toBe('98765');
    expect(phoneDigits('abc')).toBe('');
  });

  test('typing 91 and then the number ends on the number; one digit too many changes nothing', () => {
    const type = (keys: string) => [...keys].reduce((s, k) => typePhone(s.value, s.extra, s.value + k), { value: '', extra: '' });
    expect(type('919876543210').value).toBe('9876543210');
    expect(type('09876543210').value).toBe('9876543210');
    expect(type('91987654325').value).toBe('9198765432');
    expect(type('98765432101234').value).toBe('9876543210');
  });

  test('the button says what is missing', () => {
    expect([undefined, '98765', '987654321', '12345', '9876543210'].map(phoneNeed)).toEqual(['Enter your number', '5 more digits', '1 more digit', 'Check the number', null]);
  });
});

describe('carrying on', () => {
  test('a start left by an older build keeps its answers and opens on the first screen that needs one', () => {
    const draft = withStream({ ...emptyProfile(), name: 'Asha' }, 'Medical');
    expect(resumeStart({ step: 3, draft })).toEqual({ step: 1, draft, asked: { class: true, category: false } });
    const done = { ...draft, homeState: 'Kerala' };
    expect(resumeStart({ step: 9, draft: done })!.asked).toEqual({ class: true, category: true });
    expect(startSteps(done)[resumeStart({ step: 9, draft: done })!.step]).toBe('finish');
    expect(resumeStart(undefined)).toBeNull();
  });

  test('the new start opens where it was left', () => {
    setUi({ onboarding: { step: 1, draft: withStream(emptyProfile(), 'Law'), asked: { class: true }, v: 2 } });
    expect(html(<Onboarding onAdmin={() => {}} onDone={() => {}} />)).toContain('Your state and category');
    expect(getUi().onboarding?.step).toBe(1);
  });
});

describe('asked later, one at a time', () => {
  const p = upcoming(withStream({ ...emptyProfile(), homeState: 'Delhi' }, 'Engineering'));
  const s = (profile: Profile) => ({ profile });

  test('Colleges asks branch, budget, then plans; Home asks for the number', () => {
    expect(laterAsk(s(p), 'colleges')).toBe('branch');
    expect(laterAsk(s({ ...p, streamUnsure: true }), 'colleges')).toBe('budget');
    expect(laterAsk(s({ ...p, branches: ['Any'] }), 'colleges')).toBe('budget');
    expect(laterAsk(s({ ...p, branches: ['Any'], budgetLakh: 0 }), 'colleges')).toBe('goals');
    expect(laterAsk(s({ ...p, branches: ['Any'], budgetLakh: 0, goals: ['mba'] }), 'colleges')).toBeNull();
    expect(laterAsk(s(p), 'home')).toBe('phone');
    expect(laterAsk(s({ ...p, phone: '9876543210' }), 'home')).toBeNull();
  });

  test('"Not now" rests that screen and leaves the other alone', () => {
    setState((x) => ({ ...x, profile: p }));
    expect(html(<SharpenCard place="colleges" />)).toContain('Have a branch in mind?');
    restAsk('colleges', 7, '2026-12-26');
    expect(laterAsk(getState(), 'colleges', '2026-12-30')).toBeNull();
    expect(laterAsk(getState(), 'colleges', '2027-01-02')).toBe('branch');
    expect(laterAsk(getState(), 'home', '2026-12-30')).toBe('phone');
  });

  test('Home greets a student who gave no name', () => {
    expect(hello(p)).toBe('Hi there');
    expect(hello({ name: 'Asha Rao' })).toBe('Hi Asha');
    setState((x) => ({ ...x, profile: p }));
    const out = html(<Home />);
    expect(out).toContain('Hi there');
    expect(out).toContain('Want alerts on WhatsApp?');
  });
});
