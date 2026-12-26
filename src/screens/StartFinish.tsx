// The last screen of the start: the student's next date, and an optional mobile number. Nothing here is needed to go on.
import { ArrowRight, BellRing, ShieldCheck } from 'lucide-react';
import { WhyGet } from '../components/ui';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { examTimeline } from '../lib/notify';
import { firstName } from '../lib/start';
import type { Profile } from '../lib/types';
import { NameIfBlank, PHONE_QUESTION, PhoneInput, validPhone, WhatsAppConsent } from './questions';

export interface FinishProps { p: Profile; set: (p: Profile) => void; head: React.ReactNode; onFinish: (p: Profile) => void }

/** The next date of the exams the student picked. */
export function nextDate(p: Profile, today = todayISO()) {
  return Object.keys(p.scores).flatMap((e) => examTimeline(e)).filter((i) => i.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function StartFinish({ p, set, head, onFinish }: FinishProps) {
  const next = nextDate(p);
  const typed = (p.phone ?? '').replace(/\D/g, '').length > 0;
  const ok = validPhone(p.phone);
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
        <div className="es-block">
          <h2 className="es-label">Your mobile number <small>optional</small></h2>
          <WhyGet get="For answers from the counsellor, and alerts on WhatsApp if you want them. You can add it any time." why={PHONE_QUESTION.why(p)} />
          <PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} />
          {ok && <NameIfBlank p={p} set={set} />}
          {ok && <WhatsAppConsent p={p} set={set} />}
        </div>
        <p className="es-private"><ShieldCheck size={16} aria-hidden /><span>Without a number, your details stay on this phone.</span></p>
      </div>
      <div className="wizard-foot">
        <button className="btn btn-primary btn-lg grow" disabled={typed && !ok} onClick={() => onFinish(ok ? p : { ...p, phone: undefined, whatsapp: undefined, whatsappAt: undefined })}>
          See my colleges <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
