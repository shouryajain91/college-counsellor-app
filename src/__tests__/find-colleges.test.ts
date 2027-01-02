// Searching by the name students use, and with a small spelling slip (Shourya, 2 Jan 2027: "why are colleges like LNIIT japiur not showing").
import { describe, expect, it } from 'vitest';
import { findColleges, matchesCollege, shortName } from '../lib/names';
import type { College } from '../lib/types';

const c = (id: number, name: string, city: string, state = ''): College => ({ id, name, city, state, tier: '', nirf: null, nirfBand: null, salaryLpa: null, placementPct: null, fee4yLakh: null, ownership: null, kind: 'Other' } as College);
const lnm = c(2278, 'The LNM Institute of Information Technology, Jaipur', 'Jaipur', 'Rajasthan'), pes = c(905, 'PES University', 'Bengaluru', 'Karnataka'), rv = c(901, 'R.V. College of Engineering', 'Bengaluru', 'Karnataka');
const list = [lnm, pes, rv, c(2274, 'Dhirubhai Ambani Institute of Information and Communication Technology', 'Gandhinagar', 'Gujarat'), c(801, "SCTR's Pune Institute of Computer Technology", 'Pune', 'Maharashtra'), c(990001, 'Malaviya National Institute of Technology, Jaipur', 'Jaipur', 'Rajasthan')];
const ids = (q: string) => findColleges(list, q).found.map((x) => x.id);

describe('finding a college', () => {
  it('goes by the name students use', () => {
    expect(shortName(lnm)).toBe('LNMIIT Jaipur');
    for (const [q, id] of [['LNMIIT', 2278], ['lnmiit jaipur', 2278], ['LNM', 2278], ['PESU', 905], ['RVCE', 901], ['DAIICT', 2274], ['DA-IICT', 2274], ['PICT', 801]] as const) expect(ids(q), q).toEqual([id]);
  });
  it('forgives one slip in a word, only when nothing is spelled as typed', () => {
    expect(findColleges(list, 'LNIIT japiur')).toEqual({ found: [lnm], near: true });
    expect(ids('lnmit')).toEqual([2278]); expect(ids('malviya jaipur')).toEqual([990001]);
    expect(findColleges(list, 'jaipur')).toMatchObject({ near: false }); expect(ids('jaipur')).toHaveLength(2);
    expect(matchesCollege(lnm, 'LNIIT')).toBe(false);
  });
  it('does not guess at something else', () => { for (const q of ['oxford', 'abc', 'zzzzz', 'delhi']) expect(ids(q), q).toEqual([]); });
});
