// Tester feedback, 21 Dec: exam pages say what an exam gets you (how many colleges take it, which ones, how hard,
// which other exams the same colleges take), and the onboarding exam step is two-column tiles with one grey line each.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { examFacts, examOverview, examTileLine, exampleColleges, resetLiveOverview, roughCount, setLiveOverview, whoFor } from '../lib/examInfo';
import { loadExamOverview, parseOverview, resetOverviewMissing } from '../lib/live';
import { shortName } from '../lib/names';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import { ExamDetail } from '../screens/Exams';
import { CORE_QUESTIONS, emptyProfile, examSub } from '../screens/questions';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const screen = (el: ReactElement) => renderToString(createElement(NavContext.Provider, { value: nav }, el)).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear() });
});
afterEach(() => { resetState(); resetLiveOverview(); resetOverviewMissing(); vi.unstubAllGlobals(); });

describe('what an exam gets you', () => {
  test('counts, examples and how hard come from the bundled data', () => {
    const f = examFacts('JEE Main', 'Engineering');
    expect(f.colleges).toMatch(/^[\d,]+ colleges in the app take JEE Main$/);
    expect(f.who).toBe('For engineering (B.Tech, B.E.)');
    expect(f.takers).toBe('About 14 lakh students take it');
    // The rank by which General seats at half the colleges were gone, as a share of the students who take it.
    expect(f.hard).toMatch(/^In 20\d\d, General seats at half of the [\d,]+ colleges with closing ranks were gone by rank [\d,]+: that is the top [\d.]+% of about 14 lakh students\.$/);
    expect(f.also.length).toBeGreaterThan(0);
    expect(f.also.every((a) => a.exam !== 'JEE Main' && a.n > 0)).toBe(true);
  });

  test('examples put colleges with closing ranks for the exam first, then the best known', () => {
    const jee = exampleColleges('JEE Advanced', 'Engineering').map(shortName);
    expect(jee[0]).toMatch(/^IIT /);
    const neet = exampleColleges('NEET UG', 'Medical').map(shortName);
    expect(neet[0]).not.toMatch(/Dental/); // the Medical list before the Dental one
    // Same college under two names shows once.
    const cuet = exampleColleges('CUET UG', 'Sciences', 8).map(shortName);
    expect(new Set(cuet).size).toBe(cuet.length);
  });

  test('no how-hard line without closing ranks at enough colleges, and never a made-up one', () => {
    setLiveOverview('BITSAT', { n: 4, top: [] });
    expect(examFacts('BITSAT').hard).toBeNull();
    setLiveOverview('BITSAT', { n: 4, hard: { route: 'x', year: 2026, colleges: 3, median: 100 } });
    expect(examFacts('BITSAT').hard).toBeNull();
    expect(examFacts('No Such Exam').colleges).toBeNull();
    // A median past the number who take it (GUJCET's merit numbers) doesn't fit: no line.
    expect(examFacts('GUJCET').hard).toBeNull();
  });

  test('a state exam with only home-state seats says so, and an easy exam reads as easy', () => {
    expect(examFacts('KCET').hard).toMatch(/^In 20\d\d, home-state General seats at half of the [\d,]+ colleges with closing ranks were gone by rank [\d,]+: about \d+% of the [\d.]+ lakh students who take it rank that high or better\.$/);
    setLiveOverview('CLAT', { n: 10, hard: { route: 'CLAT', year: 2026, colleges: 26, median: 1384 } });
    expect(examFacts('CLAT').hard).toMatch(/: that is the top 2% of about 61,000 students\.$/);
  });

  test('who it is for puts the student\'s own stream first', () => {
    expect(whoFor('CUET UG', 'Commerce')).toBe('For commerce and management (B.Com, BBA, IPM) and science (B.Sc, BS-MS)');
    expect(whoFor('CLAT')).toBe('For five-year law (BA LLB and similar)');
  });

  test('rough counts read the Indian way', () => {
    expect(roughCount(1400000)).toBe('14 lakh');
    expect(roughCount(180000)).toBe('1.8 lakh');
    expect(roughCount(60544)).toBe('61,000');
    expect(roughCount(850)).toBe('850');
  });
});

describe('exam page', () => {
  test('shows the counts, examples and other exams above the dates', () => {
    setState(() => ({ ...freshState(), profile: withStream({ ...emptyProfile(), name: 'Asha' }, 'Engineering') }));
    const html = screen(createElement(ExamDetail, { exam: 'JEE Main' }));
    expect(html).toContain('What it gets you');
    expect(html).toContain('colleges in the app take JEE Main');
    expect(html).toContain('How hard');
    expect(html).toContain('Colleges that take it');
    expect(html).toContain('Many of these colleges also take');
    expect(html.indexOf('What it gets you')).toBeLessThan(html.indexOf('>Dates<'));
    expect(html).toContain('Colleges take it');
    expect(html).toContain('Students take it');
  });
});

describe('fresh numbers from the server', () => {
  test('a good answer replaces the bundled copy and is saved for a day', async () => {
    const calls: string[] = [];
    const f = (async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify({ n: 999, top: [{ id: 1, name: 'X', city: 'Y', state: 'Z', k: 1 }], also: [], hard: null }), { status: 200 }); }) as typeof fetch;
    expect(await loadExamOverview('JEE Main', { f })).toBe(true);
    expect(examOverview('JEE Main')?.n).toBe(999);
    expect(calls[0]).toContain('rpc/exam_overview?ex=JEE%20Main&rts=');
    expect(decodeURIComponent(calls[0])).toContain('"Maharashtra CAP (AI, JEE Main)"');
    resetLiveOverview();
    expect(await loadExamOverview('JEE Main', { f })).toBe(true);
    expect(calls.length).toBe(1);
    expect(examOverview('JEE Main')?.n).toBe(999);
  });

  test('without the server function the bundled copy stays, and the app stops asking', async () => {
    let calls = 0;
    const f = (async () => { calls++; return new Response('{}', { status: 404 }); }) as unknown as typeof fetch;
    const before = examOverview('CLAT')?.n;
    expect(await loadExamOverview('CLAT', { f })).toBe(false);
    expect(await loadExamOverview('AILET', { f })).toBe(false);
    expect(calls).toBe(1);
    expect(examOverview('CLAT')?.n).toBe(before);
  });

  test('a bad answer is dropped', () => {
    expect(parseOverview(null)).toBeNull();
    expect(parseOverview({ n: 'x' })).toBeNull();
    expect(parseOverview({ n: 3, top: [{ id: 'a', name: 1 }, { id: 2, name: 'B', city: null }] })).toEqual({ n: 3, top: [{ id: 2, name: 'B', city: '', state: '' }] });
  });
});

describe('onboarding exam tiles', () => {
  test('main exam says it was added; others say which colleges, never a date', () => {
    expect(examSub('JEE Main', 'Engineering', true)).toBe('Main exam, added for you');
    expect(examTileLine('IPMAT Indore', 'Commerce')).toMatch(/^IIM Indore and \d+ more$/);
    for (const e of ['BITSAT', 'KCET', 'IPMAT Indore', 'NIFT']) expect(examSub(e, 'Engineering', false) ?? '').not.toMatch(/\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/);
  });

  test('render as two-column tiles with a picked summary, in onboarding and profile alike', () => {
    const p = withStream({ ...emptyProfile(), name: 'Asha' }, 'Commerce');
    const q = CORE_QUESTIONS.find((x) => x.id === 'exams')!;
    const html = screen(<>{q.render(p, () => {})}</>);
    expect(html).toContain('class="ep-grid"');
    expect(html).toContain('Management (IPM) exams');
    expect(html).toContain('1 picked');
    expect(html).toMatch(/class="ep-tile on main"[^>]*aria-pressed="true"/);
    expect(html).toContain('Main exam, added for you');
    expect(html).toMatch(/IIM Indore and \d+ more/);
  });
});
