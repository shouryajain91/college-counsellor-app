import { describe, expect, it } from 'vitest';
import { data } from '../lib/data';
import { decodePayload, encodePayload, payloadFor, SHARE_PAGE, shareText } from '../lib/share';
import { getState, setState } from '../lib/store';

describe('share on WhatsApp', () => {
  it('carries a shortlist in the link and reads it back, with ₹ and · intact', () => {
    setState((s) => ({ ...s, profile: { name: 'Asha Verma', phone: '9876543210', stream: 'Law', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['BA LLB'] } }));
    const list = [3021, 3022].map((id) => data.colleges.find((c) => c.id === id)!);
    const x = payloadFor(getState(), { list, exams: ['CLAT'] });
    const back = decodePayload(encodePayload(x));
    expect(back).toEqual(x);
    expect(back.items[0].s).toContain('·');
    const text = shareText(x);
    expect(text).toContain(`${SHARE_PAGE}?d=`);
    // Nothing that identifies the student goes in the link.
    expect(JSON.stringify(back)).not.toMatch(/Asha|9876543210/);
  });
});
