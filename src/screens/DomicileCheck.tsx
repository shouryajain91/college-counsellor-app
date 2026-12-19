// Home-state check: the student answers a few questions about where they were born, studied and live, and their
// parents' birthplace, certificates and jobs; the app shows every state where they count as a home-state student now,
// where a certificate would make them one, and which seats that opens. Saving also adds those states to the home
// states the college lists use (Shourya 19 Dec 2026: domicile decides which colleges to recommend).
import { useMemo, useState } from 'react';
import { BadgeCheck, ChevronDown, FileCheck2, Home as HomeIc, MapPinned, Pencil, Search } from 'lucide-react';
import { Badge, Chip, TopBar, useNav } from '../components/ui';
import { DomicileRuleBox } from '../components/DomicileRule';
import { STREAM_SEATS, streamKey } from '../lib/domicile';
import { answered, applyToProfile, CHECK_STATES, checkAll, FACT_ASK, OUTSIDE, type StateResult } from '../lib/domicileCheck';
import { setState, useStore } from '../lib/store';
import type { DomicileAnswers, Profile } from '../lib/types';

type StreamKey = 'medical' | 'engineering' | 'other';
type Job = NonNullable<DomicileAnswers['job']>;
const PLACES = [...CHECK_STATES, OUTSIDE];
const YEARS: [number, string][] = [[1, 'Under 3 years'], [3, '3 to 4'], [5, '5 to 9'], [10, '10 to 14'], [15, '15 to 19'], [20, '20 or more']];
const JOBS: [Job['kind'], string][] = [['none', 'None of these'], ['central', 'Central govt or PSU'], ['defence', 'Army, Navy, Air Force or CAPF'], ['state', 'State government'], ['ais', 'IAS, IPS or IFoS']];
const STAGES: [keyof NonNullable<DomicileAnswers['school']>, string][] = [['c1_5', 'Classes 1 to 5'], ['c6_8', 'Classes 6 to 8'], ['c9_10', 'Classes 9 and 10'], ['c11_12', 'Classes 11 and 12']];
const STREAM_LABEL: Record<StreamKey, string> = { medical: 'Medical', engineering: 'Engineering', other: 'Other courses' };

/** The answers pre-filled from the profile: their home state as where they live and study, which they then correct. */
export function startAnswers(p: Profile): DomicileAnswers {
  if (p.domicile) return p.domicile;
  const h = p.homeState || undefined;
  return { lives: h, school: h ? { c1_5: h, c6_8: h, c9_10: h, c11_12: h } : {}, ownCert: undefined, parentCert: undefined };
}

function Place({ label, value, onChange, unsure, none }: { label: string; value?: string; onChange: (v?: string) => void; unsure?: string; none?: string }) {
  return (
    <label className="dc-field">
      <span>{label}</span>
      <select className="dc-select" value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{unsure ?? 'Pick a state'}</option>
        {none && <option value="-">{none}</option>}
        {PLACES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
    </label>
  );
}

/** The form. Done turns on once class 11-12 and the family's state are in; the rest can stay "not sure". */
function Questions({ start, onDone }: { start: DomicileAnswers; onDone: (a: DomicileAnswers) => void }) {
  const [a, setA] = useState<DomicileAnswers>(start);
  const set = (x: Partial<DomicileAnswers>) => setA((o) => ({ ...o, ...x }));
  const school = a.school ?? {};
  // Picking an earlier stage fills the later ones that are still empty, so most students answer once.
  const setStage = (k: keyof typeof school, v?: string) => {
    const next = { ...school, [k]: v };
    const i = STAGES.findIndex(([x]) => x === k);
    if (v) for (const [x] of STAGES.slice(i + 1)) if (!school[x]) next[x] = v;
    set({ school: next });
  };
  const cert = (v?: string) => (v === '-' ? [] : v ? [v] : undefined);
  const certVal = (v?: string[]) => (v ? (v[0] ?? '-') : undefined);
  const job = a.job;
  const parents = a.parentBorn ?? [];
  return (
    <div className="dc-form">
      <div className="dc-q"><h3><MapPinned size={17} /> Where were you born?</h3>
        <Place label="Your birthplace" value={a.born} onChange={(v) => set({ born: v })} unsure="Not sure" />
      </div>
      <div className="dc-q"><h3><Search size={17} /> Where did you study?</h3>
        <p className="muted small">The state of the school. If you're in class 11 or 12 now, pick where you'll pass class 12.</p>
        {STAGES.map(([k, label]) => <Place key={k} label={label} value={school[k]} onChange={(v) => setStage(k, v)} />)}
      </div>
      <div className="dc-q"><h3><HomeIc size={17} /> Where does your family live now?</h3>
        <Place label="State" value={a.lives} onChange={(v) => set({ lives: v })} />
        <span className="dc-sub">For how long?</span>
        <div className="chips">{YEARS.map(([n, l]) => <Chip key={n} label={l} active={a.livesYears === n} onClick={() => set({ livesYears: n })} />)}</div>
      </div>
      <div className="dc-q"><h3><MapPinned size={17} /> Where were your parents born?</h3>
        <Place label="Father" value={parents[0]} onChange={(v) => set({ parentBorn: [v ?? '', parents[1] ?? ''].filter(Boolean).length ? [v ?? '', parents[1] ?? ''] : undefined })} unsure="Not sure" />
        <Place label="Mother" value={parents[1]} onChange={(v) => set({ parentBorn: [parents[0] ?? '', v ?? ''].filter(Boolean).length ? [parents[0] ?? '', v ?? ''] : undefined })} unsure="Not sure" />
      </div>
      <div className="dc-q"><h3><FileCheck2 size={17} /> Domicile certificates</h3>
        <p className="muted small">A domicile, residence (niwas) or permanent resident certificate from a state.</p>
        <Place label="You have one from" value={certVal(a.ownCert)} onChange={(v) => set({ ownCert: cert(v) })} unsure="Not sure" none="I don't have one" />
        <Place label="Your father or mother has one from" value={certVal(a.parentCert)} onChange={(v) => set({ parentCert: cert(v) })} unsure="Not sure" none="Neither has one" />
      </div>
      <div className="dc-q"><h3><BadgeCheck size={17} /> Does a parent work for the government?</h3>
        <div className="chips">{JOBS.map(([k, l]) => <Chip key={k} label={l} active={job?.kind === k} onClick={() => set({ job: { kind: k } })} />)}</div>
        {job && (job.kind === 'state' || job.kind === 'ais') && <Place label={job.kind === 'state' ? "Which state's government?" : 'Cadre state'} value={job.cadre} onChange={(v) => set({ job: { ...job, cadre: v } })} />}
        {job && job.kind !== 'none' && <Place label="Posted in now" value={job.posted} onChange={(v) => set({ job: { ...job, posted: v } })} />}
        {job?.kind === 'defence' && <Place label="Home state given when they joined" value={job.hometown} onChange={(v) => set({ job: { ...job, hometown: v } })} unsure="Not sure" />}
      </div>
      <button className="btn btn-primary btn-block btn-lg dc-go" disabled={!answered(a)} onClick={() => onDone({ ...a, savedAt: new Date().toISOString() })}>See my home states</button>
      {!answered(a) && <p className="muted small center">Add where you study classes 11 and 12 and where your family lives.</p>}
    </div>
  );
}

const VERDICT: Record<StateResult['verdict'], { text: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'purple' }> = {
  yes: { text: 'You count now', tone: 'green' }, can: { text: 'With a certificate', tone: 'blue' }, limited: { text: 'Some seats only', tone: 'purple' },
  maybe: { text: 'Check', tone: 'amber' }, other: { text: 'Other ways only', tone: 'gray' }, open: { text: 'Open to all', tone: 'gray' }, no: { text: 'Outside student', tone: 'gray' },
};

function StateCard({ r, p, home }: { r: StateResult; p: Profile; home: boolean }) {
  const [open, setOpen] = useState(false);
  const v = VERDICT[r.verdict];
  const ways = r.routes.slice(0, open ? 9 : 2);
  return (
    <div className={`card dc-card v-${r.verdict}`}>
      <button className="dc-card-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><strong>{r.state}{home ? ' (your home state)' : ''}</strong>{r.term && <small className="muted">{r.term}</small>}</span>
        <Badge tone={v.tone}>{r.verdict === 'yes' && r.unsure ? 'Likely, confirm' : v.text}</Badge>
        <ChevronDown size={18} className={`dc-caret ${open ? 'up' : ''}`} />
      </button>
      {r.get && (
        <p className="dc-get">
          {r.verdict === 'yes' ? 'To be sure, ' : ''}{r.get.who === 'own' ? 'Get your own' : 'Have a parent get their'} {r.state} domicile certificate{r.get.sure ? ', which your family qualifies for' : ', which your family may qualify for'}.
          {r.get.note ? ` ${r.get.note}` : ' Ask the tehsil or e-District office what they need.'}
        </p>
      )}
      {r.verdict === 'maybe' && r.missing.length > 0 && <p className="dc-get">Add {r.missing.map((m) => FACT_ASK[m]).join(', ')} to check.</p>}
      {ways.map((w, i) => (
        <div className="dc-way" key={i}>
          {w.label && <b>{w.label}: </b>}{w.way}
          {w.proof && <small>Proof: {w.proof}</small>}
          {w.check && <small className="dc-check">{w.check}</small>}
        </div>
      ))}
      {open && r.others.length > 0 && (
        <div className="dc-others"><small className="muted">Other ways the app can't check, in case one fits you:</small><ul>{r.others.map((o) => <li key={o}>{o}</li>)}</ul></div>
      )}
      {open && <DomicileRuleBox state={r.state} p={{ stream: r.stream === 'medical' ? 'Medical' : r.stream === 'engineering' ? 'Engineering' : p.stream }} />}
    </div>
  );
}

export function DomicileCheck() {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  const [editing, setEditing] = useState(!answered(p.domicile));
  const [stream, setStream] = useState<StreamKey>(streamKey(p));
  const a = p.domicile;
  const results = useMemo(() => (a ? checkAll(a, p, stream) : []), [a, p.stream, stream]);

  const save = (x: DomicileAnswers) => {
    setState((s) => (s.profile ? { ...s, profile: applyToProfile(s.profile, x) } : s));
    setEditing(false);
    nav.toast('Saved. Your college lists now use these home states');
  };

  if (editing || !a) {
    return (
      <>
        <TopBar title="Home-state check" back />
        <div className="page">
          <div className="dc-hero static">
            <small>Domicile check</small>
            <strong>Which states count you as their student?</strong>
            <span>Most state colleges keep 85% of their seats for home-state students, often at much easier cutoffs. Answer a few questions and we'll check every state's rules.</span>
          </div>
          <Questions start={startAnswers(p)} onDone={save} />
        </div>
      </>
    );
  }

  const by = (v: StateResult['verdict'][]) => results.filter((r) => v.includes(r.verdict));
  const yes = by(['yes']);
  const can = by(['can']);
  const limited = by(['limited']);
  const check = by(['maybe', 'other']);
  const outside = by(['no']).length;
  const homeR = results.find((r) => r.state === p.homeState);
  const seats = STREAM_SEATS[stream];
  const names = (l: StateResult[]) => l.map((r) => r.state).join(', ');
  return (
    <>
      <TopBar title="Home-state check" back right={<button className="icon-btn" aria-label="Edit answers" onClick={() => setEditing(true)}><Pencil size={20} /></button>} />
      <div className="page">
        <div className="dc-hero static">
          <small>For {seats} seats</small>
          <strong>{yes.length ? `You count in ${yes.length} ${yes.length === 1 ? 'state' : 'states'}` : can.length ? 'You could count with a certificate' : 'No home-state seats found yet'}</strong>
          <span>{yes.length ? names(yes) : can.length ? names(can) : 'You compete for other-state and all-India seats. See below for what could change that.'}</span>
        </div>
        <div className="chips">{(['engineering', 'medical', 'other'] as const).map((k) => <Chip key={k} label={STREAM_LABEL[k]} active={stream === k} onClick={() => setStream(k)} />)}</div>
        {homeR && homeR.verdict !== 'yes' && homeR.verdict !== 'open' && (
          <p className="note">You chose {p.homeState} as your home state, but by its rules for {seats} seats you {homeR.verdict === 'can' ? 'need a domicile certificate first' : homeR.verdict === 'limited' ? 'get only some of its seats' : 'may not count there'}. See {p.homeState} below.</p>
        )}
        {stream === streamKey(p) && yes.length > 0 && <p className="dc-applied">Your college lists now count home-state seats in {[...new Set([p.homeState, ...(p.alsoHome ?? [])])].filter(Boolean).join(', ')}.</p>}
        {yes.length > 0 && <h3 className="dc-group">You count as a home-state student</h3>}
        {yes.map((r) => <StateCard key={r.state} r={r} p={p} home={r.state === p.homeState} />)}
        {can.length > 0 && <h3 className="dc-group">You could, with a domicile certificate</h3>}
        {can.map((r) => <StateCard key={r.state} r={r} p={p} home={r.state === p.homeState} />)}
        {limited.length > 0 && <h3 className="dc-group">Some seats only</h3>}
        {limited.map((r) => <StateCard key={r.state} r={r} p={p} home={r.state === p.homeState} />)}
        {check.length > 0 && <h3 className="dc-group">Worth checking</h3>}
        {check.map((r) => <StateCard key={r.state} r={r} p={p} home={r.state === p.homeState} />)}
        {stream === 'other' && by(['open']).length > 0 && <p className="muted small">{by(['open']).length} states have no home-state rule for these courses: anyone can apply there.</p>}
        <p className="muted small">In the other {outside} states you'd be an outside student: you can still take their open seats, private colleges and the all-India quota.</p>
        <button className="btn btn-soft btn-block" onClick={() => setEditing(true)}><Pencil size={16} /> Change my answers</button>
        <p className="fine">Rules are from each state's 2025-26 or 2026-27 brochures and education sites, and can change each year. Check the official brochure before you apply.</p>
      </div>
    </>
  );
}
