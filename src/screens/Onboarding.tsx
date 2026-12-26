import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, GraduationCap, MessageCircle, Search, Sparkles, Wallet } from 'lucide-react';
import { Progress, WhyGet } from '../components/ui';
import { cutoffsByCollege, data } from '../lib/data';
import { routeInStream, streamOf } from '../lib/streams';
import { getState, setState, useStore } from '../lib/store';
import { getUi, setUi } from '../lib/ui';
import type { Profile } from '../lib/types';
import { Demo } from './Demo';
import { Restore } from './Restore';
import { emptyProfile, useQuestions, whatYouGet } from './questions';
import { NEW_UX } from '../lib/newUx';
import { OnboardingPitch, PITCH_STEPS } from './OnboardingPitch';

export function Onboarding({ onAdmin, onDone, onRestored }: { onAdmin: () => void; onDone: () => void; onRestored?: () => void }) {
  // Carry on from the same question if the app was closed part-way.
  const [step, setStep] = useState(() => getUi().onboarding?.step ?? -1);
  const [draft, setDraft] = useState<Profile>(() => getUi().onboarding?.draft ?? emptyProfile());
  const [finding, setFinding] = useState(false);
  const [demo, setDemo] = useState(false);
  const [restore, setRestore] = useState(false);
  // Admin sign-in is hidden from students: seven quick taps on the badge opens it.
  const taps = useRef({ n: 0, at: 0 });
  const tapBadge = () => {
    const now = Date.now();
    taps.current = { n: now - taps.current.at < 1500 ? taps.current.n + 1 : 1, at: now };
    if (taps.current.n >= 7) { taps.current = { n: 0, at: 0 }; onAdmin(); }
  };
  useEffect(() => { if (!finding) setUi({ onboarding: step >= 0 ? { step, draft } : undefined }); }, [step, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every question starts at the top, so the question itself is never scrolled out of view (tester, 21 Dec).
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [step]);
  const trialDays = useStore((x) => x.settings.trialDays);
  const allQs = useQuestions(draft, { onboarding: true });
  // CC v2: the number step moves to the end of the pitch (OnboardingPitch), and only on the WhatsApp path.
  const qs = NEW_UX ? allQs.filter((q) => q.id !== 'alerts') : allQs;

  useEffect(() => {
    if (!finding) return;
    const t = setTimeout(() => {
      // Every picked exam becomes a follow, except any the student unticked in the alerts step.
      const { alertsOff, ...profile } = draft;
      const follows = Object.keys(draft.scores).filter((e) => !(alertsOff ?? []).includes(e));
      setUi({ onboarding: undefined, tour: 0 });
      setState((s) => ({ ...s, profile: { ...profile, name: draft.name.trim() }, follows: { ...s.follows, exams: [...new Set([...s.follows.exams, ...follows])] } }));
      onDone();
    }, 1400);
    return () => clearTimeout(t);
  }, [finding]); // eslint-disable-line react-hooks/exhaustive-deps

  if (finding) {
    return (
      <div className="finding">
        <div className="pulse"><GraduationCap size={40} /></div>
        <h2>Finding colleges for you</h2>
        <p className="muted">Checking {data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, streamOf(draft)))).length} {streamOf(draft).toLowerCase()} colleges against last year's cutoffs…</p>
      </div>
    );
  }

  if (step < 0 && restore) {
    return <Restore onBack={() => setRestore(false)} onDone={() => {
      setRestore(false);
      setUi({ onboarding: undefined, tour: 'done' });
      if (getState().profile) (onRestored ?? onDone)(); else setStep(0);
    }} />;
  }

  if (step < 0 && demo) return <Demo onDone={() => { setDemo(false); setStep(0); }} />;

  if (step < 0) {
    return (
      <div className="welcome">
        <div className="welcome-hero">
          <div className="hero-badge" onClick={tapBadge}><GraduationCap size={30} /></div>
          <h1>Find the college that fits you</h1>
          <p>Your rank, your budget, your state. We show where you can get in, and why.</p>
        </div>
        <ul className="features">
          <li><span><Search size={18} /></span>Colleges matched to your rank, with reasons</li>
          <li><span><Bell size={18} /></span>Reminders for every exam and counselling date</li>
          <li><span><Wallet size={18} /></span>Scholarships you qualify for</li>
          <li><span><MessageCircle size={18} /></span>A counsellor to chat with any time</li>
        </ul>
        <div className="welcome-cta">
          <button className="btn btn-primary btn-block btn-lg" onClick={() => setDemo(true)}>See how it works <ArrowRight size={18} /></button>
          <button className="btn btn-ghost btn-block" onClick={() => setStep(0)}>Skip and start</button>
          <button className="btn btn-ghost btn-block" onClick={() => setRestore(true)}>I've used this app before</button>
          <p className="fine">Takes about 2 minutes. We need these answers to show the colleges you can actually get into. Everything is free for {trialDays} days.</p>
        </div>
      </div>
    );
  }

  if (NEW_UX && step >= qs.length) {
    return <OnboardingPitch step={step - qs.length} draft={draft} setDraft={setDraft} total={qs.length + PITCH_STEPS} done={qs.length}
      onStep={(n) => setStep(qs.length + n)} onBack={() => setStep(qs.length - 1)} onFinish={() => setFinding(true)} />;
  }

  const q = qs[Math.min(step, qs.length - 1)];
  const last = step >= qs.length - 1;
  const next = () => (last ? (NEW_UX ? setStep(qs.length) : setFinding(true)) : setStep(step + 1));

  return (
    <div className="wizard">
      <div className="wizard-top">
        <button className="icon-btn" aria-label="Back" onClick={() => setStep(step - 1)}><ArrowLeft size={22} /></button>
        <Progress value={(step + 1) / (qs.length + (NEW_UX ? PITCH_STEPS : 0))} />
        <span className="step-count">{step + 1}/{qs.length + (NEW_UX ? PITCH_STEPS : 0)}</span>
      </div>
      <div className="wizard-body" key={q.id}
        onFocus={(e) => { const t = e.target; if (t instanceof HTMLInputElement && t.type !== 'checkbox') setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }}>
        <h1 className="q-title">{q.title(draft)}</h1>
        <WhyGet why={q.why(draft)} get={whatYouGet(q, draft)} />
        <div className="q-input">{q.render(draft, setDraft)}</div>
      </div>
      <div className="wizard-foot">
        {q.optional && <button className="btn btn-ghost" onClick={next}>Skip</button>}
        <button className="btn btn-primary btn-lg grow" disabled={!q.valid(draft)} onClick={next}>
          {last && !NEW_UX ? <><Sparkles size={18} /> See my colleges</> : <>Continue <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
