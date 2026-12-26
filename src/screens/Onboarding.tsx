import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, GraduationCap, MessageCircle, Search, Wallet } from 'lucide-react';
import { Progress } from '../components/ui';
import { cutoffsByCollege, data } from '../lib/data';
import { routeInStream, streamOf } from '../lib/streams';
import { missing, restAsk, resumeStart, startSteps, type Asked } from '../lib/start';
import { getState, setState, useStore } from '../lib/store';
import { getUi, setUi } from '../lib/ui';
import type { Profile } from '../lib/types';
import { Demo } from './Demo';
import { Restore } from './Restore';
import { StartFinish, type StartAt } from './StartFinish';
import { ExamsStep, PlaceStep, ScoresStep, YouStep } from './StartSteps';
import { emptyProfile } from './questions';

/** Tabs that explain themselves in one line on the student's first visit (App.tsx), in place of a guide over Home. */
export const TIP_TABS = ['colleges', 'exams', 'scholarships', 'prep'];

/** The start: a welcome, three screens of taps (lib/start.ts), then an optional number. */
export function Onboarding({ onAdmin, onDone, onRestored }: { onAdmin: () => void; onDone: (at?: StartAt) => void; onRestored?: () => void }) {
  // Carry on from the same screen if the app was closed part-way.
  const [saved] = useState(() => resumeStart(getUi().onboarding));
  const [step, setStep] = useState(saved?.step ?? -1);
  const [draft, setDraft] = useState<Profile>(() => saved?.draft ?? emptyProfile());
  const [asked, setAsked] = useState<Asked>(saved?.asked ?? {});
  const [finding, setFinding] = useState(false);
  const [opens, setOpens] = useState<StartAt>('home');
  const [demo, setDemo] = useState(false);
  const [restore, setRestore] = useState(false);
  // Admin sign-in is hidden from students: seven quick taps on the badge opens it.
  const taps = useRef({ n: 0, at: 0 });
  const tapBadge = () => {
    const now = Date.now();
    taps.current = { n: now - taps.current.at < 1500 ? taps.current.n + 1 : 1, at: now };
    if (taps.current.n >= 7) { taps.current = { n: 0, at: 0 }; onAdmin(); }
  };
  useEffect(() => { if (!finding) setUi({ onboarding: step >= 0 ? { step, draft, asked, v: 2 } : undefined }); }, [step, draft, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every screen starts at the top, so the question itself is never scrolled out of view (tester, 21 Dec).
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [step]);
  const trialDays = useStore((x) => x.settings.trialDays);

  useEffect(() => {
    if (!finding) return;
    const t = setTimeout(() => {
      // Every picked exam becomes a follow, so its dates come as reminders; each can be turned off under Alerts.
      const follows = Object.keys(draft.scores);
      setUi({ onboarding: undefined, tips: TIP_TABS });
      setState((s) => ({ ...s, profile: { ...draft, name: draft.name.trim() }, follows: { ...s.follows, exams: [...new Set([...s.follows.exams, ...follows])] } }));
      // They just chose to go on without a number, so Home leaves it for a couple of days.
      // Someone who opened the scholarships tile hasn't answered that choice, so Home still offers it.
      if (!draft.phone && opens === 'home') restAsk('home', 2);
      onDone(opens);
    }, 900);
    return () => clearTimeout(t);
  }, [finding]); // eslint-disable-line react-hooks/exhaustive-deps

  if (finding && opens === 'scholarships') {
    return (
      <div className="finding">
        <div className="pulse"><Wallet size={40} /></div>
        <h2>Opening your scholarships</h2>
        <p className="muted">Matched to your state, category and exams. Going back takes you to Home.</p>
      </div>
    );
  }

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
      setUi({ onboarding: undefined, tips: undefined });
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
          <p>Tell us a little, and see where you can get in and why.</p>
        </div>
        <ul className="features es-features">
          <li><span><Search size={18} /></span>Colleges matched to you, with reasons</li>
          <li><span><Bell size={18} /></span>Reminders for every exam and counselling date</li>
          <li><span><Wallet size={18} /></span>Scholarships you qualify for</li>
          <li><span><MessageCircle size={18} /></span>A counsellor to chat with any time</li>
        </ul>
        <div className="welcome-cta">
          <button className="btn btn-primary btn-block btn-lg" onClick={() => setStep(0)}>Get started <ArrowRight size={18} /></button>
          <div className="es-links">
            <button className="link" onClick={() => setDemo(true)}>See an example</button>
            <button className="link" onClick={() => setRestore(true)}>I've used this app before</button>
          </div>
          <p className="fine">Three quick screens, mostly taps. Everything is free for {trialDays} days.</p>
        </div>
      </div>
    );
  }

  const steps = startSteps(draft);
  const at = Math.min(step, steps.length - 1);
  const name = steps[at];
  const head = (
    <div className="wizard-top">
      <button className="icon-btn" aria-label="Back" onClick={() => setStep(at - 1)}><ArrowLeft size={22} /></button>
      <Progress value={(at + 1) / steps.length} />
      <span className="step-count">{at + 1}/{steps.length}</span>
    </div>
  );
  if (name === 'finish') return <StartFinish p={draft} set={setDraft} head={head} onFinish={(p, at = 'home') => { setDraft(p); setOpens(at); setFinding(true); }} />;

  const need = missing(name, draft, asked);
  const props = { p: draft, set: setDraft, asked, tap: (a: Asked) => setAsked({ ...asked, ...a }) };
  return (
    <div className="wizard">
      {head}
      <div className="wizard-body" key={name}
        onFocus={(e) => { const t = e.target; if (t instanceof HTMLInputElement && t.type !== 'checkbox') setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }}>
        {name === 'you' && <YouStep {...props} />}
        {name === 'place' && <PlaceStep {...props} />}
        {name === 'exams' && <ExamsStep {...props} />}
        {name === 'scores' && <ScoresStep {...props} />}
      </div>
      <div className="wizard-foot">
        {name === 'scores' && <button className="btn btn-ghost" onClick={() => setStep(at + 1)}>Skip</button>}
        <button className={`btn btn-primary btn-lg grow${need ? ' es-need' : ''}`} disabled={!!need} onClick={() => setStep(at + 1)}>
          {need ?? <>Continue <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
