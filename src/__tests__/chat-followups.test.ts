import { describe, expect, test } from 'vitest';
import { inGroup, parse, reply } from '../lib/chat';
import { data } from '../lib/data';
import { withStream } from '../lib/streams';
import { emptyProfile } from '../screens/questions';
import type { Profile } from '../lib/types';

const law = (): Profile => withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Bihar' }, 'Law');
const name = (id: number) => data.colleges.find((c) => c.id === id)!.name;

describe('chat follow-ups before a rank', () => {
  test('"next best" and "apart from top ones" move past colleges already shown', () => {
    const first = reply('Suggest colleges for me', law());
    expect(first.colleges!.length).toBeGreaterThan(3);
    const next = reply('Apart from Top ones', law(), { shown: first.colleges });
    expect(next.colleges!.length).toBeGreaterThan(0);
    expect(next.colleges!.some((id) => first.colleges!.includes(id))).toBe(false);
    expect(next.text).not.toBe(first.text);
  });

  test('"I may not get NLU" leaves out the NLUs', () => {
    expect(parse('I may not get NLU whats the next best optiom')).toMatchObject({ more: true, exclude: 'NLU' });
    const r = reply('I may not get NLU whats the next best optiom', law());
    expect(r.text).toMatch(/leaving out the NLUs/);
    expect(r.colleges!.length).toBeGreaterThan(0);
    expect(r.colleges!.some((id) => inGroup(name(id), 'NLU'))).toBe(false);
  });

  test('a plain question still gets the top colleges', () => {
    expect(parse('Suggest colleges for me').more).toBeUndefined();
    expect(reply('Suggest colleges for me', law()).text).toMatch(/top law colleges/);
  });

  test('with a rank, "more" skips the options already shown', () => {
    const p = withStream({ ...emptyProfile(), name: 'Ravi', homeState: 'Delhi' }, 'Engineering');
    const first = reply('JEE Main rank 40000', p);
    const more = reply('show me other options', { ...p, scores: { 'JEE Main': { rank: 40000 } } }, { shown: first.colleges });
    expect(more.colleges!.some((id) => first.colleges!.includes(id))).toBe(false);
  });
});
