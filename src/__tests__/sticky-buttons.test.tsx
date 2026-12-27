import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NavContext, Sheet, Chip, type Nav } from '../components/ui';
import { setPremiumOpen } from '../lib/openAccess';
import { setState } from '../lib/store';
import { Paywall } from '../screens/Paywall';
import { ScoreSheet } from '../screens/ScoreSheet';
import { EditSheet } from '../components/EditSheet';
import { CORE_QUESTIONS } from '../screens/questions';
import { typingPieces, typingStep } from '../lib/typing';
import type { ReactElement } from 'react';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: ReactElement) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const rule = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';

describe('main buttons stay on screen', () => {
  it('the onboarding and welcome buttons stick to the bottom instead of sitting below the scroll', () => {
    expect(rule('.wizard-foot')).toMatch(/position: sticky; bottom: 0/);
    expect(rule('.wizard-foot')).not.toMatch(/fixed/);
    expect(rule('.welcome-cta')).toMatch(/position: sticky; bottom: 0/);
  });

  it('nothing can make the page wider than the phone', () => {
    expect(css).toMatch(/html \{ overflow-x: hidden; \}/);
    expect(rule('.app')).toMatch(/overflow-x: clip/);
    expect(rule('.chip')).not.toMatch(/white-space: nowrap/);
    expect(rule('.chip')).toMatch(/max-width: 100%/);
  });

  it('a chip with a second line wraps', () => {
    const h = renderToString(<Chip label="MBA later" sub="A strong base for CAT and a good B-school" />);
    expect(h).toContain('has-sub');
  });

  it('sheets keep their Save button in a footer outside the scrolling part', () => {
    const plain = renderToString(<Sheet open onClose={() => {}} title="T" footer={<button>Save</button>}><p>body</p></Sheet>);
    expect(plain).toMatch(/class="sheet-body"><p>body<\/p><\/div><div class="sheet-foot"><button>Save<\/button>/);
    setState((s) => ({ ...s, profile: { name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'GEN', gender: 'female', scores: { 'JEE Main': {} }, branches: [] } as never }));
    expect(html(<ScoreSheet open onClose={() => {}} />)).toMatch(/sheet-foot"><button class="btn btn-primary[^"]*">Save/);
    const nameQ = CORE_QUESTIONS.find((q) => q.id === 'name')!;
    expect(html(<EditSheet q={nameQ} onClose={() => {}} />)).toMatch(/sheet-foot"><button class="btn btn-primary[^"]*"[^>]*>Save/);
  });

  it('the Premium page pins its buttons', () => {
    setPremiumOpen(false);
    expect(html(<Paywall reason="predictor" />)).toMatch(/class="sticky-cta"><button class="btn btn-primary[^"]*">.*Start Premium/);
  });
});

describe('counsellor replies are typed out', () => {
  it('splits a reply into words without losing any spaces or line breaks', () => {
    const text = '  IIT Delhi is a reach.\n\nTry  DTU, NSUT and IIIT Delhi.';
    const pieces = typingPieces(text);
    expect(pieces.join('')).toBe(text);
    expect(pieces.length).toBeGreaterThan(8);
  });
  it('long answers type faster, so they finish in a few seconds', () => {
    expect(typingStep(40)).toBe(1);
    expect(typingStep(600)).toBe(6);
  });
});
