// The one WhatsApp choice at the end of the start (Shourya, 26 Dec: "no need for one more consent"). The card says what
// comes and how to stop it, so tapping it and saving a number is the opt-in; nothing is asked a second time.
import { ArrowRight, BellRing } from 'lucide-react';
import type { Profile } from '../lib/types';
import { PHONE_QUESTION, PhoneInput, WA_GET } from '../screens/questions';
import { WhyGet } from './ui';

export function WaAsk({ p, set, open, onOpen }: { p: Profile; set: (p: Profile) => void; open: boolean; onOpen: () => void }) {
  const head = (
    <>
      <span className="es-wa-ic"><BellRing size={20} aria-hidden /></span>
      <span className="es-wa-text"><strong>Get alerts on WhatsApp {!open && <small>optional</small>}</strong><small>{WA_GET}</small></span>
    </>
  );
  if (!open) return <button type="button" className="es-wa-card" onClick={onOpen}>{head}<ArrowRight size={18} aria-hidden /></button>;
  return (
    <div className="es-wa-card on">
      <div className="es-wa-head">{head}</div>
      <PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} focus={!p.phone} label="Your WhatsApp number" />
      <WhyGet get="The same number gets you answers from the counsellor in the app." why={PHONE_QUESTION.why(p)} />
    </div>
  );
}
