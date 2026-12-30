// The counsellor leading on a college, an exam or Home (Shourya, 30 Dec 2026): what I'd advise, up to three things to do,
// and after each one an offer of its alerts, then the next three. Everything is answered where it is asked; when it opens
// another page, Back returns here to the offer (Shourya's rule, 14 Dec). lib/guide.ts decides what to recommend.
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BellRing, BookOpenCheck, Building2, Check, ChevronDown, ClipboardList, ExternalLink, GraduationCap, Lightbulb, MessageCircle, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { aboutName, aboutReply } from '../lib/aboutChat';
import type { ChatAbout } from '../lib/ai';
import { answerHere, answerQuestion } from '../lib/answer';
import { reply } from '../lib/chat';
import { collegeById } from '../lib/data';
import type { EasiestWay } from '../lib/easiestWay';
import { shortlistQuiet, toggleFollow } from '../lib/follow';
import { alertDue, collegeGuide, examGuide, homeGuide, KIND_WORD, nextSet, type Alert, type Guidance, type On, type Rec, type RecKind } from '../lib/guide';
import { hear } from '../lib/know';
import { useLiveStatus } from '../lib/live';
import { fullName } from '../lib/names';
import { saveApplication, setExamStage } from '../lib/progress';
import { hasNumber } from '../lib/scores';
import { restQuestion } from '../lib/signals';
import { openExternal } from '../lib/sources';
import { getState, setState } from '../lib/store';
import type { AppStatus, College } from '../lib/types';
import type { DateEntry } from '../screens/HowToGetIn';
import type { Trust } from '../lib/trust';
import { useKept } from '../lib/visit';
import { Choices, Face, useKnown } from './Counsellor';
import { useNav } from './ui';

const ICON: Record<RecKind, typeof Check> = { step: ClipboardList, outside: ExternalLink, college: Building2, exam: GraduationCap, profile: SlidersHorizontal, preference: SlidersHorizontal, thought: Lightbulb, here: BookOpenCheck, question: MessageCircle };
const NEVER = 3650;
type Step = { t: 'offer'; alert: Alert } | { t: 'back'; rec: Rec } | { t: 'answer'; rec: Rec; lines: string[]; ids?: number[] };

/** A suggestion they tapped asks about its alerts on the page it opens, under the advice there. */
let opening: Alert | null = null;
const openingHere = (on: On): Step | null => (opening && opening.key === ('college' in on ? on.college : 'exam' in on ? on.exam : '') ? { t: 'offer', alert: opening } : null);

export interface GuideProps { on: On; /** The college with the fee its page shows, so both say the same number. */ priced?: College; accepted?: string[]; dates?: DateEntry[]; trust?: Trust; schemes?: number; /** Home already asks about a form in a card of its own. */ formAsked?: boolean; onScore?: () => void; onPanel?: (p: 'fees' | 'cutoffs' | 'admissions') => void }
export function Guide({ on, priced, accepted, dates, trust, schemes, formAsked, onScore, onPanel }: GuideProps) {
  const nav = useNav();
  const { s, sig, lean, u } = useKnown(), live = useLiveStatus();
  const [step, setStep] = useKept<Step | null>('gd-step', () => openingHere(on));
  useEffect(() => { opening = null; }, []);
  const [done, setDone] = useKept<string[]>('gd-done', []);
  const [ids, setIds] = useKept<string[] | null>('gd-ids', null);
  const [note, setNote] = useKept<string | null>('gd-note', null);
  const [open, setOpen] = useKept<string | null>('gd-open', null);
  const [scoring, setScoring] = useState<Rec | null>(null);
  const cid = 'college' in on ? on.college : null, exam = 'exam' in on ? on.exam : null, c = cid != null ? priced ?? collegeById.get(cid) : undefined;
  const g: Guidance = useMemo(() => {
    const ctx = { s, u, sig, matches: lean.matches, picks: lean.picks.map((x) => x.c), accepted, dates, trust, schemes, formAsked };
    return c ? collegeGuide(c, ctx) : exam ? examGuide(exam, ctx) : homeGuide(ctx);
  }, [s, u, sig, lean, cid, c?.fee4yLakh, exam, accepted?.join('|'), dates?.map((d) => `${d.title}${d.cd?.start.getTime()}`).join('|'), trust, schemes, formAsked, live.version, live.courses]); // eslint-disable-line react-hooks/exhaustive-deps
  // The set stays put once the student has started on it, so nothing moves under their thumb while dates load.
  const kept = ids && ids.map((id) => g.recs.find((r) => r.id === id)).filter((r): r is Rec => !!r && !done.includes(r.id));
  const set = kept?.length ? kept : nextSet(g.recs, sig.rest, done);
  const lead = set.find((r) => r.id === open) ?? set[0];

  const renew = (gone: string[]) => { setIds(null); setOpen(null); setStep(null); setDone(gone); };
  /** Done with one: offer its alerts, or go straight to the next set. */
  const finish = (rec: Rec, said: string | null) => {
    const gone = [...done, rec.id], alert = rec.alert ?? pageAlert();
    setNote(said); renew(gone);
    if (alertDue(alert, getState(), sig.rest)) setStep({ t: 'offer', alert });
  };
  const pageAlert = (): Alert | undefined => (c ? { kind: 'colleges', key: c.id, name: aboutName({ id: c.id, name: fullName(c) }), what: 'dates, rounds or news' } : exam ? { kind: 'exams', key: exam, name: exam, what: 'forms, admit card or result' } : undefined);
  const about = (): ChatAbout | null => (c ? { id: c.id, name: fullName(c) } : exam ? { exam } : null);
  const start = (rec: Rec) => { setNote(null); setIds(set.map((r) => r.id)); setOpen(rec.id); };

  const run = (rec: Rec) => {
    const a = rec.act;
    start(rec);
    switch (a.t) {
      case 'open': {
        const own = rec.alert && (a.screen.name === 'college' ? a.screen.id === rec.alert.key : a.screen.name === 'exam' && a.screen.exam === rec.alert.key);
        if (own) { setNote(null); renew([...done, rec.id]); opening = alertDue(rec.alert, getState(), sig.rest) ? rec.alert! : null; } else finish(rec, null);
        nav.push(a.screen); return;
      }
      case 'link': openExternal(a.url); if (rec.after) setStep({ t: 'back', rec }); else finish(rec, null); return;
      case 'panel': finish(rec, null); onPanel?.(a.panel); return;
      case 'addExam': setExamStage(a.exam, 'planning', undefined, true); finish(rec, `${a.exam} is on your plan now.`); return;
      case 'save': shortlistQuiet(a.id); finish(rec, 'Saved to your list.'); return;
      case 'compare': setState((x) => ({ ...x, compare: [...new Set([...a.ids, ...(x.compare ?? [])])].slice(0, 3) })); finish(rec, null); nav.push({ name: 'compare' }); return;
      case 'score': setScoring(rec); onScore?.(); return;
      case 'chat': finish(rec, null); nav.push({ name: 'chat', ask: a.text, ...(c ? { college: { id: c.id, name: fullName(c) } } : exam ? { exam } : {}) }); return;
      case 'tell': setStep({ t: 'answer', rec, lines: a.lines }); return;
      case 'answer': {
        const on = about(), r = (on && aboutReply(a.text, on, getState().profile)) || reply(a.text, getState().profile), at = new Date().toISOString(), id = `g${Date.now()}`;
        // It joins the chat, so they can carry on from it there.
        setState((x) => ({ ...x, chat: [...x.chat, { id, from: 'me' as const, text: rec.title, at, ...(on ? { about: aboutName(on) } : {}) }, { id: `${id}a`, from: 'bot' as const, text: r.text, at, ...(r.colleges?.length ? { colleges: r.colleges } : {}) }].slice(-60) }));
        setStep({ t: 'answer', rec, lines: r.text.split('\n').filter((l) => l.trim()) }); return;
      }
      default:
    }
  };
  const choose = (rec: Rec, a: string) => {
    const x = rec.act;
    start(rec);
    if (x.t === 'topic') { const said = answerQuestion(x.q, a); if (x.q.topic === 'school' && a === 'no') { finish(rec, said); nav.push({ name: 'domicile' }); return; } finish(rec, said); }
    if (x.t === 'hereAsk') finish(rec, answerHere(x.q, a));
    if (x.t === 'first') { if (a === 'unsure') restQuestion('rec:first', 30); else hear({ t: 'first', a }); finish(rec, a === 'college' ? 'Got it. I will look for a way into the college first.' : a === 'branch' ? 'Got it. I will put your course first when I suggest colleges.' : "That's fine. I will show you both."); }
    if (x.t === 'status') { if (a) { saveApplication(x.id, { status: a as AppStatus }); finish(rec, a === 'offer' ? 'That is wonderful news. Well done!' : a === 'rejected' ? "I'm sorry. Let's look at what is still open for you." : 'Thanks. I have noted it.'); } else { restQuestion(`rec:${rec.id}`, 14); finish(rec, "Okay. I'll ask again in two weeks."); } }
  };
  const later = (rec: Rec) => { setNote(null); restQuestion(`rec:${rec.id}`, 7); setIds(set.filter((r) => r.id !== rec.id).map((r) => r.id)); setOpen(null); if (set.length === 1) setIds(null); };
  useEffect(() => { if (scoring && Object.values(s.profile!.scores).some(hasNumber)) { const r = scoring; setScoring(null); finish(r, 'Thanks. Now I can tell you where you stand.'); } }, [scoring, s.profile]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sig.off || (!g.verdict && !set.length && !step)) return null;
  return (
    <section className="gd" aria-label="Your counsellor">
      {g.verdict ? <div className="gd-top"><Face /><div><small>What I would tell you</small><h2>{g.verdict.head}</h2><p>{g.verdict.line}</p></div></div>
        : <div className="gd-top gd-slim"><Face /><div><h2>What I would do next</h2></div></div>}
      {g.way && c && <Way way={g.way} said={g.verdict?.head === g.way.head} onExam={(e) => nav.push({ name: 'exam', exam: e })} />}
      {step?.t === 'offer' ? <Offer key={String(step.alert.key)} alert={step.alert} note={note} onDone={(said) => { setNote(said); setStep(null); }} /> : step?.t === 'back' ? (
        <div className="gd-body" role="status">
          <strong className="gd-q">{step.rec.after!.ask}</strong>
          <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={() => { const r = step.rec, f = r.after!; if (f.exam) setExamStage(f.exam, 'registered'); if (f.college) saveApplication(f.college, { status: 'applied' }); finish(r, 'Well done. That is one less thing to worry about.'); }}>Yes, done</button>
            <button className="btn btn-soft btn-sm" onClick={() => { restQuestion(`rec:${step.rec.id}`, 2); finish(step.rec, "No problem. I'll bring it up again in two days."); }}>Not yet</button></div>
        </div>
      ) : step?.t === 'answer' ? (
        <div className="gd-body" role="status">
          <strong className="gd-q">{step.rec.title}</strong>
          <div className="gd-said">{step.lines.map((l, i) => <p key={i} className={/^•/.test(l) || step.rec.act.t === 'tell' ? 'li' : ''}>{l.replace(/^•\s*/, '')}</p>)}</div>
          <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={() => finish(step.rec, null)}>Thanks, what next?</button>
            <button className="btn btn-soft btn-sm" onClick={() => { finish(step.rec, null); nav.push({ name: 'chat', ...(c ? { college: { id: c.id, name: fullName(c) } } : exam ? { exam } : {}) }); }}><MessageCircle size={15} /> Ask more</button></div>
        </div>
      ) : (
        <div className="gd-body">
          {note && <p className="gd-note" role="status"><Check size={15} strokeWidth={3} /> {note}</p>}
          {!set.length && <p className="gd-end">That is all from me here for now. Ask me anything, any time.</p>}
          {set.map((r) => <Item key={r.id} rec={r} open={r === lead} onOpen={() => { setIds(set.map((x) => x.id)); setOpen(r.id); }} onRun={() => run(r)} onChoose={(a) => choose(r, a)} onLater={() => later(r)} />)}
        </div>
      )}
    </section>
  );
}

function Item({ rec, open, onOpen, onRun, onChoose, onLater }: { rec: Rec; open: boolean; onOpen: () => void; onRun: () => void; onChoose: (a: string) => void; onLater: () => void }) {
  const Icon = ICON[rec.kind];
  if (!open) return <button className={`gd-item k-${rec.kind}`} onClick={onOpen} aria-expanded={false}><span className="gd-ic"><Icon size={17} /></span><span><small>{KIND_WORD[rec.kind]}</small><strong>{rec.title}</strong></span><ChevronDown size={18} /></button>;
  return (
    <div className={`gd-item is-open k-${rec.kind}`} role="group" aria-label={rec.title}>
      <span className="gd-ic"><Icon size={17} /></span>
      <div>
        <small>{KIND_WORD[rec.kind]}</small><strong>{rec.title}</strong>
        {rec.why && <p>{rec.why}</p>}
        {rec.choices ? <Choices list={rec.choices} onPick={onChoose} /> : null}
        <div className="gd-acts">{!rec.choices && <button className="btn btn-primary btn-sm" onClick={onRun}>{rec.cta} {rec.act.t === 'link' ? <ExternalLink size={15} /> : <ArrowRight size={15} />}</button>}
          <button className="link small" onClick={onLater}>Not now</button></div>
      </div>
    </div>
  );
}

/** After every step they take: alerts for what it was about. A no is remembered and never asked again. */
function Offer({ alert, note, onDone }: { alert: Alert; note: string | null; onDone: (said: string | null) => void }) {
  const nav = useNav();
  const yes = () => {
    const r = toggleFollow(alert.kind, alert.key);
    if (r === 'limit') { nav.toast('Your free alerts are used up. Premium shows how to get more.'); restQuestion(`alert:${alert.kind}:${alert.key}`, 30); onDone(null); return; }
    onDone(`Done. I'll tell you about ${alert.name}.`);
  };
  return (
    <div className="gd-body gd-offer" role="group" aria-label={`Alerts for ${alert.name}`}>
      {note && <p className="gd-note" role="status"><Check size={15} strokeWidth={3} /> {note}</p>}
      <strong className="gd-q"><BellRing size={18} /> Should I alert you about {alert.name}?</strong>
      <p>I'll message you when its {alert.what} come, so you don't have to keep checking.</p>
      <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={yes}>Yes, alert me</button>
        <button className="btn btn-soft btn-sm" onClick={() => { restQuestion(`alert:${alert.kind}:${alert.key}`, NEVER); onDone(null); }}><X size={15} /> No thanks</button></div>
    </div>
  );
}

/** The exams that open this college, the easiest one marked. */
function Way({ way, said, onExam }: { way: EasiestWay; said: boolean; onExam: (e: string) => void }) {
  if (!way.others.length) return null;
  const all = [way.best, ...way.others].slice(0, 4);
  return (
    <div className="gd-way">
      {!said && <p><b>{way.head}.</b> {way.why}</p>}
      <div>{all.map((d) => <button key={d.exam} className={`gd-door${way.sure && d === way.best ? ' best' : ''}`} onClick={() => onExam(d.exam)}>{way.sure && d === way.best && <Sparkles size={13} />}{d.mine && !(way.sure && d === way.best) && <Check size={13} strokeWidth={3} />}<b>{d.exam}</b><small>{way.sure && d === way.best ? 'easiest for you' : d.mine ? 'on your list' : 'also works'}</small></button>)}</div>
    </div>
  );
}
