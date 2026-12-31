// "What I know about you": each preference in plain words, how sure the counsellor is of it and why, one tap to change or
// clear it, and the ways to add more or turn it off. Reached from the row it feeds, and from My profile.
import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { Choices, useKnown } from '../components/Counsellor';
import { MyWords, TellMore } from '../components/TellMore';
import { PrefPicker } from '../components/Prefs';
import { Card, Empty, Section, TopBar, useNav } from '../components/ui';
import { shortTitle } from '../lib/affinity';
import { answerQuestion } from '../lib/answer';
import { collegeById } from '../lib/data';
import { dressed, liveLine } from '../lib/options';
import { shortName } from '../lib/names';
import { worriesOf, worryAt } from '../lib/worry';
import { FAIR, forgetTopic, questionOn, sureWord, SURE, type Topic } from '../lib/know';
import { forgetChats, meAfterAll, notMe, setAffinityOff } from '../lib/signals';
import { setState, useStore } from '../lib/store';

const ORDER: Topic[] = ['score', 'budget', 'place', 'goal', 'branch', 'kind'];
const NAME: Record<Topic, string> = { score: 'your score', budget: 'the fees that suit you', place: 'where you want to study', goal: 'your plans after college', branch: 'the course you want', kind: 'the kind of college you like' };

export function Noticed({ tab }: { /** Opened as the Preferences tab. */ tab?: boolean } = {}) {
  const nav = useNav();
  const linked = useStore((x) => x.chatLinked === true);
  const { s, sig, lean, u } = useKnown();
  const p = s.profile!, topicOf = (k: string): Topic => (k.startsWith('state:') ? 'place' : k.startsWith('branch:') ? 'branch' : k === 'fee:low' ? 'budget' : /^(jobs|study):/.test(k) ? 'goal' : 'kind');
  const guesses = lean.leanings.filter((l) => !l.liked && !l.told), covered = (k: string) => { const t = topicOf(k); return !!u[t].line && (t === 'budget' || t === 'goal' || t === 'branch' || u[t].line!.includes(shortTitle(k, p))); };
  // Guesses the lines above don't mention yet, such as a second kind of college.
  const leanings = guesses.filter((l) => !covered(l.key));
  const [forget, setForget] = useState(false), [edit, setEdit] = useState<Topic | null>(null);
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const worries = worriesOf(p).filter((w) => collegeById.has(w.cid)).slice(0, 4);
  const known = ORDER.filter((t) => u[t].line), open = ORDER.filter((t) => !u[t].line && questionOn(t, s, u, lean.matches));
  const form = (t: Topic) => {
    const plain = edit === t ? questionOn(t, s, u, lean.matches) : null, q = plain && dressed(plain, p);
    return q ? <Choices list={q.choices} multi={q.multi} live={(a) => liveLine(s, q, a)} onPick={(a) => { nav.toast(answerQuestion(q, a)); setEdit(null); }} /> : null;
  };
  return (
    <>
      <TopBar title={tab ? 'Your preferences' : 'What I know about you'} back={!tab} sub="I use this to pick colleges and exams for you" />
      <div className="page">
        <TellMore />
        {sig.off ? <Empty>This is off. Your lists are in the usual order.</Empty> : (
          <>
            {known.length > 0 && <div className="lean-list">
              {known.map((t) => {
                const k = u[t], typed = t === 'score' && !Object.values(p.scores).some((x) => x.band);
                return (
                  <div className="lean-item kn-item" key={t}>
                    <div className="lean-top"><strong>{k.line}</strong><span className={`lean-much${k.conf >= SURE ? ' on' : ''}`}>{sureWord(k.conf)}</span></div>
                    <div className="lean-bar" role="img" aria-label={`${sureWord(k.conf)}, ${Math.round(k.conf * 100)} out of 100`}><i style={{ width: `${Math.round(k.conf * 100)}%` }} /></div>
                    <p>{k.why.join('. ')}.</p>
                    {form(t) ?? (typed ? null : <div className="kn-btns">
                      {questionOn(t, s, u, lean.matches) && <button className="btn btn-soft btn-sm" onClick={() => setEdit(t)}>{k.conf < FAIR ? 'Tell me' : 'Change'}</button>}
                      <button className="link small" onClick={() => { forgetTopic(t); guesses.filter((l) => topicOf(l.key) === t).forEach((l) => notMe(l.key)); nav.toast('Okay, I have cleared that'); }}>That's not right</button>
                    </div>)}
                  </div>
                );
              })}
            </div>}
            {open.length > 0 && (
              <Section title="I don't know yet">
                <div className="lean-list">
                  {open.map((t) => <div className="lean-item kn-item kn-none" key={t}><div className="lean-top"><strong>{cap(NAME[t])}</strong>{edit !== t && <button className="btn btn-soft btn-sm" onClick={() => setEdit(t)}>Tell me</button>}</div>{form(t)}</div>)}
                </div>
              </Section>
            )}
          </>
        )}
        <MyWords />
        {worries.length > 0 && (
          <Section title="Your concerns">
            <div className="lean-list">
              {worries.map((w) => { const c = collegeById.get(w.cid)!; return (
                <div className="lean-item kn-item" key={`${w.kind}${w.cid}`}>
                  <div className="lean-top"><strong>{cap(worryAt(w.kind, shortName(c)))}</strong><span className={`lean-much${w.a === 'ok' ? ' on' : ''}`}>{w.a === 'ok' ? 'Settled' : 'Still open'}</span></div>
                  <button className="link small" onClick={() => { setState((x) => ({ ...x, profile: { ...x.profile!, heard: (x.profile!.heard ?? []).filter((h) => !(h.t === 'worry' && h.s === w.kind && h.x === w.cid)) } })); nav.toast('Okay, I have cleared that'); }}>Forget this</button>
                </div>
              ); })}
            </div>
          </Section>
        )}
        <Section title="What you like"><Card className="lean-intro"><p>Tap to add or take off. These colleges come first in your lists. Your chances stay the same.</p><PrefPicker p={p} /></Card></Section>

        {!sig.off && leanings.length > 0 && (
          <Section title="You also seem to like">
            <div className="lean-list">
              {leanings.map((l) => (
                <div className="lean-item" key={l.key}>
                  <div className="lean-top"><strong>{l.title}</strong></div>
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
            <p className="small">I go by what you tell me, the colleges you save, follow and compare, the latest filters you pick, and what you ask the counsellor{linked ? ', in the app and on WhatsApp' : ''}. Once I'm sure of something, I stop asking about it. I don't keep a record of the pages you open, your searches or your taps. Your category, family income, marks and scholarship answers are never used to guess what you like.</p>
            <label className="toggle"><span>Use this to sort my lists</span><input type="checkbox" checked={!sig.off} onChange={(e) => setAffinityOff(!e.target.checked)} /></label>
          </Card>
          <button className="link small" onClick={() => { if (!forget) { setForget(true); return; } forgetChats(); setForget(false); nav.toast('Forgotten. Your saved colleges and answers still count'); }}>{forget ? 'Tap again to forget it' : 'Forget what I said in chats'}</button>
        </Section>
      </div>
    </>
  );
}
