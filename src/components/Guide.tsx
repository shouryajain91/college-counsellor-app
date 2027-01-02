// The counsellor leading on a college, an exam or Home (Shourya, 30 Dec 2026): what I'd advise, up to three things to do,
// and after each one an offer of its alerts, then the next three. Everything is answered where it is asked; when it opens
// another page, Back returns here to the offer (Shourya's rule, 14 Dec). lib/guide.ts decides what to recommend.
import { WomenSign } from './WomenSign';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, ExternalLink, MessageCircle, Sparkles } from 'lucide-react';
import { aboutName, aboutReply } from '../lib/aboutChat';
import type { ChatAbout } from '../lib/ai';
import { aidLead } from '../lib/aidLead';
import { answerHere, answerQuestion } from '../lib/answer';
import { reply } from '../lib/chat';
import { OPEN_TO_YOU, runCheck } from '../lib/check';
import { collegeById } from '../lib/data';
import type { NamedExam } from '../lib/accepted';
import type { EasiestWay } from '../lib/easiestWay';
import { shortlistQuiet, toggleFollow } from '../lib/follow';
import { liveLine } from '../lib/options';
import { alertDue, collegeGuide, examGuide, homeGuide, lookAt, nextSet, type Alert, type Guidance, type On, type Rec } from '../lib/guide';
import { hear } from '../lib/know';
import { useLiveStatus } from '../lib/live';
import { fullName, shortName } from '../lib/names';
import { examTimeline } from '../lib/notify';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';
import { ease, easeExam, examDoubts, insteadFor, worryAt, WORRY_WORD, type Eased, type WorryKind } from '../lib/worry';
import { saveApplication, setExamStage } from '../lib/progress';
import { hasNumber } from '../lib/scores';
import { restQuestion } from '../lib/signals';
import { openExternal } from '../lib/sources';
import { getState, setState, useStore } from '../lib/store';
import { aidResult } from '../lib/aidAsk';
import { askHere } from '../lib/askHere';
import { edgeWords, type Edge } from '../lib/edge';
import { examDifficulty } from '../lib/difficulty';
import { BLACK } from '../lib/look';
import { streamOf } from '../lib/streams';
import type { AppStatus, College, Profile } from '../lib/types';
import type { DateEntry } from '../screens/HowToGetIn';
import type { Trust } from '../lib/trust';
import { useKept } from '../lib/visit';
import { AidAnywhere, AidCard } from './AidCard';
import { Choices, Face, useKnown } from './Counsellor';
import { useNav } from './ui';
import { YourEdge } from './YourEdge';

/** The first sentence, and the rest for whoever wants it. A dot inside a name ("R.V.") doesn't end one. */
export const splitLine = (t: string): [string, string] => { const m = /[a-z0-9)%]{2}[.] (?=[A-Z])/.exec(t); return m ? [t.slice(0, m.index + m[0].length - 1), t.slice(m.index + m[0].length)] : [t, '']; };
const NEVER = 3650;
type Step = { t: 'offer'; alert: Alert } | { t: 'back'; rec: Rec } | { t: 'answer'; rec: Rec; lines: string[]; ids?: number[] }
  /** What worries them, answered; then it is settled or it is not. */ | { t: 'eased'; rec: Rec; k: string; say: Eased } | { t: 'do'; rec: Rec };

/** A suggestion they tapped asks about its alerts on the page it opens, under the advice there. */
let opening: Alert | null = null;
const openingHere = (on: On): Step | null => (opening && opening.key === ('college' in on ? on.college : 'exam' in on ? on.exam : '') ? { t: 'offer', alert: opening } : null);

export interface GuideProps { on: On; /** The college with the fee its page shows, so both say the same number. */ priced?: College; accepted?: (string | NamedExam)[]; dates?: DateEntry[]; trust?: Trust; schemes?: number; /** Home already asks about a form in a card of its own. */ formAsked?: boolean; onScore?: () => void; onPanel?: (p: 'fees' | 'cutoffs' | 'admissions') => void; /** Shown right under the advice, and kept when the counsellor has nothing to say. */ under?: ReactNode; /** Home: a card of its own is asking something, so only the advice shows here. */ quiet?: boolean }
export function Guide({ on, priced, accepted, dates, trust, schemes, formAsked, onScore, onPanel, under, quiet }: GuideProps) {
  const nav = useNav();
  const { s, sig, lean, u } = useKnown(), live = useLiveStatus();
  const [step, setStep] = useKept<Step | null>('gd-step', () => openingHere(on));
  useEffect(() => { opening = null; }, []);
  const [done, setDone] = useKept<string[]>('gd-done', []);
  const [ids, setIds] = useKept<string[] | null>('gd-ids', null);
  const [note, setNote] = useKept<string | null>('gd-note', null);
  const [open, setOpen] = useKept<string | null>('gd-open', null);
  /** Home: which of their edges is showing. The scholarship under it follows. */
  const [turn, setTurn] = useKept('gd-edge', 0);
  const [scoring, setScoring] = useState<Rec | null>(null);
  const cid = 'college' in on ? on.college : null, exam = 'exam' in on ? on.exam : null, c = cid != null ? priced ?? collegeById.get(cid) : undefined;
  const g: Guidance = useMemo(() => {
    const ctx = { s, u, sig, matches: lean.matches, picks: lean.picks.map((x) => x.c), accepted, dates, trust, schemes, formAsked };
    return c ? collegeGuide(c, ctx) : exam ? examGuide(exam, ctx) : homeGuide(ctx);
  }, [s, u, sig, lean, cid, c?.fee4yLakh, exam, JSON.stringify(accepted), dates?.map((d) => `${d.title}${d.cd?.start.getTime()}`).join('|'), trust, schemes, formAsked, live.version, live.courses]); // eslint-disable-line react-hooks/exhaustive-deps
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
      case 'ask': askHere({ ids: a.ids, result: (x) => aidResult(x, null), then: () => finish(rec, null) }); return;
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
  /** What we just talked about joins the chat, so they can carry on from it there. */
  const toChat = (asked: string, lines: string[]) => {
    const on = about(), at = new Date().toISOString(), id = `g${Date.now()}`;
    setState((x) => ({ ...x, chat: [...x.chat, { id, from: 'me' as const, text: asked, at, ...(on ? { about: aboutName(on) } : {}) }, { id: `${id}a`, from: 'bot' as const, text: lines.join('\n'), at }].slice(-60) }));
  };
  /** On to a step without asking about alerts in between: that step offers its own. */
  const onward = (rec: Rec, said: string, next: string[] = []) => {
    const gone = [...done, rec.id], n = next.map((id) => g.recs.find((r) => r.id.startsWith(id) && !gone.includes(r.id) && !((sig.rest[`rec:${r.id}`] ?? '') > new Date().toISOString()))).find(Boolean);
    setNote(said); renew(gone); if (n) setIds([n.id]);
  };
  const worry = (rec: Rec, a: string) => {
    if (rec.act.t === 'worry' && c) {
      if (a === 'other') { restQuestion(`rec:${rec.id}`, 7); finish(rec, null); nav.push({ name: 'chat', college: { id: c.id, name: fullName(c) } }); return; }
      hear({ t: 'worry', s: a, x: c.id, a: a === 'none' ? 'ok' : 'asked' });
      if (a === 'none') { onward(rec, "Good. Then let's take the next step."); return; }
      const say = ease(a as WorryKind, s.profile!, c, { u, trust, schemes, ...g.tips });
      toChat(`I have a concern about ${worryAt(a as WorryKind, shortName(c), true)}.`, [`${say.head}.`, ...say.lines]);
      setStep({ t: 'eased', rec, k: a, say }); return;
    }
    if (rec.act.t === 'doubt') {
      const e = rec.act.exam;
      if (a === 'skip') { restQuestion(`rec:add:${e}`, 7); setDone([...done, `add:${e}`, rec.id]); setStep(null); setIds(null); return; }
      if (a === 'other') { restQuestion(`rec:add:${e}`, 7); setDone([...done, `add:${e}`, rec.id]); setStep(null); setIds(null); nav.push({ name: 'chat', exam: e }); return; }
      const easier = g.recs.find((r) => r.id.startsWith('add:') && r.id !== `add:${e}`), day = examTimeline(e).find((i) => i.kind === 'exam')?.date ?? null;
      setStep({ t: 'eased', rec, k: a, say: easeExam(a, e, s.profile!, easier && easier.act.t === 'addExam' ? easier.act.exam : null, day) });
    }
  };
  const settled = (x: Step & { t: 'eased' }, yes: boolean) => {
    const a = x.rec.act;
    if (a.t === 'doubt') {
      const add = g.recs.find((r) => r.id === `add:${a.exam}`), easier = g.recs.find((r) => r.id.startsWith('add:') && r.id !== `add:${a.exam}`);
      setDone([...done, x.rec.id]);
      if (yes && add) { setNote("Good. Then let's put it on your plan."); setStep({ t: 'do', rec: add }); return; }
      restQuestion(`rec:add:${a.exam}`, 7); setDone([...done, x.rec.id, `add:${a.exam}`]); setIds(null);
      setNote(easier ? 'Understood. This one may suit you better.' : 'Understood. We can come back to it.'); setStep(easier ? { t: 'do', rec: easier } : null); return;
    }
    if (!c) return;
    const k = x.k as WorryKind;
    hear({ t: 'worry', s: k, x: c.id, a: yes ? 'ok' : 'still' });
    if (yes) { onward(x.rec, k === 'family' ? "Good. Here is what I'd do next." : "Good. Then let's take the next step.", x.say.next); return; }
    // It changes what comes up from now on, and they can take it back under "What I know about you".
    if (k === 'fees' && c.fee4yLakh) hear({ t: 'cost', a: 'bit', x: Math.round(c.fee4yLakh * 10) / 10 });
    if (k === 'far') hear({ t: 'more', a: 'no', s: c.state });
    const other = insteadFor(k, getState().profile!, c, u, lean.matches);
    setIds(null); setDone([...done, x.rec.id]); setNote(`Understood. I'll keep ${WORRY_WORD[k]} in mind with every college I show you.`);
    setStep({ t: 'do', rec: other ? lookAt(other.c, other.why) : { id: `talk-on:${c.id}`, kind: 'question', w: 0, title: "Let's talk it through", why: 'Tell me a little more, and we can work out what would settle it.', cta: 'Open the chat', act: { t: 'chat', text: `I still have a concern about ${worryAt(k, shortName(c), true)}. What should I do?` } } });
  };
  const choose = (rec: Rec, picked: string[]) => {
    const a = picked[0];
    const x = rec.act;
    if (x.t === 'worry' || x.t === 'doubt') { setNote(null); worry(rec, a); return; }
    start(rec);
    if (x.t === 'topic') { const said = answerQuestion(x.q, picked, c); if (x.q.topic === 'school' && a === 'no') { finish(rec, said); nav.push({ name: 'domicile' }); return; } finish(rec, said); }
    if (x.t === 'hereAsk') finish(rec, answerHere(x.q, a, c));
    if (x.t === 'first') { if (a === 'unsure') restQuestion('rec:first', 30); else hear({ t: 'first', a }); finish(rec, a === 'college' ? 'Got it. I will look for a way into the college first.' : a === 'branch' ? 'Got it. I will put your course first when I suggest colleges.' : "That's fine. I will show you both."); }
    if (x.t === 'status') { if (a) { saveApplication(x.id, { status: a as AppStatus }); finish(rec, a === 'offer' ? 'That is wonderful news. Well done!' : a === 'rejected' ? "I'm sorry. Let's look at what is still open for you." : 'Thanks. I have noted it.'); } else { restQuestion(`rec:${rec.id}`, 14); finish(rec, "Okay. I'll ask again in two weeks."); } }
  };
  const later = (rec: Rec) => {
    setNote(null);
    // "Not now" to an exam on its own page: ask once what holds them back, before letting it go.
    if (exam && rec.id === `add:${exam}` && !done.includes(`doubt:${exam}`)) { setStep({ t: 'do', rec: { id: `doubt:${exam}`, kind: 'question', w: 0, title: `What is holding you back from ${exam}?`, why: '', cta: '', act: { t: 'doubt', exam }, choices: examDoubts() } }); return; }
    if (step?.t === 'do') setStep(null);
    restQuestion(`rec:${rec.id}`, 7); setIds(set.filter((r) => r.id !== rec.id).map((r) => r.id)); setOpen(null); if (set.length === 1) setIds(null); };
  useEffect(() => { if (scoring && Object.values(s.profile!.scores).some(hasNumber)) { const r = scoring; setScoring(null); finish(r, 'Thanks. Now I can tell you where you stand.'); } }, [scoring, s.profile]); // eslint-disable-line react-hooks/exhaustive-deps

  // The answer to a tap is often shorter than what was tapped, so its start could end up above the screen: bring it back.
  const box = useRef<HTMLElement>(null), begun = useRef(false);
  useEffect(() => {
    const el = box.current?.querySelector('.gd-body');
    if (begun.current && el && el.getBoundingClientRect().top < 64) el.scrollIntoView({ block: 'start' });
    begun.current = true;
  }, [step, note]);

  if (sig.off || (!g.verdict && !set.length && !step)) return under ? <section className="gd">{under}</section> : null;
  return (
    <section ref={box} className="gd" aria-label={g.verdict ? 'What I would tell you' : 'What I would do next'}>
      {'home' in on && g.verdict ? <HomeTop v={g.verdict} say={g.say} first={g.first} n={lean.matches.length} p={s.profile!} edge={g.edge && { ...g.edge, at: turn }} onNext={() => setTurn(turn + 1)} /> : g.verdict ? <Verdict {...g.verdict} way={c ? g.way : null} onExam={(e) => nav.push({ name: 'exam', exam: e })} /> : <div className="gd-hi">{g.say && <p><Face /><span>{g.say}</span></p>}<h2 className="gd-next">What I would do next</h2></div>}
      {under}{g.aidAt && <HomeAid at={g.edge?.own ? edgeTurn(g.edge.list, turn).slice(0, 3).map((e) => e.c) : g.aidAt} />}
      {quiet ? null : step?.t === 'offer' ? <Offer key={String(step.alert.key)} alert={step.alert} note={note} onDone={(said) => { setNote(said); setStep(null); }} /> : step?.t === 'back' ? (
        <div className="gd-body" role="status">
          <strong className="gd-q">{step.rec.after!.ask}</strong>
          <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={() => { const r = step.rec, f = r.after!; if (f.exam) setExamStage(f.exam, 'registered'); if (f.college) saveApplication(f.college, { status: 'applied' }); finish(r, 'Well done. That is an important step complete.'); }}>Yes, done</button>
            <button className="btn btn-soft btn-sm" onClick={() => { restQuestion(`rec:${step.rec.id}`, 2); finish(step.rec, "No problem. I'll bring it up again in two days."); }}>Not yet</button></div>
        </div>
      ) : step?.t === 'eased' ? (
        <div className="gd-body" role="status">
          <strong className="gd-q">{step.say.head}</strong>
          <div className="gd-said">{step.say.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
          {step.k === 'family' && c && <button className="btn btn-soft btn-sm gd-share" onClick={() => { const x = payloadFor(getState(), { college: c }); openWhatsApp(shareText(x)); }}><MessageCircle size={15} /> Send it to them on WhatsApp</button>}
          <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={() => settled(step, true)}>{step.k === 'family' ? 'Thanks, what next?' : 'That helps'}</button>
            <button className="btn btn-soft btn-sm" onClick={() => settled(step, false)}>{step.k === 'family' ? 'They are still unsure' : 'Still a concern'}</button></div>
        </div>
      ) : step?.t === 'do' ? (
        <div className="gd-body">
          {note && <p className="gd-note" role="status"><Check size={15} strokeWidth={3} /> {note}</p>}
          <Item key={step.rec.id} rec={step.rec} onRun={() => run(step.rec)} onChoose={(a) => choose(step.rec, a)} onLater={step.rec.act.t === 'doubt' ? undefined : () => later(step.rec)} />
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
          {lead && <Item key={lead.id} rec={lead} onRun={() => run(lead)} onChoose={(a) => choose(lead, a)} onLater={() => later(lead)} />}
        </div>
      )}
    </section>
  );
}

/** One suggestion at a time: what, why in a line, and the one thing to tap. "Not now" brings the next. */
function Item({ rec, onRun, onChoose, onLater }: { rec: Rec; onRun: () => void; onChoose: (a: string[]) => void; onLater?: () => void }) {
  const q = rec.act.t === 'topic' ? rec.act.q : null;
  return (
    <div className="gd-item is-open" role="group" aria-label={rec.title}>
      <strong>{rec.title}</strong>
      {rec.why && <p>{rec.why}</p>}
      {rec.choices ? <Choices list={rec.choices} multi={q?.multi} live={q ? (a) => liveLine(getState(), q, a) : undefined} onPick={onChoose} /> : null}
      <div className="gd-acts">{!rec.choices && <button className="btn btn-primary btn-sm" onClick={onRun}>{rec.cta} {rec.act.t === 'link' ? <ExternalLink size={15} /> : null}</button>}
        {onLater && <button className="link small" onClick={onLater}>Not now</button>}</div>
    </div>
  );
}

/** The advice: one line and one reason. The rest, and every exam that gets them in, opens on a tap. */
function Verdict({ head, line, you, way, onExam }: { head: string; line: string; you?: string; way: EasiestWay | null; onExam: (e: string) => void }) {
  const [all, setAll] = useKept('gd-all', false), [first, rest] = you ? [you, line] : splitLine(line), n = way ? way.others.length + 1 : 0;
  // Where it takes several exams and one is easier, that shows without a tap (Shourya, 31 Dec 2026).
  // In black and gold the ways in are always on show (Shourya, 2 Jan 2027: "highlighted on college").
  const fan = BLACK && n > 1;
  const lead = !fan && way?.easier && n > 1 && head !== way.head ? way.best.exam : null;
  return (
    <div className="gd-top">
      <h2>{head}</h2><p className={you ? 'gd-you' : undefined}>{first}</p>
      {all && rest && <p>{rest}</p>}
      {fan && <WaysIn way={way!} said={head === way!.head} onExam={onExam} />}
      {all && n > 1 && !fan && <Way way={way!} said={head === way!.head || line.includes(way!.head)} onExam={onExam} />}
      {(rest || (n > 1 && !fan)) && !all && <button className={`gd-more${lead ? ' lead' : ''}`} onClick={() => setAll(true)}>{lead ? <><Sparkles size={14} /><span>Easiest way in for you: <b>{lead}</b></span></> : !fan && n > 1 && head === way!.head ? (n === 2 ? 'See both exams' : `See the ${n} exams`) : !fan && n > 1 ? doorWords([way!.best, ...way!.others].map((d) => d.exam)) : 'Tell me more'} <ChevronDown size={15} /></button>}
    </div>
  );
}

/** "Get in through JEE Main, SAT or ACT": the exams by name, so none needs a tap to be seen. */
const doorWords = (e: string[]) => (e.length <= 3 ? `Get in through ${e.join(', ').replace(/, ([^,]*)$/, ' or $1')}` : `Get in through ${e[0]}, ${e[1]} or ${e.length - 2} more`);
/** Home: where they stand and what I would look at first, what I know about them so far, and the way there. */
export function HomeTop({ v, say, first, n, p, edge, onNext }: { v: { head: string; line: string }; say?: string; first?: College; n: number; p: Profile; /** Where they have it easier than most, and which one is showing. */ edge?: { list: Edge[][]; own: boolean; at: number }; onNext?: () => void }) {
  const nav = useNav(), e = edge && edgeTurn(edge.list, edge.at), to = e?.[0].c ?? first, many = edge ? edge.list.length : 0;
  return (
    <div className="gd-top gd-home">
      {e && edge.own && <small className="gd-tag">Your edge{many > 1 ? `, ${(edge.at % many) + 1} of ${many}` : ''}</small>}
      <h2>{e && edge.own ? edgeWords(e, p, many > 1).head : v.head}</h2>{!(e && edge.own) && <p>{v.line}</p>}
      {e && <YourEdge key={edge.at % many} g={e} p={p} />}
      {say && <p className="gd-you">{say}</p>}
      <div className="gd-turn">{!(e && e.length > 1) && <button className="gd-more" onClick={() => (to ? nav.push({ name: 'college', id: to.id }) : nav.tab({ name: 'colleges', mode: n ? 'foryou' : 'explore' }))}>{to ? <>See {shortName(to)}<WomenSign c={to} /></> : n > 1 ? `See all ${n.toLocaleString('en-IN')} colleges open to you` : 'See the colleges'} <ChevronRight size={15} /></button>}
        {many > 1 && <button className="gd-more" onClick={onNext}>See my other edge{many > 2 ? 's' : ''}</button>}</div>
    </div>
  );
}
const edgeTurn = (list: Edge[][], n: number) => list[n % list.length];
/** Home: the scholarship at the college the advice names, the same card its own page shows; with none named, those for many. */
function HomeAid({ at }: { at: College[] }) {
  const nav = useNav(), p = useStore((x) => x.profile)!, all = () => nav.tab({ name: 'scholarships' });
  const found = useMemo(() => {
    const here = at.flatMap((c) => { const a = aidLead(c, p); return a ? [{ a, c }] : []; });
    return here.find((x) => x.a.s) ?? here[0] ?? null;
  }, [at.map((c) => c.id).join(), p]); // eslint-disable-line react-hooks/exhaustive-deps
  const many = useMemo(() => (found ? 0 : runCheck(p, [], []).anywhere.filter((r) => OPEN_TO_YOU.includes(r.group) || r.group === 'ask').length), [found, p]);
  if (found) return <AidCard a={found.a} c={found.c} name={shortName(found.c)} home onAll={all} />;
  return many ? <AidAnywhere n={many} ask={p.incomeInr == null || p.class12Pct == null} onAll={all} /> : null;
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
      <strong className="gd-q">Should I alert you about {alert.name}?</strong>
      <p>I'll message you when its {alert.what} come.</p>
      <div className="gd-acts"><button className="btn btn-primary btn-sm" onClick={yes}>Yes, alert me</button>
        <button className="btn btn-soft btn-sm" onClick={() => { restQuestion(`alert:${alert.kind}:${alert.key}`, NEVER); onDone(null); }}>No thanks</button></div>
    </div>
  );
}

/** Black and gold: every exam that leads here, drawn as its path to the college. Theirs are bright, the others dim. */
function WaysIn({ way, said, onExam }: { way: EasiestWay; said: boolean; onExam: (e: string) => void }) {
  const s = useStore((x) => x), stream = streamOf(s.profile!), mine = (e: string) => e in s.profile!.scores || s.follows.exams.includes(e), [more, setMore] = useKept('gd-ways', false);
  const all = [way.best, ...[...way.others].sort((a, b) => Number(!!a.late) - Number(!!b.late) || Number(mine(b.exam)) - Number(mine(a.exam)))], list = more || all.length <= 5 ? all : all.slice(0, 4), h = 48 * list.length, main = all.filter((d) => !d.late).length;
  const hard = (e: string) => { const d = examDifficulty(e, stream); return d?.stream === stream ? d.band : null; };
  const words = (d: (typeof all)[number]) => [d === way.best && way.easier ? 'Easiest for you' : null, mine(d.exam) ? 'On your plan' : null, d.late ? 'For seats left after the main rounds' : d === way.best && way.easier ? null : hard(d.exam) ? (hard(d.exam) === 'Easier' ? 'An easier exam' : `${hard(d.exam)} exam`) : null].filter(Boolean).map((x, i) => (i ? x![0].toLowerCase() + x!.slice(1) : x)).join(', ') || 'Also gets you in';
  return (
    <div className="wi" role="group" aria-label="Ways into this college">
      <small>{all.length} ways in</small>
      <h3>{way.easier && !said ? way.head : way.easier ? 'You have an easier way in' : main > 1 ? 'You only need one of these exams' : 'You have a second chance here'}</h3>
      {way.why && !said && <p>{splitLine(way.why)[0]}</p>}
      <div className="wi-fan">
        <svg viewBox={`0 0 84 ${h}`} preserveAspectRatio="none" aria-hidden>{[...list].sort((a, b) => Number(mine(a.exam)) - Number(mine(b.exam))).map((d) => { const y = 48 * list.indexOf(d) + 24; return <path key={d.exam} className={`wi-p${mine(d.exam) ? ' mine' : ''}`} d={`M0 ${y}C34 ${y} 36 ${h / 2} 68 ${h / 2}`} />; })}<circle className="wi-c" cx="70" cy={h / 2} r="7" /></svg>
        {list.map((d) => <button key={d.exam} className={`${mine(d.exam) ? 'mine' : ''}${d === way.best && way.easier ? ' easy' : ''}`} onClick={() => onExam(d.exam)}><i /><span><b>{d.exam}</b><small>{words(d)}</small></span></button>)}
      </div>
      {list.length < all.length && <button className="gd-more" onClick={() => setMore(true)}>See {all.length - list.length} more <ChevronDown size={15} /></button>}
    </div>
  );
}
/** The exams that open this college, the easiest one marked. */
function Way({ way, said, onExam }: { way: EasiestWay; said: boolean; onExam: (e: string) => void }) {
  if (!way.others.length) return null;
  const all = [way.best, ...way.others]; // every route, always (Shourya, 18 Dec)
  return (
    <div className="gd-way">
      {!said && <p><b>{way.head}.</b> {way.why}</p>}
      <div>{all.map((d) => <button key={d.exam} className={`gd-door${way.sure && d === way.best ? ' easy' : ''}`} onClick={() => onExam(d.exam)}>{way.sure && d === way.best && <Sparkles size={13} />}{d.mine && !(way.sure && d === way.best) && <Check size={13} strokeWidth={3} />}<b>{d.exam}</b><small>{way.sure && d === way.best ? 'easiest for you' : d.late ? 'for seats left over' : d.mine ? 'on your list' : 'also works'}</small></button>)}</div>
    </div>
  );
}
