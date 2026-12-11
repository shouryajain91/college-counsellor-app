import { describe, expect, test } from 'vitest';
import { reply } from '../lib/chat';
import { STREAMS, withStream } from '../lib/streams';
import { emptyProfile } from '../screens/questions';

const base = () => ({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' });

describe('the chat on the phone always shows colleges', () => {
  for (const s of STREAMS) {
    test(`${s.id}: "Suggest colleges for me" with no score yet`, () => {
      const r = reply('Suggest colleges for me', withStream(base(), s.id));
      expect(r.colleges?.length).toBeGreaterThan(0);
      expect(r.text).not.toMatch(/could not find/);
    });
  }
  test('a score with no matches says why and still lists colleges', () => {
    const p = withStream(base(), 'Design');
    p.scores = { ...p.scores, UCEED: { rank: 10000, status: 'upcoming' } };
    const r = reply('Suggest colleges for me', p);
    expect(r.text).toContain('UCEED seats closed by rank');
    expect(r.colleges?.length).toBeGreaterThan(0);
  });
});
