// What a counsellor can still say when there is no score, or the college publishes no cutoff (Shourya, 30 Dec 2026: "we need
// to be smart in the recommendation piece.. if nothing then atleast push for preferences"). Everything else known about the
// college is set beside what the student told us: fees, place, who runs it, pay, further study. With nothing told yet, the
// college's own strongest point, and a question.
import { ABROAD_GOALS, abroadRoute } from './abroad';
import { affinityTraits, kindName, overBy, streamMarks, tooDear, tooFar } from './affinity';
import { placementsMatter } from './clusters';
import { collegeVersus, placesOf } from './collegeVersus';
import { andList, bandOf } from './difficulty';
import { feeWords, isEstimate } from './fees';
import { fmtNum } from './format';
import type { Understanding } from './know';
import { shortName } from './names';
import { nearbyStates } from './nearby';
import { nirfOf, nirfSortKey } from './nirf';
import { examsForCollege } from './notify';
import { runByGovt, runPrivately } from './owner';
import { streamPool } from './pool';
import { homeStates } from './predict';
import { streamOf } from './streams';
import type { Trust } from './trust';
import type { College, Profile } from './types';
import { formOpen, stateOfExam } from './worth';

/** How many of the things that shape a list they have told us, or shown clearly enough. */
export const toldCount = (u: Understanding) => (['budget', 'place', 'goal', 'kind'] as const).filter((t) => u[t].conf >= 0.4).length;
const STUDY = ['mba', 'ms', 'research', 'llm', 'pg'];
/** What the student said still worries them at a college (lib/worry): it counts as something they want. */
const still = (p: Profile, k: string) => !!p.heard?.some((h) => h.t === 'worry' && h.s === k && h.a === 'still');
export const wants = (p: Profile, u: Understanding) => ({
  cheap: still(p, 'fees') || !!p.likes?.includes('fee:low') || (!!u.fees.cap && (u.fees.ok ?? 99) < 60),
  jobs: still(p, 'jobs') || !!p.likes?.includes('jobs:high') || !!p.goals?.some((g) => g === 'placements' || g === 'corporate'),
  study: !!p.goals?.some((g) => STUDY.includes(g)),
  home: still(p, 'far') || u.scope === 'home' || homeStates(p).some((s) => p.likes?.includes(`state:${s}`)),
  govt: !!p.likes?.includes('run:govt'),
});
const firmFee = (c: College) => (c.fee4yLakh != null && !isEstimate(c) ? c.fee4yLakh : null);

export interface Read { /** What suits them, from what they told us, as "the fees are inside your range". */ good: string[]; /** What doesn't. */ off: { word: string; say: string }[]; /** The college's own strong points, the strongest first. */ facts: { head: string; say: string }[] }
export function readFit(p: Profile, c: College, u: Understanding, trust?: Trust): Read {
  const t = affinityTraits(c, p), w = wants(p, u), m = streamMarks(streamOf(p)), homes = homeStates(p), fee = firmFee(c), over = overBy(c, p), good: string[] = [], off: Read['off'] = [], facts: Read['facts'] = [], jobs = placementsMatter(streamOf(p));
  const govt = runByGovt(c) || t.run === 'run:govt', name = shortName(c), away = p.goals?.some((g) => ABROAD_GOALS.includes(g)) ? abroadRoute(c.id) : null;
  if (over && tooDear(c, p)) off.push({ word: 'fees', say: `it costs about ₹${fmtNum(over)} lakh more than what suits you` });
  else if (!over && u.fees.cap && u.fees.ok && u.fees.ok < 60 && fee != null) good.push('the fees are inside your range');
  else if (p.likes?.includes('fee:low') && t.fee === 'fee:low') good.push('the fees are on the lower side');
  else if (w.cheap && fee != null && m.fee && fee > 1.6 * m.fee) off.push({ word: 'fees', say: `it costs about ${feeWords(Math.round(fee * 10) / 10)}, and you want lower fees` });
  if (tooFar(c, p)) off.push({ word: 'place', say: `it is in ${c.state}, further than you want to go` });
  else if (p.likes?.includes(`state:${c.state}`) || (w.home && homes.includes(c.state))) good.push(homes.includes(c.state) ? `you would stay in ${c.state}` : `it is in ${c.state} as you wanted`);
  else if (u.scope === 'near' && nearbyStates(homes).includes(c.state)) good.push(`${c.state} is close to home`);
  if (w.govt) { if (govt) good.push('it is a government college'); else if (runPrivately(c)) off.push({ word: 'type', say: 'it is private, and you prefer government colleges' }); }
  if (c.kind && p.likes?.includes(`kind:${c.kind}`)) good.push(`it is one of the ${kindName(c.kind) ?? c.kind}`);
  if (w.jobs && c.salaryLpa != null) { if (t.jobs === 'jobs:high') good.push('its placements are strong'); else if (m.pay && c.salaryLpa < 0.55 * m.pay) off.push({ word: 'placements', say: `its graduates earn about ${feeWords(c.salaryLpa)} a year, which is not high` }); }
  if (away) good.push(away.k === 'degree' ? 'it has a route to a degree abroad' : 'it offers a term abroad');
  if (w.study && t.study) good.push('it is strong for further study');

  const badge = nirfOf(c.id, streamOf(p))?.badge, rank = nirfSortKey(c.id, streamOf(p));
  if (rank <= 100 && badge) facts.push({ head: `${name} is among the well ranked ones`, say: `it is ${badge}` });
  if (jobs && t.jobs === 'jobs:high') facts.push({ head: `${name} is strong on placements`, say: `the middle graduate earns about ${feeWords(c.salaryLpa!)} a year` });
  if (t.fee === 'fee:low') facts.push({ head: `${name} is light on fees`, say: c.fee4yLakh! < 0.1 ? 'there is almost no course fee' : `the whole course costs about ${feeWords(Math.round(c.fee4yLakh! * 10) / 10)}` });
  if (trust?.naac && /^A\+/.test(trust.naac.grade)) facts.push({ head: `${name} has one of the best government grades`, say: `NAAC gave it ${trust.naac.grade}` });
  if (homes.includes(c.state) && !w.home) facts.push({ head: `${name} is close to home`, say: `it is in ${c.state}, your own state` });
  if (govt) facts.push({ head: `${name} is a government college`, say: 'it is run by the government, so the degree is widely known' });
  return { good, off, facts };
}

export interface Near { c: College; why: string }
/** Colleges to look at beside this one with no score to go by: each is better in something, first of all in what they care about. */
export function nearFits(p: Profile, c: College, u: Understanding | null, max = 3, cheaper = false): Near[] {
  const stream = streamOf(p), w = u ? wants(p, u) : { cheap: false, jobs: false, study: false, home: false, govt: false }, homes = homeStates(p), rank = (x: College) => nirfSortKey(x.id, stream), fee = firmFee(c) ?? c.fee4yLakh, r0 = rank(c), no = new Set(p.notTaking ?? []);
  const opens = (x: College) => { const ex = examsForCollege(x.id); return !ex.length || ex.some((e) => !no.has(e) && (e in p.scores || (formOpen(e, p) && (!stateOfExam(e) || homes.includes(stateOfExam(e)!))))); };
  const list = streamPool(stream).filter((x) => x.id !== c.id && !tooFar(x, p) && !tooDear(x, p) && (rank(x) < 300 || x.salaryLpa != null)).map((x) => {
    const f = firmFee(x), say: { t: string; v: number }[] = [];
    let v = x.state === c.state ? 1 : 0;
    if (f != null && fee != null && f <= fee * 0.8 && fee - f >= 1) say.push({ t: `costs about ₹${fmtNum(Math.round(fee - f))} lakh less`, v: w.cheap ? 4 : 2 }); else if (f != null && fee != null && f > fee * 1.25) v -= w.cheap ? 4 : 2;
    if (placementsMatter(stream) && x.salaryLpa != null && c.salaryLpa != null) { if (x.salaryLpa >= c.salaryLpa * 1.15) say.push({ t: `pays graduates more (about ${feeWords(x.salaryLpa)} a year)`, v: w.jobs ? 4 : 2 }); else if (x.salaryLpa < c.salaryLpa * 0.75) v -= w.jobs ? 4 : 2; }
    if (rank(x) < 200 && rank(x) < r0 - 10) say.push({ t: 'is ranked higher', v: w.study ? 4 : 2 }); else if (rank(x) > r0 + 60) v -= 3;
    if (homes.includes(x.state) && !homes.includes(c.state)) say.push({ t: 'is in your own state', v: w.home ? 4 : 1 });
    if (w.govt && runByGovt(x) && !runByGovt(c)) say.push({ t: 'is a government college', v: 4 });
    return { x, say, hard: false, v: v + say.reduce((n, s) => n + s.v, 0) };
  }).filter((x) => x.say.length && x.v >= 2 && (!cheaper || x.say.some((s) => /less$/.test(s.t))) && opens(x.x)).sort((a, b) => b.v - a.v || rank(a.x) - rank(b.x)).slice(0, 20);
  // Being easier to get into counts too. It takes longer to work out, so only for the best of them.
  // One of the very hardest is no help beside a college that isn't, so it goes down the list, and says so if it stays.
  const top = (id: number) => { const s = placesOf(p, id).map((x) => x.score); return !!s.length && bandOf(Math.min(...s)) === 'Extreme'; }, topHere = top(c.id);
  const out = list.map((x) => { const d = collegeVersus(p, x.x.id, c.id); if (d && !d.examOnly && d.dir < 0) { x.say.push({ t: 'is easier to get into', v: 3 }); x.v += 3; } else if (d && !d.examOnly && d.dir > 0) { x.v -= 2; x.hard = true; } else if (!topHere && top(x.x.id)) { x.v -= 3; x.hard = true; } return x; });
  return out.sort((a, b) => b.v - a.v || rank(a.x) - rank(b.x)).slice(0, max).map(({ x, say, hard }) => ({ c: x, why: `It ${andList(say.sort((a, b) => b.v - a.v).slice(0, 2).map((s) => s.t))}${hard ? ', but is harder to get into' : ''}.` }));
}
