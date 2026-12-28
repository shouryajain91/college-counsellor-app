// Which colleges a scheme works at, for one student (Shourya, 28 Dec 2026: "includes list of colleges or atleast examples or
// atleast count of colleges in students state x stream"). Counted from the app's own college list by the scheme's official
// rules (coverageAt). Where the rules name a kind of college and we can't tell, it says "up to" and which to ask.
import { collegeById, stateName } from './data';
import { nirfSortKey } from './nirf';
import { NOUN, streamPool } from './pool';
import { coverageAt, type CoverFit } from './scholarships';
import { streamOf, type Stream } from './streams';
import type { College, Coverage, Profile, Scholarship } from './types';

export interface CoveredCollege { c: College; fit: CoverFit; tag?: 'list' | 'reach' }
export interface CoverSummary {
  /** "Works at all 356 engineering colleges in Maharashtra". */
  head: string;
  /** What to do about it, and where else it works. */
  more: string[];
  /** Every college it may cover in the student's stream, the home state's first, then by NIRF rank. */
  all: CoveredCollege[]; /** How many of them are in the state the count is for. */ here: number;
  examples: CoveredCollege[];
}

/** Rules for government colleges alone, with no word of aided or private ones that count too. */
const governmentOnly = (v: Coverage) => /\bgovernment (engineering |medical |general degree )?(colleges?|institutions?)|^government\b/i.test(v.who) && !/aided|private|self-financ|recognised|affiliated|national|IIT|NIRF|NAAC|society/i.test(v.who);
const STREAM_WORDS: Record<Stream, RegExp> = {
  Engineering: /engineering|b\.?\s?tech|technical|professional (course|degree|program)|\bSTEM\b|technology/i, Medical: /medic|mbbs|\bbds\b|professional (course|degree|program)/i, Design: /design|professional (course|degree|program)/i,
  Law: /\blaw\b|professional (course|degree|program)/i, Sciences: /scien|\bb\.?sc\b|general degree|\bSTEM\b|three-year/i, Commerce: /commerce|\bb\.?com\b|\bbba\b|management|business|general degree|three-year/i,
};
/** The scheme pays only for some courses, and the student's may not be one: the count is then only an upper limit. */
function courseDoubt(v: Coverage, stream: Stream): boolean {
  const said = `${v.who} ${v.study ?? ''}`;
  if (/\b(other|professional|general) (degree )?courses?|courses? (outside|not on|other than)|other degree|other undergraduate|general degrees/i.test(v.notWho ?? '')) return true;
  return Object.values(STREAM_WORDS).some((re) => re.test(said)) && !STREAM_WORDS[stream].test(said);
}
const n = (x: number) => x.toLocaleString('en-IN');

export function coverSummary(s: Scholarship, p: Profile, own: College[] = [], reach: number[] = [], pool: College[] = streamPool(streamOf(p))): CoverSummary | null {
  const v = s.cover;
  if (!v || s.level === 'college' || v.scope === 'closed') return null;
  const stream = streamOf(p), noun = NOUN[stream] ?? '';
  const place = stateName((s.level === 'state' ? s.state : p.homeState) ?? '');
  const govOnly = v.scope === 'kind' && governmentOnly(v);
  const fits: CoveredCollege[] = [];
  for (const c of pool) {
    const fit = coverageAt(s, c);
    if (fit !== 'yes' && !(fit === 'ask' && !(govOnly && c.ownership === 'Private'))) continue;
    fits.push({ c, fit });
  }
  // Among colleges to ask, one known to be the government's comes before one whose owner we don't know.
  const sure = (x: CoveredCollege) => (x.fit === 'yes' ? 0 : x.c.ownership === 'Public/Government' ? 1 : 2);
  const rank = new Map(fits.map((x) => [x.c.id, nirfSortKey(x.c.id, stream)]));
  const inPlace = (c: College) => !!place && stateName(c.state) === place;
  const all = fits.sort((a, b) => Number(inPlace(b.c)) - Number(inPlace(a.c)) || sure(a) - sure(b) || rank.get(a.c.id)! - rank.get(b.c.id)!);
  const here = all.filter((x) => inPlace(x.c)), yes = here.filter((x) => x.fit === 'yes').length, ask = here.length - yes;
  const there = pool.filter(inPlace).length, away = all.length - here.length;
  const doubt = courseDoubt(v, stream);
  const word = (k: number) => `${noun ? `${noun} ` : ''}college${k === 1 ? '' : 's'}`;
  const more: string[] = [];
  let head: string;
  const everywhere = v.scope === 'any' && (s.level === 'central' || v.outside);
  if (!here.length) {
    if (!all.length) return { head: noun ? `No ${noun} college in the app is on its list` : 'No college in the app is on its list', more, all, here: 0, examples: [] };
    const sureAll = all.filter((x) => x.fit === 'yes').length;
    head = `${sureAll === all.length && !doubt ? 'Works at' : 'Up to'} ${n(all.length)} ${word(all.length)} across India`;
    if (place) more.push(`None of them is in ${place}.`);
  } else {
    const what = `${n(here.length)} ${word(here.length)} in ${place}`;
    head = doubt || !yes ? `Up to ${what}`
      : ask ? `Works at ${n(yes)} ${word(yes)} in ${place}, and maybe ${n(ask)} more`
        : yes === there && yes > 1 ? `Works at all ${what}` : `Works at ${what}`;
    if (everywhere) more.push(s.level === 'central' ? 'It works in every other state too.' : `It pays for colleges outside ${place} too.`);
    else if (away) more.push(`It ${all.every((x) => x.fit === 'yes') && !doubt ? 'also covers' : 'may also cover'} ${n(away)} ${word(away)} in other states.`);
  }
  if (doubt) more.push('It pays only for the courses it names, so check yours in the lines below.');
  else if (all.some((x) => x.fit === 'ask')) more.push('The rules go by the kind of college, so ask the college whether it takes part before you count on it.');

  const tagged = new Map<number, CoveredCollege>();
  const put = (x: CoveredCollege) => { if (tagged.size < 6 && !tagged.has(x.c.id)) tagged.set(x.c.id, x); };
  for (const c of own.slice(0, 4)) { const fit = coverageAt(s, c); if (fit) put({ c, fit, tag: 'list' }); }
  const byId = new Map(all.map((x) => [x.c.id, x]));
  const near = reach.map((id) => byId.get(id)).filter((x): x is CoveredCollege => !!x);
  for (const x of [...near.filter((y) => y.fit === 'yes'), ...near.filter((y) => y.fit !== 'yes')].slice(0, 3)) put({ ...x, tag: 'reach' });
  all.forEach(put);
  return { head, more, all, here: here.length, examples: [...tagged.values()] };
}
/** The college(s) a college's own scholarship is given at. */
export const givenAt = (s: Scholarship): College[] => (s.level === 'college' ? (s.college_ids ?? []).map((id) => collegeById.get(id)).filter((c): c is College => !!c) : []);
