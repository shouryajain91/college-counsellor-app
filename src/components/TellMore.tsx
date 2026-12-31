// "Tell me more": an optional place for anything a student wants their counsellor to know, in their own words or as a detail they
// haven't given yet (Shourya, 31 Dec 2026: "its just an option that should be available"). It opens over the page they are on and
// closes back to it. What was read from their words is shown to tick before anything counts (lib/tell.ts).
import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MessageCircle, PencilLine, Phone, ShieldCheck } from 'lucide-react';
import { answerQuestion } from '../lib/answer';
import { ownColleges, reachColleges, runCheck } from '../lib/check';
import { stateName } from '../lib/data';
import { fmtDate } from '../lib/format';
import { questionOn, type Topic } from '../lib/know';
import { dressed, liveLine, outcomeLine } from '../lib/options';
import { BC_LISTS } from '../lib/personalRules';
import { firstName } from '../lib/start';
import { getState, setState, useStore } from '../lib/store';
import { streamOf } from '../lib/streams';
import { clean, dropNote, keepNote, movesList, needsCare, NOTE_MAX, readTold, tookWords, type Found } from '../lib/tell';
import type { Profile } from '../lib/types';
import { ASKS, AskInput, type Ask } from '../screens/scholarAsk';
import { Choices, useKnown } from './Counsellor';
import { Section, Sheet, useNav } from './ui';

const START: [string, string][] = [['What I enjoy', 'I enjoy '], ['Where I want to study', 'I want to study in '], ['Fees we can manage', 'Our budget is under '], ['About my family', 'In my family, '], ['What worries me', 'I am worried about ']];
const DETAIL: Record<string, string> = { income: 'Family income', gender: 'Girl or boy', marks: 'Your marks', first: 'First in your family at college', govt: 'Government school', hostel: 'Hostel', sports: 'Sports', board: 'Class 12 board', pcm: 'Physics, Chemistry and Maths average', marks10: 'Class 10 marks', defence: 'A parent in the forces or police', fits: 'Family and awards', ration: 'Ration card', disability: 'Disability certificate', community: 'Community', bclist: 'State list' };
const TOPICS: [Topic, string, string][] = [['budget', 'Fees that suit you', 'So I put colleges you can manage first.'], ['place', 'Where you want to study', 'Close to home, or anywhere.'], ['goal', 'Your plans after college', 'Colleges are strong at different things.'], ['branch', 'The course you want', 'So I look at its seats first.']];
const SHOW = 4;

/** The details they haven't given that fit them, scholarships in the order most schemes ask. */
export const detailsFor = (p: Profile): Ask[] => Object.keys(DETAIL).flatMap((id) => {
  const a = ASKS.find((x) => x.id === id), young = p.classLevel === '11';
  if (!a || a.said(p) != null || (id === 'gender' && (p.gender !== 'other' || p.local?.skipped?.includes('gender'))) || (id === 'pcm' && (streamOf(p) !== 'Engineering' || young)) || (id === 'marks10' && young) || (id === 'bclist' && (!BC_LISTS[stateName(p.homeState)] || p.category === 'SC' || p.category === 'ST'))) return [];
  return [a];
});
const openSchemes = () => { const s = getState(), p = s.profile!; return runCheck(p, ownColleges(s, p), reachColleges(p)).openCount; };
/** What the last step changed for them, in one or two sentences. */
function changed(was: number, list: boolean, noted: boolean): string {
  const more = openSchemes() - was, s = getState();
  const aid = more > 0 ? `${more} more scholarship${more === 1 ? ' is' : 's are'} open to you with this.` : '';
  if (list) return [outcomeLine(s).replace(/^Thank you\. /, ''), aid].filter(Boolean).join(' ');
  return aid || (noted ? 'I have kept this in your own words, and I will keep it in mind when we talk.' : 'I have added this, and I will use it wherever it counts.');
}

type At = { t: 'write' } | { t: 'check'; found: Found[]; on: string[] } | { t: 'care' } | { t: 'ask'; a: Ask } | { t: 'topic'; k: Topic } | { t: 'done'; say: string; /** A worry they wrote, to go on with in the chat. */ talk?: string };
const WORRY = /\b(worr(y|ied)|afraid|scared|fear|confus\w*|tension|tensed|stress\w*|pressure|nervous|anxious|darr?|don'?t know what|not sure what)\b/i;

export function TellMoreSheet({ onClose }: { onClose: () => void }) {
  const nav = useNav(), { s, sig, lean, u } = useKnown(), p = s.profile!;
  const [text, setText] = useState(''), [at, setAt] = useState<At>({ t: 'write' }), [all, setAll] = useState(false);
  const name = firstName(p), left = NOTE_MAX - text.length;
  const topics = sig.off ? [] : TOPICS.filter(([t]) => !u[t].line && questionOn(t, s, u, lean.matches));
  const rows = [...topics.map(([k, title, sub]) => ({ id: k as string, title, sub, go: () => setAt({ t: 'topic', k }) })), ...detailsFor(p).map((a) => ({ id: a.id, title: DETAIL[a.id], sub: a.why, go: () => setAt({ t: 'ask', a }) }))];
  const done = (on: string[]) => { const was = openSchemes(), words = clean(text); keepNote(text, on); setText(''); setAt({ t: 'done', say: changed(was, movesList(on), true), ...(WORRY.test(words) ? { talk: words } : {}) }); };
  const read = () => {
    if (!clean(text)) return;
    if (needsCare(text)) { setText(''); setAt({ t: 'care' }); return; }
    const found = readTold(text, p);
    if (!found.length) { done([]); return; }
    setAt({ t: 'check', found, on: found.filter((f) => f.on).map((f) => f.k) });
  };
  const back = <button className="tm-back" onClick={() => setAt({ t: 'write' })}><ChevronLeft size={16} /> Back</button>;

  const q = at.t === 'topic' ? questionOn(at.k, s, u, lean.matches) : null, topic = q && dressed(q, p);
  const title = at.t === 'ask' ? at.a.title(p) : at.t === 'topic' ? topic?.ask ?? 'Tell me more' : at.t === 'check' ? 'Did I understand you right?' : at.t === 'care' ? 'I am glad you told me' : at.t === 'done' ? `Thank you${name ? `, ${name}` : ''}` : 'Tell me more about you';
  return (
    <Sheet open onClose={onClose} title={title} footer={at.t === 'check'
      ? <button className="btn btn-primary btn-block btn-lg pg-sheen" onClick={() => done(at.on)}>{at.on.length ? 'Yes, use this' : 'Just keep my words'}</button>
      : at.t === 'done' ? <button className="btn btn-primary btn-block btn-lg pg-sheen" onClick={onClose}>Done</button> : undefined}>
      {at.t === 'write' && (
        <div className="tm">
          <p className="tm-lead">Only if you'd like to. The more I know, the better I can suggest for you.</p>
          <div className="tm-box">
            <textarea value={text} maxLength={NOTE_MAX} rows={4} aria-label="Anything you want your counsellor to know" placeholder="Write anything, in any words. For example: I love building robots, and I want to stay close to home." onChange={(e) => setText(e.target.value)} />
            {left < 100 && <small>{left} letters left</small>}
          </div>
          {!text.trim() ? <div className="tm-start"><small>Not sure where to start?</small><div className="chips">{START.map(([l, w]) => <button key={l} className="chip pref-chip" onClick={(e) => { setText(w); const box = e.currentTarget.closest('.tm')?.querySelector('textarea'); setTimeout(() => { box?.focus(); box?.setSelectionRange(w.length, w.length); }, 0); }}>{l}</button>)}</div></div>
            : <button className="btn btn-primary btn-block pg-sheen" onClick={read}>Tell my counsellor</button>}
          <small className="sc-kept tm-kept"><ShieldCheck size={13} /> Saved with your profile, so I can use it here and in our chat. You can remove it any time. Please leave out passwords and ID or card numbers.</small>
          {rows.length > 0 && <div className="tm-more">
            <strong>Or add a detail</strong>
            <div className="plist">{(all ? rows : rows.slice(0, SHOW)).map((r) => <button key={r.id} className="prow" onClick={r.go}><span><strong>{r.title}</strong><small>{r.sub}</small></span><ChevronRight size={18} /></button>)}</div>
            {!all && rows.length > SHOW && <button className="link small" onClick={() => setAll(true)}>Show {rows.length - SHOW} more</button>}
          </div>}
        </div>
      )}
      {at.t === 'check' && (
        <div className="tm">
          <p className="tm-lead">Untick anything that isn't right. I'll keep your own words too.</p>
          <div className="tm-found">{at.found.map((f) => { const on = at.on.includes(f.k); return (
            <button key={f.k} className={`tm-tick${on ? ' on' : ''}`} role="checkbox" aria-checked={on} onClick={() => setAt({ ...at, on: on ? at.on.filter((k) => k !== f.k) : [...at.on, f.k] })}>
              <i>{on && <Check size={14} strokeWidth={3} />}</i><span><strong>{f.label}</strong>{f.sub && <small>{f.sub}</small>}</span>
            </button>
          ); })}</div>
          <button className="tm-back" onClick={() => setAt({ t: 'write' })}><ChevronLeft size={16} /> Change my words</button>
        </div>
      )}
      {at.t === 'care' && (
        <div className="tm tm-care">
          <p>What you are feeling matters far more than any exam or college. You don't have to carry it alone.</p>
          <p>Are you having thoughts of ending your life or hurting yourself? Please talk to someone now. Tele MANAS is the government's free helpline, open day and night, in many Indian languages.</p>
          <a className="btn btn-primary btn-block btn-lg pg-sheen" href="tel:14416"><Phone size={18} /> Call Tele MANAS, 14416</a>
          <a className="btn btn-soft btn-block" href="tel:112"><Phone size={16} /> In danger right now? Call 112</a>
          <p>If you can, stay near someone you trust, like a parent, a friend or a teacher, and tell them what you told me.</p>
          <small className="muted">I have not saved what you wrote.</small>
        </div>
      )}
      {at.t === 'ask' && <div className="tm">{back}<p className="tm-lead">{at.a.why}</p><AskInput key={at.a.id} a={at.a} p={p} onDone={(x) => { const was = openSchemes(); setState((st) => ({ ...st, profile: x })); setAt({ t: 'done', say: changed(was, false, false) }); }} /></div>}
      {at.t === 'topic' && <div className="tm">{back}{topic && <><p className="tm-lead">{topic.lead}</p><Choices list={topic.choices} multi={topic.multi} live={(a) => liveLine(s, topic, a)} onPick={(a) => setAt({ t: 'done', say: answerQuestion(topic, a).replace(/^Thank you\. /, '') })} /></>}</div>}
      {at.t === 'done' && <div className="tm" role="status"><p className="tm-say">{at.say}</p>{at.talk && <button className="btn btn-soft btn-block" onClick={() => { const ask = at.talk!; onClose(); nav.push({ name: 'chat', ask }); }}><MessageCircle size={17} /> Talk to me about it now</button>}<button className="tm-back" onClick={() => setAt({ t: 'write' })}><PencilLine size={15} /> Tell me one more thing</button></div>}
    </Sheet>
  );
}

/** The quiet way in, the same on Home, My profile and "What I know about you". */
export function TellMore() {
  const [open, setOpen] = useState(false), any = useStore((x) => (x.profile?.notes?.length ?? 0) > 0);
  return (
    <>
      <button className="tm-entry" onClick={() => setOpen(true)}><span className="tm-pen" aria-hidden><PencilLine size={18} /></span><span><strong>{any ? 'Anything else I should know?' : 'Want to tell me more about you?'}</strong><small>Only if you'd like to, in your own words</small></span><ChevronRight size={18} /></button>
      {open && <TellMoreSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** What they wrote, under "What I know about you": their words, what I took from them, and a way to forget each. */
export function MyWords() {
  const nav = useNav(), p = useStore((x) => x.profile)!, notes = [...(p.notes ?? [])].reverse();
  if (!notes.length) return null;
  return (
    <Section title="In your own words">
      <div className="lean-list">{notes.map((n) => { const took = tookWords(n, p); return (
        <div className="lean-item kn-item tm-note" key={n.id}>
          <q>{n.text}</q>
          <p>{took ? `I noted: ${took}. ` : ''}You told me on {fmtDate(n.at.slice(0, 10))}.</p>
          <button className="link small" onClick={() => { dropNote(n.id); nav.toast(took ? 'Forgotten, and what I had noted from it' : 'Okay, I have forgotten that'); }}>Forget this</button>
        </div>
      ); })}</div>
    </Section>
  );
}
