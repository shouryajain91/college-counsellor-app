// Tester feedback, 21 Dec: the For you list as a heading per group with a sideways row of short cards, every card
// naming the course its chance is for, and the row and list kept where they were on coming back.
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext, type Nav, type Screen } from '../components/ui';
import { freshState, resetState, setState } from '../lib/store';
import { withStream } from '../lib/streams';
import type { Profile } from '../lib/types';
import { getListShown, getRowScroll, resetUi, setListShown, setRowScroll } from '../lib/ui';
import { setPremiumOpen } from '../lib/openAccess';
import { chanceCourse, matches } from '../lib/why';
import type { Prediction } from '../lib/predict';
import { Colleges } from '../screens/Colleges';
import { Home } from '../screens/Home';
import { emptyProfile } from '../screens/questions';

const pushed: Screen[] = [];
const nav: Nav = { push: (s) => { pushed.push(s); }, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const premium = () => ({ ...freshState().plan, premiumUntil: new Date(Date.now() + 864e5).toISOString() });
const free = () => ({ ...freshState().plan, installedAt: '2020-01-01T00:00:00.000Z' });
const commerce = (): Profile => ({ ...withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' }, 'Commerce'), scores: { 'CUET UG': { score: 600 } } } as Profile);
const engineer = (branches: string[] = []): Profile => ({ name: 'Asha', classLevel: 'other', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: { 'JEE Main': { rank: 20000 } }, branches, stream: 'Engineering' });
const use = (profile: Profile, plan: ReturnType<typeof freshState>['plan'] = premium()) => setState(() => ({ ...freshState(), plan, profile }));
/** Each short card's own markup, up to the next card. */
const compactCards = (h: string) => h.split('match-compact').slice(1);

afterEach(() => { setPremiumOpen(true); resetState(); pushed.length = 0; });

describe('the For you groups', () => {
  it('shows a heading per group with its count, what it means and See all, over a sideways row of short cards', () => {
    use(commerce());
    const all = matches(commerce());
    const h = html(<Colleges mode="foryou" />);
    const safe = all.filter((m) => m.chance === 'Safe').length;
    expect(safe).toBeGreaterThan(0);
    expect(h).toMatch(new RegExp(`Strong chance <span class="bucket-count">${safe}</span>`));
    expect(h).toContain("Comfortably inside last year's cutoff.");
    expect(h).toContain('See all</button>');
    expect(h).toContain('card-row');
    expect(compactCards(h).length).toBeGreaterThan(0);
    // The old filter chips are gone: the headings do that job.
    expect(h).not.toContain(`All ${all.length}`);
  });

  it('names the course on every card (Hindu College, commerce)', () => {
    use(commerce());
    const h = html(<Colleges mode="foryou" />);
    for (const card of compactCards(h)) expect(card).toMatch(/match-course|other-line/);
    expect(h).toMatch(/Hindu College[\s\S]*?B\.Com \(Hons\) · through CUET UG/);
  });

  it('keeps a row to ten cards and ends it with a See all card', () => {
    use(engineer());
    const safe = matches(engineer()).filter((m) => m.chance === 'Safe');
    expect(safe.length).toBeGreaterThan(10);
    const h = html(<Colleges mode="foryou" />);
    const row = h.slice(h.indexOf('bucket-safe'), h.indexOf('bucket-good'));
    expect(compactCards(row)).toHaveLength(10);
    expect(row).toContain(`See all ${safe.length}`);
    expect(row).toContain(`${safe.length - 10} more in this group`);
  });

  it('marks other-branch cards in purple, with the legend under their row', () => {
    use(engineer(['Computer Science']));
    const h = html(<Colleges mode="foryou" />);
    expect(h).toContain('match-compact match-other');
    expect(h).toContain('Purple cards: your branch is out of reach there');
    expect(h).toMatch(/match-other[\s\S]*?Other branch/);
  });

  it('on the free plan shows three cards in all, and a Premium card in each row', () => {
    setPremiumOpen(false);
    use(engineer(), free());
    const h = html(<Colleges mode="foryou" />);
    expect(compactCards(h)).toHaveLength(3);
    expect(h).toContain('Unlock with Premium');
    expect(h).toContain('more colleges match you');
  });
});

describe('See all for a group', () => {
  it('opens the group as its own screen with full cards', () => {
    use(engineer());
    const good = matches(engineer()).filter((m) => m.chance === 'Good');
    const h = html(<Colleges mode="foryou" bucket="Good" />);
    expect(h).toContain('<h1>Good chance</h1>');
    expect(h).toContain(`${good.length} colleges`);
    expect(h).toContain("Just inside last year's cutoff.");
    expect(h).toContain('aria-label="Back"');
    expect(h).not.toContain('match-compact');
    expect((h.match(/class="card match/g) ?? []).length).toBe(Math.min(12, good.length));
  });

  it('keeps how far the list was opened', () => {
    use(engineer());
    const safe = matches(engineer()).filter((m) => m.chance === 'Safe');
    setListShown('bucket:Safe', 24);
    const h = html(<Colleges mode="foryou" bucket="Safe" />);
    expect((h.match(/class="card match/g) ?? []).length).toBe(Math.min(24, safe.length));
  });
});

describe('Home best fits', () => {
  it('uses the same short card', () => {
    use(engineer());
    const h = html(<Home />);
    expect(h).toContain('card-row');
    expect(compactCards(h).length).toBeGreaterThan(0);
    for (const card of compactCards(h)) expect(card).toMatch(/match-course|other-line/);
  });
});

describe('row positions', () => {
  it('are kept per row while the app is open, and cleared with the rest of the screen state', () => {
    expect(getRowScroll('foryou:Safe')).toBe(0);
    setRowScroll('foryou:Safe', 640);
    setRowScroll('foryou:Good', 120);
    expect(getRowScroll('foryou:Safe')).toBe(640);
    expect(getRowScroll('foryou:Good')).toBe(120);
    expect(getListShown('bucket:Safe', 12)).toBe(12);
    setListShown('bucket:Safe', 36);
    expect(getListShown('bucket:Safe', 12)).toBe(36);
    resetUi();
    expect(getRowScroll('foryou:Safe')).toBe(0);
    expect(getListShown('bucket:Safe', 12)).toBe(12);
  });
});

describe('the course a chance is for', () => {
  const base = matches(engineer())[0];
  const pred = (over: Partial<Prediction>): Prediction => ({ ...base, ...over });
  it('is the easiest course when only some course is within reach', () => {
    expect(chanceCourse(engineer(), pred({ someCourse: true, anyName: 'Civil Engineering' }))).toEqual({ course: 'Civil Engineering', note: null });
    expect(chanceCourse(engineer(), pred({ someCourse: true, anyName: null })).course).toBe('Some branch');
  });
  it("is the main course when its chance is the card's", () => {
    expect(chanceCourse(engineer(), pred({ chance: 'Good', cseChance: 'Good', cseName: 'Computer Science and Engineering' })).course).toBe('Computer Science and Engineering');
    expect(chanceCourse(engineer(), pred({ chance: 'Good', cseChance: 'Good', cseName: null })).course).toBe('Computer Science');
  });
  it('is most branches otherwise, with the main course noted for a student who wants it', () => {
    const p = pred({ chance: 'Safe', cseChance: 'Reach', cseName: null, anyName: null });
    expect(chanceCourse(engineer(['Computer Science']), p)).toEqual({ course: 'Most branches', note: 'Computer Science: stretch' });
    expect(chanceCourse(engineer(), p)).toEqual({ course: 'Most branches', note: null });
    expect(chanceCourse(commerce(), pred({ cseChance: null, cseName: null, anyName: null })).course).toBe('Most courses');
  });
});
