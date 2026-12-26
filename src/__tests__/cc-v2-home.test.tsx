import { describe, it, expect, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';
import { setState, getState } from '../lib/store';
import type { Profile } from '../lib/types';
import { data } from '../lib/data';
import { BASE_ORDER, daysBetween, examsToSuggest, homePlan, mainExam, stageFor } from '../lib/homePlan';
import { namesADate, topStories } from '../lib/productStories';
import { readyLines, schemeHook, StartFinish } from '../screens/StartFinish';
import { examsOf } from '../lib/streams';
import { NavContext } from '../components/ui';
import { predictAll } from '../lib/predict';
import { examples, schemesFor, tierFor } from '../lib/schemes';
import { evalScholarship, myScholarships } from '../lib/scholarships';
import { Scholarships } from '../screens/Scholarships';

const profile: Profile = {
  name: 'Aarav', stream: 'Engineering', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'male',
  scores: { 'JEE Main': { status: 'upcoming', percentile: 94 } }, branches: ['Computer Science'],
};
const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

describe('CC v2 home order', () => {
  beforeAll(() => { setState((x) => ({ ...x, profile, shortlist: [511, 138], follows: { exams: ['JEE Main'], colleges: [] } })); });

  it('picks the main exam and the stage from its dates', () => {
    expect(mainExam(profile)).toBe('JEE Main');
    const jee = data.exams.find((e) => e.name === 'JEE Main');
    if (jee?.examDate) {
      expect(stageFor(profile, shift(jee.examDate, -10)).stage).toBe('before');
      expect(stageFor(profile, shift(jee.examDate, 1)).stage).not.toBe('before');
    }
    expect(stageFor({ ...profile, classLevel: '11' }, '2027-12-31').stage).toBe('before');
  });

  it('keeps all five products, and with no near date keeps the stage order', () => {
    const plan = homePlan(getState(), {}, '2026-12-21');
    expect(new Set(plan.order).size).toBe(5);
    for (const x of BASE_ORDER[plan.stage]) expect(plan.order).toContain(x);
  });

  it('puts Exams first when a form closes within 14 days, even before the main exam', () => {
    const other = data.exams.find((e) => e.name !== 'JEE Main' && examsOf('Engineering').includes(e.name) && e.apply.length && e.apply[0][1]);
    if (!other) return;
    const close = other.apply[0][1];
    const s = { ...getState(), profile: { ...profile, scores: { ...profile.scores, [other.name]: { status: 'upcoming' as const } } }, follows: { exams: ['JEE Main', other.name], colleges: [] } };
    const today = shift(close, -5);
    const plan = homePlan(s, {}, today);
    const m = plan.next.exams;
    expect(m).toBeTruthy();
    expect(daysBetween(m!.date, today)).toBeLessThanOrEqual(14);
    // Exams comes before every product whose next date is later or that has none.
    const i = plan.order.indexOf('exams');
    for (const x of plan.order.slice(i + 1)) { const n = plan.next[x]; if (n) expect(n.date >= m!.date).toBe(true); }
    expect(plan.order[0] === 'exams' || (plan.next[plan.order[0]]?.date ?? '9') <= m!.date).toBe(true);
  });

  it('suggests exams the student has not added, never ones on their list', () => {
    const mine = new Set(['JEE Main', ...Object.keys(profile.scores)]);
    for (const x of examsToSuggest(getState())) { expect(mine.has(x.exam)).toBe(false); expect(x.why.length).toBeGreaterThan(3); }
  });

  it('marks dates for hidden suggestions out, and suggested dates are not on the list', () => {
    const plan = homePlan(getState(), {}, '2026-12-21');
    for (const m of plan.moments) if (!m.mine && m.exam && m.exam !== 'JEE Main') expect(getState().follows.exams.includes(m.exam)).toBe(false);
    const sug = examsToSuggest(getState())[0];
    if (sug) {
      const hidden = homePlan(getState(), { hidden: [`exam:${sug.exam}`] }, '2026-12-21');
      expect(hidden.moments.some((m) => m.exam === sug.exam && !m.mine)).toBe(false);
    }
  });

  it('makes one story for each of the top three products', () => {
    const plan = homePlan(getState(), {}, '2026-12-21');
    const top = topStories(getState(), plan, 0, '2026-12-21');
    expect(top.length).toBeGreaterThan(0);
    expect(top.length).toBeLessThanOrEqual(3);
    top.forEach((x, i) => expect(x.product).toBe(plan.order.filter((p) => top.some((t) => t.product === p))[i]));
    expect(new Set(top.map((x) => x.story.id)).size).toBe(top.length);
  });
});

describe('CC v2 date titles', () => {
  it('spots labels that already name a date', () => {
    expect(namesADate('JEE Main session 1 withdrawal window opens December 28')).toBe(true);
    expect(namesADate('City slip out on 30 Dec')).toBe(true);
    expect(namesADate('JEE Main applications close (window 2)')).toBe(false);
  });
});

describe('CC v2 last onboarding screen', () => {
  const show = (p: typeof profile) => renderToString(<StartFinish p={p} set={() => {}} head={null} onFinish={() => {}} />);
  it('puts scholarships on a highlighted tile first, with colleges and the next date quiet below', () => {
    const lines = readyLines(profile, '2026-12-21');
    expect(lines.map((x) => x.key)).toEqual(['col', 'date']);
    for (const x of lines) { expect(x.text.length).toBeGreaterThan(10); expect(x.sub.length).toBeGreaterThan(10); }
    const html = show({ ...profile, phone: undefined });
    expect(html).toContain('sch-hook');
    expect(html.indexOf('sch-hook')).toBeLessThan(html.indexOf('pitch-row'));
    expect(html).toContain('See my scholarships');
  });

  it('the tile counts what the Scholarships page shows, and names no loan or rare case as the example', () => {
    const x = schemesFor(profile);
    const hook = schemeHook(profile);
    const reach = predictAll(profile).filter((y) => y.chance !== 'Unlikely').map((y) => y.college.id);
    const page = myScholarships(profile, { shortlist: [], follows: { colleges: [] } }, reach);
    if (page.length) expect(hook.n).toBe(page.length); else expect(hook.n).toBe(data.scholarships.length);
    expect(x.atColleges).toBeGreaterThanOrEqual(0);
    for (const e of hook.list) expect(e.amount).not.toMatch(/loan|set by the scheme/i);
  });

  it('names the amount for the student\'s own course', () => {
    const lic = data.scholarships.find((x) => x.name.startsWith('LIC Golden Jubilee'));
    if (!lic) return;
    expect(tierFor(evalScholarship(lic, profile), profile)?.label).toMatch(/engineering/);
    const law = { ...profile, stream: 'Law' as const };
    expect(tierFor(evalScholarship(lic, law), law)?.label).toMatch(/^other/);
    for (const e of examples(schemesFor(law), law)) expect(e.name).not.toContain('AICTE');
  });

  it('opens Scholarships with a way back to Home', () => {
    setState((s) => ({ ...s, profile }));
    const page = renderToString(<NavContext.Provider value={{ push() {}, back() {}, tab() {}, toast() {} }}><Scholarships from="home" /></NavContext.Provider>);
    expect(page).toContain('aria-label="Back"');
  });

  it('needs the number, offers WhatsApp once, and carries the disclaimer', () => {
    const html = show({ ...profile, phone: undefined });
    expect(html).toContain('Get alerts on WhatsApp');
    expect(html).toContain('Enter your number');
    expect(html).not.toContain('Skip');
    expect(html).toContain('guidance only');
    const full = show({ ...profile, phone: '9876543210', whatsapp: undefined });
    expect(full).toContain('Explore the app');
    expect(full).toContain('aria-checked="false"');
    expect(full).toContain('Reply STOP any time');
    expect(full).not.toContain('type="checkbox"');
  });
});
