// CC v2 onboarding after the basic questions (Shourya's sketch, 21 Dec): what the student gets, what they could miss
// out on, then a choice between alerts on WhatsApp and exploring the app, with a disclaimer; the mobile number step
// comes only on the WhatsApp path. Every figure is worked out from the student's own answers; nothing is made up.
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BellRing, BookOpenCheck, CalendarClock, ChevronDown, Compass, GraduationCap, Route, ShieldAlert, Wallet } from 'lucide-react';
import { Progress } from '../components/ui';
import { cutoffsByCollege, data, examByName } from '../lib/data';
import { fmtDate, todayISO } from '../lib/format';
import { daysBetween, mainExam } from '../lib/homePlan';
import { examTimeline } from '../lib/notify';
import { hasAnyScore } from '../lib/predict';
import { describeTier, evalAll } from '../lib/scholarships';
import { examsOf, routeInStream, streamInfo, streamOf } from '../lib/streams';
import type { Profile } from '../lib/types';
import { matches } from '../lib/why';
import { ALERTS_QUESTION } from './questions';

export const PITCH_STEPS = 4;
export const DISCLAIMER = 'This information is for guidance only. Please check the official sites, as we can\'t take responsibility for its accuracy.';

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

interface Pair { key: string; Icon: typeof Wallet; get: string; getMore: string; miss: string; missMore: string }

/** The five promises, each with what the student gets and what they could miss, from their own answers. */
export function pitchPairs(p: Profile, today = todayISO()): Pair[] {
  const stream = streamOf(p);
  const info = streamInfo(stream);
  const picked = Object.keys(p.scores ?? {});
  const main = mainExam(p);

  const sch = evalAll(p);
  const yes = sch.filter((r) => r.verdict === 'Eligible' && r.best);
  const maybe = sch.filter((r) => r.verdict === 'Possibly').length;
  const schGet = yes.length ? `You already qualify for ${yes.length} scholarship${yes.length === 1 ? '' : 's'}${maybe ? `, and may qualify for ${maybe} more` : ''}.`
    : maybe ? `You may qualify for ${maybe} scholarships. A few more answers settle it.` : 'Every scholarship we know of, checked against your profile.';
  const schMore = yes.length ? `For example ${yes[0].s.name}: ${describeTier(yes[0].best!.tier)}.` : 'We also show what each college costs you after scholarships.';

  const inStream = data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream)));
  const home = p.homeState ? inStream.filter((c) => c.state === p.homeState).length : 0;
  const strong = hasAnyScore(p) ? matches(p).filter((x) => x.chance === 'Safe').length : 0;
  const colGet = strong ? `${fmt(strong)} colleges where your chances are strong, from last year's cutoffs.` : `${fmt(inStream.length)} ${info.label.toLowerCase()} colleges checked against your rank once you have it.`;
  const colMore = home ? `${fmt(home)} of them are in ${p.homeState}, where home-state seats often close at easier ranks.` : 'Each college shows why it fits you, its fees and every exam that leads there.';

  const dates = [...new Set([...picked, main])].flatMap((e) => examTimeline(e)).filter((i) => i.date >= today && i.kind === 'apply_close').sort((a, b) => a.date.localeCompare(b.date));
  const first = dates[0];
  const dateGet = first ? `Reminders before every date. Next: ${first.title}, ${fmtDate(first.date)}.` : 'Reminders before every form, exam, result and counselling date.';
  const dateMore = dates.length > 1 ? `${dates.length} application deadlines for your exams in the months ahead.` : 'Dates come from official sites, and expected dates are marked as expected.';

  const others = examsOf(stream).filter((e) => !picked.includes(e) && examByName.has(e));
  const routeGet = others.length ? `${others.length} more ${info.label.toLowerCase()} exams that could open other colleges for you.` : 'Every way into each college: state quota, other exams and college tests.';
  const routeMore = `${others.slice(0, 3).join(', ')}${others.length > 3 ? ' and more' : ''}${p.homeState ? `. Plus the ${p.homeState} quota for home-state students.` : '.'}`;

  const day = examByName.get(main)?.examDate;
  const d = day && day >= today ? daysBetween(day, today) : null;
  const prepGet = d != null ? `${fmt(d)} days to ${main}. Ten questions a day is ${fmt(d * 10)} questions before it.` : `Daily practice for ${main}, with full solutions.`;

  return [
    { key: 'sch', Icon: Wallet, get: schGet, getMore: schMore, miss: 'Paying more than you need to.', missMore: 'Many students never apply for schemes they qualify for, and pay full fees for a seat that could cost much less.' },
    { key: 'col', Icon: GraduationCap, get: colGet, getMore: colMore, miss: 'Ending up at a lower-ranked college than you could get.', missMore: 'Students who don\'t know their chances often settle early, or skip colleges where their rank was enough.' },
    { key: 'date', Icon: CalendarClock, get: dateGet, getMore: dateMore, miss: 'Losing a college because its form closed.', missMore: 'Every exam and college has its own last date. Once it passes, those seats are shut for the year.' },
    { key: 'route', Icon: Route, get: routeGet, getMore: routeMore, miss: 'Missing easier ways into your dream college.', missMore: 'State quota, other exams and applying early each open seats that one exam alone does not.' },
    { key: 'prep', Icon: BookOpenCheck, get: prepGet, getMore: 'Practice for your exams, with your progress and weak topics.', miss: 'Falling behind others who practise more.', missMore: `Others taking ${main} are practising every day. A little every day adds up before the exam.` },
  ];
}

function PairCard({ Icon, title, more, tone }: { Icon: typeof Wallet; title: string; more: string; tone: 'get' | 'miss' }) {
  const [open, setOpen] = useState(false);
  return (
    <button className={`pitch-card pitch-${tone}${open ? ' pitch-open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open}>
      <span className="pitch-icon"><Icon size={18} /></span>
      <span className="pitch-text"><strong>{title}</strong>{open && <small>{more}</small>}</span>
      <ChevronDown size={16} className="pitch-chev" />
    </button>
  );
}

/** step 0: what you get, 1: what you could miss, 2: alerts or explore, 3: number and alerts. */
export function OnboardingPitch({ step, draft, setDraft, total, done, onStep, onBack, onFinish }: {
  step: number; draft: Profile; setDraft: (p: Profile) => void; total: number; done: number;
  onStep: (n: number) => void; onBack: () => void; onFinish: () => void;
}) {
  const pairs = useMemo(() => pitchPairs(draft), [draft]);
  const first = draft.name.trim().split(' ')[0];
  const head = (
    <div className="wizard-top">
      <button className="icon-btn" aria-label="Back" onClick={() => (step === 0 ? onBack() : onStep(step - 1))}><ArrowLeft size={22} /></button>
      <Progress value={(done + step + 1) / total} />
      <span className="step-count">{done + step + 1}/{total}</span>
    </div>
  );

  if (step === 0 || step === 1) {
    const get = step === 0;
    return (
      <div className="wizard pitch">
        {head}
        <div className="wizard-body" key={step}>
          <div className={`pitch-hero ${get ? 'pitch-get' : 'pitch-miss'}`}>
            <small>{get ? `Worked out for you${first ? `, ${first}` : ''}` : 'Without the right help'}</small>
            <h1>{get ? 'What you get' : 'What students often miss'}</h1>
          </div>
          <div className="pitch-list">
            {pairs.map((x) => <PairCard key={x.key} Icon={x.Icon} title={get ? x.get : x.miss} more={get ? x.getMore : x.missMore} tone={get ? 'get' : 'miss'} />)}
          </div>
          <p className="muted small">Tap any card for more.</p>
        </div>
        <div className="wizard-foot">
          <button className="btn btn-primary btn-lg grow" onClick={() => onStep(step + 1)}>{get ? 'And what could go wrong?' : 'Don\'t let that happen'} <ArrowRight size={18} /></button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="wizard pitch">
        {head}
        <div className="wizard-body" key={step}>
          <div className="pitch-hero pitch-get"><small>Last step</small><h1>How should we keep you on track?</h1></div>
          <button className="pitch-choice pitch-wa" onClick={() => onStep(3)}>
            <span className="pitch-icon"><BellRing size={20} /></span>
            <span className="pitch-text"><strong>Get alerts on WhatsApp</strong><small>Before every form, exam, result and counselling date. Needs your mobile number.</small></span>
            <ArrowRight size={18} />
          </button>
          <button className="pitch-choice pitch-app" onClick={onFinish}>
            <span className="pitch-icon"><Compass size={20} /></span>
            <span className="pitch-text"><strong>Explore the app</strong><small>Start now. You can add your number for alerts any time from My profile.</small></span>
            <ArrowRight size={18} />
          </button>
          <p className="pitch-disclaimer"><ShieldAlert size={16} /><span>{DISCLAIMER}</span></p>
        </div>
      </div>
    );
  }

  return (
    <div className="wizard pitch">
      {head}
      <div className="wizard-body" key={step}>
        <h1 className="q-title">{ALERTS_QUESTION.title(draft)}</h1>
        <p className="muted">Your number lets you get WhatsApp alerts and use the online counsellor.</p>
        <div className="q-input">{ALERTS_QUESTION.render(draft, setDraft)}</div>
        <p className="pitch-disclaimer"><ShieldAlert size={16} /><span>{DISCLAIMER}</span></p>
      </div>
      <div className="wizard-foot">
        <button className="btn btn-ghost" onClick={() => { setDraft({ ...draft, phone: undefined, whatsapp: false, whatsappAt: undefined }); onFinish(); }}>Skip</button>
        <button className="btn btn-primary btn-lg grow" disabled={!ALERTS_QUESTION.valid(draft) || !draft.whatsapp} onClick={onFinish}>Turn on alerts <ArrowRight size={18} /></button>
      </div>
    </div>
  );
}
