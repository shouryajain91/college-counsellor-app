// Women-only colleges: marked with the sign, and left out for a student who said boy (Shourya, 2 Jan 2027).
import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { WomenSign } from '../components/WomenSign';
import { data } from '../lib/data';
import { exampleColleges } from '../lib/examInfo';
import { shortName } from '../lib/names';
import { streamPool } from '../lib/pool';
import { predictAll, predictCollege } from '../lib/predict';
import { freshState, setState } from '../lib/store';
import type { Gender, Profile } from '../lib/types';
import { notForThem, womenOnly } from '../lib/women';

const STREAMS = ['Engineering', 'Medical', 'Law', 'Design', 'Sciences', 'Commerce'] as const;
const P: Profile = { name: 'T', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { rank: 60000 } }, branches: [] };
const as = (gender: Gender, x: Partial<Profile> = {}) => { const p = { ...P, gender, ...x }; setState(() => ({ ...freshState(), profile: p })); return p; };
const c = (name: string, id = 999999) => ({ id, name });
beforeEach(() => { setState(() => freshState()); });

describe('women-only colleges', () => {
  it('are told by their name, or by the checked list', () => {
    for (const n of ["St Mira's College for Girls", 'Indira Gandhi Delhi Technical University for Women', "Women's Christian College", 'Magadh Mahila College', 'Churu Balika Mahavidyalaya', "Maharshi Karve Stree Shikshan Samstha's Cummins College of Engineering for Women"]) expect(womenOnly(c(n)), n).toBe(true);
    expect(womenOnly(c('Stella Maris College, Chennai', 5061))).toBe(true); expect(womenOnly(c('Daulat Ram College, Delhi', 5002))).toBe(true);
    for (const n of ['Mount Carmel College, Bangalore', 'Kanyakumari Government Medical College', "Stree Shikshan Sanstha's Law College", 'The Quaide Milleth College for Men, Chennai', 'Hindu College, Delhi']) expect(womenOnly(c(n)), n).toBe(false);
  });
  it('carry the sign, and no other college does', () => {
    expect(renderToString(<WomenSign c={c('Stella Maris College', 5061)} />)).toContain('aria-label="Only for women"');
    expect(renderToString(<WomenSign c={c('Stella Maris College', 5061)} words />)).toContain('Only for women</span>');
    expect(renderToString(<WomenSign c={c('Hindu College')} />)).toBe('');
  });
  it('are in no list, count, chance or example for a boy, and stay for everyone else', () => {
    let some = 0;
    for (const stream of STREAMS) {
      as('other', { stream }); const all = streamPool(stream), only = all.filter(womenOnly); some += only.length;
      as('female', { stream }); expect(streamPool(stream).length).toBe(all.length);
      const boy = as('male', { stream }); expect(streamPool(stream).length).toBe(all.length - only.length); expect(streamPool(stream).some(womenOnly)).toBe(false);
      expect(predictAll(boy).some((x) => womenOnly(x.college))).toBe(false);
      for (const x of only.slice(0, 5)) expect(predictCollege(boy, x.id), shortName(x)).toBeNull();
    }
    expect(some).toBeGreaterThan(0);
    as('male'); for (const e of ['JEE Main', 'CUET UG', 'NEET UG', 'CLAT']) for (const s of STREAMS) expect(exampleColleges(e, s, 20).some(womenOnly), e).toBe(false);
  });
  it('change with the answer, both ways', () => {
    const w = data.colleges.find(womenOnly)!; as('male'); expect(notForThem(w, { gender: 'male' })).toBe(true);
    as('female'); const n = STREAMS.reduce((k, s) => k + streamPool(s).filter(womenOnly).length, 0); expect(n).toBeGreaterThan(0);
  });
});
