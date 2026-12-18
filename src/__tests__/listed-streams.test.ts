import { afterEach, describe, expect, it } from 'vitest';
import { examStreams, otherField, setListedStreams } from '../lib/streams';
import { toExam } from '../lib/live';

describe('exam streams from the exam list', () => {
  afterEach(() => setListedStreams([]));
  it('defaults an exam with no listed stream to Engineering', () => {
    expect(examStreams('Some University Design Test')).toEqual(['Engineering']);
  });
  it('keeps the built-in groups first and treats other words as an Other field', () => {
    setListedStreams([
      { name: 'Some University Design Test', streams: ['Design'] },
      { name: 'Some University Test', streams: ['Law', 'Commerce', 'Law'] },
      { name: 'Some Hotel Test', streams: ['Hotel management'] },
      { name: 'NEET UG', streams: ['Engineering'] },
      { name: 'No Stream Test' },
    ]);
    expect(examStreams('Some University Design Test')).toEqual(['Design']);
    expect(examStreams('Some University Test')).toEqual(['Law', 'Commerce']);
    expect(otherField('Some Hotel Test')).toBe('Hotel management');
    expect(otherField('Some University Test')).toBeNull();
    expect(examStreams('NEET UG')).toEqual(['Medical']);
    expect(examStreams('No Stream Test')).toEqual(['Engineering']);
  });
  it('reads streams from an exam row', () => {
    const e = toExam({ name: 'X', apply: [], exam_date: null, result_date: null, conf: null, note: null, pool: null, streams: ['Law', ' ', 3] } as never);
    expect(e.streams).toEqual(['Law']);
    expect(toExam({ name: 'Y', apply: [], exam_date: null, result_date: null, conf: null, note: null, pool: null } as never).streams).toBeUndefined();
  });
});
