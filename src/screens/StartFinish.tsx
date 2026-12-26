// The last screen of the start in CC v2: the student's scholarships on one highlighted tile (Shourya, 26 Dec: "that is an
// hook for student to use app"), colleges and the next date in two quiet lines, then the mobile number, which is
// needed to go on, and one choice, alerts on WhatsApp, with the disclaimer. It joins the "how we can help",
// "how should we keep you on track" and number screens (Shourya's sketch, 21 Dec; "what you get" felt too forceful,
// 26 Dec). Every figure is worked out from the student's own answers; nothing is made up.
import { useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, GraduationCap, ShieldAlert, Wallet } from 'lucide-react';
import { NumberAsk } from '../components/NumberAsk';
import { cutoffsByCollege, data } from '../lib/data';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { phoneDigits, phoneNeed } from '../lib/phone';
import { hasAnyScore } from '../lib/predict';
import { namesADate } from '../lib/productStories';
import { examples, schemesFor } from '../lib/schemes';
import { firstName, nextDate } from '../lib/start';
import { routeInStream, streamInfo, streamOf } from '../lib/streams';
import type { Profile } from '../lib/types';
import { matches } from '../lib/why';

export type StartAt = 'home' | 'scholarships';
export interface FinishProps { p: Profile; set: (p: Profile) => void; head: React.ReactNode; onFinish: (p: Profile, at?: StartAt) => void }
export const DISCLAIMER = 'This information is for guidance only. Please check the official sites, as we can\'t take responsibility for its accuracy.';
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

/** Colleges and dates, one quiet line each, from the student's own answers. */
export function readyLines(p: Profile, today = todayISO()): { key: string; Icon: typeof Wallet; text: string }[] {
  const stream = streamOf(p);
  const inStream = data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream)));
  const home = inStream.filter((c) => c.state === p.homeState).length;
  const strong = hasAnyScore(p) ? matches(p).filter((x) => x.chance === 'Safe').length : 0;
  const next = nextDate(p, today);
  return [
    { key: 'col', Icon: GraduationCap, text: strong ? `${fmt(strong)} colleges where your chances are strong` : `${fmt(inStream.length)} ${streamInfo(stream).label.toLowerCase()} colleges${home ? `, ${fmt(home)} in ${p.homeState}` : ' to explore'}` },
    { key: 'date', Icon: CalendarClock, text: next ? `Next: ${next.title}${namesADate(next.title) ? '' : `, ${fmtDate(next.date)}`}${sureTag(next.conf)}` : 'Reminders for every form, exam and result' },
  ];
}

/** The scholarships tile's words. The count is the one on the Scholarships page it opens. */
export function schemeHook(p: Profile): { n: number; head: string; sub: string; list: { amount: string; name: string }[] } {
  const x = schemesFor(p);
  const n = x.yes.length + x.maybe.length;
  const more = x.atColleges > 0 ? ` Colleges give ${fmt(x.atColleges)} more of their own.` : '';
  if (!n) return { n: data.scholarships.length, head: 'scholarships to check', sub: `Add your family income and marks, and we show the ones you can get.${more}`, list: [] };
  return {
    n, head: `scholarship${n === 1 ? '' : 's'} could be yours`, list: examples(x, p),
    sub: `A few answers, like your family income, settle which.${more}`,
  };
}

export function StartFinish({ p, set, head, onFinish }: FinishProps) {
  const lines = useMemo(() => readyLines(p), [p.scores, p.homeState, p.category, p.stream]); // eslint-disable-line react-hooks/exhaustive-deps
  const sch = useMemo(() => schemeHook(p), [p.scores, p.homeState, p.category, p.stream]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLInputElement>(null);
  // Tapping the tile before the number is in keeps where the student wants to go, and takes them to the number first.
  const [at, setAt] = useState<StartAt>('home');
  const need = phoneNeed(p.phone);
  const go = (to: StartAt) => { setAt(to); if (need) box.current?.focus(); else onFinish({ ...p, phone: phoneDigits(p.phone) }, to); };
  return (
    <div className="wizard pitch">
      {head}
      <div className="wizard-body" key="finish">
        <h1 className="q-title">You're all set{firstName(p) ? `, ${firstName(p)}` : ''}</h1>
<<<<<<< HEAD
        <button type="button" className="sch-hook" onClick={() => go('scholarships')}>
          <span className="sch-hook-n"><strong>{fmt(sch.n)}</strong> {sch.head} <Wallet size={24} aria-hidden /></span>
          {sch.list.length > 0 && (
            <span className="sch-hook-list">
              {sch.list.map((x) => <span key={x.name}><strong>{x.amount}</strong><small>{x.name}</small></span>)}
            </span>
          )}
          <small className="sch-hook-sub">{sch.sub}</small>
          <span className="sch-hook-go">See my scholarships <ArrowRight size={17} aria-hidden /></span>
        </button>
        <div className="pitch-list calm">
          {lines.map((x) => (
            <div key={x.key} className="pitch-row">
              <span className="pitch-icon"><x.Icon size={17} /></span>
              <span className="pitch-text"><strong>{x.text}</strong></span>
            </div>
          ))}
        </div>
        <NumberAsk p={p} set={set} box={box} get={at === 'scholarships' ? 'Add your number and your scholarships open.' : 'So the counsellor can answer you.'} />
        <p className="pitch-disclaimer"><ShieldAlert size={16} /><span>{DISCLAIMER}</span></p>
=======
        {next && (
          <div className="es-next">
            <span className="es-next-ic"><BellRing size={20} aria-hidden /></span>
            <span><small>Your next date</small><strong>{next.title}</strong><small>{fmtDate(next.date)}{sureTag(next.conf)}</small></span>
          </div>
        )}
        <p className="q-hint">This phone will remind you the day before and on the day.</p>
        <NumberAsk p={p} set={set} box={box} get="So the counsellor can answer you." />
>>>>>>> easy-start
      </div>
      <div className="wizard-foot">
        <button className={`btn btn-primary btn-lg grow${need ? ' es-need' : ''}`} onClick={() => go(at)}>
          {need ?? <>{at === 'scholarships' ? 'See my scholarships' : 'Explore the app'} <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
