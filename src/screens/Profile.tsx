import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Bell, ChevronRight, Crown, Heart, Info, Settings2, ShieldCheck, Sparkles, Trash2, UserRound } from 'lucide-react';
import { EditSheet } from '../components/EditSheet';
import { IncomeInput } from '../components/IncomeInput';
import { TellMore } from '../components/TellMore';
import { Section, Sheet, TopBar, useNav } from '../components/ui';
import { planStatus } from '../lib/plan';
import { phoneOnly, saveAll } from '../lib/private';
import { describeScore, hasNumber } from '../lib/scores';
import { streamOf } from '../lib/streams';
import { resetState, setState, useStore } from '../lib/store';
import { adminOn, STAFF } from '../lib/staff';
import { APP_BUILD } from '../lib/updates';
import type { Profile as P } from '../lib/types';
import { PlanBanner } from './Home';
import { MovePhone } from './Restore';
import { resetSyncMeta } from '../lib/sync';
import { PRIVACY_SHORT } from './Privacy';
import { askById, ASKS, AskInput, KeptLine, type Ask } from './scholarAsk';
import { BC_LISTS } from '../lib/personalRules';
import { stateName } from '../lib/data';
import { PHONE_QUESTION, SEASON_QUESTION, WHATSAPP_QUESTION, questionsFor, type Question } from './questions';

/** Extra details used only for scholarships, each with why it is asked. */
export const EXTRA_QUESTIONS: Question[] = [
  {
    id: 'income', title: () => "What is your family's yearly income?",
    why: () => 'Most scholarships have an income limit, often ₹2.5 lakh or ₹8 lakh a year. Once you add your mobile number, your answer is saved with your profile on our server.',
    optional: true, valid: () => true,
    render: (p, set) => <IncomeInput p={p} set={set} />,
    summary: (p) => askById.get('income')!.said(p) ?? 'Not added',
  },
  {
    id: 'marks', title: (p) => (p.classLevel === '11' ? 'What did you score in Class 10?' : 'What did you score (or expect) in Class 12?'),
    why: () => 'Merit scholarships like the Central Sector Scheme pick students by their board marks.',
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="big-number">
        <small>Percentage</small>
        <input inputMode="decimal" value={p.class12Pct ?? ''} placeholder="85" onChange={(e) => set({ ...p, class12Pct: e.target.value.trim() === '' ? undefined : Number(e.target.value) })} />
        <input type="range" className="slider" min={40} max={100} step={0.5} value={p.class12Pct ?? 80} onChange={(e) => set({ ...p, class12Pct: Number(e.target.value) })} aria-label="Class 12 percentage slider" />
      </div>
    ),
    summary: (p) => (p.class12Pct != null ? `${p.class12Pct}%` : 'Not added'),
  },
  {
    id: 'gender', title: () => 'How do you identify?',
    why: () => 'Some scholarships, like AICTE Pragati, are only for girls. Some colleges also have extra seats for women.',
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="choices">{([['female', 'Female'], ['male', 'Male'], ['other', 'Prefer not to say']] as const).map(([v, l]) => (
        <button key={v} className={`choice ${p.gender === v ? 'on' : ''}`} onClick={() => set({ ...p, gender: v })}><span className="choice-dot" /><span className="choice-text"><strong>{l}</strong></span></button>
      ))}</div>
    ),
    summary: (p) => ({ female: 'Female', male: 'Male', other: 'Not shared' })[p.gender],
  },
  {
    id: 'first', title: () => 'Will you be the first in your family to go to college?',
    why: () => 'Some state and college scholarships are set aside for first-generation students.',
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="choices">{([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
        <button key={l} className={`choice ${p.firstGraduate === v ? 'on' : ''}`} onClick={() => set({ ...p, firstGraduate: v })}><span className="choice-dot" /><span className="choice-text"><strong>{l}</strong></span></button>
      ))}</div>
    ),
    summary: (p) => (p.firstGraduate == null ? 'Not added' : p.firstGraduate ? 'Yes' : 'No'),
  },
  yesNo('govt', 'Did you study in a government school?', 'Tamil Nadu waives the full fee for students who studied in government schools, and some colleges have places for them.', 'govtSchool'),
  yesNo('hostel', 'Will you stay in a hostel at college?', 'Some schemes pay for hostel and mess, like Andhra Pradesh Vasathi Deevena and the Maharashtra hostel allowance.', 'hosteller'),
  yesNo('defence', 'Is a parent in the armed forces or police (serving, retired or martyred)?', 'Many colleges and the PM Scholarship Scheme set aside money for children of defence and police families. Once you add your mobile number, this answer is saved with your profile on our server.', 'defenceWard', true),
  {
    id: 'disability', title: () => 'Do you have a certified disability of 40% or more?',
    why: () => 'Saksham and the post-matric scholarship for students with disabilities, and many colleges, help students with a disability certificate. Once you add your mobile number, this answer is saved with your profile on our server.',
    start: (p) => ({ ...p, disabilityPct: p.disabilityPct ?? 0 }),
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="choices">{([[0, 'No'], [40, '40% to 59%'], [60, '60% to 79%'], [80, '80% or more']] as const).map(([v, l]) => (
        <button key={v} className={`choice ${p.disabilityPct === v ? 'on' : ''}`} onClick={() => set({ ...p, disabilityPct: v })}><span className="choice-dot" /><span className="choice-text"><strong>{l}</strong></span></button>
      ))}</div>
    ),
    summary: (p) => (p.disabilityPct == null ? 'Not added' : p.disabilityPct === 0 ? 'No' : `${p.disabilityPct}% or more`),
  },
  {
    id: 'ration', title: () => 'Does your family have a ration card for low-income families?',
    why: () => 'Some schemes, like Delhi\'s merit-cum-means scholarship, pay the full tuition for families with a National Food Security Act (NFSA) ration card, marked Priority Household or Antyodaya, or a Below Poverty Line (BPL) card. Once you add your mobile number, this answer is saved with your profile on our server.',
    start: (p) => ({ ...p, rationCard: p.rationCard ?? 'none' }),
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="choices">{([['nfsa', 'NFSA card (Priority Household or Antyodaya)'], ['bpl', 'BPL card'], ['both', 'Both'], ['none', 'Neither']] as const).map(([v, l]) => (
        <button key={v} className={`choice ${p.rationCard === v ? 'on' : ''}`} onClick={() => set({ ...p, rationCard: v })}><span className="choice-dot" /><span className="choice-text"><strong>{l}</strong></span></button>
      ))}</div>
    ),
    summary: (p) => (p.rationCard ? ({ nfsa: 'NFSA card', bpl: 'BPL card', both: 'NFSA and BPL cards', none: 'Neither' } as const)[p.rationCard] : 'Not added'),
  },
  {
    id: 'pcm', title: () => 'What is your average in Physics, Chemistry and Maths in Class 12?',
    why: () => 'Some engineering colleges give their merit scholarships on PCM marks rather than the overall percentage.',
    optional: true, valid: () => true,
    render: (p, set) => (
      <div className="big-number">
        <small>PCM percentage</small>
        <input inputMode="decimal" value={p.class12PcmPct ?? ''} placeholder="85" onChange={(e) => set({ ...p, class12PcmPct: e.target.value.trim() === '' ? undefined : Number(e.target.value) })} />
        <input type="range" className="slider" min={40} max={100} step={0.5} value={p.class12PcmPct ?? 80} onChange={(e) => set({ ...p, class12PcmPct: Number(e.target.value) })} aria-label="Class 12 PCM percentage slider" />
      </div>
    ),
    summary: (p) => (p.class12PcmPct != null ? `${p.class12PcmPct}%` : 'Not added'),
  },
];

/** The scholarship questions that fit this student: PCM marks only for engineering after Class 11. */
export const extraQuestionsFor = (p: P) => EXTRA_QUESTIONS.filter((q) => q.id !== 'pcm' || (streamOf(p) === 'Engineering' && p.classLevel !== '11'));

/** The other scholarship answers (scholarAsk.tsx), where they fit this student. */
export const moreAsksFor = (p: P): Ask[] => ASKS.filter((a) => a.id in MORE_LABEL && !(a.id === 'marks10' && p.classLevel === '11') && !(a.id === 'bclist' && (!BC_LISTS[stateName(p.homeState)] || p.category === 'SC' || p.category === 'ST')));
const MORE_LABEL: Record<string, string> = { marks10: 'Class 10 marks', sports: 'Sports', board: 'Class 12 board', fits: 'Family and awards', community: 'Community', bclist: 'State list' };

function yesNo(id: string, title: string, why: string, key: 'govtSchool' | 'hosteller' | 'defenceWard', usuallyNo = false): Question {
  return {
    id, title: () => title, why: () => why, optional: true, valid: () => true,
    ...(usuallyNo ? { start: (p: P): P => ({ ...p, [key]: p[key] ?? false }) } : {}),
    render: (p, set) => (
      <div className="choices">{([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
        <button key={l} className={`choice ${p[key] === v ? 'on' : ''}`} onClick={() => set({ ...p, [key]: v })}><span className="choice-dot" /><span className="choice-text"><strong>{l}</strong></span></button>
      ))}</div>
    ),
    summary: (p) => (p[key] == null ? 'Not added' : p[key] ? 'Yes' : 'No'),
  };
}

/** How long to press and hold the name on My profile to open the admin PIN screen. */
export const ADMIN_HOLD_MS = 900;

/** `why` is set when another screen sent the student here for one thing (add a score, a mobile number): the page says so,
 * and saving that answer takes them back to that screen. */
export function Profile({ why }: { why?: string } = {}) {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const p = s.profile!;
  const [editing, setEditing] = useState<Question | null>(null);
  const [asking, setAsking] = useState<Ask | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // Admin exists only in a staff copy of the app (lib/staff.ts). There, pressing and holding the name (or seven quick taps) opens its
  // PIN screen; once the PIN has been entered on this phone, the Admin panel row shows here too. The students' app has none of this.
  const adminUnlocked = adminOn();
  const taps = useRef({ n: 0, at: 0 });
  const tapHead = () => {
    const now = Date.now();
    taps.current = { n: now - taps.current.at < 1500 ? taps.current.n + 1 : 1, at: now };
    if (taps.current.n >= 7) {
      taps.current = { n: 0, at: 0 };
      nav.push({ name: 'admin' });
    }
  };
  // Easier way in: press and hold the name for a second.
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = () => { if (hold.current) { clearTimeout(hold.current); hold.current = null; } };
  const startHold = () => { stopHold(); hold.current = setTimeout(() => { hold.current = null; taps.current = { n: 0, at: 0 }; nav.push({ name: 'admin' }); }, ADMIN_HOLD_MS); };
  useEffect(() => stopHold, []);
  const qs = questionsFor(p);
  const changesMatches = (id: string) => !['name', 'class', 'season'].includes(id);

  const row = (q: Question) => {
    const exam = q.id.startsWith('score:') ? q.id.slice(6) : null;
    const label = exam ? exam : { name: 'Name', class: 'Class', season: 'Admission year', stream: 'Stream', state: 'Home state', category: 'Category', exams: 'Exams', branch: p.stream && p.stream !== 'Engineering' ? 'Specialisation' : 'Branch', budget: 'Budget', goals: 'After college', income: 'Family income', marks: 'Class 12 marks', gender: 'Gender', first: 'First graduate', govt: 'Government school', hostel: 'Hostel', defence: 'Defence or police family', disability: 'Disability', ration: 'Ration card', pcm: 'Class 12 PCM marks', phone: 'Mobile', whatsapp: 'WhatsApp alerts' }[q.id] ?? q.id;
    // A blank exam row says what goes there, so it reads as something to fill in rather than a dead end.
    const blankScore = !!exam && !hasNumber(p.scores[exam]);
    const value = blankScore ? 'Add your rank or score (expected is fine)' : exam ? describeScore(exam, p.scores[exam]) : q.summary(p);
    return (
      <button key={q.id} className="prow" onClick={() => setEditing(q)}>
        <span><small>{label}</small><strong className={blankScore ? 'add-hint' : value === 'Not added' || value === 'not added' ? 'muted' : ''}>{value}</strong></span>
        <ChevronRight size={18} />
      </button>
    );
  };

  return (
    <>
      <TopBar title="My profile" back />
      <div className="page">
        <div className="profile-head" {...(STAFF ? { onClick: tapHead, onPointerDown: startHold, onPointerUp: stopHold, onPointerLeave: stopHold, onPointerCancel: stopHold, onContextMenu: (e: MouseEvent) => e.preventDefault() } : {})}>
          <div className="avatar">{p.name.slice(0, 1).toUpperCase() || <UserRound size={24} />}</div>
          <div><h2>{p.name || 'Your profile'}</h2><small className="muted">{streamOf(p)} · {[p.homeState, ...(p.alsoHome ?? [])].join(', ')} · {p.category === 'OPEN' ? 'General' : p.category}</small></div>
        </div>
        {why && <p className="note profile-why">{why}</p>}
        <PlanBanner />
        {!why && <TellMore />}
        <Section title="For your college matches"><div className="plist">{qs.flatMap((q) => (q.id === 'class' ? [q, SEASON_QUESTION] : [q])).map(row)}</div></Section>
        <div className="plist dc-plist"><button className="prow" onClick={() => nav.push({ name: 'domicile' })}><span><small>Domicile check</small><strong>{p.domicile ? 'See where you count as a home-state student' : 'Check which states count you as their student'}</strong></span><ChevronRight size={18} /></button></div>
        <Section title="For alerts"><div className="plist">{[PHONE_QUESTION, WHATSAPP_QUESTION].map(row)}</div></Section>
        <Section title="For scholarships"><div className="plist">{extraQuestionsFor(p).map(row)}</div>
          {phoneOnly(p).length > 0 && <p className="muted small">{phoneOnly(p).length === 1 ? 'One answer you gave earlier is' : `${phoneOnly(p).length} answers you gave earlier are`} only on this phone. <button type="button" className="link small" onClick={() => setState((x) => ({ ...x, profile: saveAll(x.profile!) }))}>Save {phoneOnly(p).length === 1 ? 'it' : 'them'} with my profile</button></p>}
          <div className="plist">{moreAsksFor(p).map((a) => (
            <button key={a.id} className="prow" onClick={() => setAsking(a)}><span><small>{MORE_LABEL[a.id]}</small><strong className={a.said(p) ? '' : 'muted'}>{a.said(p) ?? 'Not added'}</strong></span><ChevronRight size={18} /></button>
          ))}</div></Section>
        <MovePhone />
        <Section title="More">
          <div className="plist">
            {st.tier !== 'premium' && st.tier !== 'open' && <button className="prow" onClick={() => nav.push({ name: 'paywall' })}><span className="ic-row"><Crown size={18} /> Premium</span><ChevronRight size={18} /></button>}
            <button className="prow" onClick={() => nav.push({ name: 'shortlist' })}><span className="ic-row"><Heart size={18} /> My colleges and exams</span><ChevronRight size={18} /></button>
            <button className="prow" onClick={() => nav.push({ name: 'alerts' })}><span className="ic-row"><Bell size={18} /> Alerts and inbox</span><ChevronRight size={18} /></button>
            <button className="prow" onClick={() => nav.push({ name: 'privacy' })}><span className="ic-row"><ShieldCheck size={18} /> Privacy: where your details go</span><ChevronRight size={18} /></button>
            <button className="prow" onClick={() => nav.push({ name: 'noticed' })}><span className="ic-row"><Sparkles size={18} /> What I know about you</span><ChevronRight size={18} /></button>
            <button className="prow" onClick={() => nav.push({ name: 'about' })}><span className="ic-row"><Info size={18} /> About this app</span><ChevronRight size={18} /></button>
            {adminUnlocked && <button className="prow" onClick={() => nav.push({ name: 'admin' })}><span className="ic-row"><Settings2 size={18} /> Admin panel</span><ChevronRight size={18} /></button>}
            <button className="prow danger" onClick={() => { if (confirmReset) { resetState(); resetSyncMeta(); } else setConfirmReset(true); }}><span className="ic-row"><Trash2 size={18} /> {confirmReset ? 'Tap again to delete everything on this phone' : 'Delete my data on this phone'}</span></button>
          </div>
        </Section>
        <p className="fine">{PRIVACY_SHORT} <button className="link small" onClick={() => nav.push({ name: 'privacy' })}>Privacy details</button></p>
        <p className="fine">App build {APP_BUILD || 'dev'}{STAFF && !adminUnlocked && <> · <button className="link small" onClick={() => nav.push({ name: 'admin' })}>Admin</button></>}</p>
      </div>
      {asking && (
        <Sheet open onClose={() => setAsking(null)} title={asking.title(p)}>
          <p className="q-hint">{asking.why}</p>
          <AskInput key={asking.id} a={asking} p={p} onDone={(x) => { setState((st) => ({ ...st, profile: x })); setAsking(null); nav.toast('Saved'); if (why) nav.back(); }} />
          <p><KeptLine /></p>
        </Sheet>
      )}
      <EditSheet q={editing} onClose={() => setEditing(null)} onSaved={() => {
        const matches = !!editing && changesMatches(editing.id) && !EXTRA_QUESTIONS.includes(editing);
        nav.toast(matches ? 'Saved. Your college matches are updated' : 'Saved');
        // Sent here from another screen: go back to it once they've saved, rather than to some other list.
        if (why) nav.back();
      }} />
    </>
  );
}
