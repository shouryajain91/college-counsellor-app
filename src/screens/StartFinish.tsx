// The last screen of the start in CC v2: what is ready for this student in three quiet lines, then one choice, alerts on
// WhatsApp (which asks for the number right there) or exploring the app, with the disclaimer. It joins the "how we can
// help", "how should we keep you on track" and number screens (Shourya's sketch, 21 Dec; "what you get" felt too
// forceful, 26 Dec). Every figure is worked out from the student's own answers; nothing is made up.
import { useMemo, useState } from 'react';
import { ArrowRight, BellRing, CalendarClock, GraduationCap, ShieldAlert, Wallet } from 'lucide-react';
import { WhyGet } from '../components/ui';
import { cutoffsByCollege, data } from '../lib/data';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { examTimeline } from '../lib/notify';
import { hasAnyScore } from '../lib/predict';
import { evalAll } from '../lib/scholarships';
import { firstName } from '../lib/start';
import { routeInStream, streamInfo, streamOf } from '../lib/streams';
import type { Profile } from '../lib/types';
import { matches } from '../lib/why';
import { NameIfBlank, PHONE_QUESTION, PhoneInput, validPhone, WhatsAppConsent } from './questions';

export interface FinishProps { p: Profile; set: (p: Profile) => void; head: React.ReactNode; onFinish: (p: Profile) => void }
export const DISCLAIMER = 'This information is for guidance only. Please check the official sites, as we can\'t take responsibility for its accuracy.';
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

/** The next date of the exams the student picked. */
export function nextDate(p: Profile, today = todayISO()) {
  return Object.keys(p.scores).flatMap((e) => examTimeline(e)).filter((i) => i.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Colleges, dates and scholarships, one line each, from the student's own answers. */
export function readyLines(p: Profile, today = todayISO()): { key: string; Icon: typeof Wallet; text: string; sub: string }[] {
  const stream = streamOf(p);
  const inStream = data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream)));
  const home = inStream.filter((c) => c.state === p.homeState).length;
  const strong = hasAnyScore(p) ? matches(p).filter((x) => x.chance === 'Safe').length : 0;
  const next = nextDate(p, today);
  const sch = evalAll(p);
  const yes = sch.filter((r) => r.verdict === 'Eligible' && r.best).length;
  const maybe = sch.filter((r) => r.verdict === 'Possibly').length;
  return [
    { key: 'col', Icon: GraduationCap, text: strong ? `${fmt(strong)} colleges where your chances are strong` : `${fmt(inStream.length)} ${streamInfo(stream).label.toLowerCase()} colleges to explore`,
      sub: home ? `${fmt(home)} in ${p.homeState}, where home-state seats often close at easier ranks` : 'With fees, placements and every exam that leads there' },
    { key: 'date', Icon: CalendarClock, text: next ? next.title : 'Reminders for every form, exam and result', sub: next ? `Your next date: ${fmtDate(next.date)}${sureTag(next.conf)}. This phone will remind you` : 'On this phone, the day before and on the day' },
    { key: 'sch', Icon: Wallet, text: yes ? `${yes} scholarship${yes === 1 ? '' : 's'} you qualify for` : maybe ? `${maybe} scholarships you may qualify for` : 'Scholarships checked against your profile',
      sub: yes && maybe ? `And ${maybe} more to check with a few answers` : 'A few more answers under Scholarships settle it' },
  ];
}

export function StartFinish({ p, set, head, onFinish }: FinishProps) {
  const lines = useMemo(() => readyLines(p), [p.scores, p.homeState, p.category, p.stream]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wa, setWa] = useState(() => !!p.phone);
  const ok = validPhone(p.phone);
  const without = () => onFinish({ ...p, phone: undefined, whatsapp: undefined, whatsappAt: undefined });
  return (
    <div className="wizard pitch">
      {head}
      <div className="wizard-body" key="finish">
        <h1 className="q-title">You're all set{firstName(p) ? `, ${firstName(p)}` : ''}</h1>
        <div className="pitch-list calm">
          {lines.map((x) => (
            <div key={x.key} className="pitch-row">
              <span className="pitch-icon"><x.Icon size={17} /></span>
              <span className="pitch-text"><strong>{x.text}</strong><small>{x.sub}</small></span>
            </div>
          ))}
        </div>
        {!wa ? (
          <button className="pitch-choice pitch-wa" onClick={() => setWa(true)}>
            <span className="pitch-icon"><BellRing size={20} /></span>
            <span className="pitch-text"><strong>Get alerts on WhatsApp too</strong><small>Optional. Needs your mobile number, and you can add it any time.</small></span>
            <ArrowRight size={18} />
          </button>
        ) : (
          <div className="es-block es-wa">
            <h2 className="es-label">Your mobile number</h2>
            <WhyGet get="For WhatsApp alerts and answers from the counsellor." why={PHONE_QUESTION.why(p)} />
            <PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} />
            {ok && <NameIfBlank p={p} set={set} />}
            {ok && <WhatsAppConsent p={p} set={set} />}
          </div>
        )}
        <p className="pitch-disclaimer"><ShieldAlert size={16} /><span>{DISCLAIMER}</span></p>
      </div>
      <div className="wizard-foot">
        {wa && <button className="btn btn-ghost" onClick={without}>Skip</button>}
        <button className="btn btn-primary btn-lg grow" disabled={wa && !ok} onClick={() => (wa ? onFinish(p) : without())}>
          {wa ? (p.whatsapp ? 'Turn on alerts' : 'Save my number') : 'Explore the app'} <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
