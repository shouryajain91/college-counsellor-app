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
