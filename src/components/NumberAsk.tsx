// The end of the start: the mobile number, needed to go on (Shourya, 26 Dec), and one WhatsApp choice. The choice says
// what comes and how to stop it, so turning it on is the opt-in and nothing is asked a second time. It starts off.
import type { RefObject } from 'react';
import { BellRing, Check } from 'lucide-react';
import type { Profile } from '../lib/types';
import { PHONE_QUESTION, PhoneInput, WA_GET } from '../screens/questions';
import { WhyGet } from './ui';

export function NumberAsk({ p, set, box, get }: { p: Profile; set: (p: Profile) => void; box: RefObject<HTMLInputElement>; get: string }) {
  const on = !!p.whatsapp;
  return (
    <>
      <div className="es-block">
        <h2 className="es-label">Your mobile number</h2>
        <PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} box={box} />
        <WhyGet get={get} why={PHONE_QUESTION.why(p)} />
      </div>
      <button type="button" role="switch" aria-checked={on} className={`es-wa-card${on ? ' on' : ''}`}
        onClick={() => set({ ...p, whatsapp: !on, whatsappAt: on ? undefined : new Date().toISOString() })}>
        <span className="es-wa-ic"><BellRing size={20} aria-hidden /></span>
        <span className="es-wa-text"><strong>Get alerts on WhatsApp</strong><small>{WA_GET}</small></span>
        <span className="es-wa-tick">{on && <Check size={16} strokeWidth={3} aria-hidden />}</span>
      </button>
    </>
  );
}
