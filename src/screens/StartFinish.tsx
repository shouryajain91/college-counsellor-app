// The last screen of the start: the student's next date, and one choice, alerts on WhatsApp, which asks for the number
// right there. Nothing here is needed to go on.
import { useState } from 'react';
import { ArrowRight, BellRing, ShieldCheck } from 'lucide-react';
import { WaAsk } from '../components/WaAsk';
import { fmtDate, sureTag } from '../lib/format';
import { phoneNeed } from '../lib/phone';
import { firstName, nextDate } from '../lib/start';
import type { Profile } from '../lib/types';
import { waOptIn } from './questions';

export interface FinishProps { p: Profile; set: (p: Profile) => void; head: React.ReactNode; onFinish: (p: Profile) => void }

export function StartFinish({ p, set, head, onFinish }: FinishProps) {
  const next = nextDate(p);
  const [wa, setWa] = useState(() => !!p.phone);
  const need = wa ? phoneNeed(p.phone) : null;
  const without = () => onFinish({ ...p, phone: undefined, whatsapp: undefined, whatsappAt: undefined });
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
        <WaAsk p={p} set={set} open={wa} onOpen={() => setWa(true)} />
        <p className="es-private"><ShieldCheck size={16} aria-hidden /><span>Without a number, your details stay on this phone.</span></p>
      </div>
      <div className="wizard-foot">
        {wa && <button className="btn btn-ghost" onClick={without}>Skip</button>}
        <button className={`btn btn-primary btn-lg grow${need ? ' es-need' : ''}`} disabled={!!need} onClick={() => (wa ? onFinish(waOptIn(p)) : without())}>
          {need ?? <>{wa ? 'Turn on alerts' : 'See my colleges'} <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
