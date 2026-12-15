import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { BUNDLED, clearBankCache, loadBank, removeLocalPack, saveLocalPack, showPrepTab, subjectsFor, visiblePacks } from '../lib/prep/bank';
import { buildSession } from '../screens/prep/PrepPractice';
import { importRows } from '../lib/prep/importBank';
import { makePack } from '../lib/prep/importBank';
import { resetPrep } from '../lib/prep/store';
import { resetUi, setUi } from '../lib/ui';
import { PrepImport } from '../screens/prep/PrepImport';
import { TrendChart } from '../screens/prep/PrepProgress';
import { Home } from '../screens/Home';
import { setState } from '../lib/store';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const pack = (audience: 'testers' | 'everyone') => makePack(
  [{ id: 'q1', exam: 'Original', subject: 'Physics', chapter: 'Units', type: 'single', marks: 1, negative: 0, text: 'Q', options: ['a', 'b'], answer: ['A'], solution: 's' }],
  { id: 'local-test', title: 'Test set', audience },
);

describe('prep tab and question bank screen', () => {
  afterEach(async () => { await removeLocalPack('local-test'); resetUi(); resetPrep(); });

  it('shows the Prep tab to class 11 and 12 students now that the PCM set is in the app', () => {
    expect(showPrepTab('12', false)).toBe(true);
    expect(showPrepTab('11', false)).toBe(true);
    expect(showPrepTab('other', false)).toBe(false);
    expect(showPrepTab('other', true)).toBe(true);
  });

  it('shows a testers-only set only on phones with admin on', async () => {
    await saveLocalPack(pack('testers'));
    expect(visiblePacks().map((p) => p.id)).not.toContain('local-test');
    setUi({ adminUnlocked: true });
    expect(visiblePacks().map((p) => p.id)).toContain('local-test');
  });

  it('bundles class 11 and 12 PCM and Biology and Aptitude for all students, and every question in them is valid', async () => {
    expect(BUNDLED.map((p) => [p.id, p.audience, p.count])).toEqual([
      ['class12-pcm-original', 'everyone', 444], ['class12-biology-original', 'everyone', 157], ['aptitude-original', 'everyone', 180],
      ['class11-pcm-original', 'everyone', 222], ['class11-biology-original', 'everyone', 114],
      ['class12-pcm-competitive', 'everyone', 1118], ['class12-biology-competitive', 'everyone', 392],
      ['class11-pcm-competitive', 'everyone', 1127], ['class11-biology-competitive', 'everyone', 598], ['aptitude-competitive', 'everyone', 556],
    ]);
    clearBankCache();
    const bank = await loadBank();
    expect(bank.questions).toHaveLength(4908);
    expect(new Set(bank.questions.map((q) => q.id)).size).toBe(4908);
    expect(bank.chapters.Physics?.length).toBe(28);
    expect(bank.chapters.Biology?.length).toBe(32);
    expect(bank.chapters.Mathematics?.length).toBe(25);
    const again = importRows(bank.questions.map((q) => ({ ...q, question: q.text, solution_image: q.solutionImage, source_url: q.source })) as never[]);
    expect(again.problems).toEqual([]);
  });

  it('renders the question bank screen and the trend chart', () => {
    const html = renderToString(<NavContext.Provider value={nav}><PrepImport /></NavContext.Provider>);
    expect(html).toContain('Choose file');
    const chart = renderToString(<TrendChart points={[{ week: '2026-11-30', answered: 4, score: 0.5 }, { week: '2026-12-07', answered: 8, score: 0.75 }]} />);
    expect(chart).toContain('75%');
  });

  it('keeps the daily practice reminder when exam reminders are planned again', () => {
    const src = readFileSync(new URL('../lib/notify.ts', import.meta.url), 'utf8');
    expect(src).toContain('n.id !== PREP_REMINDER_ID');
  });

  it("puts each stream's own subjects first and in its Daily 10", async () => {
    const all = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Quantitative Aptitude', 'Logical Reasoning', 'English'];
    expect(subjectsFor('Engineering', all)).toEqual(['Physics', 'Chemistry', 'Mathematics']);
    expect(subjectsFor(undefined, all)).toEqual(['Physics', 'Chemistry', 'Mathematics']);
    expect(subjectsFor('Medical', all)).toEqual(['Biology', 'Physics', 'Chemistry']);
    expect(subjectsFor('Law', all)[0]).toBe('English');
    expect(subjectsFor('Medical', ['Quantitative Aptitude'])).toEqual(['Quantitative Aptitude']);
    clearBankCache();
    const bank = await loadBank();
    setState((x) => ({ ...x, follows: { exams: [], colleges: [] }, profile: { name: 'Meera', classLevel: '12', stream: 'Medical', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [] } }));
    const ids = buildSession(bank, 'daily', '2099-01-01').ids;
    expect(ids.length).toBe(10);
    expect(ids.every((id) => ['Biology', 'Physics', 'Chemistry'].includes(bank.byId.get(id)!.subject))).toBe(true);
  });

  it('offers Daily practice on Home to every student, including those without the Prep tab', () => {
    setState((x) => ({ ...x, profile: { name: 'Ravi', classLevel: 'other', stream: 'Law', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: {}, branches: [] } }));
    const html = renderToString(<NavContext.Provider value={nav}><Home /></NavContext.Provider>).replace(/<!-- -->/g, '');
    expect(html).toContain('Practise daily');
    expect(showPrepTab('other', false)).toBe(false);
  });
});
