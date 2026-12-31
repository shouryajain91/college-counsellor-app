// "Tell me more": what a student writes about themselves in their own words, only if they want to (Shourya, 31 Dec 2026: "we
// need to allow user to provide more information than what we have asked so far in case user wants to provide it"). The words are
// read here on the phone by plain word matching. Whatever is found is shown to them to tick first, and nothing counts until
// they save. Each thing found has a key, so it can be put in the profile and taken out again when they remove the note.
import { joinWords, shortTitle } from './affinity';
import { collegeById } from './data';
import { typeIncome } from './income';
import { feesSaid, remember } from './know';
import { shortName } from './names';
import { answer } from './private';
import { readMessage } from './said';
import { meAfterAll } from './signals';
import { branchName } from './similar';
import { getState, setState } from './store';
import { goalOptions, streamInfo, streamOf } from './streams';
import type { Note, Profile } from './types';

export const NOTE_MAX = 500;
const KEEP = 20;
/** One thing understood from their words. on: ticked to start with; a guess from what they enjoy waits for their tick. */
export interface Found { k: string; label: string; sub?: string; on: boolean }

// ---- words that need a person, not a college list ----------------------------------------------------------------------

const HURT = /\b(suicid\w*|kill(ing)? my ?self|end(ing)? my life|(want|wanted|wanna|going) (to )?die|wish i (was|were) dead|better off dead|(don'?t|do not) want to (live|be alive)|no (reason|point) (to|in) (live|living)|self[- ]?harm\w*|(hurt|cut)(ting)? my ?self|khud ?kushi|aa?tma ?hatya|marna chaht[aei]|mar ja(na|un|unga|ungi|au|aunga|aungi)|jee?na nah?i|jee?ne ka man nah?i|apni jaan)\b|आत्महत्या|खुदकुशी|मरना चाह|मर जा|जीना नहीं/i;
export const needsCare = (text: string) => HURT.test(text.replace(/’/g, "'"));

/** What should never be kept: long numbers (Aadhaar, card, account, phone), email addresses and passwords. */
export const clean = (text: string) => text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[removed]').replace(/\+?\d(?:[ -]?\d){7,}/g, '[removed]')
  .replace(/\b(password|passcode|otp|pin)\b\s*(is|:|=|-)?\s*\S*\d\S*/gi, '$1 [removed]').replace(/[^\S\n]+/g, ' ').trim().slice(0, NOTE_MAX);

// ---- reading -----------------------------------------------------------------------------------------------------------

const NO = /\b(not|don'?t|dont|do not|no|never|isn'?t|wasn'?t|didn'?t|won'?t|without|nahi|nahin)\b/;
/** A line about someone in the family says what they do, not what the student wants. */
const FAMILY = /\b(father|mother|dad|mom|mum|papa|mummy|parents?|brother|sister|uncle|family)\b[^.?!]*\b(works?|working|job|earns?|is an?|was an?|runs?|has an?|retired|in the|farmers?|drivers?|income)\b/;
const FORCES = /\b(father|mother|dad|mom|papa|mummy|parents?)\b[^.?!]*\b(army|navy|air ?force|armed forces|soldier|defence|bsf|crpf|cisf|itbp|police)\b/;
const WORKER = /\b(father|mother|dad|mom|papa|mummy|parents?)\b[^.?!]*\b(farmers?|farming|labou?rers?|factory worker|drivers?|mechanic|artisan|fisherm[ae]n|sanitation worker|weaver|tailor|kisan)\b/;
/** What an engineering student may enjoy, and the branch it points to. */
const ENJOY: [RegExp, string, string][] = [
  [/\b(coding|programming|apps?|websites?|software|computers?(?! (science|engg|engineering))|games?|gaming)\b/, 'Computer Science', 'coding and computers'], [/\b(robots?|robotics|drones?)\b/, 'Robotics', 'robots'],
  [/\b(cars?|bikes?|engines?|machines?)\b/, 'Mechanical', 'cars and machines'], [/\b(circuits?|gadgets?|arduino|chips?)\b/, 'Electronics', 'circuits and gadgets'],
  [/\b(buildings|bridges?|construction|architecture)\b/, 'Civil', 'buildings'], [/\b(space|rockets?|planes?|aircraft|flying|isro)\b/, 'Aerospace', 'space and flying'], [/\b(biology|genetics)\b/, 'Biotech', 'biology']];
const LIKES = /\b(love|like|enjoy|interested|interest|passion\w*|hobby|hobbies|fond|fun|build|building|built|make|making|made|fascinat\w*|pasand|shauk)\b/;
const GOAL: [RegExp, string[]][] = [
  [/\bmba\b/, ['mba']], [/\b(masters?|m\.?s\.? (in|abroad)|abroad|overseas|videsh|(outside|out of) india|foreign (university|universities|college|country|degree)|(go|going|move|settle|study|studies) (to |in )?(the )?(us|usa|uk|canada|australia|germany|europe|america))\b/, ['ms', 'abroad', 'llm']], [/\b(research|ph\.?d|scientist)\b/, ['research']],
  [/\b(upsc|ias|ips|civil services?|(government|govt|sarkari) (job|naukri)|psu)\b/, ['govt']], [/\b(start ?up|(my|own|family) (own )?(business|company|studio|clinic)|entrepreneur)\b/, ['business', 'startup', 'practice']],
  [/\bneet pg\b/, ['pg']], [/\b(judge|judiciary)\b/, ['judiciary']], [/\bcorporate law\b/, ['corporate']], [/\b(litigation|practise in court|advocate)\b/, ['litigation']], [/\b(ca|chartered accountant|cfa)\b/, ['ca']]];

/** Everything in their words that the app can use, each to be ticked or left out. What it knows already is left out. */
export function readTold(text: string, p: Profile): Found[] {
  const out = new Map<string, Found>(), stream = streamOf(p), specs = streamInfo(stream).specialisations;
  const add = (k: string, label: string, sub?: string, on = true) => { if (!out.has(k) && !holds(p, k)) out.set(k, { k, label, ...(sub ? { sub } : {}), on }); };
  const t = text.replace(/[’‘]/g, "'").slice(0, NOTE_MAX), wishes: string[] = [];
  for (const raw of t.split(/[.?!;\n]+(?!\d)|,(?!\d)|\bbut\b|\blekin\b/i)) {
    const s = ` ${raw.toLowerCase().trim()} `, no = NO.test(s);
    if (!s.trim()) continue;
    // About the family, their marks and their school: used for scholarships.
    const lakh = /(\d{1,2}(?:\.\d{1,2})?)\s*(?:lakhs?|lacs?|lpa\b|l\b)/.exec(s);
    if (lakh && /\b(income|earns?|earning|salary of my|makes?)\b/.test(s) && /\b(family|father|mother|parents?|dad|papa|income|we)\b/.test(s)) add(`income:${lakh[1]}`, `Family income of ₹${lakh[1]} lakh a year`, 'For scholarships');
    if (FORCES.test(s) && !no) add('defence', 'A parent in the armed forces or police', 'For scholarships');
    if (WORKER.test(s) && !no) add('worker', 'A parent who is a worker or farmer', 'For scholarships');
    if (/\bfirst\b[^.]*\b(in|from|of) (my|our|the) (whole )?family\b|\bfirst[- ](generation|graduate)\b/.test(s) && !no) add('first', 'First in your family to go to college', 'For scholarships');
    if (/\b(studied|study|studying|go|went|from|in)\b[^.]*\b(government|govt|sarkari) school\b/.test(s) && !no) add('govt', 'You studied in a government school', 'For scholarships');
    if (/\bhostel\b/.test(s)) { if (no) add('nohostel', 'You will not stay in a hostel'); else if (/\b(need|want|stay|live|living|prefer|will|good|like)\b/.test(s)) add('hostel', 'You will stay in a hostel', 'For scholarships that pay for it'); }
    const pc = /(\d{2,3}(?:\.\d{1,2})?)\s*(?:%|per ?cent\b|percentage)/.exec(s), tenth = /\b(10th|class (10|x)|tenth|matric)\b/.test(s), twelfth = /\b(12th|class (12|xii)|twelfth|boards?)\b/.test(s);
    if (pc && Number(pc[1]) >= 30 && Number(pc[1]) <= 100 && tenth !== twelfth) { if (tenth) add(`marks10:${pc[1]}`, `${pc[1]}% in Class 10`, 'For scholarships'); else if (p.classLevel !== '11') add(`marks:${pc[1]}`, `${pc[1]}% in Class 12`, 'For scholarships'); }
    if (FAMILY.test(s) || /\bfirst\b[^.]*\bfamily\b/.test(s)) continue;
    // What they want.
    const fee = feesSaid(raw);
    if (fee) add(`fees:${fee}`, `Fees up to ₹${fee} lakh for the whole course`);
    if (/\b(near|close to|around|not (too |very )?far from) (my )?(home|family|parents|house)\b|\b(don'?t|do not) want to (go|move|be) (too |very )?far\b/.test(s)) add('place:near', `Colleges in ${p.homeState || 'your state'} and nearby states`);
    else if (/\b(any (state|city|where)|anywhere)\b/.test(s) && !no) add('place:any', 'A college in any state is fine');
    if (!no) for (const [re, vs] of GOAL) if (re.test(s)) { const o = goalOptions(stream).find((g) => vs.includes(g.value)); if (o) add(`goal:${o.value}`, `After college: ${o.label}`); }
    if (stream === 'Engineering' && !no && LIKES.test(s)) for (const [re, b, what] of ENJOY) if (re.test(s) && specs.some((x) => x.key === b)) add(`branch:${b}`, branchName(stream, b), `A branch that may suit you, since you enjoy ${what}`, false);
    wishes.push(raw.replace(/\b(want|like|love|prefer|hope|plan|wish)(\s+to)?\s+(stay|live|be|remain)\s+(in|near|around|at)\b/gi, '$1 ').replace(/\b(government|govt|sarkari)\s+(school|job|naukri|exam|service)\w*/gi, ' ').replace(/\b(my|own|a|summer|part[- ]time) jobs?\b/gi, ' '));
  }
  const r = readMessage(wishes.join('. '), stream), wish = (k: string) => (k.startsWith('state:') ? `Colleges in ${shortTitle(k, p)}` : k === 'fee:low' ? 'Lower fees' : k === 'jobs:high' ? 'Strong placements' : k[0] === 'r' ? `${shortTitle(k, p)[0].toUpperCase()}${shortTitle(k, p).slice(1)}` : shortTitle(k, p));
  for (const k of r.want) if (k.startsWith('branch:')) { const b = k.slice(7); if (specs.some((x) => x.key === b) && !out.has(k)) add(k, branchName(stream, b), 'The branch you want'); }
    else if (!(k === 'fee:low' && [...out.keys()].some((x) => x.startsWith('fees:')))) add(`like:${k}`, wish(k));
  for (const k of r.not) if (!k.startsWith('branch:') && k !== 'fee:low' && k !== 'jobs:high') add(`not:${k}`, `Not ${wish(k).replace(/^Colleges in /, 'in ').replace(/^(Government|Private)/, (x) => x.toLowerCase())}`);
  for (const id of r.colleges.slice(0, 3)) { const c = collegeById.get(id); if (c) add(`college:${id}`, `Save ${shortName(c)}`, 'To your colleges'); }
  return [...out.values()].slice(0, 9);
}

// ---- putting it in the profile, and taking it out ------------------------------------------------------------------------

const cut = (k: string): [string, string] => { const i = k.indexOf(':'); return i < 0 ? [k, ''] : [k.slice(0, i), k.slice(i + 1)]; };
const hasNot = (p: Profile, v: string) => (p.notes ?? []).some((n) => n.took?.includes(`not:${v}`));
const place = (p: Profile) => [...(p.heard ?? [])].reverse().find((h) => h.t === 'place')?.a;
/** Whether the profile says this already. */
export function holds(p: Profile, k: string): boolean {
  const [t, v] = cut(k);
  switch (t) {
    case 'like': return !!p.likes?.includes(v);
    case 'not': return hasNot(p, v);
    case 'branch': return p.branches.includes(v);
    case 'goal': return !!p.goals?.includes(v);
    case 'fees': return p.budgetLakh === Number(v);
    case 'place': return place(p) === v;
    case 'income': return p.incomeInr === Math.round(Number(v) * 1e5);
    case 'marks': return p.class12Pct === Number(v);
    case 'marks10': return (p.classLevel === '11' ? p.class12Pct : p.local?.class10Pct) === Number(v);
    case 'first': return p.firstGraduate === true;
    case 'govt': return p.govtSchool === true;
    case 'defence': return p.defenceWard === true;
    case 'hostel': return p.hosteller === true;
    case 'nohostel': return p.hosteller === false;
    case 'worker': return !!p.local?.fits?.includes('worker');
    case 'college': return getState().shortlist.includes(Number(v));
    default: return false;
  }
}
function put(p: Profile, k: string): Profile {
  const [t, v] = cut(k), n = Number(v);
  switch (t) {
    case 'like': return { ...p, likes: [...(p.likes ?? []).filter((x) => x !== v), v], notes: p.notes?.map((x) => (x.took?.includes(`not:${v}`) ? { ...x, took: x.took.filter((y) => y !== `not:${v}`) } : x)) };
    case 'not': return { ...p, likes: (p.likes ?? []).filter((x) => x !== v) };
    case 'branch': return { ...p, branches: [...p.branches.filter((x) => x !== 'Any' && x !== v), v] };
    case 'goal': return { ...p, goals: [...(p.goals ?? []).filter((x) => x !== 'unsure' && x !== v), v] };
    case 'fees': return { ...p, budgetLakh: n, heard: (p.heard ?? []).filter((h) => h.t !== 'budget') };
    case 'place': return { ...p, heard: [...(p.heard ?? []).filter((h) => h.t !== 'place'), { t: 'place', a: v, at: new Date().toISOString() }] };
    case 'income': return typeIncome(p, Math.round(n * 1e5));
    case 'marks': return { ...p, class12Pct: n };
    case 'marks10': return p.classLevel === '11' ? { ...p, class12Pct: n } : answer(p, { class10Pct: n });
    case 'first': return { ...p, firstGraduate: true };
    case 'govt': return { ...p, govtSchool: true };
    case 'defence': return { ...p, defenceWard: true };
    case 'hostel': case 'nohostel': return { ...p, hosteller: t === 'hostel' };
    case 'worker': return answer(p, { fits: [...new Set([...(p.local?.fits ?? []), 'worker' as const])] });
    default: return p;
  }
}
/** Only what still stands as the note left it is taken out: an answer they changed since stays. */
function undo(p: Profile, k: string): Profile {
  if (!holds(p, k)) return p;
  const [t, v] = cut(k);
  switch (t) {
    case 'like': return { ...p, likes: p.likes!.filter((x) => x !== v) };
    case 'branch': return { ...p, branches: p.branches.filter((x) => x !== v) };
    case 'goal': return { ...p, goals: p.goals!.filter((x) => x !== v) };
    case 'fees': return { ...p, budgetLakh: undefined };
    case 'place': return { ...p, heard: p.heard!.filter((h) => h.t !== 'place') };
    case 'income': return { ...p, incomeInr: undefined };
    case 'marks': return { ...p, class12Pct: undefined };
    case 'marks10': return p.classLevel === '11' ? { ...p, class12Pct: undefined } : { ...p, local: { ...p.local, class10Pct: undefined } };
    case 'first': return { ...p, firstGraduate: undefined };
    case 'govt': return { ...p, govtSchool: undefined };
    case 'defence': return { ...p, defenceWard: undefined };
    case 'hostel': case 'nohostel': return { ...p, hosteller: undefined };
    case 'worker': return { ...p, local: { ...p.local, fits: p.local!.fits!.filter((x) => x !== 'worker') } };
    default: return p;
  }
}
const edit = (fn: (p: Profile) => Profile) => setState((s) => (s.profile ? { ...s, profile: fn(s.profile) } : s));

/** Whether any of these change which colleges come first. */
export const movesList = (ks: string[]) => ks.some((k) => /^(like|not|branch|goal|fees|place):/.test(k));

/** Keeps what they wrote, with the things they ticked. */
export function keepNote(text: string, ks: string[], now = new Date()) {
  const words = clean(text), at = now.toISOString();
  if (!words) return;
  edit((p) => {
    const note: Note = { id: `n${now.getTime().toString(36)}${(p.notes ?? []).length}`, text: words, at, ...(ks.length ? { took: ks } : {}) };
    const q = ks.reduce(put, p);
    return { ...q, notes: [...(q.notes ?? []), note].slice(-KEEP) };
  });
  for (const k of ks) { const [t, v] = cut(k); if (t === 'like') meAfterAll(v); if (t === 'college') setState((s) => (s.shortlist.includes(Number(v)) ? s : { ...s, shortlist: [...s.shortlist, Number(v)] })); }
  remember();
}
/** Forgets a note and everything it had added. A college they saved stays saved. */
export function dropNote(id: string) {
  edit((p) => {
    const n = (p.notes ?? []).find((x) => x.id === id), rest = (p.notes ?? []).filter((x) => x.id !== id), kept = new Set(rest.flatMap((x) => x.took ?? []));
    return n ? { ...(n.took ?? []).filter((k) => !kept.has(k)).reduce(undo, p), notes: rest } : p;
  });
  remember();
}
/** What a note added, in a few words, for the list under "What I know about you". */
export function tookWords(n: Note, p: Profile): string {
  const say = (k: string): string => {
    const [t, v] = cut(k);
    if (t === 'like') return shortTitle(v, p);
    if (t === 'not') return `not ${shortTitle(v, p)}`;
    if (t === 'branch') return branchName(streamOf(p), v);
    if (t === 'goal') return goalOptions(streamOf(p)).find((g) => g.value === v)?.label.toLowerCase().replace(/\b(mba|ms|phd|md|llm|ca|cfa|cs)\b/g, (x) => x.toUpperCase()) ?? '';
    if (t === 'college') { const c = collegeById.get(Number(v)); return c ? shortName(c) : ''; }
    return ({ fees: `fees up to ₹${v} lakh`, place: v === 'any' ? 'any state' : 'near home', income: 'family income', marks: `${v}% in Class 12`, marks10: `${v}% in Class 10`, first: 'first in the family at college', govt: 'government school', defence: 'a parent in the forces or police', hostel: 'hostel', nohostel: 'no hostel', worker: "a parent's work" } as Record<string, string>)[t] ?? '';
  };
  return joinWords((n.took ?? []).map(say).filter(Boolean));
}
