// "What we've noticed you like": every leaning the lists use, why the app thinks so, and the ways to correct it or turn
// it off. Reached from "Not right?" on the row it feeds, and from My profile.
import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { Card, Empty, Section, TopBar, useNav } from '../components/ui';
import { shortTitle } from '../lib/affinity';
import { forgetAll, meAfterAll, notMe, opensOffered, setAffinityOff, setOpensOn, useSignals } from '../lib/signals';
import { useStore } from '../lib/store';
import { useAffinity } from '../lib/useAffinity';

export function Noticed() {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  const linked = useStore((x) => x.chatLinked === true);
  const sig = useSignals();
  const { leanings } = useAffinity();
  const [sure, setSure] = useState(false);
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return (
    <>
      <TopBar title="What we've noticed" back sub="And how it sorts your lists" />
      <div className="page">
        <Card className="lean-intro">
          <p>We look at the colleges you save, follow and compare, and what you ask the counsellor{linked ? ', in the app and on WhatsApp' : ''}. It only changes which colleges come first. Your chances stay the same, and what you told us in your profile always wins.</p>
          <p className="muted small">Worked out on this phone. It stays here.</p>
        </Card>

        {sig.off ? <Empty>This is off. Your lists are in the usual order.</Empty> : leanings.length === 0 ? (
          <Empty>{sig.not.length ? 'Nothing else yet.' : 'Nothing yet.'} Save or compare a few colleges, or ask the counsellor about them, and this fills in.</Empty>
        ) : (
          <Section title="You seem to like">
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

        <Section title="Your choice">
          <div className="card">
            <label className="toggle"><span>Use this to sort my lists</span><input type="checkbox" checked={!sig.off} onChange={(e) => setAffinityOff(!e.target.checked)} /></label>
            {opensOffered() && !sig.off && (
              <label className="toggle"><span>Also count college pages I open and places I search for<small className="muted lean-sub">Kept on this phone for 90 days. Turning it off clears them.</small></span><input type="checkbox" checked={!!sig.opensOn} onChange={(e) => setOpensOn(e.target.checked)} /></label>
            )}
          </div>
          <button className="link small" onClick={() => { if (!sure) { setSure(true); return; } forgetAll(); setSure(false); nav.toast('Forgotten. Only your saved colleges count from here'); }}>{sure ? 'Tap again to forget it' : 'Forget what I searched, opened and said in chats'}</button>
        </Section>
      </div>
    </>
  );
}
