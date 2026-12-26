// The last screen of the start: the student's next date, their mobile number, and one choice, alerts on WhatsApp.
import { useRef } from 'react';
import { ArrowRight, BellRing } from 'lucide-react';
import { NumberAsk } from '../components/NumberAsk';
import { fmtDate, sureTag } from '../lib/format';
import { phoneDigits, phoneNeed } from '../lib/phone';
import { firstName, nextDate } from '../lib/start';
import type { Profile } from '../lib/types';

export interface FinishProps { p: Profile; set: (p: Profile) => void; head: React.ReactNode; onFinish: (p: Profile) => void }

export function StartFinish({ p, set, head, onFinish }: FinishProps) {
  const next = nextDate(p);
  const box = useRef<HTMLInputElement>(null);
  const need = phoneNeed(p.phone);
  return (
    <div className="wizard">
      {head}
      <div className="wizard-body" key="finish">
        <h1 className="q-title">You're all set{firstName(p) ? `, ${firstName(p)}` : ''}</h1>
        {next && (
          <div className="es-next">
            <span className="es-next-ic"><BellRing size={20} aria-hidden /></span>
            <span><small>Your next date</small><strong>{next.title}</strong><small>{fmtDate(next.date)}{sureTag(next.conf)}</small></span>
          </div>
        )}
        <p className="q-hint">This phone will remind you the day before and on the day.</p>
        <NumberAsk p={p} set={set} box={box} get="For answers from the counsellor, and to get your colleges back on a new phone." />
      </div>
      <div className="wizard-foot">
        {/* Not switched off while the number is short: it says what is missing, and a tap goes to the box. */}
        <button className={`btn btn-primary btn-lg grow${need ? ' es-need' : ''}`} onClick={() => (need ? box.current?.focus() : onFinish({ ...p, phone: phoneDigits(p.phone) }))}>
          {need ?? <>See my colleges <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
