// The counsellor's voice in the app: one question at a time, in broad answers, only while it would change this student's
// list (lib/know.ts decides which), and always answered on the page where it is asked (Shourya, 30 Dec 2026).
import { useEffect, useMemo, useState } from 'react';
import { Check, GraduationCap, Plus } from 'lucide-react';
import { answerHere, answerQuestion, quietToday, skip } from '../lib/answer';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { askAbout, examPath, nextQuestion, remember, understand, type Question } from '../lib/know';
import { examTileLine } from '../lib/examInfo';
import { examTimeline } from '../lib/notify';
import { prefsOf } from '../lib/prefs';
import { setExamStage } from '../lib/progress';
import { restQuestion, useSignals } from '../lib/signals';
import { firstName } from '../lib/start';
import { useStore } from '../lib/store';
import { examsOf, streamOf } from '../lib/streams';
import type { College, Profile } from '../lib/types';
import { useAffinity } from '../lib/useAffinity';
import { shortName } from '../lib/names';
import { byMarks, examIdeas, stateOfExam } from '../lib/worth';
import { PrefPicker, PrefsHere } from './Prefs';
import { useNav } from './ui';

/** What we understand about the student, worked out again when something it rests on changes. */
export function useKnown() {
  const s = useStore((x) => x), sig = useSignals(), lean = useAffinity();
  const u = useMemo(() => understand(s, lean.leanings, new Date(), sig), [s, sig, lean]);
  return { s, sig, lean, u };
}
/** Keeps the saved preferences and how sure we are of them in step with what the student does. */
export function KeepKnown() {
  const s = useStore((x) => x), off = useSignals().off;
  useEffect(() => { if (s.profile) remember(); }, [s.profile, s.shortlist, s.follows, s.chat, s.chatServer, s.chatLinked, off]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// The first answer can move the student from the list without chances to the one with them, which draws the page anew.
// The thanks they were about to read goes along.
const kept = { text: '', at: 0 };

export const Face = () => <span className="cn-face" aria-hidden><GraduationCap size={20} /></span>;
export function Choices({ list, onPick }: { list: { a: string; label: string }[]; onPick: (a: string) => void }) {
  return <div className="cn-choices">{list.map((x) => <button key={x.a} className={`chip pref-chip${x.a === 'unsure' ? ' cn-unsure' : ''}`} onClick={() => onPick(x.a)}>{x.label}</button>)}</div>;
}

/** The one thing worth asking now, on Colleges and Home. After an answer it says what changed and offers to go on. */
export function CounsellorCard() {
  const nav = useNav();
  const { s, sig, lean, u } = useKnown();
  const p = s.profile!;
  const [done, setDone] = useState<string | null>(() => (Date.now() - kept.at < 1500 ? kept.text : null)), [open, setOpen] = useState<Question | null>(null);
  const due = useMemo(() => nextQuestion(s, u, lean.matches, todayISO(), sig), [s, u, lean, sig]);
  const next = useMemo(() => (done ? nextQuestion(s, u, lean.matches, todayISO(), sig, true) : null), [done, s, u, lean, sig]);
  const q = open ?? due;
  // A student picking what matters taps several times, so that question stays until they press Done.
  useEffect(() => { if (due?.topic === 'matters' && !done) setOpen(due); }, [due, done]);
  if (sig.off) return null;
  if (done) {
    return (
      <div className="cn-card cn-done" role="status">
        <Face />
        <div className="cn-body"><p>{done}</p>
          <span className="cn-end">{next && <button className="btn btn-primary btn-sm" onClick={() => { setOpen(next); setDone(null); }}>Ask me another</button>}<button className="link small" onClick={() => { setDone(null); setOpen(null); quietToday(); }}>{next ? 'Enough for today' : 'Okay'}</button></span>
        </div>
      </div>
    );
  }
  if (!q) return null;
  const name = firstName(p), any = !!p.likes?.length;
  const pick = (a: string) => {
    const text = answerQuestion(q, a);
    Object.assign(kept, { text, at: Date.now() });
    setOpen(null); setDone(text);
    if (q.topic === 'school' && a === 'no') { nav.toast('Tell me where you studied, and I will find the states that count you'); nav.push({ name: 'domicile' }); }
  };
  return (
    <div className="cn-card" role="group" aria-label={q.ask}>
      <Face />
      <div className="cn-body">
        <small className="cn-who">Your counsellor</small>
        <p className="cn-lead">{q.topic === 'matters' && name ? `Hi ${name}. ` : ''}{q.lead}</p>
        <strong>{q.ask}</strong>
        {q.topic === 'matters'
          ? <><PrefPicker p={p} /><span className="cn-end">{any && <button className="btn btn-primary btn-sm" onClick={() => { quietToday(); remember(); setOpen(null); setDone('Thanks, that helps. My picks for you now start from there.'); }}>Done</button>}{!any && <button className="link small" onClick={() => { skip('matters'); setOpen(null); }}>Not now</button>}</span></>
          : <><Choices list={q.choices} onPick={pick} /><span className="cn-end"><button className="link small" onClick={() => { skip(q.topic); setOpen(null); }}>Not now</button></span></>}
      </div>
    </div>
  );
}

/** On a college's page: one thing to ask about it, or what the student likes about it when nothing is left to ask. */
export function CounsellorHere({ c }: { c: College }) {
  const { s, sig, u } = useKnown();
  const [done, setDone] = useState<string | null>(null);
  const q = useMemo(() => askAbout(c, s, u, todayISO(), sig), [c, s, u, sig]);
  if (sig.off) return null;
  if (done) return <div className="cn-card cn-done" role="status"><Face /><div className="cn-body"><p>{done}</p></div></div>;
  if (!q) return <PrefsHere keys={prefsOf(c, s.profile!)} title="Can I recommend more like this?" sub="Tell me what you like about it." />;
  return (
    <div className="cn-card" role="group" aria-label={q.ask}>
      <Face />
      <div className="cn-body">
        <p className="cn-lead">{q.lead}</p>
        <strong>{q.ask}</strong>
        <Choices list={q.choices} onPick={(a) => { answerHere(q, a); setDone({ yes: 'Thanks. I will bring you more like this.', best: 'Got it. I will bring up only the very best of them.', no: 'Got it. I will stay in your range.', bit: 'Got it. I will look a little lower.', low: 'Got it. I will look for much lower fees.', home: 'Got it. I will keep closer to home.' }[a] ?? 'Thanks, that helps.'); }} />
        <span className="cn-end"><button className="link small" onClick={() => { skip({ cost: 'budget', over: 'over', more: 'place' }[q.t]); restQuestion('ask:here', 1); }}>Not now</button></span>
      </div>
    </div>
  );
}

/** On the page of an exam that is on neither their list nor their "not taking" list. */
export function ExamHere({ exam }: { exam: string }) {
  const p = useStore((x) => x.profile)!, nav = useNav(), off = useSignals().off;
  if (off || !examsOf(streamOf(p)).includes(exam) || exam in p.scores || p.notTaking?.includes(exam)) return null;
  const next = examTimeline(exam).find((i) => i.kind === 'apply_close' && i.date >= todayISO()), opens = examTileLine(exam, streamOf(p));
  return (
    <div className="cn-card" role="group" aria-label={`Should I add ${exam} to your plan?`}>
      <Face />
      <div className="cn-body">
        <p className="cn-lead">{opens && !/take/.test(opens) ? `${exam} can get you into ${opens}. ` : ''}{next ? `Forms close ${fmtDate(next.date)}${sureTag(next.conf, ', ')}.` : ''}</p>
        <strong>Should I add {exam} to your plan?</strong>
        <span className="cn-end cn-left"><button className="btn btn-primary btn-sm" onClick={() => nav.toast(addExam(exam))}>Yes, add it</button>
          <button className="btn btn-soft btn-sm" onClick={() => { setExamStage(exam, 'not'); nav.toast(`Okay. I won't bring up ${exam} again.`); }}>I'm not taking it</button></span>
      </div>
    </div>
  );
}
const addExam = (exam: string) => (setExamStage(exam, 'planning') === 'limit' ? `Added ${exam}. Your free alerts are used up, so alerts for it are off.` : `Added ${exam}. You will get its alerts.`);

/** Under a row of recommended colleges: the exams that get the student there, theirs ticked, the missing ones one tap away. */
export function ExamPath({ p, list }: { p: Profile; list: College[] }) {
  const nav = useNav(), path = useMemo(() => examPath(p, list), [p, list]);
  if (!path.have.length && !path.add.length) return null;
  return (
    <div className="cn-path">
      <small>Exams that get you to these {list.length}</small>
      <div className="cn-exams">
        {path.have.slice(0, 3).map((x) => <button key={x.exam} className="cn-exam on" onClick={() => nav.push({ name: 'exam', exam: x.exam })}><Check size={13} strokeWidth={3} /> {x.exam}<em>{x.n} of {list.length}</em></button>)}
        {path.add.map((x) => <button key={x.exam} className="cn-exam" aria-label={`Add ${x.exam}`} onClick={() => nav.toast(addExam(x.exam))}><Plus size={13} strokeWidth={3} /> <b>Add {x.exam}</b><em>for {x.names[0]}{x.n > 1 ? ` and ${x.n - 1} more` : ''}</em></button>)}
      </div>
      {path.after && <small className="cn-after">{path.after.n} of these also need JEE Advanced, after JEE Main.</small>}
    </div>
  );
}

/** On the Exams tab: exams that make sense for this student but aren't on their list, each with the college that shows why. */
export function ExamIdeas() {
  const p = useStore((x) => x.profile)!, nav = useNav(), off = useSignals().off;
  const list = useMemo(() => (off ? [] : examIdeas(p)), [p, off]);
  if (!list.length) return null;
  return (
    <div className="cn-card" role="group" aria-label="Exams I would add for you">
      <Face />
      <div className="cn-body">
        <small className="cn-who">Your counsellor</small>
        <strong>Exams I would add for you</strong>
        {list.map(({ exam, c, n }) => {
          const next = examTimeline(exam).find((i) => i.kind === 'apply_close' && i.date >= todayISO()), state = stateOfExam(exam);
          return (
            <div className="cn-idea" key={exam}>
              <button className="cn-idea-text" onClick={() => nav.push({ name: 'exam', exam })}><b>{exam}</b>
                <small>{byMarks(exam) ? 'Goes by class 12 marks, with no test. ' : ''}{c ? `Opens ${shortName(c)}${state ? `, and is ${state}'s own` : ''}.` : `${state}'s own exam. ${n.toLocaleString('en-IN')} colleges take it.`}{next ? ` Forms close ${fmtDate(next.date)}${sureTag(next.conf, ', ')}.` : ''}</small></button>
              <span><button className="btn btn-primary btn-sm" aria-label={`Add ${exam}`} onClick={() => nav.toast(addExam(exam))}>Add</button>
                <button className="link small" aria-label={`Not taking ${exam}`} onClick={() => { setExamStage(exam, 'not'); nav.toast(`Okay. I won't bring up ${exam} again.`); }}>No</button></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
