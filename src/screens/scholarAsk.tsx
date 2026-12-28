// The scholarship questions as short, tappable answers, one at a time, for the scholarship check. The same questions sit
// on My profile (Profile.tsx) in their longer form. Each says why it is asked and where the answer is kept.
import { useState } from 'react';
import { Check, ChevronDown, ShieldCheck } from 'lucide-react';
import { IncomeInput } from '../components/IncomeInput';
import { incomeSaid } from '../lib/income';
import { BC_LISTS } from '../lib/personalRules';
import { stateName } from '../lib/data';
import type { PhoneOnly, Profile } from '../lib/types';

type Put = (p: Profile) => Profile;
export interface Ask {
  id: string;
  title: (p: Profile) => string;
  why: string;
  /** phone: kept on this phone only. profile: saved with the profile, on our server once a number is added. */
  kept: 'phone' | 'profile';
  /** One tap answers it. */
  options?: (p: Profile) => { label: string; sub?: string; put: Put }[];
  /** The option already picked when the question opens: what holds for most students. One tap keeps it. */
  def?: string;
  /** The question as one line of the card of quick ones, where the answer starts at No. */
  row?: string;
  /** Tick any that fit, or none. */
  ticks?: (p: Profile) => { v: string; label: string; sub?: string }[];
  ticked?: (p: Profile) => string[] | undefined;
  putTicks?: (p: Profile, v: string[]) => Profile;
  /** A number to type. */
  number?: { label: string; placeholder: string; max: number; put: (p: Profile, v: number) => Profile; ok?: (v: number) => boolean; get?: (p: Profile) => number | undefined };
  /** The answer in a few words, for the list of what was used. Null until answered. */
  said: (p: Profile) => string | null;
}

const local = (p: Profile, x: Partial<PhoneOnly>): Profile => ({ ...p, local: { ...p.local, ...x } });
const yes = (key: 'firstGraduate' | 'govtSchool' | 'hosteller' | 'defenceWard') => () => [
  { label: 'Yes', put: (p: Profile): Profile => ({ ...p, [key]: true }) }, { label: 'No', put: (p: Profile): Profile => ({ ...p, [key]: false }) }];
const yn = (v: boolean | undefined, y: string, n: string) => (v == null ? null : v ? y : n);

const COMMUNITIES = [['muslim', 'Muslim'], ['christian', 'Christian'], ['sikh', 'Sikh'], ['buddhist', 'Buddhist'], ['jain', 'Jain'], ['parsi', 'Parsi'], ['none', 'None of these']] as const;
const SPORTS = [[0, 'No'], [1, 'District'], [2, 'State'], [3, 'National'], [4, 'International']] as const;
const FITS: { v: NonNullable<PhoneOnly['fits']>[number]; label: string; short: string }[] = [
  { v: 'single', label: 'One parent is raising me, or one parent has died', short: 'one parent' },
  { v: 'orphan', label: 'Both my parents have died', short: 'lost both parents' },
  { v: 'onlygirl', label: 'I am a girl with no brothers or sisters', short: 'only girl child' },
  { v: 'worker', label: 'A parent is a labourer, factory or shop worker, driver, mechanic, artisan, fisherman or small farmer, or a beedi, mine, cinema or sanitation worker', short: 'parent a worker or farmer' },
  { v: 'freedom', label: 'A parent or grandparent was a freedom fighter', short: 'freedom fighter family' },
  { v: 'teacher', label: 'A parent teaches at a school or college', short: 'parent a teacher' },
  { v: 'relative', label: 'A brother, sister or parent studied or works at a college I want', short: 'relative at a college' },
  { v: 'talent', label: 'I have an NCC certificate, or a state or national award in arts, science or culture', short: 'NCC or an award' },
];
const pct = (label: string, get: (p: Profile) => number | undefined, put: (p: Profile, v: number) => Profile): Ask['number'] => ({ label, placeholder: '85', max: 100, get, put, ok: (v) => v >= 1 && v <= 100 });

export const ASKS: Ask[] = [
  { id: 'income', kept: 'profile', title: () => "What is your family's yearly income?", why: 'Most scholarships stop at an income limit.', said: incomeSaid },
  { id: 'gender', kept: 'profile', title: () => 'Are you a girl or a boy?', why: 'Several schemes, like AICTE Pragati and Kotak Kanya, are only for girls.',
    options: () => [{ label: 'Girl', put: (p) => ({ ...p, gender: 'female' }) }, { label: 'Boy', put: (p) => ({ ...p, gender: 'male' }) },
      { label: 'Other, or rather not say', put: (p) => ({ ...local(p, { skipped: [...(p.local?.skipped ?? []), 'gender'] }), gender: 'other' }) }],
    said: (p) => ({ female: 'Girl', male: 'Boy', other: null })[p.gender] },
  { id: 'marks', kept: 'profile', title: (p) => (p.classLevel === '11' ? 'What did you score in Class 10?' : 'What did you score, or expect, in Class 12?'), why: 'Merit scholarships have a minimum percentage.',
    number: pct('Percentage', (p) => p.class12Pct, (p, v) => ({ ...p, class12Pct: v })),
    said: (p) => (p.class12Pct == null ? null : `${p.class12Pct}% in Class ${p.classLevel === '11' ? 10 : 12}`) },
  { id: 'marks10', kept: 'phone', title: () => 'What did you score in Class 10?', why: 'A few scholarships also look at your Class 10 result.',
    number: pct('Percentage', (p) => p.local?.class10Pct, (p, v) => local(p, { class10Pct: v })),
    said: (p) => (p.local?.class10Pct == null ? null : `${p.local.class10Pct}% in Class 10`) },
  { id: 'pcm', kept: 'profile', title: () => 'What is your average in Physics, Chemistry and Maths?', why: 'Some engineering colleges use this in place of the overall percentage.',
    number: pct('PCM percentage', (p) => p.class12PcmPct, (p, v) => ({ ...p, class12PcmPct: v })),
    said: (p) => (p.class12PcmPct == null ? null : `${p.class12PcmPct}% in PCM`) },
  { id: 'govt', kept: 'profile', title: () => 'Did you study in a government school?', why: 'Some schemes are only for government-school students, like Azim Premji for girls and the Tamil Nadu fee waiver.', options: yes('govtSchool'), said: (p) => yn(p.govtSchool, 'Government school', 'Not a government school') },
  { id: 'first', kept: 'profile', title: () => 'Will you be the first in your family to go to college?', why: 'Some fee concessions are only for first graduates.', options: yes('firstGraduate'), said: (p) => yn(p.firstGraduate, 'First graduate', 'Not the first graduate') },
  { id: 'hostel', kept: 'profile', title: () => 'Will you stay in a hostel at college?', why: 'Some schemes pay for hostel and food.', options: yes('hosteller'), said: (p) => yn(p.hosteller, 'Hostel', 'No hostel') },
  { id: 'defence', kept: 'profile', def: 'No', row: 'A parent in the armed forces, a central force or the police', title: () => 'Is a parent in the armed forces, a central force or the police?', why: 'Serving, retired and martyred all count. Many colleges and the PM Scholarship Scheme help these families.', options: yes('defenceWard'), said: (p) => yn(p.defenceWard, 'Defence or police family', 'Not a defence family') },
  { id: 'ration', kept: 'profile', def: 'No card', row: 'A ration card for low-income families: NFSA (Priority or Antyodaya) or BPL', title: () => 'Which ration card does your family have?', why: 'Some schemes pay the full tuition for families with a low-income ration card.',
    options: () => ([['none', 'No card', undefined], ['nfsa', 'NFSA card', 'Priority Household or Antyodaya'], ['bpl', 'BPL card', undefined], ['both', 'Both', undefined]] as const).map(([v, label, sub]) => ({ label, sub, put: (p) => ({ ...p, rationCard: v }) })),
    said: (p) => (p.rationCard ? ({ nfsa: 'NFSA card', bpl: 'BPL card', both: 'NFSA and BPL cards', none: 'No ration card' } as const)[p.rationCard] : null) },
  { id: 'disability', kept: 'profile', def: 'No', row: 'A certified disability of 40% or more', title: () => 'Do you have a certified disability of 40% or more?', why: 'Four national schemes and many colleges support students with a disability certificate.',
    options: () => ([[0, 'No'], [40, '40 to 59%'], [60, '60 to 79%'], [80, '80% or more']] as const).map(([v, label]) => ({ label, put: (p) => ({ ...p, disabilityPct: v }) })),
    said: (p) => (p.disabilityPct == null ? null : p.disabilityPct ? `Disability of ${p.disabilityPct >= 80 ? '80% or more' : p.disabilityPct >= 60 ? '60 to 79%' : '40 to 59%'}` : 'No disability') },
  { id: 'sports', kept: 'phone', def: 'No', row: 'Played a sport for your district, state or country', title: () => 'Have you played a sport for your district, state or country?', why: 'Pick the highest level. Many colleges cut the fee for players.',
    options: () => SPORTS.map(([v, label]) => ({ label, put: (p) => local(p, { sports: v }) })),
    said: (p) => (p.local?.sports == null ? null : p.local.sports ? `${SPORTS[p.local.sports][1]} level sport` : 'No sports level') },
  { id: 'board', kept: 'phone', title: () => 'Which board is your Class 12 from?', why: 'Some colleges set different marks for each board.',
    options: (p) => ([['cbse', 'CBSE'], ['icse', 'ISC (ICSE board)'], ['home', `${p.homeState} board`], ['state', "Another state's board"], ['ib', 'IB or Cambridge']] as const).map(([v, label]) => ({ label, put: (x) => local(x, { board: v }) })),
    said: (p) => (p.local?.board ? ({ cbse: 'CBSE', icse: 'ISC', home: `${p.homeState} board`, state: "Another state's board", ib: 'IB or Cambridge' } as const)[p.local.board] : null) },
  { id: 'fits', kept: 'phone', row: 'Lost a parent, only girl child, a parent who is a worker, farmer or teacher, a freedom fighter family, a relative at a college you want, NCC or an award', title: () => 'Do any of these fit you?', why: 'Colleges and the government have separate help for each. Tick any that fit, or none.',
    ticks: (p) => FITS.filter((f) => f.v !== 'onlygirl' || p.gender !== 'male'),
    ticked: (p) => p.local?.fits, putTicks: (p, v) => local(p, { fits: v as PhoneOnly['fits'] }),
    said: (p) => (!p.local?.fits ? null : p.local.fits.length ? FITS.filter((f) => p.local!.fits!.includes(f.v)).map((f) => f.short).join(', ').replace(/^./, (x) => x.toUpperCase()) : 'No special situation') },
  { id: 'community', kept: 'phone', def: 'None of these', row: 'Muslim, Christian, Sikh, Buddhist, Jain or Parsi', title: () => 'Do you belong to one of these communities?', why: 'The government and some colleges have scholarships for minority communities.',
    options: () => COMMUNITIES.map(([v, label]) => ({ label, put: (p) => local(p, { community: v }) })),
    said: (p) => (p.local?.community ? (p.local.community === 'none' ? 'No minority community' : COMMUNITIES.find(([v]) => v === p.local!.community)![1]) : null) },
  { id: 'bclist', kept: 'phone', title: (p) => `Is your community on one of these ${p.homeState} lists?`, why: 'The state has separate schemes for each list. Your caste certificate says which one it is.',
    options: (p) => [...(BC_LISTS[stateName(p.homeState)] ?? []).map((x) => ({ label: x.label, put: (y: Profile) => local(y, { bcList: x.v }) })), { label: 'None of these', put: (y) => local(y, { bcList: 'none' }) }],
    said: (p) => (p.local?.bcList ? (p.local.bcList === 'none' ? 'Not on a state list' : `${p.local.bcList} list`) : null) },
];
export const askById = new Map(ASKS.map((a) => [a.id, a]));

/** Where an answer is kept, said beside the question. */
export function KeptLine({ kept }: { kept: Ask['kept'] }) {
  return <small className="sc-kept"><ShieldCheck size={13} /> {kept === 'phone' ? 'Stays on this phone' : 'Saved with your profile'}</small>;
}

/** The options that are the student's answer now: the one saved, or the usual one before they answer. */
const isOn = (a: Ask, p: Profile, o: { label: string; put: Put }) => { const now = a.said(p); return now == null ? o.label === a.def : a.said(o.put(p)) === now; };

function Pills({ a, p, onPick }: { a: Ask; p: Profile; onPick: (p: Profile) => void }) {
  return (
    <div className="sc-opts">
      {a.options!(p).map((o) => <button key={o.label} type="button" className={`sc-opt${isOn(a, p, o) ? ' on' : ''}`} aria-pressed={isOn(a, p, o)} onClick={() => onPick(o.put(p))}><strong>{o.label}</strong>{o.sub && <small>{o.sub}</small>}</button>)}
    </div>
  );
}
function Ticks({ a, p, ticks, onChange }: { a: Ask; p: Profile; ticks: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="sc-ticks">
      {a.ticks!(p).map((o) => {
        const on = ticks.includes(o.v);
        return (
          <button key={o.v} type="button" className={`sc-tick${on ? ' on' : ''}`} role="checkbox" aria-checked={on} onClick={() => onChange(on ? ticks.filter((x) => x !== o.v) : [...ticks, o.v])}>
            <span className="sc-box">{on && <Check size={13} strokeWidth={3} />}</span><span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The usual answer to a question: No, none, or nothing ticked. */
export const usual = (a: Ask, p: Profile): Profile => (a.ticks ? a.putTicks!(p, []) : a.options!(p).find((o) => o.label === a.def)!.put(p));

/** Several quick ones on one card, each already at No. A line opens to change it, and one tap saves them all. */
export function QuickSet({ ids, p, onDone }: { ids: string[]; p: Profile; onDone: (p: Profile) => void }) {
  const asks = ids.map((id) => askById.get(id)!);
  const none = asks.reduce((x, a) => usual(a, x), p);
  const [draft, setDraft] = useState(none);
  const [open, setOpen] = useState<string | null>(null);
  const changed = asks.some((a) => a.said(draft) !== a.said(none));
  return (
    <>
      <div className="sc-set">
        {asks.map((a) => {
          const yes = a.said(draft) !== a.said(none);
          return (
            <div key={a.id} className={`sc-set-row${yes ? ' on' : ''}`}>
              <button type="button" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
                <span>{a.row}</span><em>{yes ? a.said(draft) : a.def === 'No card' ? 'No card' : 'No'}<ChevronDown size={14} className={`sc-caret ${open === a.id ? 'up' : ''}`} /></em>
              </button>
              {open === a.id && (a.ticks ? <Ticks a={a} p={draft} ticks={a.ticked!(draft) ?? []} onChange={(v) => setDraft(a.putTicks!(draft, v))} />
                : <Pills a={a} p={draft} onPick={(x) => { setDraft(x); setOpen(null); }} />)}
            </div>
          );
        })}
      </div>
      <button type="button" className="btn btn-primary btn-block pg-sheen" onClick={() => onDone(draft)}>{changed ? 'Save' : 'None of these fit me'}</button>
    </>
  );
}

/** The answers to one question: pills to tap, boxes to tick, or a number to type. Calls onDone with the new profile. */
export function AskInput({ a, p, onDone }: { a: Ask; p: Profile; onDone: (p: Profile) => void }) {
  const [text, setText] = useState(() => { const v = a.number?.get?.(p); return v == null ? '' : String(v); });
  const [ticks, setTicks] = useState<string[]>(() => a.ticked?.(p) ?? []);
  if (a.id === 'income') return <IncomeInput p={p} onDone={onDone} />;
  if (a.options) return (
    <>
      <Pills a={a} p={p} onPick={onDone} />
      {a.def && a.said(p) == null && <button type="button" className="btn btn-primary btn-block pg-sheen sc-keep" onClick={() => onDone(usual(a, p))}>Save "{a.def}"</button>}
    </>
  );
  if (a.ticks) return (
    <>
      <Ticks a={a} p={p} ticks={ticks} onChange={setTicks} />
      <button type="button" className="btn btn-primary btn-block pg-sheen" onClick={() => onDone(a.putTicks!(p, ticks))}>{ticks.length ? 'Done' : 'None of these'}</button>
    </>
  );
  const n = a.number!;
  const v = Number(text.replace(/[,\s₹]/g, ''));
  const ok = text.trim() !== '' && Number.isFinite(v) && (n.ok ? n.ok(v) : true) && v <= n.max;
  return (
    <form className="sc-num" onSubmit={(e) => { e.preventDefault(); if (ok) onDone(n.put(p, v)); }}>
      <label><small>{n.label}</small><input inputMode="decimal" value={text} placeholder={n.placeholder} onChange={(e) => setText(e.target.value)} aria-label={n.label} /></label>
      <button type="submit" className="btn btn-primary pg-sheen" disabled={!ok}>Next</button>
    </form>
  );
}
