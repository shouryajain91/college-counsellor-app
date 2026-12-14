import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { BUNDLED, clearBankCache, loadBank, removeLocalPack, saveLocalPack, showPrepTab, visiblePacks } from '../lib/prep/bank';
import { importRows } from '../lib/prep/importBank';
import { makePack } from '../lib/prep/importBank';
import { resetPrep } from '../lib/prep/store';
import { resetUi, setUi } from '../lib/ui';
import { PrepImport } from '../screens/prep/PrepImport';
import { TrendChart } from '../screens/prep/PrepProgress';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const pack = (audience: 'testers' | 'everyone') => makePack(
  [{ id: 'q1', exam: 'Original', subject: 'Physics', chapter: 'Units', type: 'single', marks: 1, negative: 0, text: 'Q', options: ['a', 'b'], answer: ['A'], solution: 's' }],
  { id: 'local-test', title: 'Test set', audience },
);

describe('prep tab and question bank screen', () => {
  afterEach(async () => { await removeLocalPack('local-test'); resetUi(); resetPrep(); });

  it('shows no Prep tab until questions are in the app', () => {
    expect(showPrepTab('12', false)).toBe(false);
  });

  it('shows a testers-only set only on phones with admin on, and only for class 11 and 12 students otherwise', async () => {
    await saveLocalPack(pack('testers'));
    expect(visiblePacks()).toHaveLength(0);
    expect(showPrepTab('12')).toBe(false);
    setUi({ adminUnlocked: true });
    expect(showPrepTab('other')).toBe(true);
    await saveLocalPack(pack('everyone'));
    resetUi();
    expect(showPrepTab('12')).toBe(true);
    expect(showPrepTab('11')).toBe(true);
    expect(showPrepTab('dropper')).toBe(false);
  });

  it('bundles the class 12 PCM set for admin phones only, and every question in it is valid', async () => {
    const meta = BUNDLED.find((p) => p.id === 'class12-pcm-original');
    expect(meta).toMatchObject({ audience: 'testers', count: 296 });
    clearBankCache();
    expect((await loadBank()).questions).toHaveLength(0);
    setUi({ adminUnlocked: true });
    clearBankCache();
    const bank = await loadBank();
    expect(bank.questions).toHaveLength(296);
    expect(bank.chapters.Physics?.length).toBe(14);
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
});
