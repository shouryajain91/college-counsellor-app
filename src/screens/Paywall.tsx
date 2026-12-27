import { useState } from 'react';
import { Check, Crown } from 'lucide-react';
import { TopBar, useNav } from '../components/ui';
import { inr } from '../lib/format';
import { activateDemoPremium, FEATURE_COPY, planStatus, type Feature } from '../lib/plan';
import { setState, useStore } from '../lib/store';

const HEAD: Record<string, string> = {
  predictor: 'See your chances at every college',
  scholarshipPredictor: 'Find scholarships you qualify for',
  search: "You've used today's free searches",
  chat: "You've used today's free chats",
  alerts: 'Follow every exam and college',
  trial: 'Keep everything after your trial',
  free: 'Unlock everything',
};

export function Paywall({ reason }: { reason?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const [plan, setPlan] = useState<'monthly' | 'yearly'>('yearly');
  const { priceMonthly, priceYearly } = s.settings;
  const saving = Math.max(0, Math.round(100 - (priceYearly / (priceMonthly * 12)) * 100));

  const buy = () => {
    setState((x) => activateDemoPremium(x, plan));
    nav.toast('Premium is on (test mode, no payment taken)');
    nav.back();
  };

  // Everything is open (lib/openAccess.ts): nothing to buy. Only a phone reopened on this page gets here.
  if (st.tier === 'open') {
    return (
      <>
        <TopBar title="Premium" back />
        <div className="page paywall">
          <div className="pw-hero"><Crown size={34} /></div>
          <h2>Everything is open and free right now</h2>
          <ul className="ticks">
            {(Object.keys(FEATURE_COPY) as Feature[]).map((f) => <li key={f}><span><Check size={14} strokeWidth={3} /></span>{FEATURE_COPY[f]}</li>)}
          </ul>
          <div className="sticky-cta"><button className="btn btn-primary btn-block btn-lg" onClick={nav.back}>Carry on</button></div>
        </div>
      </>
    );
  }

  return (
    <>
      <TopBar title="Premium" back />
      <div className="page paywall">
        <div className="pw-hero"><Crown size={34} /></div>
        <h2>{HEAD[reason ?? 'free'] ?? HEAD.free}</h2>
        {st.tier === 'trial' && <p className="muted">Your free trial has {st.trialDaysLeft} days left. After that you move to the free plan.</p>}
        <ul className="ticks">
          {(Object.keys(FEATURE_COPY) as Feature[]).map((f) => <li key={f}><span><Check size={14} strokeWidth={3} /></span>{FEATURE_COPY[f]}</li>)}
        </ul>
        <div className="plans">
          <button className={`plan ${plan === 'yearly' ? 'on' : ''}`} onClick={() => setPlan('yearly')}>
            {saving ? <em className="best">Best value</em> : null}<strong>Yearly</strong><span>{inr(priceYearly)} a year</span>
            <small>{inr(Math.round(priceYearly / 12))} a month{saving ? `, save ${saving}%` : ''}</small>
          </button>
          <button className={`plan ${plan === 'monthly' ? 'on' : ''}`} onClick={() => setPlan('monthly')}>
            <strong>Monthly</strong><span>{inr(priceMonthly)} a month</span><small>Cancel any time</small>
          </button>
        </div>
        <p className="fine">Test mode: this turns on Premium without taking any payment. Real payments need Google Play Billing set up before launch.</p>
        <div className="sticky-cta">
          <button className="btn btn-primary btn-block btn-lg" onClick={buy}><Crown size={18} /> Start Premium</button>
          <button className="btn btn-ghost btn-block" onClick={nav.back}>Not now</button>
        </div>
      </div>
    </>
  );
}
