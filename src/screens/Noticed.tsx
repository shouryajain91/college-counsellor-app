// "Your preferences": what the student added themselves, and what the lists take from their saves and chats, why, and the ways
// to correct it or turn it off. Reached from the row it feeds, and from My profile.
import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { PrefPicker } from '../components/Prefs';
import { Card, Empty, Section, TopBar, useNav } from '../components/ui';
import { shortTitle } from '../lib/affinity';
import { forgetChats, meAfterAll, notMe, setAffinityOff, useSignals } from '../lib/signals';
import { useStore } from '../lib/store';
import { useAffinity } from '../lib/useAffinity';

export function Noticed() {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  const linked = useStore((x) => x.chatLinked === true);
  const sig = useSignals();
  const leanings = useAffinity().leanings.filter((l) => !l.liked);
  const [sure, setSure] = useState(false);
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return (
    <>
      <TopBar title="Your preferences" back sub="What comes first in your lists" />
      <div className="page">
        <Section title="You choose"><Card className="lean-intro"><p>Tap to add or take off. Matching colleges come first in For you. Your chances stay the same.</p><PrefPicker p={p} /></Card></Section>

        {sig.off ? <Empty>This is off. Your lists are in the usual order.</Empty> : leanings.length > 0 && (
          <Section title="You also seem to like">
            <div className="lean-list">
              {leanings.map((l) => (
                <div className="lean-item" key={l.key}>
                  <div className="lean-top"><strong>{l.title}</strong><span className={`lean-much${l.strong ? ' on' : ''}`}>{l.strong ? 'A lot' : 'A little'}</span></div>
                  <div className="lean-bar" aria-hidden><i style={{ width: `${Math.round(Math.min(1, 0.15 + l.score) * 100)}%` }} /></div>
                  <ul>{l.because.map((b) => <li key={b}>{b}</li>)}</ul>
                  <button className="btn btn-soft btn-sm" onClick={() => { notMe(l.key); nav.toast('Taken off. Your lists are updated'); }}>That's not me</button>
                </div>
              ))}
            </div>
          </Section>
        )}

        {sig.not.length > 0 && (
          <Section title="You took off">
            <div className="chips">{sig.not.map((k) => <button key={k} className="chip" aria-label={`Bring back ${shortTitle(k, p)}`} onClick={() => meAfterAll(k)}>{cap(shortTitle(k, p))} <Undo2 size={13} /></button>)}</div>
          </Section>
        )}

        <Section title="How it works">
          <Card>
            <p className="small">It also looks at the colleges you save, follow and compare, your budget and plans after college, and what you ask the counsellor{linked ? ', in the app and on WhatsApp' : ''}. We don't record the pages you open, your searches or your taps. Your category, family income, marks and scholarship answers are never used to guess what you like.</p>
            <label className="toggle"><span>Use this to sort my lists</span><input type="checkbox" checked={!sig.off} onChange={(e) => setAffinityOff(!e.target.checked)} /></label>
          </Card>
          <button className="link small" onClick={() => { if (!sure) { setSure(true); return; } forgetChats(); setSure(false); nav.toast('Forgotten. Your saved colleges and preferences still count'); }}>{sure ? 'Tap again to forget it' : 'Forget what I said in chats'}</button>
        </Section>
      </div>
    </>
  );
}
