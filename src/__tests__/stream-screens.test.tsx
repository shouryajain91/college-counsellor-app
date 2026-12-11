import { describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { Colleges } from '../screens/Colleges';
import { Home } from '../screens/Home';
import { setState } from '../lib/store';
import { emptyProfile } from '../screens/questions';
import { STREAMS, withStream } from '../lib/streams';

const cards = (html: string) => (html.match(/row-card/g) ?? []).length;

describe('every stream shows its colleges before a score is added', () => {
  for (const s of STREAMS) {
    test(s.id, () => {
      // A ₹10 lakh budget that no design college fits must not empty the list.
      const p = withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi', budgetLakh: 10 }, s.id);
      setState((x) => ({ ...x, profile: p }));
      expect(cards(renderToString(createElement(Colleges, { mode: 'explore' })))).toBeGreaterThan(0);
      expect(cards(renderToString(createElement(Colleges, { mode: 'foryou' })))).toBeGreaterThan(0);
      expect(cards(renderToString(createElement(Home)))).toBeGreaterThan(0);
    });
  }
});

describe('a score with no matches', () => {
  test('a UCEED rank of 10,000 still shows design colleges and says why', () => {
    const p = withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' }, 'Design');
    p.scores = { ...p.scores, UCEED: { rank: 10000, status: 'expected' } as never };
    setState((x) => ({ ...x, profile: p }));
    const fy = renderToString(createElement(Colleges, { mode: 'foryou' })).replace(/<!-- -->/g, '');
    expect(cards(fy)).toBeGreaterThan(0);
    expect(fy).toContain('UCEED seats closed by rank');
    expect(fy).toContain('NID DAT or NIFT');
    const ex = renderToString(createElement(Colleges, { mode: 'explore' })).replace(/<!-- -->/g, '');
    // NID and NIFT get their own chips and come before IITs the student is unlikely to get.
    expect(ex).toContain('>NID<');
    expect(ex.indexOf('National Institute of')).toBeLessThan(ex.indexOf('Indian Institute of Technology'));
    expect(cards(renderToString(createElement(Home)))).toBeGreaterThan(0);
  });
});
