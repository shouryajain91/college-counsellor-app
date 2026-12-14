// Moving to a new phone (Dec 2026). Restore: the "I've used this app before" screen at the start, which gets the
// student's saved data back with their mobile number and the restore code from their old phone (or a WhatsApp code,
// when the server can send one). MovePhone: the part of My profile that shows that code.
import { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Smartphone } from 'lucide-react';
import { Card, Field, Section } from '../components/ui';
import { getSyncMeta, makeRestoreCode, restoreAccount, sendWhatsappCode, showCode, whatsappCodesOn, accountOf, type RestoreResult } from '../lib/sync';
import { useStore } from '../lib/store';

const WHY: Record<Exclude<RestoreResult, 'ok'>, string> = {
  badphone: 'Enter the 10-digit mobile number you used on your old phone.',
  nocode: 'Enter the 8-character restore code from My profile on your old phone.',
  wrong: "That code doesn't match this number. Check both and try again.",
  toomany: 'Too many tries for this number. Wait an hour and try again.',
  offline: "Couldn't reach the internet. Check your connection and try again.",
  server: 'Something went wrong on our side. Try again in a few minutes.',
};

export function Restore({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'code' | 'whatsapp'>('code');
  const [wa, setWa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { void whatsappCodesOn().then(setWa); }, []);

  const go = async () => {
    setBusy(true); setMsg(null);
    const r = await restoreAccount(phone, code, kind);
    setBusy(false);
    if (r === 'ok') onDone();
    else setMsg(kind === 'whatsapp' && r === 'nocode' ? 'Enter the 6-digit code we sent on WhatsApp.' : WHY[r]);
  };
  const sendWa = async () => {
    setBusy(true); setMsg(null);
    const r = await sendWhatsappCode(phone);
    setBusy(false);
    if (r === 'sent') { setKind('whatsapp'); setCode(''); setMsg('If this number has a saved account, a 6-digit code is on its way on WhatsApp.'); }
    else setMsg(r === 'badphone' ? WHY.badphone : r === 'toomany' ? WHY.toomany : r === 'offline' ? WHY.offline : "Couldn't send a WhatsApp code. Use your restore code instead.");
  };

  return (
    <div className="wizard">
      <div className="wizard-top">
        <button className="icon-btn" aria-label="Back" onClick={onBack}><ArrowLeft size={22} /></button>
      </div>
      <div className="wizard-body">
        <h1 className="q-title">Get your saved data back</h1>
        <p className="muted">Use the mobile number you gave on your old phone and the restore code shown in My profile there.</p>
        <Field label="Mobile number"><input inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" /></Field>
        <Field label={kind === 'code' ? 'Restore code (8 letters and numbers)' : 'WhatsApp code (6 digits)'}>
          <input value={code} autoCapitalize="characters" autoComplete="one-time-code" inputMode={kind === 'code' ? 'text' : 'numeric'} onChange={(e) => setCode(e.target.value)} placeholder={kind === 'code' ? 'ABCD 2345' : '123456'} />
        </Field>
        {msg && <Card><small>{msg}</small></Card>}
        {wa && kind === 'code' && <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => void sendWa()}>I don't have the code: send one on WhatsApp</button>}
        {kind === 'whatsapp' && <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => { setKind('code'); setCode(''); setMsg(null); }}>Use my restore code instead</button>}
        {!wa && <p className="fine">Lost the code? Your old phone still shows it in My profile, under "Move to a new phone".</p>}
      </div>
      <div className="wizard-foot">
        <button className="btn btn-primary btn-lg grow" disabled={busy || !phone.trim() || !code.trim()} onClick={() => void go()}>{busy ? 'Checking' : 'Get my data back'}</button>
      </div>
    </div>
  );
}

/** My profile: the restore code to write down before changing phones. */
export function MovePhone() {
  const s = useStore((x) => x);
  const acct = accountOf(s);
  const [code, setCode] = useState<string | undefined>(() => (acct && getSyncMeta().account === acct.id ? getSyncMeta().code : undefined));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const make = async () => {
    setBusy(true); setMsg(null);
    const r = await makeRestoreCode();
    setBusy(false);
    if (r.ok) setCode(r.code);
    else setMsg(r.why === 'offline' ? "Couldn't reach the internet. Try again when you're online." : r.why === 'noaccount' ? 'Add your mobile number first.' : 'Something went wrong. Try again in a few minutes.');
  };
  return (
    <Section title="Move to a new phone">
      {!acct && <p className="muted small">Add your mobile number above. Your colleges, lists and practice are then saved to your account, so you can get them back on a new phone.</p>}
      {acct && !code && (
        <>
          <p className="muted small">Your colleges, lists and practice are saved to your account. To get them on a new phone, you'll need a restore code.</p>
          <button className="btn btn-soft btn-block" disabled={busy} onClick={() => void make()}><KeyRound size={16} /> {busy ? 'Making your code' : 'Show my restore code'}</button>
        </>
      )}
      {acct && code && (
        <Card>
          <span className="ic-row"><Smartphone size={16} /><strong className="restore-code">{showCode(code)}</strong></span>
          <small className="muted">Save this code to move to a new phone. On the new phone, tap "I've used this app before" and enter your mobile number and this code. Don't share it: anyone with your number and this code can see your data.</small>
          <button className="link small" disabled={busy} onClick={() => void make()}>Make a new code (the old one stops working)</button>
        </Card>
      )}
      {msg && <p className="muted small">{msg}</p>}
    </Section>
  );
}
