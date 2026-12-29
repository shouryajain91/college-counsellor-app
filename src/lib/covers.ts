// Which colleges a scheme works at, for one student (Shourya, 28 Dec 2026: "includes list of colleges or atleast examples or
// atleast count of colleges in students state x stream"). Counted from the app's own college list by the scheme's official
// rules (coverageAt). Where the rules name a kind of college and we can't tell, it says "up to".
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
  /** The same in a few words, for a tile: "42 colleges in Tamil Nadu". */
  short: string;
  /** How many in all, in every state: "Total we list: 450 engineering colleges across India. 2,288 more not confirmed". Empty when there is none. */
  total: string;
  /** What to do about it, and where else it works. */
  more: string[];
  /** Every college it may cover in the student's stream, the home state's first, then by NIRF rank. */
  all: CoveredCollege[]; /** How many of them are in the state the count is for. */ here: number;
  examples: CoveredCollege[];
}

/** Rules that take in government (and perhaps aided) colleges only. For those without kind rules, which college is one isn't known, so no count is given. */
const governmentOnly = (v: Coverage) => v.scope === 'kind' && !v.yes.length && !v.kinds && /\bgovernment\b/i.test(v.who) && !/private|self-financ|unaided|any college|affiliated institutions|NIRF|accredited/i.test(v.who);
const isGovernment = (c: College) => (c.own ? 'CGS'.includes(c.own) : c.ownership === 'Public/Government' || /\b(government|govt)\b|\b(indian|national) institute of technology\b/i.test(c.name));
const STREAM_WORDS: Record<Stream, RegExp> = {
  Engineering: /engineering|b\.?\s?tech|technical|professional (course|degree|program)|\bSTEM\b|technology/i, Medical: /medic|mbbs|\bbds\b|professional (course|degree|program)/i, Design: /design|professional (course|degree|program)/i,
  Law: /\blaw\b|professional (course|degree|program)/i, Sciences: /scien|\bb\.?sc\b|general degree|\bSTEM\b|three-year/i, Commerce: /commerce|\bb\.?com\b|\bbba\b|management|business|general degree|three-year/i,
};
/** The scheme pays only for some courses, and the student's may not be one: the count is then only an upper limit. */
function courseDoubt(v: Coverage, stream: Stream): boolean {
  // "National Law Universities" and "government medical colleges" name places, not the courses it pays for.
  const said = `${v.who} ${v.study ?? ''}`.replace(/national law universit\w+|\b(medical|law|engineering) (and \w+ )?(colleges?|instit\w+)/gi, '');
  if (/\b(other|professional|general) (degree )?courses?|courses? (outside|not on|other than)|other degree|other undergraduate|general degrees/i.test(v.notWho ?? '')) return true;
  return Object.values(STREAM_WORDS).some((re) => re.test(said)) && !STREAM_WORDS[stream].test(said);
}
const n = (x: number) => x.toLocaleString('en-IN');

export function coverSummary(s: Scholarship, p: Profile, own: College[] = [], reach: number[] = [], pool: College[] = streamPool(streamOf(p))): CoverSummary | null {
  const v = s.cover;
  if (!v || s.level === 'college' || v.scope === 'closed') return null;
  const stream = streamOf(p), noun = NOUN[stream] ?? '';
  const place = stateName((s.level === 'state' ? s.state : p.homeState) ?? '');
  const govOnly = governmentOnly(v);
  const fits: CoveredCollege[] = [];
  for (const c of pool) {
    const fit = coverageAt(s, c);
    if (fit !== 'yes' && !(fit === 'ask' && !(govOnly && c.ownership === 'Private'))) continue;
    fits.push({ c, fit });
  }
  // Among colleges to ask, one known to be the government's comes before one whose owner we don't know.
  const sure = (x: CoveredCollege) => (x.fit === 'yes' ? 0 : isGovernment(x.c) ? 1 : 2);
  const rank = new Map(fits.map((x) => [x.c.id, nirfSortKey(x.c.id, stream)]));
  const inPlace = (c: College) => !!place && stateName(c.state) === place;
  const all = fits.sort((a, b) => Number(inPlace(b.c)) - Number(inPlace(a.c)) || sure(a) - sure(b) || rank.get(a.c.id)! - rank.get(b.c.id)!);
  const here = all.filter((x) => inPlace(x.c)), yes = here.filter((x) => x.fit === 'yes').length, ask = here.length - yes;
  const there = pool.filter(inPlace).length, away = all.length - here.length;
  const doubt = courseDoubt(v, stream);
  const word = (k: number) => `${noun ? `${noun} ` : ''}college${k === 1 ? '' : 's'}`;
  const more: string[] = [];
  let head: string;
  // The whole count, the ones not confirmed said apart (Shourya, 29 Dec: "total number of colleges the scholarship is applicable for").
  const sureAll = all.filter((x) => x.fit === 'yes').length, unsure = all.length - sureAll;
  const total = !all.length ? '' : `Total we list: ${doubt || !sureAll ? `${all.length > 1 ? 'up to ' : 'maybe '}${n(all.length)}` : n(sureAll)}${place && !away ? '' : ` ${word(doubt || !sureAll ? all.length : sureAll)} across India`}${place && !away ? `, all in ${place}` : ''}${unsure && sureAll && !doubt ? `. ${n(unsure)} more not confirmed` : ''}`;
  const everywhere = v.scope === 'any' && (s.level === 'central' || v.outside);
  if (!here.length) {
    if (!all.length) return { head: noun ? `No ${noun} college in the app is on its list` : 'No college in the app is on its list', short: 'None that we list', total, more, all, here: 0, examples: [] };
    head = `${sureAll === all.length && !doubt ? 'Works at' : all.length > 1 ? 'Up to' : 'Maybe'} ${n(all.length)} ${word(all.length)} across India`;
    if (place) more.push(`None of them is in ${place}.`);
  } else {
    const what = `${n(here.length)} ${word(here.length)} in ${place}`;
    head = govOnly ? `Government ${/aided/i.test(v.who) ? 'and aided ' : ''}${word(2)} in ${place}`
      : doubt || !yes ? `${here.length > 1 ? 'Up to' : 'Maybe'} ${what}`
      : ask ? `Works at ${n(yes)} ${word(yes)} in ${place}, and maybe ${n(ask)} more`
        : yes === there && yes > 1 ? `Works at all ${n(yes)} ${word(yes)} we list in ${place}` : `Works at ${what}`;
    if (govOnly) { more.push(`We list ${n(there)} ${word(there)} in ${place}, and not all of them are run by the government.`); if (s.level === 'central' || v.outside) more.push('Those in other states count too.'); }
    else if (everywhere) more.push(s.level === 'central' ? 'It works in every other state too.' : `It pays for colleges outside ${place} too.`);
    else if (away) more.push(`It ${all.every((x) => x.fit === 'yes') && !doubt ? 'also covers' : 'may also cover'} ${n(away)} ${word(away)} in other states.`);
  }
  if (doubt) more.push('It pays only for the courses it names, so check that yours is one.');

  const tagged = new Map<number, CoveredCollege>();
  const put = (x: CoveredCollege) => { if (tagged.size < 6 && !tagged.has(x.c.id)) tagged.set(x.c.id, x); };
  for (const c of own.slice(0, 4)) { const fit = coverageAt(s, c); if (fit) put({ c, fit, tag: 'list' }); }
  const byId = new Map(all.map((x) => [x.c.id, x]));
  // By name, only those that may be one: for a government-only scheme, the ones known to be the government's.
  const named = (x: CoveredCollege) => !govOnly || isGovernment(x.c);
  const near = reach.map((id) => byId.get(id)).filter((x): x is CoveredCollege => !!x && named(x));
  const first = (x: CoveredCollege) => (inPlace(x.c) ? 0 : 2) + (x.fit === 'yes' ? 0 : 1);
  for (const x of near.map((y, k) => ({ y, k })).sort((a, b) => first(a.y) - first(b.y) || a.k - b.k).slice(0, 3)) put({ ...x.y, tag: 'reach' });
  all.filter(named).forEach(put);
  const shown = here.length ? here : all, sureShown = shown.filter((x) => x.fit === 'yes').length, k = doubt || !sureShown ? shown.length : sureShown;
  const short = `${doubt || !sureShown ? (k > 1 ? 'Up to ' : 'Maybe ') : here.length && sureShown === there && there > 1 ? 'All ' : ''}${n(k)} ${here.length ? '' : `${noun} `}college${k === 1 ? '' : 's'} ${here.length ? `in ${place}` : 'across India'}`.replace(/  +/g, ' ');
  return { head, short, total, more, all, here: here.length, examples: [...tagged.values()] };
}
/** The college(s) a college's own scholarship is given at. */
export const givenAt = (s: Scholarship): College[] => (s.level === 'college' ? (s.college_ids ?? []).map((id) => collegeById.get(id)).filter((c): c is College => !!c) : []);
